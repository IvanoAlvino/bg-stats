import type { Library, Play } from "./preview";

// Deterministic fictional sessions. No sample records are written to PostgreSQL.
const games = [
  "Cascadia",
  "Dune: Imperium",
  "Terraforming Mars",
  "Wingspan",
  "Azul",
  "Everdell",
  "Root",
  "Brass: Birmingham",
  "Parks",
  "7 Wonders",
  "Calico",
  "The Crew",
  "Splendor",
  "Carcassonne",
  "Scout",
  "Viticulture",
  "Catan",
  "Concordia",
  "Dorfromantik",
  "Ticket to Ride",
  "Ark Nova",
  "Harmonies",
  "Pandemic",
  "Sea Salt & Paper",
].map((name, id) => ({ name, id, art: id === 8 ? 3 : id % 8 }));
const players = [
  "Alex",
  "Mia",
  "Leo",
  "Sam",
  "Julia",
  "Max",
  "Nora",
  "Ben",
  "Emma",
  "Eli",
  "Theo",
  "Ivy",
  "Zoe",
  "Owen",
  "Grace",
  "Ian",
  "Vic",
  "Will",
].map((name, id) => ({ name, id }));
const locations = ["Home", "Board game café", "Club"].map((name, id) => ({
  name,
  id,
}));
function sample(): Library {
  const plays: Play[] = [];
  let seed = 127;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (const year of [2024, 2025]) {
    const counts =
      year === 2025
        ? [8, 13, 10, 19, 14, 17, 11, 15, 23, 17, 21, 26]
        : [9, 7, 9, 13, 9, 11, 10, 6, 9, 11, 18, 14];
    counts.forEach((count, month) => {
      for (let n = 0; n < count; n++) {
        const game = games[Math.floor(random() ** 2.25 * games.length)];
        const people = [
          players[0],
          players[1 + Math.floor(random() * 17)],
          players[1 + Math.floor(random() * 6)],
          players[2 + Math.floor(random() * 7)],
        ];
        const group = [
          ...new Set(people.slice(0, 2 + Math.floor(random() * 3))),
        ];
        const date = new Date(
          Date.UTC(year, month, Math.floor(((n + 1) * 28) / count)),
        ).toISOString();
        const coop = game.name === "The Crew" || game.name === "Pandemic";
        plays.unshift({
          date: date.slice(0, 10),
          place: locations[n % locations.length],
          game,
          players: group,
          winners: coop ? group : [group[Math.floor(random() * group.length)]],
          minutes: 30 + Math.floor(random() * 10) * 10,
          coop,
        });
      }
    });
  }
  return { sample: true, plays, me: players[0] };
}
export const demo = sample();
