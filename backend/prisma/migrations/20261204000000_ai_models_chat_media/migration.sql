-- AI model settings (admin-selectable NanoGPT models) + companion media library + chat media unlocks.

-- AlterEnum
ALTER TYPE "LedgerType" ADD VALUE 'CHAT_MEDIA_UNLOCK';

-- CreateEnum
CREATE TYPE "MediaSource" AS ENUM ('UPLOAD', 'GENERATED');

-- CreateEnum
CREATE TYPE "MediaStatus" AS ENUM ('GENERATING', 'READY', 'FAILED');

-- CreateEnum
CREATE TYPE "MediaPaidWith" AS ENUM ('ALLOWANCE', 'CREDITS');

-- AlterTable
ALTER TABLE "companions" ADD COLUMN "llmModel" TEXT;

-- AlterTable
ALTER TABLE "billing_settings"
    ADD COLUMN "premiumMonthlyMedia" INTEGER NOT NULL DEFAULT 20,
    ADD COLUMN "defaultImageUnlockPrice" INTEGER NOT NULL DEFAULT 5,
    ADD COLUMN "defaultVideoUnlockPrice" INTEGER NOT NULL DEFAULT 15;

-- CreateTable
CREATE TABLE "ai_settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "chatModel" TEXT,
    "summaryModel" TEXT,
    "imageModel" TEXT NOT NULL DEFAULT 'seedream-v4.5',
    "videoModel" TEXT NOT NULL DEFAULT 'alibaba/wan-3.0/image-to-video-spicy',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "companion_media" (
    "id" UUID NOT NULL,
    "companionId" UUID NOT NULL,
    "type" "MediaType" NOT NULL,
    "source" "MediaSource" NOT NULL,
    "status" "MediaStatus" NOT NULL DEFAULT 'READY',
    "caption" TEXT NOT NULL DEFAULT '',
    "tags" TEXT[],
    "unlockPrice" INTEGER NOT NULL,
    "privatePath" TEXT,
    "previewUrl" TEXT,
    "prompt" TEXT,
    "model" TEXT,
    "providerJobId" TEXT,
    "sourceMediaId" UUID,
    "error" TEXT,
    "isLive" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "companion_media_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "companion_media_unlock_price_check" CHECK ("unlockPrice" >= 0)
);

-- CreateTable
CREATE TABLE "chat_media_unlocks" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "mediaId" UUID NOT NULL,
    "paidWith" "MediaPaidWith" NOT NULL,
    "credits" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chat_media_unlocks_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "messages" ADD COLUMN "mediaId" UUID;

-- CreateIndex
CREATE INDEX "companion_media_companionId_isLive_status_idx" ON "companion_media"("companionId", "isLive", "status");

-- CreateIndex
CREATE INDEX "companion_media_status_idx" ON "companion_media"("status");

-- CreateIndex
CREATE UNIQUE INDEX "chat_media_unlocks_userId_mediaId_key" ON "chat_media_unlocks"("userId", "mediaId");

-- CreateIndex
CREATE INDEX "chat_media_unlocks_userId_paidWith_createdAt_idx" ON "chat_media_unlocks"("userId", "paidWith", "createdAt");

-- CreateIndex (FK columns: cascades and "already sent to this user" lookups)
CREATE INDEX "messages_mediaId_idx" ON "messages"("mediaId");

-- CreateIndex
CREATE INDEX "chat_media_unlocks_mediaId_idx" ON "chat_media_unlocks"("mediaId");

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_mediaId_fkey" FOREIGN KEY ("mediaId") REFERENCES "companion_media"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "companion_media" ADD CONSTRAINT "companion_media_companionId_fkey" FOREIGN KEY ("companionId") REFERENCES "companions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_media_unlocks" ADD CONSTRAINT "chat_media_unlocks_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_media_unlocks" ADD CONSTRAINT "chat_media_unlocks_mediaId_fkey" FOREIGN KEY ("mediaId") REFERENCES "companion_media"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ai_settings" ADD CONSTRAINT "ai_settings_singleton" CHECK ("id" = 1);
INSERT INTO "ai_settings" ("id", "updatedAt") VALUES (1, CURRENT_TIMESTAMP) ON CONFLICT DO NOTHING;

-- Supabase: only the backend (service role / direct connection) touches these tables.
ALTER TABLE "ai_settings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "companion_media" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "chat_media_unlocks" ENABLE ROW LEVEL SECURITY;
