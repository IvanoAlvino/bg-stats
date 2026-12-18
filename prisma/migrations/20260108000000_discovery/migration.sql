CREATE TABLE "BggMatch" (
    "gameUuid" TEXT PRIMARY KEY,
    "bggId" INTEGER CHECK ("bggId" > 0)
);

CREATE TABLE "BggCache" (
    "bggId" INTEGER PRIMARY KEY CHECK ("bggId" > 0),
    "state" TEXT NOT NULL,
    "facts" JSONB,
    "observedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttempt" TIMESTAMP(3)
);

CREATE INDEX "BggCache_state_nextAttempt_idx" ON "BggCache"("state", "nextAttempt");

CREATE TABLE "BggRank" (
    "bggId" INTEGER NOT NULL REFERENCES "BggCache"("bggId") ON DELETE CASCADE ON UPDATE CASCADE,
    "category" TEXT NOT NULL,
    "observedAt" TIMESTAMP(3) NOT NULL,
    "rank" INTEGER NOT NULL CHECK ("rank" > 0),
    PRIMARY KEY ("bggId", "category", "observedAt")
);
