-- one_app no recibe permisos: solo lo toca el sistema de cuentas.
CREATE TABLE core.second_factors (
  user_id uuid PRIMARY KEY REFERENCES core.users ON DELETE CASCADE,
  secret text NOT NULL, enabled boolean NOT NULL DEFAULT false, last_step bigint NOT NULL DEFAULT 0
);
CREATE TABLE core.recovery_codes (
  user_id uuid REFERENCES core.users ON DELETE CASCADE, hash text, PRIMARY KEY (user_id, hash)
);
