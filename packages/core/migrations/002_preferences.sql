CREATE TABLE core.preferences (
  user_id uuid PRIMARY KEY REFERENCES core.users, modules text[] NOT NULL
);
