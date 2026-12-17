// Invented data only. Keep these identities deterministic across replacements.
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export function fixture() {
  return {
    userInfo: {
      meRefId: 3,
      appVersion: "6.15.1",
      exportDate: "2025-03-02 12:00:00",
    },
    players: [
      { id: 3, uuid: uuid(3), name: "Aster" },
      { id: 4, uuid: uuid(4), name: "Cobalt", metaData: '{"isNpc":1}' },
    ],
    locations: [{ id: 2, name: "Garden", uuid: uuid(2) }],
    games: [
      {
        id: 1,
        name: "Moon garden",
        uuid: uuid(1),
        isBaseGame: 1,
        isExpansion: 1,
        copies: [
          {
            uuid: uuid(11),
            statusOwned: true,
            metaData:
              '{"PricePaid":"7.25","PricePaidCurrency":"EUR","AcquisitionDate":"2024-01-03"}',
          },
          { uuid: uuid(12), statusWishlist: true },
        ],
      },
      { id: 5, name: "Autumn", uuid: uuid(5), isExpansion: 1 },
    ],
    tags: [],
    groups: [],
    challenges: [],
    deletedObjects: [],
    plays: [
      {
        uuid: uuid(6),
        gameRefId: 1,
        locationRefId: 2,
        playDate: "2025-02-01 09:00:00",
        durationMin: 40,
        metaData: JSON.stringify({ playGameCopyUuid: uuid(11) }),
        playerScores: [
          {
            playerRefId: 3,
            score: "0",
            rank: 2,
            winner: false,
            seatOrder: 0,
            metaData: JSON.stringify({ scoreUuid: uuid(7) }),
          },
          { playerRefId: 4, score: "2.5", rank: 1, winner: true },
        ],
        expansionPlays: [{ gameRefId: 5 }],
        scoresheet: JSON.stringify({
          rounds: [
            {
              rows: [
                {
                  label: "Seeds",
                  scores: { [uuid(7)]: "0", [uuid(4)]: "2.5" },
                },
              ],
            },
          ],
        }),
      },
    ],
  };
}
