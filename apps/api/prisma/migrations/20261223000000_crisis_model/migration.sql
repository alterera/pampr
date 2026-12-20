-- Everyday chat moves to a model that costs about a tenth as much. Messages from someone in crisis keep the better one.
ALTER TABLE "ai_settings" ADD COLUMN "crisisModel" TEXT DEFAULT 'TEE/glm-5.3-uncensored';

-- The row may not exist yet. A model that an admin picked on purpose stays.
INSERT INTO "ai_settings" ("id", "chatModel", "updatedAt")
VALUES (1, 'z-ai/glm-5.3-flash-uncensored', CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO UPDATE SET "chatModel" = 'z-ai/glm-5.3-flash-uncensored', "updatedAt" = CURRENT_TIMESTAMP
WHERE "ai_settings"."chatModel" IS NULL OR "ai_settings"."chatModel" = 'TEE/glm-5.3-uncensored';
