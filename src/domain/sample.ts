import type { Library, Play, Game } from "./preview";

// Deterministic fictional sessions. No sample records are written to PostgreSQL.
const games: Game[] = [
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
].map((name, id) => ({
  name,
  id,
  // The import holds a rating as a whole number: 74 is 7.4.
  rating: id % 6 ? String(60 + (id % 5) * 7) : undefined,
  art: id === 8 ? 3 : id % 8,
  base: true,
  highestWins: true,
  cooperative: name === "The Crew" || name === "Pandemic",
  copies: [
    {
      uuid: "demo-" + id,
      edition: "Standard edition",
      price: id === 5 ? undefined : id === 8 ? "0" : String(18 + id * 2.5),
      currency: id % 5 === 3 ? "USD" : "EUR",
      acquired:
        id === 9
          ? undefined
          : "2023-" + String(1 + (id % 12)).padStart(2, "0") + "-15",
      status:
        id < 14
          ? ["Owned"]
          : id < 18
            ? ["Previously owned"]
            : ["Wishlist", "Want to play"],
    },
  ],
}));
// Illustrative ranges and selected designer credits for the offline picker.
const specs = [
  [1, 4, 30, 45],
  [1, 4, 60, 120],
  [1, 5, 120, 120],
  [1, 5, 40, 70],
  [2, 4, 30, 45],
  [1, 4, 40, 80],
  [2, 4, 60, 90],
  [2, 4, 60, 120],
  [1, 5, 30, 60],
  [3, 7, 30, 30],
  [1, 4, 30, 45],
  [2, 5, 20, 20],
  [2, 4, 30, 30],
  [2, 5, 30, 45],
  [3, 5, 15, 20],
  [1, 6, 45, 90],
  [3, 4, 60, 120],
  [2, 5, 100, 100],
  [1, 6, 30, 60],
  [2, 5, 30, 60],
  [1, 4, 90, 150],
  [1, 4, 30, 45],
  [2, 4, 45, 45],
  [2, 4, 30, 45],
];
for (const game of games) {
  const [minPlayers, maxPlayers, minMinutes, maxMinutes] = specs[game.id];
  const designers = [
    "Randy Flynn",
    "Paul Dennen",
    "Jacob Fryxelius",
    "Elizabeth Hargrave",
    "Michael Kiesling",
    "James A. Wilson",
    "Cole Wehrle",
    "Martin Wallace",
    "Henry Audubon",
    "Antoine Bauza",
    "Kevin Russ",
    "Thomas Sing",
    "Marc André",
    "Klaus-Jürgen Wrede",
    "Kei Kajino",
    "Jamey Stegmaier",
    "Klaus Teuber",
    "Mac Gerdts",
    undefined,
    "Alan R. Moon",
    "Mathias Wigge",
    "Johan Benvenuto",
    "Matt Leacock",
    undefined,
  ][game.id];
  Object.assign(game, {
    minPlayers,
    maxPlayers,
    minMinutes,
    maxMinutes,
    designers,
    designerNames: designers ? [designers] : [],
    playerRange: minPlayers + "–" + maxPlayers,
    timeRange:
      minMinutes === maxMinutes
        ? String(minMinutes)
        : minMinutes + "–" + maxMinutes,
  });
}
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
          // A few game nights include two consecutive titles at one venue.
          date:
            (n % 6 === 1 ? plays[0].date.slice(0, 10) : date.slice(0, 10)) +
            (n % 6 === 1 ? " 20:30:00" : " 18:30:00"),
          place: locations[(n % 6 === 1 ? n - 1 : n) % locations.length],
          game,
          players: group,
          winners: coop ? group : [group[Math.floor(random() * group.length)]],
          minutes: 30 + Math.floor(random() * 10) * 10,
          coop,
        });
      }
    });
  }
  const expansion: Game = {
    id: 24,
    name: "River trails",
    expansion: true,
    art: 3,
    copies: [
      {
        uuid: "demo-24",
        status: ["Owned"],
        acquired: "2024-01-01",
        price: "9.99",
        currency: "EUR",
      },
    ],
  };
  games[0].copies!.push({
    uuid: "demo-second",
    edition: "Travel edition",
    acquired: "2025-05-04",
    price: "12.50",
    currency: "EUR",
    status: ["Owned"],
  });
  for (const [i, p] of plays.entries()) {
    p.copyUuid =
      p.game.copies?.[
        p.game.id === 0 && p.date >= "2025-05-04" && i % 3 === 0 ? 1 : 0
      ].uuid;
    if (p.game.id === 0 && i % 2 === 0) p.expansions = [expansion];
    p.results = p.players.map((player, position) => ({
      player,
      position,
      seat: position + 1,
      starting: position === i % p.players.length,
      // Root has factions, so the sample shows results for each role.
      role:
        p.game.name === "Root"
          ? [
              "Marquise de Cat",
              "Eyrie Dynasties",
              "Woodland Alliance",
              "Vagabond",
            ][(position + i) % 4]
          : undefined,
      npc: false,
      winner: p.winners.includes(player),
      score: p.coop
        ? undefined
        : String(
            p.winners.includes(player)
              ? 80 + (i % 12)
              : 60 + (i % 14) - position,
          ),
    }));
    if (!p.coop)
      p.extras = {
        rows: ["Objectives", "Bonuses"].map((label, index) => ({
          section: "Final scoring",
          label,
          cells: p.results!.map((r) => ({
            position: r.position,
            value: String(index ? 10 : Number(r.score) - 10),
          })),
        })),
      };
  }
  return {
    sample: true,
    plays,
    games: [
      ...games,
      expansion,
      {
        id: 25,
        name: "Forest paths",
        copies: [{ uuid: "demo-25", status: ["Wishlist"] }],
      },
      {
        id: 26,
        name: "Ember coast",
        minPlayers: 2,
        maxPlayers: 4,
        minMinutes: 30,
        maxMinutes: 45,
        timeRange: "30–45",
        playerRange: "2–4",
        rating: "90",
        base: true,
        copies: [
          {
            uuid: "demo-26",
            status: ["Owned"],
            price: "28",
            currency: "USD",
            acquired: "2025-12-26",
          },
        ],
      },
      {
        id: 27,
        name: "Moonlit market",
        base: true,
        copies: [
          { uuid: "demo-27", status: ["Owned"], acquired: "2025-07-14" },
        ],
      },
    ],
    me: players[0],
  };
}
export const demo = sample();
