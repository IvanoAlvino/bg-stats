import { z } from "zod";
import { database } from "@/server/db";
import { sameOrigin } from "@/server/origin";
import { reply } from "@/server/reply";
import { storedTemplates } from "@/domain/templates";

const edit = z.strictObject({
  libraryRevision: z.int32().positive(),
  revision: z.int32().nonnegative(),
  templates: storedTemplates,
});
export async function PUT(request: Request) {
  if (!sameOrigin(request)) return reply({ error: "Origin rejected." }, 403);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
    return reply({ error: "Expected JSON." }, 415);
  if (Number(request.headers.get("content-length") ?? Infinity) > 524288)
    return reply({ error: "Templates too large." }, 413);
  const parsed = edit.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return reply({ error: "Invalid templates." }, 422);
  const { libraryRevision, revision, templates } = parsed.data;
  try {
    const saved = await database().$transaction(async (tx) => {
      const [library] = await tx.$queryRaw<
        { revision: number }[]
      >`SELECT revision FROM "LibraryState" WHERE id=1 FOR UPDATE`;
      if (library.revision !== libraryRevision) return false;
      const updated = await tx.reportState.updateMany({
        where: { id: 1, revision },
        data: { revision: { increment: 1 }, templates },
      });
      return updated.count === 1;
    });
    return saved
      ? reply({ revision: revision + 1, templates })
      : reply(
          {
            error: "Library or templates changed. Reload before editing again.",
          },
          409,
        );
  } catch {
    return reply({ error: "Could not save templates." }, 503);
  }
}
