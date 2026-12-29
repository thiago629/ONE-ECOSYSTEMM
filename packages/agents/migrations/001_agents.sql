CREATE SCHEMA agents;
GRANT USAGE ON SCHEMA agents TO one_app;
INSERT INTO core.permissions VALUES
  ('agents.read', 'Ver la plantilla de agentes'), ('agents.manage', 'Encender, encargar y aprobar trabajo de agentes');
-- Los hallazgos resumen datos de toda la organización: solo administradores y propietario.
INSERT INTO core.role_permissions
  SELECT r.name, p.name FROM core.roles r CROSS JOIN core.permissions p
  WHERE p.name LIKE 'agents.%' AND r.rank >= 4;

CREATE TABLE agents.settings (
  organization_id uuid PRIMARY KEY REFERENCES core.organizations,
  enabled boolean NOT NULL DEFAULT false, web boolean NOT NULL DEFAULT false,
  daily_runs int NOT NULL DEFAULT 400 CHECK (daily_runs BETWEEN 1 AND 2000),
  daily_requests int NOT NULL DEFAULT 60 CHECK (daily_requests BETWEEN 0 AND 500),
  run_by uuid NOT NULL REFERENCES core.users, worked_at timestamptz
);
CREATE TABLE agents.states (
  organization_id uuid REFERENCES core.organizations, agent text,
  active boolean NOT NULL, next_at timestamptz NOT NULL, PRIMARY KEY (organization_id, agent)
);
CREATE TABLE agents.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  seq bigint GENERATED ALWAYS AS IDENTITY, agent text NOT NULL,
  origin text NOT NULL CHECK (origin IN ('schedule', 'event', 'founder', 'agent')),
  title text NOT NULL, tool text NOT NULL DEFAULT '', target text NOT NULL DEFAULT '',
  priority int NOT NULL CHECK (priority BETWEEN 0 AND 4),
  status text NOT NULL CHECK (status IN ('queued', 'running', 'waiting', 'blocked', 'failed', 'cancelled', 'completed', 'verified')),
  dedupe text, parent uuid REFERENCES agents.tasks ON DELETE SET NULL, needs uuid[] NOT NULL DEFAULT '{}',
  depth int NOT NULL DEFAULT 0 CHECK (depth <= 2), attempts int NOT NULL DEFAULT 0,
  available_at timestamptz NOT NULL, lease_until timestamptz,
  summary text NOT NULL DEFAULT '', evidence jsonb NOT NULL DEFAULT '[]',
  run_as uuid, created_at timestamptz NOT NULL, started_at timestamptz, finished_at timestamptz
);
CREATE UNIQUE INDEX one_open ON agents.tasks(organization_id, dedupe) WHERE status IN ('queued', 'running', 'waiting');
CREATE INDEX ON agents.tasks(organization_id, status, available_at);
CREATE INDEX ON agents.tasks(organization_id, agent, seq);
CREATE TABLE agents.events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, organization_id uuid NOT NULL REFERENCES core.organizations,
  agent text NOT NULL, task uuid, type text NOT NULL, body text NOT NULL, at timestamptz NOT NULL
);
CREATE TABLE agents.findings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  agent text NOT NULL, source text NOT NULL, key text NOT NULL,
  severity text NOT NULL CHECK (severity IN ('high', 'medium', 'info')),
  title text NOT NULL, detail text NOT NULL, href text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'solved', 'dismissed')),
  seen int NOT NULL DEFAULT 1, task uuid, first_at timestamptz NOT NULL, last_at timestamptz NOT NULL,
  UNIQUE (organization_id, agent, source, key)
);
CREATE TABLE agents.sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  seq bigint GENERATED ALWAYS AS IDENTITY, url text NOT NULL, title text NOT NULL, summary text NOT NULL,
  level text NOT NULL CHECK (level IN ('A', 'B', 'C')), origin text NOT NULL, agent text NOT NULL,
  suspicious boolean NOT NULL, published_at timestamptz, retrieved_at timestamptz NOT NULL,
  checked_at timestamptz, alive boolean, UNIQUE (organization_id, url)
);
CREATE TABLE agents.feeds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  title text NOT NULL, url text NOT NULL, agent text NOT NULL, UNIQUE (organization_id, url)
);
CREATE TABLE agents.usage (
  organization_id uuid REFERENCES core.organizations, day date,
  kind text CHECK (kind IN ('runs', 'requests', 'paid', 'model')), amount int NOT NULL,
  PRIMARY KEY (organization_id, day, kind)
);

DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'agents' LOOP
    EXECUTE format('ALTER TABLE agents.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY scope ON agents.%I USING (core.in_scope(organization_id))', t);
    EXECUTE format('CREATE INDEX ON agents.%I(organization_id)', t);
    EXECUTE format('GRANT SELECT, INSERT ON agents.%I TO one_app', t);
  END LOOP;
END $$;
-- El historial de los agentes no se puede cambiar ni borrar desde la aplicación.
GRANT UPDATE ON agents.settings, agents.states, agents.tasks, agents.findings TO one_app;
GRANT DELETE ON agents.feeds TO one_app;
