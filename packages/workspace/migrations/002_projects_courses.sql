CREATE TABLE workspace.projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  seq bigint GENERATED ALWAYS AS IDENTITY, name text NOT NULL, closed boolean NOT NULL DEFAULT false
);
ALTER TABLE workspace.tasks ADD COLUMN project_id uuid REFERENCES workspace.projects;
CREATE INDEX ON workspace.tasks(project_id);
CREATE TABLE workspace.courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  seq bigint GENERATED ALWAYS AS IDENTITY, title text NOT NULL, summary text NOT NULL
);
CREATE TABLE workspace.lessons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES core.organizations,
  seq bigint GENERATED ALWAYS AS IDENTITY, course_id uuid NOT NULL REFERENCES workspace.courses,
  title text NOT NULL, body text NOT NULL, question text NOT NULL, options jsonb NOT NULL, correct int NOT NULL
);
CREATE INDEX ON workspace.lessons(course_id);
CREATE TABLE workspace.lesson_passes (
  lesson_id uuid REFERENCES workspace.lessons, user_id uuid REFERENCES core.users,
  organization_id uuid NOT NULL, passed_at timestamptz NOT NULL, PRIMARY KEY (lesson_id, user_id)
);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['projects', 'courses', 'lessons', 'lesson_passes'] LOOP
    EXECUTE format('ALTER TABLE workspace.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY scope ON workspace.%I USING (core.in_scope(organization_id))', t);
    EXECUTE format('CREATE INDEX ON workspace.%I(organization_id)', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON workspace.%I TO one_app', t);
  END LOOP;
END $$;
CREATE POLICY own ON workspace.lesson_passes AS RESTRICTIVE USING (user_id = core.user_id());
