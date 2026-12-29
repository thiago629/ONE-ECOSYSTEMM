CREATE ROLE one_app NOLOGIN;
CREATE SCHEMA core;
GRANT USAGE ON SCHEMA core TO one_app;

CREATE FUNCTION core.user_id() RETURNS uuid LANGUAGE sql STABLE AS
  $$ SELECT nullif(current_setting('app.user_id', true), '')::uuid $$;
CREATE FUNCTION core.org_id() RETURNS uuid LANGUAGE sql STABLE AS
  $$ SELECT nullif(current_setting('app.organization_id', true), '')::uuid $$;

-- Cuentas. one_app no recibe ningún permiso sobre estas tablas.
CREATE TABLE core.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  password_hash text,
  name text NOT NULL,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'active', 'suspended', 'deletion_requested', 'deleted')),
  is_admin boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL,
  delete_after timestamptz
);
CREATE TABLE core.sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES core.users ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  user_agent text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE INDEX ON core.sessions(user_id);
CREATE TABLE core.tokens (
  hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES core.users ON DELETE CASCADE,
  purpose text NOT NULL CHECK (purpose IN ('verify', 'recover')),
  expires_at timestamptz NOT NULL
);
CREATE TABLE core.rate_limits (
  key text PRIMARY KEY,
  hits int NOT NULL,
  resets_at timestamptz NOT NULL
);

-- Permisos configurables
CREATE TABLE core.roles (name text PRIMARY KEY, rank int NOT NULL);
CREATE TABLE core.permissions (name text PRIMARY KEY, description text NOT NULL);
CREATE TABLE core.role_permissions (
  role text REFERENCES core.roles,
  permission text REFERENCES core.permissions,
  PRIMARY KEY (role, permission)
);
GRANT SELECT ON core.roles, core.permissions, core.role_permissions TO one_app;
INSERT INTO core.roles VALUES ('guest', 1), ('member', 2), ('manager', 3), ('admin', 4), ('owner', 5);
INSERT INTO core.permissions VALUES
  ('org.read', 'Ver la organización'),
  ('org.update', 'Cambiar sus datos'),
  ('org.transfer', 'Ceder la propiedad'),
  ('members.read', 'Ver a los miembros'),
  ('members.manage', 'Invitar, quitar y cambiar roles inferiores al propio'),
  ('billing.read', 'Ver plan y consumo'),
  ('audit.read', 'Ver la auditoría'),
  ('files.read', 'Ver archivos'),
  ('files.write', 'Subir archivos');
INSERT INTO core.role_permissions
  SELECT r.name, p.name FROM core.roles r CROSS JOIN core.permissions p
  WHERE r.name = 'owner'
     OR (r.name = 'admin' AND p.name <> 'org.transfer')
     OR (r.name = 'manager' AND p.name IN ('org.read', 'members.read', 'billing.read', 'files.read', 'files.write'))
     OR (r.name = 'member' AND p.name IN ('org.read', 'members.read', 'files.read', 'files.write'))
     OR (r.name = 'guest' AND p.name = 'org.read');

-- Organizaciones
CREATE TABLE core.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'deleted')),
  created_at timestamptz NOT NULL
);
CREATE TABLE core.members (
  organization_id uuid REFERENCES core.organizations,
  user_id uuid REFERENCES core.users,
  role text NOT NULL REFERENCES core.roles,
  joined_at timestamptz NOT NULL,
  PRIMARY KEY (organization_id, user_id)
);
CREATE INDEX ON core.members(user_id);
CREATE UNIQUE INDEX one_owner ON core.members(organization_id) WHERE role = 'owner';
CREATE TABLE core.invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES core.organizations,
  email text NOT NULL,
  role text NOT NULL REFERENCES core.roles CHECK (role <> 'owner'),
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  UNIQUE (organization_id, email)
);

CREATE FUNCTION core.check_owner() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core.organizations WHERE id = OLD.organization_id AND status = 'active')
     AND NOT EXISTS (SELECT 1 FROM core.members WHERE organization_id = OLD.organization_id AND role = 'owner')
  THEN RAISE EXCEPTION 'una organización no puede quedarse sin propietario';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER keep_owner AFTER UPDATE OR DELETE ON core.members
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION core.check_owner();

-- Se salta la seguridad por filas a propósito: evita que la política se llame a sí misma.
CREATE FUNCTION core.in_scope(org uuid) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT org = core.org_id() AND EXISTS (
    SELECT 1 FROM core.members m JOIN core.organizations o ON o.id = m.organization_id
    WHERE m.organization_id = org AND m.user_id = core.user_id() AND o.status = 'active')
$$;
-- Nombre visible de un compañero, sin abrir la tabla de cuentas.
CREATE FUNCTION core.member_names() RETURNS TABLE (user_id uuid, name text, email text)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT u.id, u.name, u.email FROM core.members m JOIN core.users u ON u.id = m.user_id
  WHERE m.organization_id = core.org_id() AND core.in_scope(m.organization_id)
$$;

-- Productos, planes y consumo
CREATE TABLE core.products (id text PRIMARY KEY, name text NOT NULL, status text NOT NULL DEFAULT 'development');
CREATE TABLE core.plans (id text PRIMARY KEY, product_id text NOT NULL REFERENCES core.products, name text NOT NULL);
CREATE TABLE core.plan_features (
  plan_id text REFERENCES core.plans, feature text, quota bigint, -- sin cuota = sin límite
  PRIMARY KEY (plan_id, feature)
);
CREATE TABLE core.subscriptions (
  organization_id uuid REFERENCES core.organizations,
  product_id text REFERENCES core.products,
  plan_id text NOT NULL REFERENCES core.plans,
  ends_at timestamptz NOT NULL,
  canceled_at timestamptz,
  PRIMARY KEY (organization_id, product_id)
);
CREATE TABLE core.usage_records (
  organization_id uuid REFERENCES core.organizations,
  idempotency_key text,
  feature text NOT NULL,
  quantity bigint NOT NULL CHECK (quantity > 0),
  occurred_at timestamptz NOT NULL,
  PRIMARY KEY (organization_id, feature, idempotency_key)
);
GRANT SELECT ON core.products, core.plans, core.plan_features TO one_app;

-- Eventos, avisos, auditoría y archivos
CREATE TABLE core.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seq bigint GENERATED ALWAYS AS IDENTITY,
  type text NOT NULL,
  organization_id uuid,
  data jsonb NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done', 'dead')),
  attempts int NOT NULL DEFAULT 0,
  available_at timestamptz NOT NULL
);
CREATE INDEX ON core.events(available_at) WHERE status = 'pending';
CREATE TABLE core.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES core.users ON DELETE CASCADE,
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz
);
CREATE INDEX ON core.notifications(user_id, created_at);
CREATE TABLE core.audit_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id uuid,
  organization_id uuid,
  action text NOT NULL,
  target text NOT NULL DEFAULT '',
  occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON core.audit_events(organization_id, id);
CREATE FUNCTION core.audit_is_permanent() RETURNS trigger LANGUAGE plpgsql AS
  $$ BEGIN RAISE EXCEPTION 'la auditoría no se puede modificar'; END $$;
CREATE TRIGGER permanent BEFORE UPDATE OR DELETE OR TRUNCATE ON core.audit_events
  FOR EACH STATEMENT EXECUTE FUNCTION core.audit_is_permanent();
CREATE TABLE core.files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES core.organizations,
  name text NOT NULL,
  type text NOT NULL,
  data bytea NOT NULL,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Seguridad por filas
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['members', 'invitations', 'subscriptions', 'usage_records', 'files'] LOOP
    EXECUTE format('ALTER TABLE core.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY scope ON core.%I USING (core.in_scope(organization_id))', t);
  END LOOP;
END $$;
ALTER TABLE core.organizations ENABLE ROW LEVEL SECURITY;
CREATE POLICY scope ON core.organizations USING (core.in_scope(id));
ALTER TABLE core.events ENABLE ROW LEVEL SECURITY;
CREATE POLICY emit ON core.events FOR INSERT WITH CHECK (organization_id IS NULL OR core.in_scope(organization_id));
ALTER TABLE core.audit_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY read ON core.audit_events FOR SELECT USING (core.in_scope(organization_id));
CREATE POLICY record ON core.audit_events FOR INSERT
  WITH CHECK (actor_id = core.user_id() AND (organization_id IS NULL OR core.in_scope(organization_id)));
ALTER TABLE core.notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY own ON core.notifications USING (user_id = core.user_id());

GRANT SELECT, UPDATE (name) ON core.organizations TO one_app;
GRANT SELECT, UPDATE (role), DELETE ON core.members TO one_app;
GRANT SELECT, INSERT, DELETE ON core.invitations TO one_app;
GRANT SELECT ON core.subscriptions TO one_app;
GRANT SELECT, INSERT ON core.usage_records, core.files, core.audit_events TO one_app;
GRANT INSERT ON core.events TO one_app;
GRANT SELECT, UPDATE (read_at) ON core.notifications TO one_app;
