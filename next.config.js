import { env } from "./src/env.js";
import createNextIntlPlugin from "next-intl/plugin";
import path from "path";
import postgres from "postgres";
import { buildRedirects, tripSlugTransitions } from "./src/lib/seo/slug-redirects.js";

const withNextIntl = createNextIntlPlugin();

/** @type {import("next").NextConfig} */
const config = {
  // Optimize bundle
  experimental: {
    optimizePackageImports: ['lucide-react', '@radix-ui/react-icons'],
  },
  
  // Compress API responses
  compress: true,
  
  // Enable React strict mode for development
  reactStrictMode: process.env.NODE_ENV === 'development',
  
  // Optimize images
  images: {
    dangerouslyAllowSVG: true,
    formats: ["image/avif", "image/webp"],
    deviceSizes: [360, 414, 640, 768, 1024, 1280, 1536],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 60 * 60 * 24 * 30, // 30 days cache
    unoptimized: false,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'placehold.co',
        pathname: '**',
      },
      {
        protocol: 'https',
        hostname: env.UPLOADTHING_HOST,
      },
      {
        protocol: 'https',
        hostname: 'utfs.io',
      },
      {
        protocol: 'https',
        hostname: '*.ufs.sh',
      },
    ],
  },
  
  // 301: Egypt trip slugs with typos and removed locales (see src/lib/seo/slug-redirects.js)
  async redirects() {
    const enableTripRedirects = process.env.KIWI_ENABLE_TRIP_SLUG_REDIRECTS === "true";
    if (!enableTripRedirects) return buildRedirects();

    const isPreview = process.env.VERCEL_ENV === "preview" || process.env.KIWI_PREVIEW === "true";
    const databaseUrl = isPreview ? process.env.KIWI_PREVIEW_DATABASE_URL : env.DATABASE_URL;
    if (!databaseUrl || (isPreview && databaseUrl === env.DATABASE_URL)) {
      throw new Error("Trip redirect activation requires the deployment's own database.");
    }

    const sql = postgres(databaseUrl, { max: 1, connect_timeout: 10 });
    try {
      const slugs = tripSlugTransitions.flatMap(({ oldSlug, newSlug }) => [oldSlug, newSlug]);
      const rows = await sql`select id, slug from trips where slug in ${sql(slugs)}`;
      const invalid = tripSlugTransitions.filter(({ id, oldSlug, newSlug }) => {
        const matches = rows.filter((row) => row.slug === newSlug);
        return matches.length !== 1 || matches[0]?.id !== id || rows.some((row) => row.slug === oldSlug);
      });
      if (invalid.length) {
        throw new Error(`Trip redirect activation blocked by incomplete renames or conflicting slugs for IDs: ${invalid.map(({ id }) => id).join(", ")}.`);
      }
    } finally {
      await sql.end();
    }

    return buildRedirects(true);
  },

  async headers() {
    const headers = [
      {
        // Pricing and admin data must stay fresh, including in tRPC batches.
        source: "/api/trpc/:procedures([^/]*(?:media(?:[.]|%2[eE])|trip(?:[.]|%2[eE])(?:admin|list|view|similar|pickupOptions)|tripBooking(?:[.]|%2[eE])admin)[^/]*)",
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      },
      {
        source: "/api/feed-:locale(en|ru)",
        headers: [{ key: "Cache-Control", value: "no-store" }],
      },
      {
        source: "/api/:path((?!feed-(?:ru|en)$|trpc/[^/]*(?:media(?:[.]|%2[eE])|trip(?:[.]|%2[eE])(?:admin|list|view|similar|pickupOptions)|tripBooking(?:[.]|%2[eE])admin)).*)",
        headers: [
          {
            key: "Cache-Control",
            value: "s-maxage=60, stale-while-revalidate=300",
          },
        ],
      },
    ];

    if (process.env.NODE_ENV === "production") {
      headers.unshift({
        source: "/:all*(png|jpg|jpeg|gif|webp|avif|svg|ico|css|js|woff|woff2)",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      });
    }

    return headers;
  },
  
  // Optimize bundle and reduce JavaScript
  webpack: (config, { dev, isServer }) => {
    if (!dev && !isServer) {
      config.optimization.splitChunks = {
        chunks: 'all',
        cacheGroups: {
          vendor: {
            test: /[\\/]node_modules[\\/]/,
            name: 'vendors',
            chunks: 'all',
            priority: 10,
          },
          // Split large libraries
          clerk: {
            test: /[\\/]node_modules[\\/]@clerk[\\/]/,
            name: 'clerk',
            chunks: 'all',
            priority: 20,
          },
          trpc: {
            test: /[\\/]node_modules[\\/]@trpc[\\/]/,
            name: 'trpc',
            chunks: 'all',
            priority: 20,
          },
        },
      };
      
      // Reduce bundle size
      config.resolve.alias = {
        ...config.resolve.alias,
        '@': path.resolve(process.cwd(), 'src'),
      };
    }
    return config;
  },
};

export default withNextIntl(config);
