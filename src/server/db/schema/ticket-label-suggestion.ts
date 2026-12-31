import { pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

export const ticketLabelSuggestion = pgTable("ticket_label_suggestions", {
  id: text("id").primaryKey(),
  language: text("language", { enum: ["ru", "en", "de"] }).notNull(),
  label: text("label").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [uniqueIndex("ticket_label_suggestions_language_label_uidx").on(table.language, table.label)]);
