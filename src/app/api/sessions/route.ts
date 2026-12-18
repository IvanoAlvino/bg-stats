import { z } from "zod";
import { database } from "@/server/db";
import { sameOrigin } from "@/server/origin";
import { reply } from "@/server/reply";

const revision = z.int32().positive();
const decision = z
  .strictObject({
    action: z.enum(["split", "join", "exclude"]),
    previousUuid: z.guid().nullable(),
  })
  .refine((v) => (v.action === "join") === !!v.previousUuid)
  .nullable();
const edit = z
  .strictObject({
    revision,
    playUuid: z.guid(),
    before: decision,
    after: decision,
  })
  .refine((v) => v.after?.previousUuid !== v.playUuid);
const conflict = () =>
  reply({ error: "Sessions changed. Reload to continue." }, 409);
const unavailable = () =>
  reply({ error: "Session corrections unavailable." }, 503);
export async function GET(request: Request) {
  const id = revision.safeParse(
    Number(new URL(request.url).searchParams.get("revision")),
  );
  if (!id.success) return reply({ error: "Invalid revision." }, 400);
  try {
    return await database().$transaction(
      async (tx) => {
        const state = await tx.libraryState.findUniqueOrThrow({
          where: { id: 1 },
        });
        if (state.revision !== id.data) return conflict();
        return reply(
          await tx.sessionOverride.findMany({ orderBy: { playUuid: "asc" } }),
        );
      },
      { isolationLevel: "RepeatableRead" },
    );
  } catch {
    return unavailable();
  }
}

export async function PUT(request: Request) {
  if (!sameOrigin(request)) return reply({ error: "Origin rejected." }, 403);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
    return reply({ error: "Expected JSON." }, 415);
  if (Number(request.headers.get("content-length") ?? Infinity) > 1024)
    return reply({ error: "Expected small request." }, 413);
  const input = edit.safeParse(await request.json().catch(() => null));
  if (!input.success) return reply({ error: "Invalid correction." }, 422);
  const { revision, playUuid, before, after } = input.data;
  try {
    return await database().$transaction(async (tx) => {
      const [state] = await tx.$queryRaw<
        { revision: number }[]
      >`SELECT revision FROM "LibraryState" WHERE id=1 FOR UPDATE`;
      if (state.revision !== revision) return conflict();
      const current = await tx.sessionOverride.findUnique({
        where: { playUuid },
      });
      if (
        current?.action !== before?.action ||
        current?.previousUuid !== before?.previousUuid
      )
        return conflict();
      if (after) {
        const ids = after.previousUuid
          ? [playUuid, after.previousUuid]
          : [playUuid];
        if (
          (await tx.play.count({
            where: { uuid: { in: ids }, ignored: false },
          })) !== ids.length
        )
          return conflict();
        await tx.sessionOverride.upsert({
          where: { playUuid },
          create: { playUuid, ...after },
          update: after,
        });
      } else await tx.sessionOverride.deleteMany({ where: { playUuid } });
      return reply(
        await tx.sessionOverride.findMany({ orderBy: { playUuid: "asc" } }),
      );
    });
  } catch {
    return unavailable();
  }
}
