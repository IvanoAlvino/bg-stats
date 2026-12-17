import { database, settings } from "@/server/db";

export async function GET() {
  let ready = false;
  try {
    await Promise.all([
      database().libraryState.findUniqueOrThrow({
        where: { id: 1 },
        select: { revision: true },
      }),
      settings(),
    ]);
    ready = true;
  } catch {
    // Keep connectivity errors and migration details out of the public health endpoint.
  }
  return Response.json(
    { status: ready ? "ready" : "unavailable" },
    {
      status: ready ? 200 : 503,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
