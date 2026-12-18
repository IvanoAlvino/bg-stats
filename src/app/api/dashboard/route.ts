import { sameOrigin } from "@/server/origin";
import { database } from "@/server/db";
import { saveDashboardSchema } from "@/domain/layout";
function reply(body: object, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function PUT(request: Request) {
  if (!sameOrigin(request)) return reply({ error: "Origin rejected" }, 403);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
    return reply({ error: "Expected JSON" }, 415);
  if (Number(request.headers.get("content-length") ?? Infinity) > 262144)
    return reply({ error: "Dashboard exceeds 256 KiB" }, 413);
  const parsed = saveDashboardSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) return reply({ error: "Invalid layout" }, 422);
  const { sample, revision, data } = parsed.data;
  try {
    const result = await database().dashboardState.updateMany({
      where: { id: sample ? 1 : 2, revision },
      data: { revision: { increment: 1 }, data },
    });
    if (!result.count)
      return reply(
        { error: "Layout changed. Reload before editing again." },
        409,
      );
    return reply({ revision: revision + 1, data });
  } catch {
    return reply({ error: "Dashboard storage unavailable" }, 503);
  }
}
