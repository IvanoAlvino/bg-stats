import {
  Boxes,
  CalendarDays,
  Clock3,
  Dices,
  Hourglass,
  MapPin,
  Medal,
  Puzzle,
  Star,
  TrendingUp,
  UsersRound,
} from "lucide-react";

// One icon and one color for each key figure. Home and Insights use the same
// pair, so a figure looks the same on each page.
export const metricIcons = {
  plays: Dices,
  games: Boxes,
  minutes: Clock3,
  winRate: Medal,
  hIndex: TrendingUp,
  first: Star,
  mean: Hourglass,
  days: CalendarDays,
  players: UsersRound,
  expansions: Puzzle,
  locations: MapPin,
};
// Dark themes use pastel steps. Light themes use darker steps, which have
// a contrast of 3:1 or more on a light card.
const dark = {
  plays: "#9885ff",
  games: "#43cebf",
  minutes: "#f5ad60",
  winRate: "#64a4ff",
  hIndex: "#bc88ef",
  first: "#f1967f",
  mean: "#4cc8af",
  days: "#60b2ff",
  players: "#64a4ff",
  expansions: "#43cebf",
  locations: "#43cebf",
};
const light: typeof dark = {
  plays: "#6a4ce2",
  games: "#008573",
  minutes: "#b86a00",
  winRate: "#257de0",
  hIndex: "#9a4fd6",
  first: "#d4553a",
  mean: "#00846f",
  days: "#1f78d1",
  players: "#257de0",
  expansions: "#008573",
  locations: "#008573",
};
export function metricColor(key: keyof typeof dark, lightTheme: boolean) {
  return (lightTheme ? light : dark)[key];
}
