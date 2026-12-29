# Informe de las fases 02 a 10, ONE CLOUD, web y PWA

**Fecha:** 29-12-2026 · **Rama:** `feat/escritorio-digital`

Hay un sistema que funciona en local con datos de ejemplo. **No están terminadas todas las fases:** lo que exige servicios de pago, otras empresas o decisiones legales no se ha hecho ni simulado.

## Completado y verificado con pruebas

| Módulo | Motores del catálogo | Qué hace |
|---|---|---|
| ONE CORE | identity, auth, orgs, access, tenancy, registry, entitlements, subscriptions, usage, events, notifications, audit, privacy, files, config, observability, admin | Cuentas, equipos y puestos, aislamiento, planes activados a mano, cuotas, avisos dentro de la app, registro de actividad, exportar y borrar datos |
| Vértebra | — | Ficha y historial de robots, fotos, correcciones, códigos de acceso y traspaso, página pública con QR |
| Trabajo | tasks, calendar, docs | Tareas en tablero, proyectos, agenda con aviso de coincidencias, notas con versiones |
| ONE CLOUD | files, search | Carpetas, versiones, conflictos, bóveda, papelera, cuota, enlaces que caducan, expedientes, avisos de caducidad, fotos a PDF |
| Asistente propio | ai-core, ai-memory, ai-evals, ai-guardrails, agent-tools, assistant | Clasificador entrenado con frases propias (acierta 68 de 72 frases que no vio al aprender), fechas e importes en español, varios pasos por orden, aprobación antes de cambiar nada, memoria privada, respuestas con fuente |
| Agentes | agents, agent-tools, agent-hq, web-intelligence | 106 fichas; 96 con un trabajo real y 10 a la espera de un motor. Horarios, reintentos, límites, aprobaciones, oficina y fuentes públicas ([detalle](../architecture/AGENTS.md)) |
| Negocio | crm, ledger | Clientes y proveedores, ventas por fases, ingresos, gastos y topes |
| Aprendizaje | learning, courses, assessment | Tarjetas de repaso, cursos con lecciones y pregunta |
| Escritorio | — | Módulos que cada persona enciende o apaga, búsqueda general (Ctrl+K), tema claro y oscuro |
| API | api, dev-apps | Todo lo anterior, más claves que solo leen |
| Copias | backups | Copia diaria y restauración en una carpeta vacía, con comprobación de daños |

## Parcial

| Motores | Qué hay | Qué falta |
|---|---|---|
| profile, databases, secrets | Lo mínimo | Foto e idioma; servidor PostgreSQL; cambio de la clave de cifrado |
| ai-gateway, ai-retrieval | Conexión opcional con un modelo abierto en el mismo ordenador (Ollama); probada solo con un servidor falso | Probarla con un modelo real y evaluarla |
| ai-training | Entrenamiento del clasificador pequeño | Un modelo de lenguaje propio: exige muchos datos, máquinas y dinero |
| image-design | Plantilla, editor de imagen y presentaciones en el navegador | Capas, plantillas y edición en equipo |
| marketplace | Encender y apagar módulos propios | Aplicaciones de terceros y cobros |
| messaging, communities, moderation | Canales, denuncias y retirada | Mensajes directos; se actualiza cada 5 segundos, no al instante |
| Web, portal y PWA | Web 3D, todas las pantallas e instalación | Trabajar sin conexión, avisos al móvil, aviso legal y privacidad |

## Sin empezar

- **Necesitan un proveedor o gasto:** cobros, envío de correos, despliegue y panel de nube, IA de voz, imagen, vídeo y 3D, llamadas, lectura de texto en imágenes, antivirus.
- **Necesitan más producto o usuarios:** entrenamiento de modelos, grafo de conocimiento, agentes que razonen con un modelo de lenguaje, flujos, certificados, webhooks, SDK, extensiones, analítica, soporte, idiomas, sincronización de escritorio, segundo factor.
- **Necesita asesoría:** firma y registro con validez legal, eIDAS.

## Comprobaciones

- 115 pruebas pasan. Cobertura: 96 % de líneas, 86 % de ramas, 83 % de funciones. Muchas rutas de la API no tienen prueba propia; el motor que hay detrás sí.
- En el navegador, a 1280 y 375 px: se abrieron las 32 pantallas y se usaron los formularios principales. No se probó en un teléfono real ni con lector de pantalla.
- La CI de GitHub no se ha ejecutado nunca.

## Antes de abrir al público

1. Revisión de seguridad completa y por una persona externa. Aquí solo hay pruebas propias de ataque.
2. Servidor PostgreSQL, correo, alojamiento en la UE y antivirus.
3. Límite de intentos por conexión adaptado al proxy que se use: hoy contaría a todos como uno.
4. Aviso legal, privacidad y evaluación de riesgos de los datos.
5. Borrado de copias antiguas: hoy se acumulan.
6. Guardar la clave de cifrado fuera del servidor. Sin ella, las copias de archivos no sirven.
