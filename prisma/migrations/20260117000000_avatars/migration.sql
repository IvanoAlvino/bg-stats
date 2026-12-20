-- Pictures for players. No foreign key: an import replaces all players.
CREATE TABLE "Avatar" (
    "playerUuid" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "image" BYTEA NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Avatar_pkey" PRIMARY KEY ("playerUuid")
);
