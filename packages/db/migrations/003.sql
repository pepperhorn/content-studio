-- Each job is its own outbox entry. The attempt number fences one lease.
CREATE TABLE snapshot_jobs (
  workspace TEXT REFERENCES workspaces(id), id TEXT, actor TEXT NOT NULL,
  credential TEXT NOT NULL, request_id TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','running','succeeded','failed')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 3),
  available INTEGER NOT NULL, sequence INTEGER, digest TEXT,
  PRIMARY KEY (workspace,id), UNIQUE(workspace,actor,request_id)
) STRICT;
CREATE INDEX snapshot_ready ON snapshot_jobs(state,available);
CREATE UNIQUE INDEX snapshot_running ON snapshot_jobs(workspace) WHERE state='running';
CREATE TABLE snapshots (
  workspace TEXT REFERENCES workspaces(id), sequence INTEGER CHECK(sequence>0), digest TEXT NOT NULL,
  PRIMARY KEY (workspace,sequence), UNIQUE(workspace,digest)
) STRICT;
CREATE TABLE archived (
  workspace TEXT, capture TEXT, PRIMARY KEY(workspace,capture),
  FOREIGN KEY(workspace,capture) REFERENCES captures(workspace,id)
) STRICT;
