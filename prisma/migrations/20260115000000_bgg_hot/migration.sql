-- The BGG hot list from the last catalog refresh. Public data only.
CREATE TABLE "BggHot" (
    "bggId" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "year" INTEGER,
    "observedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BggHot_pkey" PRIMARY KEY ("bggId")
);
