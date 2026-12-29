CREATE SCHEMA platform;
GRANT USAGE ON SCHEMA platform TO one_app;
INSERT INTO core.permissions VALUES
  ('automation.manage', 'Crear automatizaciones y aprobar lo que proponen'),
  ('security.manage', 'Llevar el registro de incidencias');
INSERT INTO core.role_permissions
  SELECT r.name, p.name FROM core.roles r CROSS JOIN core.permissions p
  WHERE (p.name = 'automation.manage' AND r.rank >= 3) OR (p.name = 'security.manage' AND r.rank >= 4);

-- Automatizaciones
CREATE TABLE platform.rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  seq bigint GENERATED ALWAYS AS IDENTITY, name text NOT NULL, trigger text NOT NULL, contains text NOT NULL,
  every text CHECK (every IN ('hour', 'day', 'week')), next_at timestamptz,
  action text NOT NULL CHECK (action IN ('task', 'note', 'notice')), text text NOT NULL,
  approval boolean NOT NULL, enabled boolean NOT NULL DEFAULT true, created_by uuid NOT NULL,
  CHECK ((trigger = 'schedule') = (every IS NOT NULL))
);
CREATE TABLE platform.runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  seq bigint GENERATED ALWAYS AS IDENTITY, rule_id uuid NOT NULL REFERENCES platform.rules ON DELETE CASCADE,
  key text NOT NULL, text text NOT NULL, result_id uuid, error text NOT NULL DEFAULT '', decided_by uuid,
  status text NOT NULL CHECK (status IN ('waiting', 'pending', 'running', 'done', 'failed', 'rejected')),
  created_at timestamptz NOT NULL, UNIQUE (rule_id, key) -- el mismo aviso nunca actúa dos veces
);
CREATE INDEX ON platform.runs(result_id);
-- Webhooks
CREATE TABLE platform.webhooks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  seq bigint GENERATED ALWAYS AS IDENTITY, url text NOT NULL, events text[] NOT NULL, secret text NOT NULL,
  enabled boolean NOT NULL DEFAULT true, created_by uuid NOT NULL
);
CREATE TABLE platform.deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  seq bigint GENERATED ALWAYS AS IDENTITY, webhook_id uuid NOT NULL REFERENCES platform.webhooks ON DELETE CASCADE,
  event_id uuid NOT NULL, type text NOT NULL, body text NOT NULL, attempts int NOT NULL DEFAULT 0, response int,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done', 'dead')),
  next_at timestamptz NOT NULL, created_at timestamptz NOT NULL, UNIQUE (webhook_id, event_id)
);
CREATE INDEX ON platform.deliveries(next_at) WHERE status = 'pending';
-- Analítica: solo totales. No guarda quién hizo cada cosa.
CREATE TABLE platform.activity (
  organization_id uuid REFERENCES core.organizations, day date, type text, total int NOT NULL,
  PRIMARY KEY (organization_id, day, type)
);
-- Personas
CREATE TABLE platform.comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  seq bigint GENERATED ALWAYS AS IDENTITY, kind text NOT NULL, target uuid NOT NULL,
  author_id uuid NOT NULL, body text NOT NULL, created_at timestamptz NOT NULL
);
CREATE INDEX ON platform.comments(target);
CREATE TABLE platform.directs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  seq bigint GENERATED ALWAYS AS IDENTITY, from_id uuid NOT NULL, to_id uuid NOT NULL,
  body text NOT NULL, created_at timestamptz NOT NULL, read_at timestamptz
);
CREATE TABLE platform.tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  seq bigint GENERATED ALWAYS AS IDENTITY, subject text NOT NULL, created_by uuid NOT NULL, created_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'answered', 'closed'))
);
CREATE TABLE platform.ticket_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  seq bigint GENERATED ALWAYS AS IDENTITY, ticket_id uuid NOT NULL REFERENCES platform.tickets ON DELETE CASCADE,
  staff boolean NOT NULL, body text NOT NULL, created_at timestamptz NOT NULL
);
CREATE TABLE platform.goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  seq bigint GENERATED ALWAYS AS IDENTITY, user_id uuid NOT NULL, title text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('goal', 'habit')), target int NOT NULL CHECK (target > 0),
  progress int NOT NULL DEFAULT 0, days date[] NOT NULL DEFAULT '{}'
);
CREATE TABLE platform.certificates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  course_id uuid NOT NULL, user_id uuid NOT NULL, person text NOT NULL, course text NOT NULL,
  issued_at timestamptz NOT NULL, revoked boolean NOT NULL DEFAULT false, UNIQUE (course_id, user_id)
);
-- Conocimiento
CREATE TABLE platform.topics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  name text NOT NULL, notes text NOT NULL
);
CREATE UNIQUE INDEX ON platform.topics(organization_id, lower(name));
CREATE TABLE platform.links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  from_id uuid NOT NULL REFERENCES platform.topics ON DELETE CASCADE,
  to_id uuid NOT NULL REFERENCES platform.topics ON DELETE CASCADE, label text NOT NULL,
  UNIQUE (from_id, to_id), CHECK (from_id <> to_id)
);
CREATE TABLE platform.sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  seq bigint GENERATED ALWAYS AS IDENTITY, title text NOT NULL, authors text NOT NULL, year int,
  publisher text NOT NULL, url text NOT NULL, notes text NOT NULL
);
-- Recursos creativos e instrucciones
CREATE TABLE platform.assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  seq bigint GENERATED ALWAYS AS IDENTITY, title text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('presentation', 'text', 'image', 'other')),
  origin text NOT NULL CHECK (origin IN ('own', 'ai', 'licensed', 'public')),
  license text NOT NULL, author text NOT NULL, version int NOT NULL DEFAULT 1,
  CHECK (origin <> 'licensed' OR license <> '')
);
CREATE TABLE platform.asset_versions (
  asset_id uuid REFERENCES platform.assets ON DELETE CASCADE, version int, organization_id uuid NOT NULL,
  body text NOT NULL, author_id uuid NOT NULL, created_at timestamptz NOT NULL, PRIMARY KEY (asset_id, version)
);
CREATE TABLE platform.brands (
  organization_id uuid PRIMARY KEY REFERENCES core.organizations, main text NOT NULL, accent text NOT NULL, voice text NOT NULL
);
CREATE TABLE platform.prompts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  name text NOT NULL, version int NOT NULL DEFAULT 1, UNIQUE (organization_id, name)
);
CREATE TABLE platform.prompt_versions (
  prompt_id uuid REFERENCES platform.prompts ON DELETE CASCADE, version int, organization_id uuid NOT NULL,
  body text NOT NULL, author_id uuid NOT NULL, created_at timestamptz NOT NULL, PRIMARY KEY (prompt_id, version)
);
-- Seguridad
CREATE TABLE platform.incidents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  seq bigint GENERATED ALWAYS AS IDENTITY, title text NOT NULL,
  severity text NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')), lesson text NOT NULL DEFAULT '',
  opened_at timestamptz NOT NULL, closed_at timestamptz, CHECK (status = 'open' OR lesson <> '')
);
CREATE TABLE platform.incident_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  seq bigint GENERATED ALWAYS AS IDENTITY, incident_id uuid NOT NULL REFERENCES platform.incidents,
  body text NOT NULL, author_id uuid NOT NULL, created_at timestamptz NOT NULL
);

DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'platform' LOOP
    EXECUTE format('ALTER TABLE platform.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY scope ON platform.%I USING (core.in_scope(organization_id))', t);
    EXECUTE format('CREATE INDEX ON platform.%I(organization_id)', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON platform.%I TO one_app', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['rules', 'webhooks', 'comments', 'goals', 'topics', 'links', 'sources', 'assets', 'prompts'] LOOP
    EXECUTE format('GRANT DELETE ON platform.%I TO one_app', t);
  END LOOP;
END $$;
-- Lo personal solo lo ve su persona, sea cual sea su puesto.
CREATE POLICY own ON platform.goals AS RESTRICTIVE USING (user_id = core.user_id());
CREATE POLICY own ON platform.directs AS RESTRICTIVE USING (core.user_id() IN (from_id, to_id));
CREATE POLICY sender ON platform.directs AS RESTRICTIVE FOR INSERT WITH CHECK (from_id = core.user_id());
CREATE POLICY own ON platform.tickets AS RESTRICTIVE USING (created_by = core.user_id());
CREATE POLICY own ON platform.ticket_messages AS RESTRICTIVE
  USING (EXISTS (SELECT 1 FROM platform.tickets t WHERE t.id = ticket_id));
REVOKE UPDATE ON platform.activity, platform.comments, platform.ticket_messages, platform.asset_versions,
  platform.prompt_versions, platform.incident_notes, platform.directs FROM one_app;
REVOKE INSERT ON platform.activity FROM one_app;
GRANT UPDATE (read_at) ON platform.directs TO one_app;
-- La clave de firma se enseña una vez, al crearla: después la aplicación no puede leerla.
REVOKE SELECT ON platform.webhooks FROM one_app;
GRANT SELECT (id, organization_id, seq, url, events, enabled, created_by) ON platform.webhooks TO one_app;

-- Los avisos nacen en la base de datos: ningún motor tiene que acordarse de enviarlos.
CREATE FUNCTION platform.announce() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE r jsonb := to_jsonb(NEW);
BEGIN
  INSERT INTO core.events(type, organization_id, data, available_at) VALUES (TG_ARGV[0], NEW.organization_id,
    jsonb_build_object('id', NEW.id, 'title', left(coalesce(r->>'title', r->>'name', r->>'problem', ''), 200)), 'epoch');
  RETURN NULL;
END $$;
DO $$
DECLARE e text[];
BEGIN
  FOREACH e SLICE 1 IN ARRAY ARRAY[
    ['workspace.tasks', 'task'], ['workspace.notes', 'note'], ['workspace.appointments', 'appointment'],
    ['business.contacts', 'contact'], ['business.deals', 'deal'], ['cloud.records', 'record'], ['vertebra.repairs', 'repair']
  ] LOOP
    EXECUTE format('CREATE TRIGGER announce AFTER INSERT ON %s FOR EACH ROW EXECUTE FUNCTION platform.announce(%L)', e[1], e[2] || '.created');
  END LOOP;
END $$;
-- La bóveda no se anuncia: ni siquiera el nombre del archivo.
CREATE TRIGGER announce AFTER INSERT ON cloud.nodes FOR EACH ROW WHEN (NOT NEW.folder AND NOT NEW.vault)
  EXECUTE FUNCTION platform.announce('file.created');
CREATE TRIGGER announce_done AFTER UPDATE OF status ON workspace.tasks FOR EACH ROW
  WHEN (NEW.status = 'done' AND OLD.status <> 'done') EXECUTE FUNCTION platform.announce('task.done');
CREATE TRIGGER announce_won AFTER UPDATE OF stage ON business.deals FOR EACH ROW
  WHEN (NEW.stage = 'won' AND OLD.stage <> 'won') EXECUTE FUNCTION platform.announce('deal.won');
