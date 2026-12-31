-- Keep the Russian ticket-name suggestion vocabulary consistent without changing pricing or age bounds.
DELETE FROM "ticket_label_suggestions" AS old
WHERE old."language" = 'ru'
  AND old."label" = 'Ребёнок'
  AND EXISTS (
    SELECT 1
    FROM "ticket_label_suggestions" AS current
    WHERE current."language" = 'ru'
      AND current."label" = 'Детский'
  );

UPDATE "ticket_label_suggestions"
SET "label" = 'Детский'
WHERE "language" = 'ru'
  AND "label" = 'Ребёнок';

INSERT INTO "ticket_label_suggestions" ("id", "language", "label")
SELECT md5('ticket-label-suggestion:ru:Детский'), 'ru', 'Детский'
WHERE NOT EXISTS (
  SELECT 1 FROM "ticket_label_suggestions"
  WHERE "language" = 'ru' AND "label" = 'Детский'
);
