CREATE SCHEMA business;
GRANT USAGE ON SCHEMA business TO one_app;
INSERT INTO core.permissions VALUES
  ('business.read', 'Ver clientes y ventas'), ('business.write', 'Cambiar clientes y ventas'),
  ('finance.read', 'Ver ingresos y gastos'), ('finance.write', 'Apuntar ingresos y gastos');
INSERT INTO core.role_permissions
  SELECT r.name, p.name FROM core.roles r CROSS JOIN core.permissions p
  WHERE (p.name LIKE 'business.%' AND r.rank >= 2) OR (p.name LIKE 'finance.%' AND r.rank >= 3);

CREATE TABLE business.movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  seq bigint GENERATED ALWAYS AS IDENTITY, kind text NOT NULL CHECK (kind IN ('income', 'expense')),
  concept text NOT NULL, category text NOT NULL, cents bigint NOT NULL CHECK (cents > 0),
  day date NOT NULL, created_by uuid NOT NULL
);
CREATE INDEX ON business.movements(organization_id, day);
CREATE TABLE business.limits (
  organization_id uuid REFERENCES core.organizations, category text, cents bigint NOT NULL CHECK (cents > 0),
  PRIMARY KEY (organization_id, category)
);
CREATE TABLE business.contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  name text NOT NULL, kind text NOT NULL CHECK (kind IN ('client', 'supplier')),
  email text NOT NULL, phone text NOT NULL, notes text NOT NULL
);
CREATE TABLE business.deals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  seq bigint GENERATED ALWAYS AS IDENTITY, title text NOT NULL, cents bigint NOT NULL CHECK (cents > 0),
  stage text NOT NULL DEFAULT 'new' CHECK (stage IN ('new', 'offer', 'won', 'lost')),
  contact_id uuid REFERENCES business.contacts ON DELETE SET NULL
);

DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'business' LOOP
    EXECUTE format('ALTER TABLE business.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY scope ON business.%I USING (core.in_scope(organization_id))', t);
    EXECUTE format('CREATE INDEX ON business.%I(organization_id)', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON business.%I TO one_app', t);
  END LOOP;
END $$;
