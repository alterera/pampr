-- The app becomes a feed: follows, likes, stories, scheduled posts, replies to posts, unread chats, reports.

CREATE TYPE "PostKind" AS ENUM ('POST', 'STORY');
CREATE TYPE "InterestedIn" AS ENUM ('WOMEN', 'MEN', 'EVERYONE');

-- Posts. A story shows for 24 hours after publishAt. Nothing shows before publishAt or without approval.
ALTER TABLE "posts"
  ADD COLUMN "kind" "PostKind" NOT NULL DEFAULT 'POST',
  ADD COLUMN "description" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "posterUrl" TEXT,
  ADD COLUMN "publishAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "isApproved" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "sourceMediaId" UUID;
UPDATE "posts" SET "publishAt" = "createdAt";
DROP INDEX "posts_companionId_createdAt_idx";
CREATE INDEX "posts_companionId_publishAt_idx" ON "posts"("companionId", "publishAt");
CREATE INDEX "posts_sourceMediaId_idx" ON "posts"("sourceMediaId");
ALTER TABLE "posts" ADD CONSTRAINT "posts_sourceMediaId_fkey" FOREIGN KEY ("sourceMediaId") REFERENCES "companion_media"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "follows" (
    "userId" UUID NOT NULL,
    "companionId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "follows_pkey" PRIMARY KEY ("userId", "companionId")
);
CREATE INDEX "follows_companionId_idx" ON "follows"("companionId");
ALTER TABLE "follows" ADD CONSTRAINT "follows_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "follows" ADD CONSTRAINT "follows_companionId_fkey" FOREIGN KEY ("companionId") REFERENCES "companions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "post_likes" (
    "userId" UUID NOT NULL,
    "postId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "post_likes_pkey" PRIMARY KEY ("userId", "postId")
);
CREATE INDEX "post_likes_postId_idx" ON "post_likes"("postId");
ALTER TABLE "post_likes" ADD CONSTRAINT "post_likes_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "post_likes" ADD CONSTRAINT "post_likes_postId_fkey" FOREIGN KEY ("postId") REFERENCES "posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "reports" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "companionId" UUID NOT NULL,
    "postId" UUID,
    "messageId" UUID,
    "reason" TEXT NOT NULL,
    "details" TEXT NOT NULL DEFAULT '',
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "reports_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "reports_resolvedAt_createdAt_idx" ON "reports"("resolvedAt", "createdAt");
CREATE INDEX "reports_userId_idx" ON "reports"("userId");
CREATE INDEX "reports_companionId_idx" ON "reports"("companionId");
CREATE INDEX "reports_postId_idx" ON "reports"("postId");
CREATE INDEX "reports_messageId_idx" ON "reports"("messageId");
ALTER TABLE "reports" ADD CONSTRAINT "reports_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "reports" ADD CONSTRAINT "reports_companionId_fkey" FOREIGN KEY ("companionId") REFERENCES "companions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "reports" ADD CONSTRAINT "reports_postId_fkey" FOREIGN KEY ("postId") REFERENCES "posts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "reports" ADD CONSTRAINT "reports_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "messages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Chat: replying to a post, and unread messages.
ALTER TABLE "messages" ADD COLUMN "replyToPostId" UUID;
CREATE INDEX "messages_replyToPostId_idx" ON "messages"("replyToPostId");
ALTER TABLE "messages" ADD CONSTRAINT "messages_replyToPostId_fkey" FOREIGN KEY ("replyToPostId") REFERENCES "posts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "chat_sessions" ADD COLUMN "unread" INTEGER NOT NULL DEFAULT 0;

-- What the user wants to see, and companions writing first (at most once a day, and only after the last one was answered).
ALTER TABLE "users"
  ADD COLUMN "interestedIn" "InterestedIn",
  ADD COLUMN "allowPings" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "pingedAt" TIMESTAMP(3),
  ADD COLUMN "pingAnswered" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "billing_settings" ADD COLUMN "companionsWriteFirst" BOOLEAN NOT NULL DEFAULT true;

-- Same as every other table: only the API's own connection reads these.
ALTER TABLE "follows" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "post_likes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "reports" ENABLE ROW LEVEL SECURITY;
