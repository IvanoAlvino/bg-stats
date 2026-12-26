import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { playExtras } from "@/domain/explorer";
import { avatarVersions } from "./avatars";
import { database, settings } from "./db";
import { hash, StalePreview } from "./library";

const output = path.join(process.cwd(), ".next");
const buildId = () =>
  readFile(path.join(output, "BUILD_ID"), "utf8").then(
    (id) => id.trim(),
    () => "development",
  );

export type DataVersion = {
  /** Changes with everything that the page shows. */
  version: string;
  build: string;
  revision: number;
  /** Identifies one import. A restored backup can use a revision again. */
  stamp: string;
};
/**
 * The version of the page. Read it before the data of the page: a change
 * between the two reads then gives one download too many, not one too few.
 */
export async function dataVersion(): Promise<DataVersion> {
  const db = database();
  const [build, prefs, library, boards, pictures] = await Promise.all([
    buildId(),
    settings(),
    db.libraryState.findUniqueOrThrow({
      where: { id: 1 },
      select: { revision: true, importedAt: true },
    }),
    db.dashboardState.findMany({
      select: { id: true, revision: true },
      orderBy: { id: "asc" },
    }),
    avatarVersions(db),
  ]);
  const stamp = `${build}-${library.revision}-${library.importedAt?.getTime() ?? 0}`;
  return {
    version: hash(
      JSON.stringify([stamp, prefs, boards, [...pictures].sort()]),
    ).slice(0, 32),
    build,
    revision: library.revision,
    stamp,
  };
}

/** The addresses of all scripts, styles and fonts of this build. */
export async function buildFiles() {
  const root = path.join(output, "static");
  const files = await readdir(root, { recursive: true, withFileTypes: true });
  return files
    .filter((f) => f.isFile() && !f.name.endsWith(".map"))
    .map((f) =>
      [
        "/_next/static",
        ...path
          .relative(root, path.join(f.parentPath, f.name))
          .split(path.sep)
          .map(encodeURIComponent),
      ].join("/"),
    )
    .sort();
}

/** The notes and score sheets of all plays, for use without a connection. */
export function savedDetails(revision: number) {
  return database().$transaction(
    async (tx) => {
      const state = await tx.libraryState.findUniqueOrThrow({
        where: { id: 1 },
        select: { revision: true },
      });
      if (state.revision !== revision) throw new StalePreview();
      const plays = await tx.play.findMany({
        select: {
          uuid: true,
          gameId: true,
          ignored: true,
          comments: true,
          data: true,
          sheet: { select: { template: true } },
        },
        orderBy: { uuid: "asc" },
      });
      const rows = Map.groupBy(
        await tx.scoreRow.findMany({ orderBy: { position: "asc" } }),
        (r) => r.playUuid,
      );
      const cells = Map.groupBy(
        await tx.scoreCell.findMany({
          select: {
            playUuid: true,
            rowIndex: true,
            sourceKey: true,
            resultPosition: true,
            rawScore: true,
          },
        }),
        (c) => c.playUuid,
      );
      return plays.map((p) => ({
        uuid: p.uuid,
        game: p.gameId,
        ignored: p.ignored,
        extras: playExtras(
          p,
          p.sheet ?? undefined,
          rows.get(p.uuid) ?? [],
          cells.get(p.uuid) ?? [],
        ),
      }));
    },
    { isolationLevel: "RepeatableRead", timeout: 30000 },
  );
}
