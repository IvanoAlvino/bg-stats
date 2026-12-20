// The Period of the header, kept in the browser. The app starts with the
// period that the user selected last, also after a reload.
const key = "bg-stats:period";

// Storage can be off or full (private mode). The period then works as
// before, without memory.
export function storedPeriod() {
  try {
    return window.localStorage.getItem(key) ?? undefined;
  } catch {
    return undefined;
  }
}
export function rememberPeriod(period: string) {
  try {
    window.localStorage.setItem(key, period);
  } catch {
    // No storage: nothing to keep.
  }
}
