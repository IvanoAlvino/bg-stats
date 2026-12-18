import type { Prisma } from "@prisma/client";
import { database } from "../db";
import { sameOrigin } from "../origin";
import { reply } from "../reply";
import { readFile, Oversized } from "../import-http";
import { InvalidBackup } from "@/domain/import";
import { linkedGames, rankStatus } from "./cache";
import { validId } from "@/domain/catalog";
import {
  fileDate,
  InvalidRanks,
  parseRanks,
  unpackRanks,
  validDay,
  type Ranking,
} from "@/domain/rankings";

const limit = 32 * 1024 * 1024;
class Older extends Error {}

export async function saveRanks(
  rows: Ranking[],
  observedOn: string,
  fileName: string,
  now = new Date(),
) {
  const date = new Date(observedOn + "T00:00:00Z");
  return database().$transaction(
    async (tx: Prisma.TransactionClient) => {
      // Lock the singleton so two uploads cannot interleave.
      await tx.$executeRaw`LOCK TABLE "BggRankFile" IN EXCLUSIVE MODE`;
      const current = await tx.bggRankFile.findUnique({ where: { id: 1 } });
      if (current && current.observedOn > date) throw new Older();
      await tx.bggRanking.deleteMany();
      for (let i = 0; i < rows.length; i += 5000)
        await tx.bggRanking.createMany({
          data: rows.slice(i, i + 5000).map((r) => ({
            ...r,
            year: r.year ?? null,
            rank: r.rank ?? null,
            average: r.average ?? null,
            bayesAverage: r.bayesAverage ?? null,
          })),
        });
      const library = new Set(
        (await linkedGames(tx)).map((g) => g.id).filter(validId),
      );
      const kept = rows.filter((r) => library.has(r.bggId));
      await tx.bggRankHistory.deleteMany({ where: { observedOn: date } });
      await tx.bggRankHistory.createMany({
        data: kept.map((r) => ({
          bggId: r.bggId,
          observedOn: date,
          rank: r.rank ?? null,
          average: r.average ?? null,
          bayesAverage: r.bayesAverage ?? null,
          usersRated: r.usersRated,
        })),
      });
      const file = {
        observedOn: date,
        uploadedAt: now,
        rows: rows.length,
        fileName,
      };
      await tx.bggRankFile.upsert({
        where: { id: 1 },
        create: { id: 1, ...file },
        update: file,
      });
      return { ...(await rankStatus(tx))!, matched: kept.length };
    },
    { timeout: 120000, maxWait: 10000 },
  );
}

export async function getRanks() {
  try {
    return reply(await database().$transaction((tx) => rankStatus(tx)));
  } catch {
    return reply({ error: "BGG data unavailable." }, 503);
  }
}

export async function uploadRanks(request: Request) {
  if (!sameOrigin(request)) return reply({ error: "Origin rejected." }, 403);
  const type = request.headers.get("content-type")?.split(";")[0];
  if (
    ![
      "application/zip",
      "application/x-zip-compressed",
      "text/csv",
      "application/octet-stream",
    ].includes(type ?? "")
  )
    return reply({ error: "Choose the ZIP or CSV file from BGG." }, 415);
  const fileName = (request.headers.get("x-file-name") ?? "").slice(0, 200);
  const day =
    fileDate(fileName) ?? validDay(request.headers.get("x-data-date") ?? "");
  if (!day) return reply({ error: "Enter the date of the BGG data." }, 400);
  try {
    const rows = parseRanks(unpackRanks(await readFile(request, limit)));
    return reply(await saveRanks(rows, day, fileName || "upload"));
  } catch (e) {
    if (e instanceof InvalidRanks || e instanceof InvalidBackup)
      return reply({ error: e.message }, 422);
    if (e instanceof Oversized)
      return reply({ error: "Choose a file up to 32 MB." }, 413);
    if (e instanceof Older)
      return reply(
        {
          error:
            "The saved BGG data is newer than this file. Download a newer file.",
        },
        409,
      );
    return reply(
      { error: "Could not save the BGG data. Check the database and retry." },
      503,
    );
  }
}
