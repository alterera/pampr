-- Explore filters by mood. The old starter categories (Desi, College, Fitness, Artsy, Creators) go, with their links.
DELETE FROM "categories" WHERE "slug" IN ('desi', 'college', 'fitness', 'artsy', 'creators');

INSERT INTO "categories" ("id", "name", "slug", "description", "sortOrder", "updatedAt") VALUES
  (gen_random_uuid(), 'Caring', 'caring', 'For days that took too much out of you', 1, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'Flirty', 'flirty', 'For when you want to feel wanted', 2, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'Bold', 'bold', 'For when you want someone else in charge', 3, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'Romantic', 'romantic', 'For letters, rain and long walks', 4, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'Deep talks', 'deep', 'For questions nobody else asks', 5, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'Night owls', 'night', 'For when you can’t sleep either', 6, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'Adventure', 'adventure', 'For anywhere but here', 7, CURRENT_TIMESTAMP)
ON CONFLICT DO NOTHING;
