CREATE TABLE "SessionOverride" (
    "playUuid" TEXT PRIMARY KEY,
    "action" TEXT NOT NULL CHECK ("action" IN ('join', 'split', 'exclude')),
    "previousUuid" TEXT,
    CHECK (("action" = 'join') = ("previousUuid" IS NOT NULL)),
    CHECK ("playUuid" <> "previousUuid")
);
