CREATE TABLE workspaces (
  id TEXT PRIMARY KEY,
  synthetic INTEGER NOT NULL CHECK (synthetic IN (0,1))
) STRICT;
CREATE TABLE policies (
  workspace TEXT REFERENCES workspaces(id),
  classification TEXT CHECK (classification IN ('synthetic','local','cloud')),
  enabled INTEGER NOT NULL CHECK (enabled IN (0,1)),
  PRIMARY KEY (workspace, classification)
) STRICT;
CREATE TABLE members (
  workspace TEXT REFERENCES workspaces(id),
  actor TEXT,
  role TEXT NOT NULL CHECK (role IN ('owner','editor','viewer','reviewer','publisher')),
  PRIMARY KEY (workspace,actor)
) STRICT;
CREATE TABLE credentials (
  workspace TEXT, actor TEXT, id TEXT, digest TEXT UNIQUE NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('login','session','service','operator')),
  scopes TEXT NOT NULL, expires INTEGER NOT NULL,
  PRIMARY KEY (workspace,id),
  FOREIGN KEY (workspace,actor) REFERENCES members(workspace,actor) ON DELETE CASCADE
) STRICT;
CREATE TABLE audit (
  workspace TEXT NOT NULL, actor TEXT NOT NULL, operation TEXT NOT NULL,
  time INTEGER NOT NULL, outcome INTEGER NOT NULL
) STRICT;
CREATE TABLE captures (
  workspace TEXT, id TEXT, actor TEXT NOT NULL, capture_id TEXT NOT NULL,
  classification TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, url TEXT NOT NULL,
  digest TEXT NOT NULL, received INTEGER NOT NULL,
  PRIMARY KEY (workspace,id), UNIQUE (workspace,actor,capture_id),
  FOREIGN KEY (workspace,classification) REFERENCES policies(workspace,classification)
) STRICT;
CREATE TABLE triage (
  workspace TEXT, capture TEXT, revision INTEGER NOT NULL DEFAULT 1,
  tags TEXT NOT NULL DEFAULT '[]', annotation TEXT NOT NULL DEFAULT '',
  dismissed INTEGER NOT NULL DEFAULT 0 CHECK (dismissed IN (0,1)),
  PRIMARY KEY (workspace,capture),
  FOREIGN KEY (workspace,capture) REFERENCES captures(workspace,id)
) STRICT;
CREATE VIRTUAL TABLE inbox USING fts5(workspace UNINDEXED, capture UNINDEXED, content);
CREATE TABLE objects (
  workspace TEXT REFERENCES workspaces(id), id TEXT, digest TEXT NOT NULL,
  length INTEGER NOT NULL, format TEXT NOT NULL,
  PRIMARY KEY (workspace,id), UNIQUE (workspace,digest)
) STRICT;
CREATE TABLE attachments (
  workspace TEXT, capture TEXT, position INTEGER, object TEXT NOT NULL,
  PRIMARY KEY (workspace,capture,position),
  FOREIGN KEY (workspace,capture) REFERENCES captures(workspace,id),
  FOREIGN KEY (workspace,object) REFERENCES objects(workspace,id)
) STRICT;
CREATE TABLE concepts (
  workspace TEXT, id TEXT, title TEXT NOT NULL, classification TEXT NOT NULL,
  revision INTEGER NOT NULL, PRIMARY KEY (workspace,id),
  FOREIGN KEY (workspace,classification) REFERENCES policies(workspace,classification)
) STRICT;
CREATE TABLE sources (
  workspace TEXT, concept TEXT, capture TEXT,
  PRIMARY KEY (workspace,concept,capture),
  FOREIGN KEY (workspace,concept) REFERENCES concepts(workspace,id),
  FOREIGN KEY (workspace,capture) REFERENCES captures(workspace,id)
) STRICT;
CREATE TABLE promotions (
  workspace TEXT, actor TEXT, request_id TEXT, digest TEXT NOT NULL,
  concept TEXT NOT NULL, revision INTEGER NOT NULL,
  PRIMARY KEY (workspace,actor,request_id),
  FOREIGN KEY (workspace,concept) REFERENCES concepts(workspace,id)
) STRICT;
CREATE VIEW classified_objects AS
  SELECT o.*, CASE WHEN max(c.classification='local') THEN 'local'
                   WHEN max(c.classification='cloud') THEN 'cloud' ELSE 'synthetic' END AS classification
  FROM objects o JOIN attachments a ON a.workspace=o.workspace AND a.object=o.id
  JOIN captures c ON c.workspace=a.workspace AND c.id=a.capture
  GROUP BY o.workspace,o.id;
CREATE VIEW classified_sources AS
  SELECT s.*, c.classification FROM sources s JOIN concepts c
  ON s.workspace=c.workspace AND s.concept=c.id;
