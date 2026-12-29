# Catálogo maestro de motores

> Generado desde `catalog/engines.json` con `npm run catalog`. No lo edites a mano.

**89 motores** con un único dueño cada uno. Reúnen otros 295 nombres de los prompts que eran repetidos o partes del mismo trabajo.

Un motor es un módulo, no un servidor. El estado dice lo que funciona hoy en un solo ordenador, no lo previsto.

Estado: **49 hechos**, **18 a medias** y **22 pendientes**.

Origen: **A** propio · **B** propio sobre código abierto · **C** servicio externo integrado · **D** infraestructura alquilada · **E** investigación futura.

## ONE CORE

| Motor | Qué hace | Estado | Qué falta | Fase | Origen | Necesita | Reúne |
|---|---|---|---|---|---|---|---|
| **Identidad** `identity` | Cuentas y su ciclo de vida: alta, verificación, suspensión y baja | hecho | — | 02 | A | — | Account Lifecycle, Email Verification |
| **Autenticación** `auth` | Entrar, salir, sesiones, recuperar acceso y segundo factor | hecho | — | 02 | B | identity | Authentication, Multi-Factor Authentication, Session, Account Recovery, Device Management |
| **Organizaciones** `orgs` | Empresas, miembros, invitaciones y espacios de trabajo | hecho | — | 02 | A | identity | Organization, Organization Membership, Invitation, Workspace, Workspace Identity, Membership |
| **Permisos** `access` | Decide quién puede hacer qué; por defecto, nadie | hecho | — | 02 | A | identity, orgs | Access Control, Authorization Policy, Role Management, Permission Registry, Permission Scope, Administrative Access, Service Identity, AI Permissions |
| **Aislamiento** `tenancy` | Impide que una organización vea datos de otra | hecho | — | 02 | B | orgs, access | Tenant Isolation |
| **Perfil** `profile` | Preferencias, idioma, zona horaria y accesibilidad | parcial | Foto, idioma y accesibilidad a medida | 02 | A | identity | — |
| **Registro de productos** `registry` | Lista oficial de productos, funciones y estado real | hecho | — | 02 | A | access | Product Registry, Feature Registry, Service Registry, Product Access |
| **Derechos** `entitlements` | Qué funciones y límites tiene cada cuenta | hecho | — | 02 | A | registry, orgs | Entitlement, Quota Management |
| **Suscripciones** `subscriptions` | Planes, pruebas, cambios y cancelaciones, sin cobrar | hecho | — | 02 | A | entitlements | Subscription, Plan Management |
| **Consumo** `usage` | Cuenta el uso una sola vez y aplica cuotas | hecho | — | 02 | A | tenancy, entitlements | Usage Metering |
| **Cobros** `billing` | Conexión con un proveedor de pago; requiere permiso aparte | pendiente | Proveedor de pago y tu permiso | 02 | C | subscriptions, usage | Billing Integration, Payment Status Integration, Invoice Reference, Developer Billing |
| **API** `api` | Rutas, versiones, validación, errores y límites de peticiones | hecho | — | 02 | A | auth, access | API Gateway, API Versioning, Rate Limiting |
| **Eventos y tareas** `events` | Avisos entre módulos y trabajos en segundo plano con reintentos | hecho | — | 02 | B | tenancy | Event, Message Queue, Job, Scheduling, Queue Infrastructure, Scheduler |
| **Avisos** `notifications` | Avisos en la app, por correo y push según preferencias | parcial | Correo (proveedor) y avisos al móvil | 02 | B | events, profile | Notification, Notification Integration, Email Delivery, Push Notification, Reminder |
| **Auditoría** `audit` | Registro de acciones importantes que un usuario no puede alterar | hecho | — | 02 | A | tenancy | Audit Evidence |
| **Privacidad** `privacy` | Consentimiento, exportación, borrado y plazos de conservación | hecho | — | 02 | A | audit, events | Consent Management, Data Export, Data Deletion Workflow, Data Governance, Privacy Management, Data Protection |
| **Archivos** `files` | Subida, permisos, cuotas y enlaces temporales | hecho | — | 02 | B | tenancy, usage | File Management, Storage, Object Storage, File Sharing |
| **Búsqueda** `search` | Búsqueda común que respeta permisos | hecho | — | 02 | B | tenancy | Message Search, Educational Search, AI Search, Conversation Search |
| **Configuración** `config` | Ajustes por entorno y funciones activables | hecho | — | 02 | A | — | Configuration, Feature Flag, Infrastructure Configuration |
| **Observabilidad** `observability` | Registros, métricas, salud y errores | hecho | — | 02 | B | config | Logging, Metrics, Health Check, Infrastructure Monitoring, AI Observability |
| **Administración** `admin` | Herramientas internas, siempre auditadas | hecho | — | 02 | A | audit, registry | Administration, Communication Administration |
| **Soporte** `support` | Solicitudes de ayuda e incidencias de clientes | hecho | — | 02 | A | notifications, admin | Developer Support |
| **Analítica** `analytics` | Métricas agregadas de uso de los productos | hecho | — | 02 | A | events, privacy | Product Analytics, Productivity Analytics, Learning Analytics, Community Analytics, Developer Analytics |
| **Integraciones** `integrations` | Conexiones controladas con servicios externos | parcial | Conectores con servicios concretos | 02 | A | api, secrets | Integration |
| **Idiomas y regiones** `i18n` | Textos, fechas, números y monedas | pendiente | Traducir todos los textos | 02 | B | profile | Localization, Internationalization |
| **Secretos** `secrets` | Acceso y rotación de credenciales con un gestor probado | parcial | Cifrar claves en la base de datos y cambiar la clave de cifrado | 02 | C | config | Secrets Integration, Secrets Management, Key Management, Encryption Integration, Secrets Vault |

## 01 · AI & Intelligence

| Motor | Qué hace | Estado | Qué falta | Fase | Origen | Necesita | Reúne |
|---|---|---|---|---|---|---|---|
| **Núcleo de IA** `ai-core` | Recibe cada petición, comprueba permiso y límite y la ejecuta | hecho | — | 03 | A | access, usage, audit | AI Core, Inference Management, AI Task Execution |
| **Pasarela de modelos** `ai-gateway` | Una sola forma de hablar con distintos modelos | parcial | Probarlo con un modelo real | 03 | C | ai-core, secrets | Model Gateway, Model Adapter |
| **Registro y elección de modelos** `ai-router` | Lista de modelos aprobados y elección por tarea y coste | pendiente | Tener más de un modelo | 03 | A | ai-gateway | Model Registry, Model Versioning, Model Router |
| **Instrucciones** `ai-prompts` | Plantillas con versiones, pruebas y vuelta atrás | hecho | — | 03 | A | ai-core | Prompt, Prompt Management, Prompt Versioning |
| **Recuperación** `ai-retrieval` | Busca en documentos autorizados y cita la fuente | parcial | Probarlo con un modelo real | 03 | B | files, search, ai-gateway | Retrieval, Embedding, Vector Index, Document Understanding |
| **Contexto y memoria** `ai-memory` | Prepara la información y recuerda solo lo permitido | hecho | — | 03 | A | ai-retrieval, privacy | Memory, Context, Memory Retrieval |
| **Grafo de conocimiento** `knowledge-graph` | Relaciones entre conceptos, en tablas normales al principio | hecho | — | 03 | B | ai-retrieval | Knowledge Graph |
| **Agentes** `agents` | Planifica y ejecuta tareas con límites y cancelación | hecho | — | 03 | A | ai-core, ai-prompts, ai-memory, agent-tools | Agent Runtime, Agent Planning, Agent State, Agent Orchestrator, Multi-Agent Coordination |
| **Herramientas y aprobación** `agent-tools` | Herramientas permitidas y visto bueno humano | hecho | — | 03 | A | ai-core, access | Agent Tool Execution, Human Approval |
| **Oficina de agentes** `agent-hq` | Plantilla, horarios, encargos, hallazgos y decisiones con su estado real | hecho | — | 03 | A | agents, agent-tools, access | ONE HQ, Continuous Workforce |
| **Investigación web** `web-intelligence` | Lee fuentes públicas autorizadas con fecha, fiabilidad y límites | hecho | — | 03 | A | agents | Web Search, Watchlists |
| **Flujos** `workflows` | Automatizaciones con disparadores, condiciones y aprobación | hecho | — | 03 | A | events, access | AI Workflow, Personal Workflow, Automation, Workflow Integration, Creative Workflow |
| **Protecciones de IA** `ai-guardrails` | Defensa ante instrucciones maliciosas y fugas de datos | hecho | — | 03 | A | ai-core | Guardrails, AI Guardrails, AI Safety, AI Security, Agent Security |
| **Evaluación** `ai-evals` | Pruebas repetibles de calidad, coste y fallos | hecho | — | 03 | A | ai-core, ai-router | AI Feedback, AI Evaluation, Model Evaluation Pipeline, AI Cost Management |
| **Visión y voz** `ai-media` | Imagen, audio y transcripción mediante modelos externos | pendiente | Modelo externo de pago | 03 | C | ai-gateway, files | Transcription Integration, Vision, Image Understanding, Audio, Speech, Transcription, Multimodal, Voice Generation |
| **Datos y entrenamiento** `ai-training` | Conjuntos de datos con derechos y ajuste de modelos | parcial | Un modelo de lenguaje propio: datos, máquinas y dinero | 03 | E | ai-evals | Dataset Management, Data Validation, Training Pipeline, Fine-Tuning Pipeline, Experiment Tracking |

## 02 · Cloud & Infrastructure

| Motor | Qué hace | Estado | Qué falta | Fase | Origen | Necesita | Reúne |
|---|---|---|---|---|---|---|---|
| **Panel de control** `cloud-control` | Inventario de recursos, dueños, entornos y estado | pendiente | Cuenta en una nube | 05 | A | admin, audit | Cloud Control Plane, Resource Discovery, Service Discovery, Environment Management, Cloud Operations, Resource Allocation |
| **Proveedores** `cloud-providers` | Adaptadores para no depender de una sola nube | pendiente | Cuenta en una nube | 05 | A | cloud-control, secrets | Provider Registry, Provider Adapter, Provider Health |
| **Despliegues** `deployments` | Publicar versiones con aprobación y vuelta atrás | pendiente | Cuenta en una nube | 05 | B | cloud-providers | Deployment, Release Management, Rollback, Container Management, Container Registry |
| **Capacidad** `compute` | Cómputo, escalado con topes y planificación | pendiente | Cuenta en una nube | 05 | D | cloud-providers | Scaling, Resource Scheduling, Capacity Planning |
| **Bases de datos** `databases` | Estado, migraciones, caché y mantenimiento | parcial | Servidor PostgreSQL | 05 | D | cloud-providers | Database Management, Database Migration, Cache |
| **Copias y recuperación** `backups` | Copias cifradas y restauraciones ensayadas | parcial | Cifrar la copia de la base de datos | 05 | B | databases, files | Backup, Recovery, Disaster Recovery |
| **Red y distribución** `network` | Red, dominios y contenido cercano al usuario | pendiente | Dominio y alojamiento | 05 | D | cloud-providers | Network Management, CDN and Edge |
| **Control de costes** `cloud-costs` | Gasto por producto con alertas y límites | pendiente | Tener gasto de nube que medir | 05 | A | cloud-providers, usage | Cost Control |

## 03 · Security & Trust

| Motor | Qué hace | Estado | Qué falta | Fase | Origen | Necesita | Reúne |
|---|---|---|---|---|---|---|---|
| **Estado de seguridad** `sec-posture` | Controles, riesgos y pruebas de cumplimiento | parcial | Panel único de controles | 05 | A | audit, cloud-control | Security Posture, Security Policy, Security Analytics, Security Reporting, Risk Management, Compliance Evidence, Infrastructure Security |
| **Vulnerabilidades** `sec-vulns` | Dependencias, hallazgos y su corrección | parcial | Seguimiento de cada corrección | 05 | B | sec-posture | Vulnerability Management, Dependency Scanning, Software Supply Chain, Security Testing, Application Security, API Security |
| **Detección** `sec-detection` | Accesos raros y eventos sospechosos | pendiente | Avisar de accesos raros | 05 | A | audit, auth | Threat Detection, Access Anomaly Detection, Session Risk, Device Trust, Identity Protection, Security Event Processing |
| **Fraude y abuso** `sec-abuse` | Frena spam, fraude y uso automatizado | parcial | Límite por conexión detrás de un proxy | 05 | A | usage, sec-detection | Fraud Detection, Abuse Prevention |
| **Incidentes** `sec-incidents` | Organiza la respuesta y deja lecciones escritas | hecho | — | 05 | A | sec-detection, support | Incident Response |

## 04 · Productivity & Life

| Motor | Qué hace | Estado | Qué falta | Fase | Origen | Necesita | Reúne |
|---|---|---|---|---|---|---|---|
| **Tareas y proyectos** `tasks` | Tareas, prioridades, fases, hábitos y objetivos | hecho | — | 06 | A | orgs, notifications | Task, Project, Habit, Routine, Goal Management |
| **Calendario** `calendar` | Eventos, repeticiones, zonas horarias y disponibilidad | parcial | Citas que se repiten, borrar y exportar | 06 | A | orgs, notifications, i18n | Study Planning, Meeting Preparation |
| **Notas y documentos** `docs` | Notas, documentos y versiones | hecho | — | 06 | B | files, search | Notes, Document, Document Versioning, Personal Knowledge, File Organization |
| **Colaboración** `collaboration` | Comentarios, menciones, revisiones y actividad | hecho | — | 06 | A | orgs, notifications | Activity, Creative Collaboration |
| **Asistente personal** `assistant` | Ayuda con tareas y agenda; pide permiso antes de cambiar algo | hecho | — | 06 | A | agents, tasks, calendar, docs | Personal Assistant, Personal Dashboard |
| **Clientes y ventas** `crm` | Contactos y ventas por fases de cada organización | hecho | — | 06 | A | orgs, access | CRM, Sales Pipeline |
| **Ingresos y gastos** `ledger` | Registro de movimientos, topes por categoría y resumen mensual. No mueve dinero | hecho | — | 06 | A | orgs, access | Finance Tracking, Budgets |

## 07 · Education & Knowledge

| Motor | Qué hace | Estado | Qué falta | Fase | Origen | Necesita | Reúne |
|---|---|---|---|---|---|---|---|
| **Aprendizaje** `learning` | Rutas, lecciones y progreso | hecho | — | 06 | A | orgs, analytics | Learning Path, Lesson Management, Progress, Educational Recommendation, Learning Feedback |
| **Cursos** `courses` | Crear y publicar contenido con versiones | hecho | — | 06 | A | learning, docs | Course Builder, Educational Content, Content Versioning |
| **Evaluación educativa** `assessment` | Preguntas, corrección revisable y repaso espaciado | hecho | — | 06 | A | learning | Question Bank, Grading, Spaced Repetition, Assessment Engine |
| **Tutor con IA** `tutor` | Explica y da pistas; reconoce cuando no está seguro | pendiente | Pistas en las lecciones | 06 | A | learning, ai-retrieval, ai-guardrails | Tutor AI |
| **Investigación y citas** `research` | Fuentes, notas y bibliografía sin inventar datos | hecho | — | 06 | A | docs, ai-retrieval | Citation, Source Management |
| **Certificados** `certificates` | Emitir y comprobar certificados internos, no oficiales | hecho | — | 06 | A | assessment, audit | Certification |

## 08 · Creative Studio

| Motor | Qué hace | Estado | Qué falta | Fase | Origen | Necesita | Reúne |
|---|---|---|---|---|---|---|---|
| **Proyectos creativos** `creative-core` | Proyectos, recursos, marca y plantillas | hecho | — | 07 | A | files, orgs | Creative Core, Creative Project, Asset Management, Asset Metadata, Brand Kit, Template |
| **Derechos y origen** `provenance` | Licencia, autor e historial de cada recurso | hecho | — | 07 | A | creative-core, audit | Asset Rights |
| **Proceso y exportación** `render` | Cola de trabajos pesados y comprobación del resultado | pendiente | Trabajos pesados que encolar | 07 | B | events, usage, creative-core | Rendering, Export, Image Processing, Video Processing, Audio Processing, Video Rendering |
| **Generación** `generation` | Imagen, vídeo, música y 3D con modelos externos | pendiente | Modelo externo de pago | 07 | C | ai-gateway, creative-core, provenance | Image Generation, Video Generation, Audio Generation, Music, 3D Generation, Creative AI Assistance |
| **Imagen y diseño** `image-design` | Lienzo, capas, edición y presentaciones | parcial | Capas y edición en equipo | 07 | B | creative-core, render | Image Editing, Image Composition, Design Canvas, Presentation |
| **Vídeo y audio** `video-audio` | Línea de tiempo, cortes, pistas y subtítulos | pendiente | Editor de vídeo | 07 | B | creative-core, render | Video Project, Video Timeline, Audio Editing, Subtitle |
| **3D** `three-d` | Escenas, materiales y edición básica | pendiente | Editor 3D | 07 | B | creative-core, render | 3D Editing, 3D Scene, Materials |

## 09 · Communication & Community

| Motor | Qué hace | Estado | Qué falta | Fase | Origen | Necesita | Reúne |
|---|---|---|---|---|---|---|---|
| **Mensajería** `messaging` | Conversaciones, mensajes y estados reales de entrega | parcial | Estados de entrega | 08 | A | orgs, files, events | Communication Core, Conversation, Message Delivery, Message Status |
| **Tiempo real** `realtime` | Conexiones, presencia con privacidad y reconexión | pendiente | Avisos al instante | 08 | B | auth, tenancy | Connection Management, Presence |
| **Canales y comunidades** `communities` | Grupos, canales, normas y roles | parcial | Normas por canal | 08 | A | messaging | Channel, Group, Community |
| **Voz y vídeo** `meetings` | Llamadas y reuniones con tecnología WebRTC | pendiente | Llamadas WebRTC y un servidor de paso | 08 | C | realtime, calendar | Voice, Video, Meeting, Screen Sharing |
| **Moderación** `moderation` | Denuncias, decisiones humanas y apelaciones | parcial | Apelaciones | 08 | A | communities, sec-abuse | Reporting |
| **IA en conversaciones** `comms-ai` | Traducir y resumir solo con autorización | pendiente | Resumir conversaciones | 08 | A | messaging, ai-guardrails, ai-media | AI Translation, Conversation Summary |
| **Seguridad de mensajes** `comms-security` | Estudio de cifrado de extremo a extremo con protocolos auditados | pendiente | Estudio de cifrado con una persona experta | 08 | E | messaging | Communication Security |

## 10 · Developer Ecosystem

| Motor | Qué hace | Estado | Qué falta | Fase | Origen | Necesita | Reúne |
|---|---|---|---|---|---|---|---|
| **Aplicaciones y claves** `dev-apps` | Registro de apps, claves y permisos concedidos | hecho | — | 09 | A | api, access | Developer Account, Developer Organization, Application Registry, API Key, API Key Management |
| **Portal y documentación** `dev-portal` | Catálogo de APIs, guías y panel | hecho | — | 09 | A | dev-apps | API Management, Documentation, Developer Portal |
| **SDK y línea de comandos** `dev-sdk` | Librerías y herramientas para integrar | hecho | — | 09 | A | api | SDK, SDK Generation, CLI |
| **Entorno de pruebas** `dev-sandbox` | Datos y claves de prueba separados de los reales | pendiente | Entorno de pruebas separado | 09 | A | dev-apps, tenancy | Test Credential, Integration Testing, Sandbox |
| **Webhooks** `webhooks` | Envío firmado de eventos con reintentos | hecho | — | 09 | A | events, dev-apps | Webhook |
| **Extensiones** `extensions` | Código de terceros aislado y con permisos mínimos | pendiente | Aislar código de terceros | 09 | B | dev-apps, sec-vulns | Plugin, Extension Runtime |
| **Marketplace** `marketplace` | Fichas, revisión e instalación de extensiones | parcial | Aplicaciones de terceros y cobros | 09 | A | extensions, subscriptions | Publisher Management, Application Review |
