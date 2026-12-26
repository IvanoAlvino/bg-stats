import {
  ChartNoAxesCombined,
  Compass,
  History,
  LayoutDashboard,
  LibraryBig,
  MapPin,
  UsersRound,
} from "lucide-react";
import type { Page } from "./use-navigation";

// Main pages answer questions about the library. Utility pages produce
// output or change settings, so they sit apart at the bottom.
export const pages = [
  ["Home", LayoutDashboard],
  ["Plays", History],
  ["Games", LibraryBig],
  ["Players", UsersRound],
  ["Locations", MapPin],
  ["Insights", ChartNoAxesCombined],
  ["Discover", Compass],
] as const;
/** The pages in the bottom bar of a phone. The other pages are in More. */
export const barPages: readonly Page[] = ["Home", "Plays", "Games"];
