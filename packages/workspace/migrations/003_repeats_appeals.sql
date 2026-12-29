ALTER TABLE workspace.appointments
  ADD COLUMN repeats text NOT NULL DEFAULT 'no' CHECK (repeats IN ('no', 'day', 'week', 'month')),
  ADD COLUMN zone text NOT NULL DEFAULT 'UTC',
  ADD COLUMN until timestamptz;
GRANT DELETE ON workspace.appointments TO one_app;
ALTER TABLE workspace.channels ADD COLUMN rules text NOT NULL DEFAULT '';
CREATE TABLE workspace.appeals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  seq bigint GENERATED ALWAYS AS IDENTITY, message_id uuid NOT NULL UNIQUE REFERENCES workspace.messages,
  author_id uuid NOT NULL, reason text NOT NULL, decision text CHECK (decision IN ('accept', 'reject')), decided_by uuid
);
ALTER TABLE workspace.appeals ENABLE ROW LEVEL SECURITY;
CREATE POLICY scope ON workspace.appeals USING (core.in_scope(organization_id));
CREATE INDEX ON workspace.appeals(organization_id);
GRANT SELECT, INSERT, UPDATE ON workspace.appeals TO one_app;
