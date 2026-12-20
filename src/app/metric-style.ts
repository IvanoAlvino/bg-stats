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
export const metricColors = {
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
