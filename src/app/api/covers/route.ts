import { coverBytes, coverSource } from "@/domain/covers";
import { reply } from "@/server/reply";

// Reports embed covers in their pages. A BGG cover cannot be read from the
// browser, so this route reads it. It reads only BGG cover addresses.
export async function GET(request: Request) {
  const source = coverSource(new URL(request.url).searchParams.get("src"));
  if (!source) return reply({ error: "Not a BGG cover" }, 400);
  try {
    const response = await fetch(source, {
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    const cover = await coverBytes(response);
    if (!cover) return reply({ error: "Cover unavailable" }, 502);
    return new Response(cover.bytes, {
      headers: {
        "Content-Type": cover.type,
        // BGG cover addresses do not change their picture.
        "Cache-Control": "private, max-age=604800",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return reply({ error: "Cover unavailable" }, 502);
  }
}
