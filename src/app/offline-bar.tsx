import { CloudOff, RefreshCw } from "lucide-react";
import { timestamp, type Preferences } from "@/domain/workspace";
import { useOffline } from "./offline";

/** Says that the server does not answer, or that newer data is ready. */
export function OfflineBar({
  importedAt,
  prefs,
}: {
  importedAt?: string;
  prefs: Preferences;
}) {
  const { offline, changed } = useOffline();
  return (
    <div role="status" className="offline-status">
      {offline ? (
        <p className="offline-bar">
          <CloudOff size={16} />
          <span>
            <strong>Offline</strong>
            {importedAt && " · Data from " + timestamp(importedAt, prefs)}
            {" · You cannot make changes."}
          </span>
          {/* This address asks the server first, for example for a login. */}
          <a className="link" href="/?fresh">
            Try again
          </a>
        </p>
      ) : (
        changed && (
          <p className="offline-bar">
            <RefreshCw size={16} />
            <span>New data available</span>
            <button
              className="link"
              onClick={() => window.location.assign("/")}
            >
              Refresh
            </button>
          </p>
        )
      )}
    </div>
  );
}
