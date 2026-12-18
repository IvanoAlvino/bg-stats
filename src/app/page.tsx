import { savedReports } from "@/server/reports";
import { savedGoals } from "@/server/goals";
import { savedDashboard } from "@/server/dashboard";
import { defaults } from "@/domain/workspace";
import Dashboard from "./dashboard";
import { settings } from "@/server/db";
import { savedLibrary } from "@/server/library";

export const dynamic = "force-dynamic";
export default async function Page() {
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
  return (
    <Dashboard
      initialReports={saved ? await savedReports().catch(() => null) : null}
      initialGoals={saved ? await savedGoals().catch(() => null) : null}
      initialBoard={await savedDashboard(!saved).catch(() => null)}
      initialPrefs={prefs ?? defaults}
      initialNow={Date.now()}
      connected={!!prefs}
      saved={saved}
    />
  );
}
