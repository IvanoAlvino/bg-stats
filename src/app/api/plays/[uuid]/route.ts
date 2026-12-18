import { z } from "zod";
import { savedPlay, StalePreview } from "@/server/library";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ uuid: string }> },
) {
  const { uuid } = await params;
  const revision = Number(new URL(request.url).searchParams.get("revision"));
  const reply = (value: object, status = 200) =>
    Response.json(value, {
      status,
      headers: { "Cache-Control": "private, no-store" },
    });
  if (
    !z.guid().safeParse(uuid).success ||
    !Number.isSafeInteger(revision) ||
    revision < 1
  )
    return reply({ error: "Invalid play request" }, 400);
  try {
    const data = await savedPlay(uuid, revision);
    return data ? reply(data) : reply({ error: "Play unavailable" }, 404);
  } catch (error) {
    if (error instanceof StalePreview)
      return reply({ error: "Library changed" }, 409);
    return reply({ error: "Details unavailable" }, 503);
  }
}
