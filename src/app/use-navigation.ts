import { useEffect, useRef, useState } from "react";
import { emptyFilters, type Filters } from "@/domain/workspace";

type Page = "Dashboard" | "Games" | "Players" | "Locations" | "Plays";
type View = { page: Page; filters: Filters; query: string; index: number };
const start = (sample: boolean): View => ({
  page: "Dashboard",
  filters: emptyFilters(sample ? "2025" : "All time"),
  query: "",
  index: 0,
});

// Only an opaque index enters browser history. In particular a browser-only
// preview must never put search terms or record identifiers in the URL.
export function useNavigation(sample: boolean) {
  const [view, setView] = useState(() => start(sample));
  const views = useRef(new Map<number, { view: View; scroll: number }>());
  const current = useRef(0);
  const sequence = useRef(0);
  useEffect(() => {
    const previous = history.scrollRestoration;
    history.scrollRestoration = "manual";
    history.replaceState({ bgView: current.current }, "");
    const back = (event: PopStateEvent) => {
      const key = event.state?.bgView;
      const record = views.current.get(key);
      if (!record) return;
      current.current = key;
      setView(record.view);
      requestAnimationFrame(() => window.scrollTo(0, record.scroll));
    };
    window.addEventListener("popstate", back);
    return () => {
      window.removeEventListener("popstate", back);
      history.scrollRestoration = previous;
    };
  }, []);
  useEffect(() => {
    const remember = () =>
      views.current.set(current.current, { view, scroll: window.scrollY });
    remember();
    window.addEventListener("scroll", remember);
    return () => window.removeEventListener("scroll", remember);
  }, [view]);

  function navigate(page: Page, filters = view.filters) {
    const next = { page, filters, query: "", index: 0 };
    current.current = ++sequence.current;
    history.pushState({ bgView: current.current }, "");
    setView(next);
    window.scrollTo(0, 0);
  }
  function reset(sample: boolean) {
    views.current.clear();
    setView(start(sample));
    window.scrollTo(0, 0);
  }
  function update(patch: Partial<View>) {
    setView((v) => ({ ...v, index: 0, ...patch }));
  }
  return { view, update, navigate, reset };
}
