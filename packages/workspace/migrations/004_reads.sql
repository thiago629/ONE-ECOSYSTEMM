-- Hasta qué mensaje ha leído cada persona en cada canal.
CREATE TABLE workspace.channel_reads (
  organization_id uuid NOT NULL REFERENCES core.organizations,
  channel_id uuid NOT NULL REFERENCES workspace.channels, user_id uuid NOT NULL,
  seq bigint NOT NULL, PRIMARY KEY (channel_id, user_id)
);
ALTER TABLE workspace.channel_reads ENABLE ROW LEVEL SECURITY;
CREATE POLICY scope ON workspace.channel_reads USING (core.in_scope(organization_id));
CREATE INDEX ON workspace.channel_reads(organization_id);
GRANT SELECT, INSERT, UPDATE ON workspace.channel_reads TO one_app;
