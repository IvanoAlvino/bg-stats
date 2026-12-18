CREATE TABLE "GoalState" (
  "id" INTEGER PRIMARY KEY CHECK ("id" = 1),
  "revision" INTEGER NOT NULL DEFAULT 0,
  "definitions" JSONB NOT NULL DEFAULT '[]'
);
INSERT INTO "GoalState" ("id") VALUES (1);
