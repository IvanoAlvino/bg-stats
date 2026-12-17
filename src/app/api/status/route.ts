import { lastImport } from "@/server/library";
import { reply } from "@/server/import-http";
export async function GET() {
  try {
    return reply({ current: await lastImport() });
  } catch {
    return reply({ error: "Library unavailable." }, 503);
  }
}
