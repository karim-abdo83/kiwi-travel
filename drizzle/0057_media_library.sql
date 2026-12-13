CREATE TABLE IF NOT EXISTS media_assets (
  identity text PRIMARY KEY,
  url text NOT NULL,
  filename text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
-- UploadThing serves the same provider key through its legacy and app-specific hosts.
-- For other URL formats keep the exact URL as the identity.
CREATE OR REPLACE FUNCTION tour_media_identity(url text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
  SELECT coalesce(
    'uploadthing:' || substring(url from '^https://(?:utfs[.]io|[a-z0-9-]+[.]ufs[.]sh)/f/([A-Za-z0-9_.~-]+)(?:[?]type=image)?$'),
    'url:' || url
  )
$$;
--> statement-breakpoint
INSERT INTO media_assets (identity, url, filename)
SELECT DISTINCT ON (tour_media_identity(asset))
  tour_media_identity(asset),
  asset,
  regexp_replace(regexp_replace(split_part(asset, '?', 1), '^.*/', ''),
    '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}_', '', 'i')
FROM trips CROSS JOIN LATERAL unnest(assets_urls) AS files(asset)
WHERE asset <> '' AND asset NOT LIKE '%?type=video'
ORDER BY tour_media_identity(asset), id, asset
ON CONFLICT (identity) DO NOTHING;
