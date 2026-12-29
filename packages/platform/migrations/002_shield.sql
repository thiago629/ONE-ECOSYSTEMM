-- ONE SHIELD: qué hay que proteger y qué fallos se conocen. Nunca valores de secretos.
CREATE TABLE platform.shield_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  seq bigint GENERATED ALWAYS AS IDENTITY, name text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('web', 'app', 'api', 'server', 'database', 'storage', 'repository', 'account', 'integration', 'agent', 'device')),
  exposure text NOT NULL CHECK (exposure IN ('public', 'private')),
  data text NOT NULL CHECK (data IN ('public', 'internal', 'confidential', 'sensitive', 'critical')),
  owner_id uuid NOT NULL, evidence text NOT NULL DEFAULT '', reviewed_at timestamptz, reviewed_by uuid,
  CHECK (reviewed_at IS NULL OR evidence <> '')
);
CREATE TABLE platform.shield_findings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  seq bigint GENERATED ALWAYS AS IDENTITY, asset_id uuid NOT NULL REFERENCES platform.shield_assets,
  title text NOT NULL, severity text NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  source text NOT NULL, status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'fixed', 'accepted')),
  evidence text NOT NULL DEFAULT '', found_at timestamptz NOT NULL, resolved_at timestamptz, resolved_by uuid,
  CHECK (status = 'open' OR (evidence <> '' AND resolved_at IS NOT NULL))
);
ALTER TABLE platform.shield_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.shield_findings ENABLE ROW LEVEL SECURITY;
CREATE POLICY scope ON platform.shield_assets USING (core.in_scope(organization_id));
CREATE POLICY scope ON platform.shield_findings USING (core.in_scope(organization_id));
CREATE INDEX ON platform.shield_assets(organization_id);
CREATE INDEX ON platform.shield_findings(organization_id);
CREATE INDEX ON platform.shield_findings(asset_id);
GRANT SELECT, INSERT, UPDATE ON platform.shield_assets, platform.shield_findings TO one_app;
