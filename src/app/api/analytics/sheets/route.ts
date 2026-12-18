import { savedSheets, StalePreview } from "@/server/library";
import { z } from "zod";
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const game = params.get("game");
  const revision = Number(params.get("revision"));
  const reply = (value: object, status = 200) =>
    Response.json(value, {
      status,
      headers: { "Cache-Control": "private, no-store" },
    });
  if (
    !game?.trim() ||
    !z.int32().safeParse(Number(game)).success ||
    !Number.isSafeInteger(revision) ||
    revision < 1
  )
    return reply({ error: "Invalid sheet request" }, 400);
  try {
    return reply(await savedSheets(Number(game), revision));
  } catch (error) {
    return error instanceof StalePreview
      ? reply({ error: "Library changed" }, 409)
      : reply({ error: "Sheets unavailable" }, 503);
  }
}
