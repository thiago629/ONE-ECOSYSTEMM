CREATE SCHEMA workspace;
GRANT USAGE ON SCHEMA workspace TO one_app;
INSERT INTO core.permissions VALUES
  ('workspace.read', 'Ver tareas, notas, agenda, tarjetas y canales'),
  ('workspace.write', 'Crear y cambiar contenido'),
  ('workspace.moderate', 'Resolver denuncias y aprobar propuestas de la IA'),
  ('developer.manage', 'Crear y anular claves de API');
INSERT INTO core.role_permissions
  SELECT r.name, p.name FROM core.roles r CROSS JOIN core.permissions p
  WHERE (p.name = 'workspace.read' AND r.rank >= 1) OR (p.name = 'workspace.write' AND r.rank >= 2)
     OR (p.name = 'workspace.moderate' AND r.rank >= 3) OR (p.name = 'developer.manage' AND r.rank >= 4);

-- 04 Productividad
CREATE TABLE workspace.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  seq bigint GENERATED ALWAYS AS IDENTITY, title text NOT NULL,
  status text NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'doing', 'done')),
  due_on date, created_by uuid NOT NULL
);
CREATE TABLE workspace.notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  seq bigint GENERATED ALWAYS AS IDENTITY, title text NOT NULL, body text NOT NULL, version int NOT NULL DEFAULT 1,
  search tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('spanish', title), 'A') || to_tsvector('spanish', body)) STORED
);
CREATE INDEX ON workspace.notes USING gin(search);
CREATE TABLE workspace.note_versions (
  note_id uuid REFERENCES workspace.notes, version int, organization_id uuid NOT NULL,
  title text NOT NULL, body text NOT NULL, author_id uuid NOT NULL, PRIMARY KEY (note_id, version)
);
CREATE TABLE workspace.appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  title text NOT NULL, starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL, CHECK (ends_at > starts_at)
);
-- 07 Educación
CREATE TABLE workspace.cards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  seq bigint GENERATED ALWAYS AS IDENTITY, question text NOT NULL, answer text NOT NULL
);
CREATE TABLE workspace.reviews (
  card_id uuid REFERENCES workspace.cards, user_id uuid REFERENCES core.users, organization_id uuid NOT NULL,
  interval_days int NOT NULL, due_at timestamptz NOT NULL, total int NOT NULL, correct int NOT NULL,
  PRIMARY KEY (card_id, user_id)
);
-- 09 Comunicación
CREATE TABLE workspace.channels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  name text NOT NULL, UNIQUE (organization_id, name)
);
CREATE TABLE workspace.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  seq bigint GENERATED ALWAYS AS IDENTITY, channel_id uuid NOT NULL REFERENCES workspace.channels,
  author_id uuid NOT NULL, body text NOT NULL, removed boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL
);
CREATE INDEX ON workspace.messages(channel_id, seq);
CREATE TABLE workspace.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  message_id uuid NOT NULL REFERENCES workspace.messages, reporter_id uuid NOT NULL, reason text NOT NULL,
  decision text CHECK (decision IN ('keep', 'remove')), decided_by uuid, UNIQUE (message_id, reporter_id)
);
-- 01 IA: lo que propone un agente no se ejecuta sin una persona
CREATE TABLE workspace.proposals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  seq bigint GENERATED ALWAYS AS IDENTITY, tool text NOT NULL, input jsonb NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')), decided_by uuid
);
-- 10 Desarrolladores
CREATE TABLE workspace.api_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  name text NOT NULL, hint text NOT NULL, hash text NOT NULL UNIQUE, created_by uuid NOT NULL, revoked boolean NOT NULL DEFAULT false
);

DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'workspace' LOOP
    EXECUTE format('ALTER TABLE workspace.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY scope ON workspace.%I USING (core.in_scope(organization_id))', t);
    EXECUTE format('CREATE INDEX ON workspace.%I(organization_id)', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON workspace.%I TO one_app', t);
  END LOOP;
END $$;
CREATE POLICY own ON workspace.reviews AS RESTRICTIVE USING (user_id = core.user_id());
REVOKE UPDATE ON workspace.note_versions FROM one_app;
