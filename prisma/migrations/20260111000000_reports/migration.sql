CREATE TABLE "ReportState" (
  "id" INTEGER PRIMARY KEY CHECK ("id" = 1),
  "revision" INTEGER NOT NULL DEFAULT 0,
  "templates" JSONB NOT NULL DEFAULT '[]'
);
INSERT INTO "ReportState" ("id") VALUES (1);
