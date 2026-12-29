# Normas de ingeniería

## Comandos

| Comando           | Qué hace                                               |
| ----------------- | ------------------------------------------------------ |
| `npm install`     | Prepara el proyecto                                    |
| `npm start`       | Arranca el servidor en este ordenador                  |
| `npm test`        | Pruebas                                                |
| `npm run check`   | Todo: formato, tipos, repositorio, pruebas y cobertura |
| `npm run catalog` | Regenera el catálogo de motores                        |

## Código

- Archivos en `kebab-case`, tipos en `PascalCase`, funciones en `camelCase`. Nombres en inglés; textos y comentarios en español.
- La entrada externa se valida en el servidor. Los errores se devuelven en el formato estándar.
- Una carpeta nueva solo se crea con código que funcione y pruebas.

## Pruebas

Primero la prueba que falla, después el código. Cobertura mínima: 80 %. En cuentas, permisos y aislamiento son obligatorias las pruebas de acceso denegado. Las pruebas usan datos inventados. Las de navegador y carga llegarán cuando haya pantallas y tráfico que probar.

## Git

- `main` siempre funciona. Se trabaja en ramas `feat/…`, `fix/…` o `docs/…` y se integra con revisión.
- Mensajes: `feat:`, `fix:`, `docs:`, `test:`, `chore:`.
- Versiones `MAYOR.MENOR.PARCHE`; todo empieza en `0.x`.
- Dependencias: revisión mensual; un fallo crítico, cuanto antes. Cada una se anota en las [decisiones](../architecture/ADR/DECISIONS.md).

## Secretos

- Solo en `.env`, que Git ignora. `.env.example` lleva nombres, nunca valores reales.
- Cada entorno usa claves distintas. En producción, un gestor de secretos.
- Si una clave se filtra: anularla primero, crear otra y revisar su uso. Borrarla del código **no basta**, porque queda en el historial.
- Los registros ocultan campos por su nombre. No escribas datos sensibles dentro de un mensaje.

## Documentos

Cortos, sin copiar el mismo texto en dos sitios y con lo no comprobado señalado. Si el código cambia, cambia su documento.

## Integración continua

Se ejecuta en cada propuesta de cambio y en `main`, con permiso de solo lectura y sin secretos. No despliega nada.
