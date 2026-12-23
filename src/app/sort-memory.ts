// The "Sort by" choice of each list, kept in the browser. A list starts
// with the order that the user selected last, also after a reload.
const key = "bg-stats:sort";

/** The values of each "Sort by" control. A stored value outside them is ignored. */
export const sortChoices: Record<string, readonly string[]> = {
  "Games/Library": [
    "Title",
    "Most played",
    "Fewest played",
    "Last played",
    "Longest since played",
    "Newest acquisition",
    "Year",
    "Rating",
    "BGG rank",
  ],
  "Games/Cost statistics": [
    "Title",
    "Newest acquisition",
    "Most hours",
    "Highest price",
    "Highest cost per play",
    "Highest cost per hour",
  ],
  "Plays/History": ["Newest", "Oldest", "Longest", "Title"],
  "Locations/Overview": ["Most plays", "Last played", "Name"],
  "Players/Directory": ["Most plays", "Last played", "Win rate", "Name"],
};
export const listOf = (page: string, section: string) => page + "/" + section;

// Storage can be off or full (private mode). The sort then works as before,
// without memory.
function read(): Record<string, string> {
  try {
    const value = JSON.parse(window.localStorage.getItem(key) ?? "{}");
    return value && typeof value === "object" ? value : {};
  } catch {
    return {};
  }
}
export function storedSort(list: string) {
  if (typeof window === "undefined") return undefined;
  const sort = read()[list];
  return sortChoices[list]?.includes(sort) ? sort : undefined;
}
export function rememberSort(list: string, sort: string) {
  if (!sortChoices[list]?.includes(sort)) return;
  try {
    window.localStorage.setItem(
      key,
      JSON.stringify({ ...read(), [list]: sort }),
    );
  } catch {
    // No storage: nothing to keep.
  }
}
