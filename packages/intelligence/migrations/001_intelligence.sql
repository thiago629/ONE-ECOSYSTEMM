CREATE SCHEMA ai;
GRANT USAGE ON SCHEMA ai TO one_app;
INSERT INTO core.permissions VALUES ('ai.use', 'Hablar con el asistente');
INSERT INTO core.role_permissions SELECT name, 'ai.use' FROM core.roles;

CREATE TABLE ai.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  user_id uuid NOT NULL REFERENCES core.users, seq bigint GENERATED ALWAYS AS IDENTITY,
  mine boolean NOT NULL, body text NOT NULL, sources jsonb NOT NULL DEFAULT '[]', created_at timestamptz NOT NULL
);
-- Lo que el asistente quiere cambiar espera aquí el sí de la persona que lo pidió.
CREATE TABLE ai.actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  user_id uuid NOT NULL REFERENCES core.users, message_id uuid NOT NULL REFERENCES ai.messages ON DELETE CASCADE,
  step int NOT NULL, intent text NOT NULL, label text NOT NULL, slots jsonb NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'done', 'rejected', 'failed'))
);
CREATE TABLE ai.memories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  user_id uuid NOT NULL REFERENCES core.users, seq bigint GENERATED ALWAYS AS IDENTITY,
  body text NOT NULL, created_at timestamptz NOT NULL
);
CREATE INDEX ON ai.actions(message_id);

DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'ai' LOOP
    EXECUTE format('ALTER TABLE ai.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY scope ON ai.%I USING (core.in_scope(organization_id))', t);
    EXECUTE format('CREATE POLICY own ON ai.%I AS RESTRICTIVE USING (user_id = core.user_id())', t);
    EXECUTE format('CREATE INDEX ON ai.%I(organization_id, user_id)', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON ai.%I TO one_app', t);
  END LOOP;
END $$;
