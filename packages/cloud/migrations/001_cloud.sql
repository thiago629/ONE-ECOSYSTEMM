CREATE SCHEMA cloud;
GRANT USAGE ON SCHEMA cloud TO one_app;
INSERT INTO core.permissions VALUES
  ('cloud.read', 'Ver archivos y expedientes'),
  ('cloud.write', 'Subir, ordenar y compartir archivos'),
  ('cloud.approve', 'Aprobar, rechazar y archivar expedientes');
INSERT INTO core.role_permissions
  SELECT r.name, p.name FROM core.roles r CROSS JOIN core.permissions p
  WHERE (p.name IN ('cloud.read', 'cloud.write') AND r.rank >= 2) OR (p.name = 'cloud.approve' AND r.rank >= 3);

CREATE SEQUENCE cloud.change;
GRANT USAGE ON SEQUENCE cloud.change TO one_app;
CREATE TABLE cloud.nodes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES core.organizations,
  parent_id uuid REFERENCES cloud.nodes,
  folder boolean NOT NULL,
  vault boolean NOT NULL,
  name text NOT NULL,
  content text NOT NULL DEFAULT '', -- texto extraído, solo para buscar
  version int NOT NULL DEFAULT 0,
  created_by uuid NOT NULL,
  updated_at timestamptz NOT NULL,
  trashed_at timestamptz,
  trashed_with uuid,
  seq bigint NOT NULL DEFAULT nextval('cloud.change'), -- cambia en cada modificación: base de la sincronización
  search tsvector GENERATED ALWAYS AS (to_tsvector('spanish', name || ' ' || content)) STORED,
  CHECK (parent_id <> id)
);
CREATE INDEX ON cloud.nodes USING gin(search);
CREATE INDEX ON cloud.nodes(organization_id, seq);
-- En la bóveda el nombre solo choca con los propios: no delata archivos ajenos.
CREATE UNIQUE INDEX one_name ON cloud.nodes(
  organization_id, coalesce(parent_id, '00000000-0000-0000-0000-000000000000'), lower(name),
  (CASE WHEN vault THEN created_by ELSE '00000000-0000-0000-0000-000000000000' END), vault
) WHERE trashed_at IS NULL;
CREATE TABLE cloud.versions (
  node_id uuid REFERENCES cloud.nodes, version int, organization_id uuid NOT NULL,
  sha256 text NOT NULL, size bigint NOT NULL, type text NOT NULL,
  author_id uuid NOT NULL, created_at timestamptz NOT NULL, PRIMARY KEY (node_id, version)
);
CREATE INDEX ON cloud.versions(organization_id, sha256);
CREATE TABLE cloud.shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL,
  node_id uuid NOT NULL REFERENCES cloud.nodes, token_hash text NOT NULL UNIQUE,
  created_by uuid NOT NULL, expires_at timestamptz NOT NULL, revoked boolean NOT NULL DEFAULT false,
  opened int NOT NULL DEFAULT 0
);
CREATE TABLE cloud.counters (
  organization_id uuid, year int, last int NOT NULL, PRIMARY KEY (organization_id, year)
);
CREATE TABLE cloud.records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  number text NOT NULL, type text NOT NULL, title text NOT NULL, notes text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'registered'
    CHECK (status IN ('registered', 'review', 'approved', 'rejected', 'archived')),
  expires_on date, retain_until date, reminded boolean NOT NULL DEFAULT false,
  created_by uuid NOT NULL, created_at timestamptz NOT NULL, UNIQUE (organization_id, number)
);
CREATE TABLE cloud.record_files (
  record_id uuid REFERENCES cloud.records, node_id uuid REFERENCES cloud.nodes, organization_id uuid NOT NULL,
  PRIMARY KEY (record_id, node_id)
);

DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'cloud' LOOP
    EXECUTE format('ALTER TABLE cloud.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY scope ON cloud.%I USING (core.in_scope(organization_id))', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON cloud.%I TO one_app', t);
  END LOOP;
END $$;
REVOKE UPDATE ON cloud.versions, cloud.record_files FROM one_app;
-- La bóveda es personal: ni siquiera la propietaria de la organización ve la de otra persona.
CREATE POLICY vault ON cloud.nodes AS RESTRICTIVE USING (NOT vault OR created_by = core.user_id());
CREATE POLICY visible ON cloud.versions AS RESTRICTIVE
  USING (EXISTS (SELECT 1 FROM cloud.nodes n WHERE n.id = node_id));

-- Total real, incluidas las bóvedas, sin mostrar de quién es.
CREATE FUNCTION cloud.used_bytes(org uuid) RETURNS bigint
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT coalesce(sum(size), 0)::bigint FROM cloud.versions WHERE organization_id = org AND core.in_scope(org)
$$;
