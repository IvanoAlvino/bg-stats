import { savedDashboard } from "@/server/dashboard";
import { defaults } from "@/domain/workspace";
import Dashboard from "./dashboard";
import { settings } from "@/server/db";
import { savedLibrary } from "@/server/library";
import { dataVersion } from "@/server/offline";

export const dynamic = "force-dynamic";
export default async function Page() {
  // First the version, then the data (see dataVersion).
  const version = await dataVersion().catch(() => undefined);
  const [prefs, saved] = await Promise.all([
    settings().catch(() => null),
    savedLibrary().catch(() => undefined),
  ]);
  if (saved === undefined)
    return (
      <div className="shell">
        <article className="col-span-full m-auto">
          <h1>Library unavailable</h1>
          <p>Check PostgreSQL and the database migrations, then reload.</p>
          <a className="link" href="/">
            Retry
          </a>
        </article>
      </div>
    );
  const board = await savedDashboard(!saved).catch(() => null);
  return (
    <Dashboard
      initialBoard={board}
      // A page with a missing part must not become the offline copy.
      version={prefs && board ? version : undefined}
      initialPrefs={prefs ?? defaults}
      initialNow={Date.now()}
      connected={!!prefs}
      saved={saved}
    />
  );
}
