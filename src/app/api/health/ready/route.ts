import { settings } from "@/server/db";
export async function GET() {
  const ready = await settings().then(
    () => true,
    () => false,
  );
  return Response.json(
    { status: ready ? "ready" : "unavailable" },
    { status: ready ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
