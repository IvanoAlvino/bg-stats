import { buildFiles, dataVersion } from "@/server/offline";
import { reply } from "@/server/reply";

export const dynamic = "force-dynamic";
// The service worker compares this version with the version of its copy.
export async function GET() {
  try {
    const [version, files] = await Promise.all([dataVersion(), buildFiles()]);
    return reply({ ...version, files });
  } catch {
    return reply({ error: "Library unavailable." }, 503);
  }
}
