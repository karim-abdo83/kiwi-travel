import { pgTable } from "drizzle-orm/pg-core";

export const mediaAsset = pgTable("media_assets", (c) => ({
  identity: c.text("identity").primaryKey(),
  url: c.text("url").notNull(),
  filename: c.text("filename").notNull(),
  createdAt: c.timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}));
