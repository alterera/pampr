-- From a social feed to companion chat. Each companion gets a story with the user, post photos move to the photo
-- library, and posts, likes and follows are removed. No file is moved or deleted: only the links change tables.
ALTER TABLE "companions"
  ADD COLUMN "situation" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "story" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "relationship" TEXT NOT NULL DEFAULT '';

-- Set: everyone sees this item on the profile, and it is open in chat.
ALTER TABLE "companion_media" ADD COLUMN "publicUrl" TEXT;

-- Free posts made from a library item: the item is already there, so it only goes on the profile.
UPDATE "companion_media" m
SET "publicUrl" = p."publicMediaUrl"
FROM (
  SELECT DISTINCT ON ("sourceMediaId") "sourceMediaId", "publicMediaUrl"
  FROM "posts"
  WHERE "sourceMediaId" IS NOT NULL AND "visibility" = 'FREE' AND "isApproved" AND "publishAt" <= now() AND "publicMediaUrl" IS NOT NULL
  ORDER BY "sourceMediaId", "publishAt" DESC
) p
WHERE m."id" = p."sourceMediaId" AND NOT EXISTS (SELECT 1 FROM unnest(m."tags") t WHERE lower(t) = 'explicit');

-- Every other post becomes a library item with the same id. Free ones stay visible to everyone, Premium ones stay private.
INSERT INTO "companion_media" ("id", "companionId", "type", "source", "status", "caption", "tags", "privatePath", "previewUrl", "publicUrl", "isLive", "createdAt", "updatedAt")
SELECT
  p."id",
  p."companionId",
  p."mediaType",
  'UPLOAD',
  'READY',
  left(COALESCE(NULLIF(trim(p."description"), ''), trim(p."caption")), 300),
  '{}',
  p."privateMediaPath",
  CASE WHEN p."visibility" = 'FREE' THEN p."posterUrl" ELSE COALESCE(p."posterUrl", p."publicMediaUrl") END,
  CASE WHEN p."visibility" = 'FREE' THEN p."publicMediaUrl" END,
  p."isApproved" AND COALESCE(NULLIF(trim(p."description"), ''), trim(p."caption")) <> '',
  LEAST(p."publishAt", now()),
  now()
FROM "posts" p
WHERE p."sourceMediaId" IS NULL;

-- Reports keep pointing at the photo.
ALTER TABLE "reports" ADD COLUMN "mediaId" UUID;
UPDATE "reports" r SET "mediaId" = COALESCE(p."sourceMediaId", p."id") FROM "posts" p WHERE p."id" = r."postId";

-- Stops here, and undoes everything above, if one post's file is not in the library.
DO $$
DECLARE lost INTEGER;
BEGIN
  SELECT count(*) INTO lost
  FROM "posts" p
  LEFT JOIN "companion_media" m ON m."id" = COALESCE(p."sourceMediaId", p."id")
  WHERE m."id" IS NULL
     OR (p."sourceMediaId" IS NULL AND p."visibility" = 'FREE' AND m."publicUrl" IS DISTINCT FROM p."publicMediaUrl")
     OR (p."sourceMediaId" IS NULL AND p."visibility" = 'PREMIUM' AND m."privatePath" IS DISTINCT FROM p."privateMediaPath");
  IF lost > 0 THEN
    RAISE EXCEPTION '% posts are not in the photo library, so nothing was removed', lost;
  END IF;
END $$;

ALTER TABLE "reports" DROP COLUMN "postId";
ALTER TABLE "messages" DROP COLUMN "replyToPostId";
DROP TABLE "post_likes";
DROP TABLE "follows";
DROP TABLE "posts";
DROP TYPE "PostVisibility";
DROP TYPE "PostKind";

ALTER TABLE "reports" ADD CONSTRAINT "reports_mediaId_fkey" FOREIGN KEY ("mediaId") REFERENCES "companion_media"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "reports_mediaId_idx" ON "reports"("mediaId");
