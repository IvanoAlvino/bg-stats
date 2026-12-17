import Dashboard from "./dashboard";
import { settings } from "@/server/db";

export const dynamic = "force-dynamic";
export default async function Page() {
  const prefs = await settings().catch(() => null);
  return (
    <Dashboard initialTheme={prefs?.theme ?? "dark"} connected={!!prefs} />
  );
}
