CREATE TABLE kits (
  workspace TEXT, version TEXT, classification TEXT NOT NULL,
  actor TEXT NOT NULL, imported INTEGER NOT NULL, recipe TEXT NOT NULL,
  PRIMARY KEY (workspace,version),
  FOREIGN KEY (workspace,classification) REFERENCES policies(workspace,classification)
) STRICT;
CREATE TABLE kit_assets (
  workspace TEXT, version TEXT, id TEXT, object TEXT NOT NULL,
  classification TEXT NOT NULL, kind TEXT NOT NULL, rights TEXT NOT NULL,
  PRIMARY KEY (workspace,version,id),
  FOREIGN KEY (workspace,version) REFERENCES kits(workspace,version),
  FOREIGN KEY (workspace,classification) REFERENCES policies(workspace,classification),
  FOREIGN KEY (workspace,object) REFERENCES objects(workspace,id)
) STRICT;
CREATE INDEX kit_objects ON kit_assets(workspace,object);

-- The parent kit can further restrict an asset, never relax it.
CREATE VIEW object_links AS
  SELECT a.workspace,a.object,c.classification
    FROM attachments a JOIN captures c ON c.workspace=a.workspace AND c.id=a.capture
  UNION ALL
  SELECT a.workspace,a.object,CASE WHEN k.classification='local' THEN 'local' ELSE a.classification END
    FROM kit_assets a JOIN kits k USING(workspace,version);

DROP VIEW classified_objects;
CREATE VIEW classified_objects AS
  SELECT o.*, CASE WHEN max(l.classification='local') THEN 'local'
                   WHEN max(l.classification='cloud') THEN 'cloud' ELSE 'synthetic' END AS classification
  FROM objects o JOIN object_links l ON l.workspace=o.workspace AND l.object=o.id
  GROUP BY o.workspace,o.id;
