import { StalePreview } from "@/server/library";
import { savedDetails } from "@/server/offline";
import { reply } from "@/server/reply";

export async function GET(request: Request) {
  const revision = Number(new URL(request.url).searchParams.get("revision"));
  if (!Number.isSafeInteger(revision) || revision < 1)
    return reply({ error: "Invalid revision." }, 400);
  try {
    return reply({ revision, plays: await savedDetails(revision) });
  } catch (error) {
    return error instanceof StalePreview
      ? reply({ error: "Library changed." }, 409)
      : reply({ error: "Details unavailable." }, 503);
  }
}
