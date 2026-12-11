import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import { env } from "@/env";
import * as schema from "./schema";

/**
 * Cache the database connection in development. This avoids creating a new connection on every HMR
 * update.
 */
const globalForDb = globalThis as unknown as {
  conn: postgres.Sql | undefined;
};

const isPreview = process.env.VERCEL_ENV === "preview" || process.env.KIWI_PREVIEW === "true";
const previewDatabaseUrl = process.env.KIWI_PREVIEW_DATABASE_URL;
if (isPreview && (!previewDatabaseUrl || previewDatabaseUrl === env.DATABASE_URL)) {
  throw new Error("Preview requires a separate KIWI_PREVIEW_DATABASE_URL");
}
const expectedPreviewHost = process.env.KIWI_EXPECTED_PREVIEW_DB_HOST;
if (isPreview && expectedPreviewHost &&
  new URL(previewDatabaseUrl!).hostname.replace("-pooler.", ".") !== expectedPreviewHost) {
  throw new Error("Preview database host does not match the isolated database");
}
if (process.env.VERCEL_ENV === "preview" && expectedPreviewHost &&
  (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.startsWith("pk_test_") ||
    !process.env.CLERK_SECRET_KEY?.startsWith("sk_test_"))) {
  throw new Error("Hosted Preview requires Clerk Development keys");
}
const connectionUrl = isPreview ? previewDatabaseUrl! : env.DATABASE_URL;
const localPreview = isPreview && ["localhost", "127.0.0.1"].includes(new URL(connectionUrl).hostname);
const conn = globalForDb.conn ?? postgres(connectionUrl, localPreview ? { max: 1, prepare: false } : {});
if (env.NODE_ENV !== "production") globalForDb.conn = conn;

export const db = drizzle(conn, { schema });
