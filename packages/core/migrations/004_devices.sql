-- Desde dónde ha entrado cada persona, para avisar de un sitio nuevo. Solo una huella del navegador.
CREATE TABLE core.devices (
  user_id uuid REFERENCES core.users ON DELETE CASCADE, fingerprint text, PRIMARY KEY (user_id, fingerprint)
);
