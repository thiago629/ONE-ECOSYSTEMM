-- La contraseña y el nombre del registro viajan con su enlace: solo valen al abrir ese correo.
ALTER TABLE core.tokens ADD COLUMN password_hash text, ADD COLUMN name text;
