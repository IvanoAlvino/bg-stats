BEGIN;
CREATE TYPE "Theme" AS ENUM ('dark', 'light');

CREATE TABLE "Settings" (
  "id" INTEGER NOT NULL DEFAULT 1,
  "theme" "Theme" NOT NULL DEFAULT 'dark',
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Settings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "singleton" CHECK ("id" = 1)
);

INSERT INTO "Settings" DEFAULT VALUES;
COMMIT;
