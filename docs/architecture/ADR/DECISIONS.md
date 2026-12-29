# Decisiones técnicas

Fecha: 29-12-2026. **Provisionales** hasta que las apruebe el fundador. Las versiones y licencias se consultaron en npm ese día.

## 1. Un repositorio y un monolito modular

**Por qué:** un equipo mínimo no puede operar decenas de servicios. **A cambio:** hay que vigilar las fronteras, y lo hace un programa. **Descartado:** microservicios y varios repositorios, por coste y complejidad. **Salida:** cada módulo tiene interfaz propia y se puede extraer.

## 2. TypeScript sobre Node.js 24

**Por qué:** un solo lenguaje para servidor y web, y Node ejecuta TypeScript directamente, sin paso de compilación. **A cambio:** solo se admite TypeScript «borrable» (sin `enum`). **Descartado:** Go, por sumar otro lenguaje; Python queda para entrenamiento de IA si hace falta.

## 3. PostgreSQL

**Por qué:** relaciones, transacciones, seguridad por filas, búsqueda de texto y vectores (extensión pgvector) en un solo sistema. **Descartado por ahora:** Redis, Kafka, bases vectoriales y de grafos, hasta que una medición los pida. **Desarrollo:** PGlite (Apache-2.0) ejecuta PostgreSQL sin instalar nada. **A comprobar en la fase 02:** que PGlite sirva para probar la seguridad por filas; si no, PostgreSQL real en CI.

## 4. REST antes que GraphQL

**Por qué:** más sencillo de proteger, documentar y ofrecer fuera. **Descartado:** GraphQL, porque aún no hay clientes con consultas variadas.

## 5. Autenticación: decidir al empezar la fase 02

Opciones: una biblioteca abierta y mantenida dentro de nuestro servidor, o un servicio externo. **Preferencia:** biblioteca abierta, para no enviar las cuentas fuera. En ningún caso criptografía propia.

## 6. Web: React con Next.js, sin instalar todavía

**Por qué:** la web corporativa necesita SEO y el portal, interactividad. **A cambio:** es una dependencia grande. Se confirmará al construir la primera pantalla. Vértebra seguirá usando Three.js para su recorrido 3D.

## 7. Pocas dependencias

| Dependencia | Para qué | Licencia | Datos que recibe | Coste | Alternativa |
|---|---|---|---|---|---|
| Node.js 24 | Ejecutar y probar | MIT | Ninguno | 0 € | Deno, Bun |
| typescript | Revisar tipos | Apache-2.0 | Ninguno | 0 € | — |
| @types/node | Tipos de Node | MIT | Ninguno | 0 € | — |
| @biomejs/biome | Formato y errores | MIT o Apache-2.0 | Ninguno | 0 € | ESLint y Prettier |
| GitHub | Código y CI | Servicio externo | El código | 0 € en el uso actual | GitLab |

Las tres de npm son solo de desarrollo: en la fase 01 el servidor no usaba ninguna dependencia externa. Las añadidas después están en la decisión 9.

## 8. Alojamiento: sin decidir

Se comparará en la fase 04 con precios del momento: ubicación en la UE, copias, coste y facilidad para irse. No se ha contratado nada.

## 9. Lo decidido al construir las fases 02 a 10 (29-12-2026)

- **Base de datos:** PGlite, que es PostgreSQL dentro del propio programa. Cada organización queda aislada con reglas de la base (RLS). Límite: una sola conexión, y la copia diaria la detiene unos segundos. Antes de abrir al público hay que escribir y probar el adaptador para un servidor PostgreSQL. Desarrolla la decisión 3.
- **Autenticación propia:** contraseñas con Argon2id de Node.js, sesiones en cookie `HttpOnly` y códigos guardados solo como huella. Cierra la decisión 5. Falta el segundo factor.
- **Web sin Next.js:** JavaScript del navegador, sin compilación. Sustituye a la decisión 6. Motivo: menos piezas, y la política de contenido no permite código incrustado. Si las pantallas crecen mucho, se revisa.
- **Archivos:** en disco, cifrados con AES-256-GCM. La clave está en el servidor: no es conocimiento cero. Cambiar de proveedor es escribir otro `BlobStore`.

| Dependencia | Para qué | Licencia | Si desaparece |
|---|---|---|---|
| @electric-sql/pglite | Base de datos | Apache-2.0 | Se pasa a PostgreSQL normal: el SQL es el mismo |
| qrcode-generator | Código QR | MIT | Se sustituye en una ruta |
| three | Escena 3D de la web pública (`apps/web`) | MIT | La web se lee igual sin ella |
| esbuild | Empaquetar la web pública y el programa para Windows | MIT | Solo se usa al construir |

## Asistente propio antes que un modelo externo (29-12-2026)

**Decisión:** el asistente usa un clasificador pequeño escrito y entrenado aquí, más reglas para fechas, horas e importes. Todo lo que cambia datos espera un sí. Un modelo abierto en el mismo ordenador es opcional.
**Por qué:** no cuesta dinero, funciona sin internet y los datos no salen. **Límite:** no redacta ni razona; para eso hará falta un modelo de lenguaje.

## Todo gratis hasta que haya planes de pago (29-12-2026)

**Decisión del fundador:** hoy todo es gratis; los planes de pago se anuncian para 2028. Las cuotas siguen activas en el servidor para proteger el disco.
