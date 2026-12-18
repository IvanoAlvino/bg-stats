-- Cover images can be turned off.
ALTER TABLE "Settings" ADD COLUMN "covers" BOOLEAN NOT NULL DEFAULT true;

-- BGG rank data dump uploaded by the user.
CREATE TABLE "BggRanking" (
    "bggId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "year" INTEGER,
    "rank" INTEGER,
    "average" DOUBLE PRECISION,
    "bayesAverage" DOUBLE PRECISION,
    "usersRated" INTEGER NOT NULL,
    "expansion" BOOLEAN NOT NULL,
    "categories" JSONB NOT NULL,
    CONSTRAINT "BggRanking_pkey" PRIMARY KEY ("bggId")
);
CREATE INDEX "BggRanking_rank_idx" ON "BggRanking"("rank");

CREATE TABLE "BggRankFile" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "observedOn" DATE NOT NULL,
    "uploadedAt" TIMESTAMP(3) NOT NULL,
    "rows" INTEGER NOT NULL,
    "fileName" TEXT NOT NULL,
    CONSTRAINT "BggRankFile_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "BggRankFile_singleton" CHECK ("id" = 1)
);

CREATE TABLE "BggRankHistory" (
    "bggId" INTEGER NOT NULL,
    "observedOn" DATE NOT NULL,
    "rank" INTEGER,
    "average" DOUBLE PRECISION,
    "bayesAverage" DOUBLE PRECISION,
    "usersRated" INTEGER NOT NULL,
    CONSTRAINT "BggRankHistory_pkey" PRIMARY KEY ("bggId","observedOn")
);
