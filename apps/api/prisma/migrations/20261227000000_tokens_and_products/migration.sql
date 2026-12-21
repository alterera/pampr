-- Tokens, private content, series, Discover clips, live rooms and Home banners. This only adds.

-- ---------- Tokens ----------

CREATE TYPE "TokenReason" AS ENUM ('PREMIUM', 'RECHARGE', 'PACK', 'ADMIN');
ALTER TABLE "users" ADD COLUMN "tokens" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "users" ADD CONSTRAINT "users_tokens_check" CHECK ("tokens" >= 0);
ALTER TABLE "payment_orders" ADD COLUMN "tokens" INTEGER;

CREATE TABLE "token_entries" (
  "id" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "amount" INTEGER NOT NULL,
  "balance" INTEGER NOT NULL,
  "reason" "TokenReason" NOT NULL,
  "note" TEXT NOT NULL DEFAULT '',
  "key" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "token_entries_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "token_entries_key_key" ON "token_entries"("key");
CREATE INDEX "token_entries_userId_createdAt_idx" ON "token_entries"("userId", "createdAt");
CREATE TABLE "token_packs" (
  "id" UUID NOT NULL,
  "tokens" INTEGER NOT NULL,
  "priceInr" INTEGER NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "token_packs_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "token_entries" ADD CONSTRAINT "token_entries_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "token_packs" ADD CONSTRAINT "token_packs_check" CHECK ("tokens" > 0 AND "priceInr" > 0);
INSERT INTO "token_packs" ("id", "tokens", "priceInr", "sortOrder") VALUES
  (gen_random_uuid(), 100, 99, 1),
  (gen_random_uuid(), 250, 229, 2),
  (gen_random_uuid(), 600, 499, 3);

ALTER TABLE "subscription_plans" ADD COLUMN "tokens" INTEGER NOT NULL DEFAULT 0;
UPDATE "subscription_plans" SET "tokens" = CASE "code" WHEN 'd7' THEN 69 WHEN 'm1' THEN 350 WHEN 'm3' THEN 1000 ELSE 0 END;
ALTER TABLE "subscription_plans" ALTER COLUMN "tokens" DROP DEFAULT;

-- Running Premium gets the tokens of its plan once. Checkouts that aren't paid yet get them if they still are.
ALTER TABLE "subscriptions" ADD COLUMN "tokens" INTEGER NOT NULL DEFAULT 0;
UPDATE "subscriptions" s SET "tokens" = p."tokens"
FROM "subscription_plans" p
WHERE p."id" = s."planId" AND (s."currentPeriodStart" IS NULL OR (s."status" IN ('ACTIVE', 'CANCELLED') AND s."currentPeriodEnd" > now()));
INSERT INTO "token_entries" ("id", "userId", "amount", "balance", "reason", "note", "key")
SELECT gen_random_uuid(), s."userId", s."tokens", SUM(s."tokens") OVER (PARTITION BY s."userId" ORDER BY s."createdAt", s."id"), 'PREMIUM', 'With your Premium', 'sub:' || s."id"
FROM "subscriptions" s WHERE s."tokens" > 0 AND s."currentPeriodStart" IS NOT NULL;
UPDATE "users" u SET "tokens" = t."total"
FROM (SELECT "userId", SUM("amount") AS "total" FROM "token_entries" GROUP BY 1) t WHERE t."userId" = u."id";

-- ---------- Home, private content, series, clips and live rooms ----------

ALTER TABLE "companions" ADD COLUMN "featuredRank" INTEGER;
ALTER TABLE "users" ADD COLUMN "nickname" TEXT;
ALTER TABLE "users" ADD COLUMN "liveMutedUntil" TIMESTAMP(3);
ALTER TABLE "users" ADD COLUMN "notifiedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE TABLE "media_files" (
  "id" UUID NOT NULL,
  "type" "MediaType" NOT NULL,
  "path" TEXT NOT NULL,
  "posterPath" TEXT,
  "blurUrl" TEXT,
  "seconds" INTEGER,
  "readyAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "media_files_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "banners" (
  "id" UUID NOT NULL,
  "fileId" UUID NOT NULL,
  "title" TEXT NOT NULL,
  "text" TEXT NOT NULL DEFAULT '',
  "button" TEXT NOT NULL,
  "href" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "isLive" BOOLEAN NOT NULL DEFAULT false,
  "startsAt" TIMESTAMP(3),
  "endsAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "banners_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "banners_fileId_key" ON "banners"("fileId");
CREATE TABLE "packs" (
  "id" UUID NOT NULL,
  "companionId" UUID NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL DEFAULT '',
  "priceTokens" INTEGER NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "isLive" BOOLEAN NOT NULL DEFAULT false,
  "publishedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "packs_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "packs_companionId_idx" ON "packs"("companionId");
CREATE TABLE "pack_items" (
  "id" UUID NOT NULL,
  "packId" UUID NOT NULL,
  "fileId" UUID NOT NULL,
  "caption" TEXT NOT NULL DEFAULT '',
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pack_items_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "pack_items_fileId_key" ON "pack_items"("fileId");
CREATE INDEX "pack_items_packId_idx" ON "pack_items"("packId");
CREATE TABLE "pack_unlocks" (
  "userId" UUID NOT NULL,
  "packId" UUID NOT NULL,
  "tokens" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pack_unlocks_pkey" PRIMARY KEY ("userId","packId")
);
CREATE INDEX "pack_unlocks_packId_idx" ON "pack_unlocks"("packId");
CREATE TABLE "series" (
  "id" UUID NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL DEFAULT '',
  "coverId" UUID NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "isLive" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "series_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "series_coverId_key" ON "series"("coverId");
CREATE TABLE "series_cast" (
  "seriesId" UUID NOT NULL,
  "companionId" UUID NOT NULL,
  CONSTRAINT "series_cast_pkey" PRIMARY KEY ("seriesId","companionId")
);
CREATE INDEX "series_cast_companionId_idx" ON "series_cast"("companionId");
CREATE TABLE "episodes" (
  "id" UUID NOT NULL,
  "seriesId" UUID NOT NULL,
  "fileId" UUID NOT NULL,
  "title" TEXT NOT NULL DEFAULT '',
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "isLive" BOOLEAN NOT NULL DEFAULT false,
  "publishedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "episodes_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "episodes_fileId_key" ON "episodes"("fileId");
CREATE INDEX "episodes_seriesId_sortOrder_idx" ON "episodes"("seriesId", "sortOrder");
CREATE TABLE "episode_views" (
  "userId" UUID NOT NULL,
  "episodeId" UUID NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "episode_views_pkey" PRIMARY KEY ("userId","episodeId")
);
CREATE INDEX "episode_views_episodeId_createdAt_idx" ON "episode_views"("episodeId", "createdAt");
CREATE TABLE "clips" (
  "id" UUID NOT NULL,
  "companionId" UUID NOT NULL,
  "fileId" UUID NOT NULL,
  "caption" TEXT NOT NULL DEFAULT '',
  "seriesId" UUID,
  "packId" UUID,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "isLive" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "clips_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "clips_fileId_key" ON "clips"("fileId");
CREATE INDEX "clips_companionId_idx" ON "clips"("companionId");
CREATE INDEX "clips_seriesId_idx" ON "clips"("seriesId");
CREATE INDEX "clips_packId_idx" ON "clips"("packId");
CREATE TABLE "live_rooms" (
  "id" UUID NOT NULL,
  "companionId" UUID NOT NULL,
  "fileId" UUID NOT NULL,
  "title" TEXT NOT NULL,
  "isOn" BOOLEAN NOT NULL DEFAULT false,
  "fromMinute" INTEGER,
  "toMinute" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "live_rooms_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "live_rooms_companionId_key" ON "live_rooms"("companionId");
CREATE UNIQUE INDEX "live_rooms_fileId_key" ON "live_rooms"("fileId");
CREATE TABLE "live_messages" (
  "id" UUID NOT NULL,
  "roomId" UUID NOT NULL,
  "userId" UUID,
  "name" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "deletedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "live_messages_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "live_messages_roomId_createdAt_idx" ON "live_messages"("roomId", "createdAt");
CREATE INDEX "live_messages_userId_idx" ON "live_messages"("userId");
ALTER TABLE "banners" ADD CONSTRAINT "banners_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "media_files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "packs" ADD CONSTRAINT "packs_companionId_fkey" FOREIGN KEY ("companionId") REFERENCES "companions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pack_items" ADD CONSTRAINT "pack_items_packId_fkey" FOREIGN KEY ("packId") REFERENCES "packs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pack_items" ADD CONSTRAINT "pack_items_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "media_files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pack_unlocks" ADD CONSTRAINT "pack_unlocks_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pack_unlocks" ADD CONSTRAINT "pack_unlocks_packId_fkey" FOREIGN KEY ("packId") REFERENCES "packs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "series" ADD CONSTRAINT "series_coverId_fkey" FOREIGN KEY ("coverId") REFERENCES "media_files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "series_cast" ADD CONSTRAINT "series_cast_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "series"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "series_cast" ADD CONSTRAINT "series_cast_companionId_fkey" FOREIGN KEY ("companionId") REFERENCES "companions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "episodes" ADD CONSTRAINT "episodes_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "series"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "episodes" ADD CONSTRAINT "episodes_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "media_files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "episode_views" ADD CONSTRAINT "episode_views_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "episode_views" ADD CONSTRAINT "episode_views_episodeId_fkey" FOREIGN KEY ("episodeId") REFERENCES "episodes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "clips" ADD CONSTRAINT "clips_companionId_fkey" FOREIGN KEY ("companionId") REFERENCES "companions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "clips" ADD CONSTRAINT "clips_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "media_files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "clips" ADD CONSTRAINT "clips_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "series"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "clips" ADD CONSTRAINT "clips_packId_fkey" FOREIGN KEY ("packId") REFERENCES "packs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "live_rooms" ADD CONSTRAINT "live_rooms_companionId_fkey" FOREIGN KEY ("companionId") REFERENCES "companions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "live_rooms" ADD CONSTRAINT "live_rooms_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "media_files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "live_messages" ADD CONSTRAINT "live_messages_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "live_rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "live_messages" ADD CONSTRAINT "live_messages_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "packs" ADD CONSTRAINT "packs_price_check" CHECK ("priceTokens" > 0);
ALTER TABLE "clips" ADD CONSTRAINT "clips_target_check" CHECK ("seriesId" IS NULL OR "packId" IS NULL);
ALTER TABLE "live_rooms" ADD CONSTRAINT "live_rooms_hours_check" CHECK (("fromMinute" IS NULL) = ("toMinute" IS NULL) AND "fromMinute" BETWEEN 0 AND 1439 AND "toMinute" BETWEEN 0 AND 1439);

ALTER TABLE "reports" ADD COLUMN "fileId" UUID, ADD COLUMN "liveMessageId" UUID;
CREATE INDEX "reports_fileId_idx" ON "reports"("fileId");
CREATE INDEX "reports_liveMessageId_idx" ON "reports"("liveMessageId");
ALTER TABLE "reports" ADD CONSTRAINT "reports_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "media_files"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "reports" ADD CONSTRAINT "reports_liveMessageId_fkey" FOREIGN KEY ("liveMessageId") REFERENCES "live_messages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ---------- What live rooms may cost ----------

ALTER TABLE "billing_settings" ADD COLUMN "liveDailyBudgetInr" DOUBLE PRECISION NOT NULL DEFAULT 50;
ALTER TYPE "AiCostKind" ADD VALUE 'LIVE';
ALTER TYPE "AiCostPayer" ADD VALUE 'LIVE';
