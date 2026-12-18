CREATE TABLE "DashboardState" (
    "id" INTEGER NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "data" JSONB,
    CONSTRAINT "DashboardState_pkey" PRIMARY KEY ("id")
);

INSERT INTO "DashboardState" ("id") VALUES (1), (2);
