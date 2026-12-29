CREATE SCHEMA vertebra;
GRANT USAGE ON SCHEMA vertebra TO one_app;
INSERT INTO core.permissions VALUES
  ('vertebra.read', 'Ver los robots del taller'),
  ('vertebra.write', 'Registrar robots y reparaciones');
INSERT INTO core.role_permissions
  SELECT r, p FROM unnest(ARRAY['member', 'manager', 'admin', 'owner']) r,
                   unnest(ARRAY['vertebra.read', 'vertebra.write']) p;

CREATE TABLE vertebra.robots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid REFERENCES core.users, -- vacío hasta que el dueño reclama la ficha
  brand text NOT NULL,
  model text NOT NULL,
  serial text NOT NULL DEFAULT '',
  public_code text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL
);
CREATE INDEX ON vertebra.robots(owner_id);
CREATE TABLE vertebra.shops (
  robot_id uuid REFERENCES vertebra.robots ON DELETE CASCADE,
  organization_id uuid REFERENCES core.organizations,
  shop_name text NOT NULL,
  PRIMARY KEY (robot_id, organization_id)
);
CREATE INDEX ON vertebra.shops(organization_id);
CREATE TABLE vertebra.repairs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  robot_id uuid NOT NULL REFERENCES vertebra.robots ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES core.organizations,
  shop_name text NOT NULL,
  problem text NOT NULL,
  work text NOT NULL,
  parts text NOT NULL DEFAULT '',
  corrects uuid REFERENCES vertebra.repairs,
  photo_id uuid REFERENCES core.files,
  seq bigint GENERATED ALWAYS AS IDENTITY,
  created_at timestamptz NOT NULL
);
CREATE INDEX ON vertebra.repairs(robot_id, created_at);
CREATE TABLE vertebra.codes (
  hash text PRIMARY KEY,
  robot_id uuid NOT NULL REFERENCES vertebra.robots ON DELETE CASCADE,
  purpose text NOT NULL CHECK (purpose IN ('share', 'transfer')),
  expires_at timestamptz NOT NULL
);

CREATE FUNCTION vertebra.can_see(robot uuid) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM vertebra.robots r WHERE r.id = robot AND r.owner_id = core.user_id())
      OR EXISTS (SELECT 1 FROM vertebra.shops s WHERE s.robot_id = robot AND core.in_scope(s.organization_id))
$$;
ALTER TABLE vertebra.robots ENABLE ROW LEVEL SECURITY;
CREATE POLICY see ON vertebra.robots FOR SELECT USING (vertebra.can_see(id));
ALTER TABLE vertebra.shops ENABLE ROW LEVEL SECURITY;
CREATE POLICY see ON vertebra.shops FOR SELECT USING (vertebra.can_see(robot_id));
ALTER TABLE vertebra.repairs ENABLE ROW LEVEL SECURITY;
CREATE POLICY see ON vertebra.repairs FOR SELECT USING (vertebra.can_see(robot_id));
CREATE POLICY add ON vertebra.repairs FOR INSERT
  WITH CHECK (core.in_scope(organization_id) AND vertebra.can_see(robot_id));
-- Una reparación nunca se edita ni se borra desde la aplicación: se añade una corrección.
GRANT SELECT ON vertebra.robots, vertebra.shops TO one_app;
GRANT SELECT, INSERT ON vertebra.repairs TO one_app;
