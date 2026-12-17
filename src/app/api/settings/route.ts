import { database, settings } from "@/server/db";
import { z } from "zod";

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
  // Next.js can build request.url with the container's internal hostname and port.
  const host = request.headers.get("host")?.toLowerCase();
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  if (
    !host ||
    origin !== `${new URL(request.url).protocol}//${host}` ||
    (site !== null && site !== "same-origin")
  )
    return reply({ error: "Origin rejected" }, 403);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
    return reply({ error: "Expected JSON" }, 415);
  if (Number(request.headers.get("content-length") ?? Infinity) > 256)
    return reply({ error: "Expected small request" }, 413);
  const parsed = z
    .strictObject({ theme: z.enum(["light", "dark"]) })
    .safeParse(await request.json().catch(() => null));
  if (!parsed.success) return reply({ error: "Invalid theme" }, 422);
  try {
    const result = await database().settings.update({
      where: { id: 1 },
      data: parsed.data,
      select: { theme: true },
    });
    return reply(result);
  } catch {
    return unavailable();
  }
}
