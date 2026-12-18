import { useMemo, useState } from "react";
import {
  emptyGoals,
  sampleGoals,
  orderedPlays,
  progress,
  goalList,
  type GoalState,
  type Goal,
} from "@/domain/goals";
import type { Library, Play } from "@/domain/preview";

export function useGoals(
  initial: GoalState | null,
  library: Library,
  all: Play[],
  today: string,
  revision?: number,
) {
  const [saved, setSaved] = useState(initial);
  const [sample, setSample] = useState(sampleGoals);
  const [preview, setPreview] = useState(emptyGoals);
  const [busy, setBusy] = useState(false);
  const state = library.sample ? sample : revision ? saved : preview;
  const asOf = library.sample ? "2025-12-31" : today;
  const ordered = useMemo(() => orderedPlays(all), [all]);
  const current = useMemo(
    () =>
      state?.definitions.map((g) =>
        progress(g, ordered, library.games ?? [], asOf),
      ) ?? [],
    [state, ordered, library, asOf],
  );
  async function commit(definitions: Goal[]) {
    if (!state || busy) return "Challenges unavailable. Reload to try again.";
    const valid = goalList.safeParse(definitions);
    if (!valid.success) return valid.error.issues[0].message;
    if (!revision) {
      const set = library.sample ? setSample : setPreview;
      set({ revision: state.revision + 1, definitions: valid.data });
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/goals", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          revision: state.revision,
          libraryRevision: revision,
          definitions: valid.data,
        }),
      });
      if (!response.ok) return (await response.json()).error as string;
      setSaved(await response.json());
    } catch {
      return "Could not save your changes. Check the connection and try again.";
    } finally {
      setBusy(false);
    }
  }
  return {
    state,
    ordered,
    asOf,
    current,
    commit,
    busy,
    resetPreview: () => setPreview(emptyGoals()),
  };
}
export type Goals = ReturnType<typeof useGoals>;
