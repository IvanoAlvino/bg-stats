BEGIN;
-- CreateTable
CREATE TABLE "LibraryState" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "importedAt" TIMESTAMP(3),
    "meId" INTEGER,
    "summary" JSONB,
    "extras" JSONB,

    CONSTRAINT "LibraryState_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ImportPreview" (
    "tokenHash" TEXT NOT NULL,
    "fileHash" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ImportPreview_pkey" PRIMARY KEY ("tokenHash")
);

-- CreateTable
CREATE TABLE "Game" (
    "id" INTEGER NOT NULL,
    "uuid" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "bggId" INTEGER,
    "baseGame" BOOLEAN,
    "expansion" BOOLEAN,
    "cooperative" BOOLEAN,
    "highestWins" BOOLEAN,
    "noPoints" BOOLEAN,
    "data" JSONB NOT NULL,

    CONSTRAINT "Game_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GameCopy" (
    "uuid" TEXT NOT NULL,
    "gameId" INTEGER NOT NULL,
    "owned" BOOLEAN NOT NULL,
    "wishlist" BOOLEAN NOT NULL,
    "acquiredOn" DATE,
    "price" DECIMAL(20,6),
    "currency" TEXT,
    "data" JSONB NOT NULL,

    CONSTRAINT "GameCopy_pkey" PRIMARY KEY ("uuid")
);

-- CreateTable
CREATE TABLE "Player" (
    "id" INTEGER NOT NULL,
    "uuid" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "anonymous" BOOLEAN NOT NULL,
    "npc" BOOLEAN NOT NULL,
    "data" JSONB NOT NULL,

    CONSTRAINT "Player_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Location" (
    "id" INTEGER NOT NULL,
    "uuid" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "data" JSONB NOT NULL,

    CONSTRAINT "Location_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Play" (
    "uuid" TEXT NOT NULL,
    "gameId" INTEGER NOT NULL,
    "locationId" INTEGER,
    "copyUuid" TEXT,
    "playedAt" TEXT NOT NULL,
    "minutes" INTEGER,
    "ignored" BOOLEAN NOT NULL,
    "teams" BOOLEAN,
    "board" TEXT,
    "comments" TEXT,
    "data" JSONB NOT NULL,

    CONSTRAINT "Play_pkey" PRIMARY KEY ("uuid")
);

-- CreateTable
CREATE TABLE "ExpansionUse" (
    "playUuid" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "gameId" INTEGER NOT NULL,

    CONSTRAINT "ExpansionUse_pkey" PRIMARY KEY ("playUuid","position")
);

-- CreateTable
CREATE TABLE "PlayResult" (
    "playUuid" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "playerId" INTEGER NOT NULL,
    "scoreUuid" TEXT,
    "rawScore" TEXT,
    "score" DECIMAL(28,8),
    "rank" INTEGER,
    "winner" BOOLEAN,
    "role" TEXT,
    "team" TEXT,
    "teamRole" TEXT,
    "seat" INTEGER,
    "starting" BOOLEAN,
    "newPlayer" BOOLEAN,
    "npc" BOOLEAN,

    CONSTRAINT "PlayResult_pkey" PRIMARY KEY ("playUuid","position")
);

-- CreateTable
CREATE TABLE "ScoreSheet" (
    "playUuid" TEXT NOT NULL,
    "template" JSONB NOT NULL,

    CONSTRAINT "ScoreSheet_pkey" PRIMARY KEY ("playUuid")
);

-- CreateTable
CREATE TABLE "ScoreRow" (
    "playUuid" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "section" TEXT NOT NULL,
    "sectionIndex" INTEGER NOT NULL,
    "label" TEXT,
    "data" JSONB NOT NULL,

    CONSTRAINT "ScoreRow_pkey" PRIMARY KEY ("playUuid","position")
);

-- CreateTable
CREATE TABLE "ScoreCell" (
    "playUuid" TEXT NOT NULL,
    "rowIndex" INTEGER NOT NULL,
    "sourceKey" TEXT NOT NULL,
    "resultPosition" INTEGER,
    "rawScore" TEXT,
    "score" DECIMAL(28,8),

    CONSTRAINT "ScoreCell_pkey" PRIMARY KEY ("playUuid","rowIndex","sourceKey")
);

-- CreateIndex
CREATE INDEX "ImportPreview_expiresAt_idx" ON "ImportPreview"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "Game_uuid_key" ON "Game"("uuid");

-- CreateIndex
CREATE INDEX "GameCopy_gameId_idx" ON "GameCopy"("gameId");

-- CreateIndex
CREATE UNIQUE INDEX "Player_uuid_key" ON "Player"("uuid");

-- CreateIndex
CREATE UNIQUE INDEX "Location_uuid_key" ON "Location"("uuid");

-- CreateIndex
CREATE INDEX "Play_playedAt_uuid_idx" ON "Play"("playedAt", "uuid");

-- CreateIndex
CREATE INDEX "Play_gameId_playedAt_idx" ON "Play"("gameId", "playedAt");

-- CreateIndex
CREATE INDEX "Play_locationId_playedAt_idx" ON "Play"("locationId", "playedAt");

-- CreateIndex
CREATE INDEX "ExpansionUse_gameId_idx" ON "ExpansionUse"("gameId");

-- CreateIndex
CREATE INDEX "PlayResult_playerId_playUuid_idx" ON "PlayResult"("playerId", "playUuid");

-- AddForeignKey
ALTER TABLE "GameCopy" ADD CONSTRAINT "GameCopy_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Play" ADD CONSTRAINT "Play_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Play" ADD CONSTRAINT "Play_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Play" ADD CONSTRAINT "Play_copyUuid_fkey" FOREIGN KEY ("copyUuid") REFERENCES "GameCopy"("uuid") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpansionUse" ADD CONSTRAINT "ExpansionUse_playUuid_fkey" FOREIGN KEY ("playUuid") REFERENCES "Play"("uuid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpansionUse" ADD CONSTRAINT "ExpansionUse_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlayResult" ADD CONSTRAINT "PlayResult_playUuid_fkey" FOREIGN KEY ("playUuid") REFERENCES "Play"("uuid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlayResult" ADD CONSTRAINT "PlayResult_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScoreSheet" ADD CONSTRAINT "ScoreSheet_playUuid_fkey" FOREIGN KEY ("playUuid") REFERENCES "Play"("uuid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScoreRow" ADD CONSTRAINT "ScoreRow_playUuid_fkey" FOREIGN KEY ("playUuid") REFERENCES "ScoreSheet"("playUuid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScoreCell" ADD CONSTRAINT "ScoreCell_playUuid_rowIndex_fkey" FOREIGN KEY ("playUuid", "rowIndex") REFERENCES "ScoreRow"("playUuid", "position") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "LibraryState" ADD CONSTRAINT "library_singleton" CHECK ("id" = 1);
INSERT INTO "LibraryState" DEFAULT VALUES;
COMMIT;
