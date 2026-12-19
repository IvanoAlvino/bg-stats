import { collection } from "@/domain/collection";
import { catalog } from "@/domain/workspace";
import { useExplorer } from "../explorer/shared";
import { enter, type View } from "../use-navigation";

export const clear = {
  query: "",
  collectionSort: undefined,
  copyGroup: undefined,
  acquisitionPeriod: undefined,
};
// The collection (copies owned now or before) within the current filters.
// The Library statistics and the Library refinements use the same data.
export function useCollection() {
  const { view, library, all, plays, today } = useExplorer();
  const asOf = library.sample ? "2025-12-31" : today;
  const data = collection(library.games ?? catalog(library).games, all, plays, {
    games: view.filters.games,
    today: asOf,
    days: view.inactiveDays ?? 365,
    maxUses: view.maxUses ?? 5,
  });
  return { data, asOf };
}
export function useCollectionNavigation() {
  const { update } = useExplorer();
  return {
    // Statistics open the one game list, with a preset refinement.
    library: (patch: Partial<View> = {}) =>
      update({ ...enter("Games", "Library"), tab: "Owned", ...patch }),
    copies: (copyGroup?: string, acquisitionPeriod?: string) =>
      update({
        ...clear,
        section: "Cost statistics",
        copyGroup,
        acquisitionPeriod,
      }),
  };
}
