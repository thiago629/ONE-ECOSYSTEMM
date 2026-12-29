# Informe de las fases 02 a 10, ONE CLOUD, web y PWA

**Fecha:** 29-12-2026 · **Rama:** `feat/fase-02-core`

Hay un sistema que funciona en local con datos de ejemplo. **No están terminadas todas las fases:** lo que exige servicios de pago, otras empresas o decisiones legales no se ha hecho ni simulado.

## Completado y verificado con pruebas

| Módulo | Motores del catálogo | Qué hace |
|---|---|---|
| ONE CORE | identity, auth, orgs, access, tenancy, registry, entitlements, subscriptions, usage, events, notifications, audit, privacy, files, config, observability, admin | Cuentas, equipos y puestos, aislamiento, planes activados a mano, cuotas, avisos dentro de la app, registro de actividad, exportar y borrar datos |
| Vértebra | — | Ficha y historial de robots, fotos, correcciones, códigos de acceso y traspaso, página pública con QR |
| Trabajo | tasks, calendar, docs | Tareas, agenda con aviso de coincidencias, notas con versiones |
| ONE CLOUD | files, search | Carpetas, versiones, conflictos, bóveda, papelera, cuota, enlaces que caducan, expedientes, avisos de caducidad, fotos a PDF |
| API | api, dev-apps | Todo lo anterior, más claves que solo leen |
| Copias | backups | Copia diaria y restauración en una carpeta vacía, con comprobación de daños |

## Parcial

| Motores | Qué hay | Qué falta |
|---|---|---|
| profile, databases, secrets | Lo mínimo | Foto e idioma; servidor PostgreSQL; cambio de la clave de cifrado |
| ai-core, ai-gateway, ai-retrieval, ai-guardrails, agent-tools, assistant | Búsqueda en notas con fuentes, propuestas que aprueba una persona; probado con un modelo falso | Conectar un modelo real y evaluarlo |
| learning | Tarjetas con repaso espaciado | Cursos y lecciones |
| image-design | Una plantilla con control de contraste | Editor |
| messaging, communities, moderation | Canales, denuncias y retirada | Mensajes directos; se actualiza cada 5 segundos, no al instante |
| Web, portal y PWA | Web 3D, todas las pantallas e instalación | Trabajar sin conexión, avisos al móvil, aviso legal y privacidad |

## Sin empezar

- **Necesitan un proveedor o gasto:** cobros, envío de correos, despliegue y panel de nube, IA de voz, imagen, vídeo y 3D, llamadas, lectura de texto en imágenes, antivirus.
- **Necesitan más producto o usuarios:** entrenamiento de modelos, grafo de conocimiento, agentes autónomos, flujos, cursos, certificados, webhooks, SDK, extensiones, marketplace, analítica, soporte, idiomas, sincronización de escritorio, segundo factor.
- **Necesita asesoría:** firma y registro con validez legal, eIDAS.

## Comprobaciones

- 90 pruebas pasan. Cobertura: 96 % de líneas, 88 % de ramas, 82 % de funciones. Muchas rutas de la API no tienen prueba propia; el motor que hay detrás sí.
- En el navegador, a 1280 y 375 px: se abrieron las pantallas y se usaron los formularios principales. No se probó en un teléfono real ni con lector de pantalla.
- La CI de GitHub no se ha ejecutado nunca.

## Antes de abrir al público

1. Revisión de seguridad completa y por una persona externa. Aquí solo hay pruebas propias de ataque.
2. Servidor PostgreSQL, correo, alojamiento en la UE y antivirus.
3. Límite de intentos por conexión adaptado al proxy que se use: hoy contaría a todos como uno.
4. Aviso legal, privacidad y evaluación de riesgos de los datos.
5. Borrado de copias antiguas: hoy se acumulan.
6. Guardar la clave de cifrado fuera del servidor. Sin ella, las copias de archivos no sirven.
