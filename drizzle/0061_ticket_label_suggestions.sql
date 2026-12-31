CREATE TABLE IF NOT EXISTS "ticket_label_suggestions" (
  "id" text PRIMARY KEY NOT NULL,
  "language" text NOT NULL,
  "label" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "ticket_label_suggestions_language_check" CHECK ("language" IN ('ru', 'en', 'de'))
);
CREATE UNIQUE INDEX IF NOT EXISTS "ticket_label_suggestions_language_label_uidx"
  ON "ticket_label_suggestions" ("language", "label");
