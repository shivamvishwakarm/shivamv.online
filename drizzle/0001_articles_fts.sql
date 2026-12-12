-- Full-text search virtual table for articles (SQLite FTS5)
CREATE VIRTUAL TABLE IF NOT EXISTS articles_fts USING fts5(
  article_id UNINDEXED,
  title,
  publisher,
  description,
  extracted_content
);

CREATE TRIGGER IF NOT EXISTS articles_fts_ai AFTER INSERT ON articles BEGIN
  INSERT INTO articles_fts (article_id, title, publisher, description, extracted_content)
  VALUES (
    new.id,
    COALESCE(new.title, ''),
    COALESCE(new.publisher, ''),
    COALESCE(new.description, ''),
    COALESCE(new.extracted_content, '')
  );
END;

CREATE TRIGGER IF NOT EXISTS articles_fts_ad AFTER DELETE ON articles BEGIN
  DELETE FROM articles_fts WHERE article_id = old.id;
END;

CREATE TRIGGER IF NOT EXISTS articles_fts_au AFTER UPDATE ON articles BEGIN
  DELETE FROM articles_fts WHERE article_id = old.id;
  INSERT INTO articles_fts (article_id, title, publisher, description, extracted_content)
  VALUES (
    new.id,
    COALESCE(new.title, ''),
    COALESCE(new.publisher, ''),
    COALESCE(new.description, ''),
    COALESCE(new.extracted_content, '')
  );
END;
