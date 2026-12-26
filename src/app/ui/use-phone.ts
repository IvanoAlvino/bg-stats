import { useSyncExternalStore } from "react";

/** The width at which the content of a page changes to the phone design. */
export const phoneQuery = "(max-width: 760px)";
/**
 * The bottom bar and the sticky bar also show on tablets and on phones in
 * landscape. A narrow desktop window keeps the desktop bars.
 */
export const shellQuery =
  phoneQuery + ", (max-width: 1000px) and (pointer: coarse)";

// The same queries are in the CSS files. If you change one, change all.
function useMedia(query: string) {
  return useSyncExternalStore(
    (changed) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", changed);
      return () => media.removeEventListener("change", changed);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
export const usePhone = () => useMedia(phoneQuery);
export const useMobileShell = () => useMedia(shellQuery);
