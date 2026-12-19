-- A companion's character, field by field. NULL keeps using "systemPrompt".
ALTER TABLE "companions" ADD COLUMN "persona" JSONB;

-- The basics (name, city, job) that every chat remembers. The full summary stays part of Premium.
ALTER TABLE "chat_sessions"
  ADD COLUMN "basics" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "basicsUpTo" TIMESTAMP(3);
