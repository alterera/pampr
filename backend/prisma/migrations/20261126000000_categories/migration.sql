-- Data-driven Discover categories (PAMPR_NEXT_CHANGES_PLAN.md §4).

-- CreateTable
CREATE TABLE "categories" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "categories_pkey" PRIMARY KEY ("id"),
    -- URL-safe slugs only (used in ?category= and by the frontend)
    CONSTRAINT "categories_slug_format" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);

-- CreateTable
CREATE TABLE "companion_categories" (
    "companionId" UUID NOT NULL,
    "categoryId" UUID NOT NULL,

    CONSTRAINT "companion_categories_pkey" PRIMARY KEY ("companionId","categoryId")
);

-- CreateIndex
CREATE UNIQUE INDEX "categories_name_key" ON "categories"("name");

-- CreateIndex
CREATE UNIQUE INDEX "categories_slug_key" ON "categories"("slug");

-- CreateIndex
CREATE INDEX "companion_categories_categoryId_idx" ON "companion_categories"("categoryId");

-- AddForeignKey
ALTER TABLE "companion_categories" ADD CONSTRAINT "companion_categories_companionId_fkey" FOREIGN KEY ("companionId") REFERENCES "companions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "companion_categories" ADD CONSTRAINT "companion_categories_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Same posture as every other table: RLS on, no policies. Only the API (table owner)
-- reads these; Supabase's public Data API (anon/publishable key) sees nothing.
ALTER TABLE "categories" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "companion_categories" ENABLE ROW LEVEL SECURITY;

-- Starter categories. Neutral names; the founder refines them later (admin API).
-- "creators" is special: it feeds the "Chat with Pampr Creators" homepage row.
INSERT INTO "categories" ("id", "name", "slug", "description", "sortOrder", "updatedAt") VALUES
  (gen_random_uuid(), 'Desi', 'desi', 'Rooted in Indian culture', 1, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'College', 'college', 'Student life vibes', 2, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'Fitness', 'fitness', 'Gym, yoga and active lifestyle', 3, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'Artsy', 'artsy', 'Music, art and creative souls', 4, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'Creators', 'creators', 'Featured in "Chat with Pampr Creators"', 100, CURRENT_TIMESTAMP)
ON CONFLICT DO NOTHING;
