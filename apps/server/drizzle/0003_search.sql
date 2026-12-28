CREATE VIRTUAL TABLE chapter_search USING fts5(
  chapter_id UNINDEXED, original UNINDEXED, folded, tokenize='trigram'
);
--> statement-breakpoint
CREATE TRIGGER invalidate_search AFTER UPDATE OF content_version ON chapters
BEGIN
  DELETE FROM chapter_search WHERE chapter_id = OLD.id;
END;
--> statement-breakpoint
CREATE TRIGGER remove_search AFTER DELETE ON chapters
BEGIN
  DELETE FROM chapter_search WHERE chapter_id = OLD.id;
END;
