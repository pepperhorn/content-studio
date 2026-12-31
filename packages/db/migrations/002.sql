CREATE TABLE uploads (
  workspace TEXT, actor TEXT, capture_id TEXT,
  digest TEXT NOT NULL, metadata TEXT NOT NULL, reserved INTEGER NOT NULL, touched INTEGER NOT NULL,
  PRIMARY KEY (workspace,actor,capture_id),
  FOREIGN KEY (workspace,actor) REFERENCES members(workspace,actor) ON DELETE CASCADE
) STRICT;
CREATE INDEX uploads_expiry ON uploads(touched);
CREATE TABLE chunks (
  workspace TEXT, actor TEXT, capture_id TEXT, file INTEGER, sequence INTEGER,
  digest TEXT NOT NULL, bytes BLOB NOT NULL,
  PRIMARY KEY (workspace,actor,capture_id,file,sequence),
  FOREIGN KEY (workspace,actor,capture_id) REFERENCES uploads(workspace,actor,capture_id) ON DELETE CASCADE
) STRICT;
ALTER TABLE captures ADD COLUMN trim TEXT;
