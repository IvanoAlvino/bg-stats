import { sameOrigin } from "@/server/origin";
import { database, settings } from "@/server/db";
import { preferencesSchema } from "@/domain/workspace";

function reply(body: object, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}
const unavailable = () => reply({ error: "Settings unavailable" }, 503);

export async function GET() {
  return settings().then((v) => reply(v), unavailable);
}

export async function PUT(request: Request) {
  if (!sameOrigin(request)) return reply({ error: "Origin rejected" }, 403);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
    return reply({ error: "Expected JSON" }, 415);
  if (Number(request.headers.get("content-length") ?? Infinity) > 65536)
    return reply({ error: "Expected small request" }, 413);
  const parsed = preferencesSchema
    .partial()
    .refine((v) => Object.keys(v).length > 0)
    .safeParse(await request.json().catch(() => null));
  if (!parsed.success) return reply({ error: "Invalid settings" }, 422);
  try {
    const result = await database().settings.update({
      where: { id: 1 },
      data: parsed.data,
      omit: { id: true, updatedAt: true },
    });
    return reply(result);
  } catch {
    return unavailable();
  }
}
