# Catálogo maestro de productos y funciones

Todos los productos están en estado **PROPUESTO**: ninguno existe todavía. La ficha completa de un producto se escribe al abrir su fase, con investigación reciente.

## Prioridad

- **A.** Candidatos a primer producto · **B.** Segunda etapa · **C.** Largo plazo · **I.** Herramienta interna antes que producto.

| Producto                                | Div.  | Problema y usuario                                                   | Funciones principales                              | Motores                 | Pr.   |
| --------------------------------------- | ----- | -------------------------------------------------------------------- | -------------------------------------------------- | ----------------------- | ----- |
| **Vértebra**                            | 04    | El taller no conoce el pasado del robot; el dueño pierde los papeles | Ficha, QR, reparaciones, línea de tiempo, traspaso | CORE, files             | **A** |
| ONE Knowledge                           | 01    | Un equipo pequeño no encuentra sus propios documentos                | Subir, preguntar, ver la fuente, permisos          | ai-retrieval            | **A** |
| ONE Study                               | 07    | El estudiante no sabe qué repasar                                    | Temario, preguntas, repaso espaciado, progreso     | assessment, tutor       | **A** |
| ONE Workflow                            | 04    | El autónomo repite tareas administrativas                            | Disparador, condición, aprobación, historial       | workflows               | **A** |
| ONE Agent Builder                       | 01    | Una empresa quiere agentes con control                               | Crear, límites, herramientas, aprobación, pruebas  | agents, ai-evals        | **A** |
| ONE AI Assistant y Workspace            | 01    | Ayuda con IA dentro de los productos                                 | Chat, memoria borrable, archivos                   | assistant, ai-memory    | B     |
| ONE AI API                              | 01/10 | Un desarrollador quiere IA con cuotas y permisos                     | Claves, modelos, consumo                           | ai-gateway, dev-apps    | C     |
| ONE Cloud, Deploy, Storage y Backup     | 02    | Operar nuestros servicios                                            | Inventario, despliegue, copias, costes             | cloud-control, backups  | I     |
| ONE Security, Identity, Privacy y Audit | 03    | Proteger nuestros productos                                          | Riesgos, sesiones, exportar y borrar datos         | sec-posture, audit      | I     |
| ONE Tasks, Projects y Calendar          | 04    | Organizar un equipo pequeño                                          | Tareas, tablero, agenda, recordatorios             | tasks, calendar         | B     |
| ONE Notes y Documents                   | 04    | Guardar y encontrar información                                      | Editor, versiones, compartir                       | docs, search            | B     |
| ONE Learn, Courses y Academy            | 07    | Enseñar un oficio o formar a un equipo                               | Curso, lección, prueba, progreso                   | courses, learning       | B     |
| ONE Tutor                               | 07    | Entender un tema con ayuda guiada                                    | Pistas, ejemplos, fuentes                          | tutor                   | B     |
| ONE Research                            | 07    | Ordenar fuentes y citas                                              | Fuentes, notas, bibliografía                       | research                | B     |
| ONE Image, Design y Presentations       | 08    | Crear piezas con una marca coherente                                 | Lienzo, plantillas, marca, exportar                | image-design, render    | B     |
| ONE Video, Audio y Music                | 08    | Montar piezas cortas                                                 | Pistas, cortes, subtítulos, exportar               | video-audio, render     | C     |
| ONE 3D                                  | 08    | Preparar escenas sencillas                                           | Importar, materiales, luces                        | three-d                 | C     |
| ONE Chat y Teams                        | 09    | Hablar del trabajo donde ocurre                                      | Mensajes, canales, archivos                        | messaging, realtime     | C     |
| ONE Community                           | 09    | Gestionar una comunidad con normas                                   | Roles, publicaciones, moderación                   | communities, moderation | C     |
| ONE Meetings y Voice                    | 09    | Reunirse a distancia                                                 | Sala, pantalla, notas con permiso                  | meetings                | C     |
| ONE Developers, SDK y Webhooks          | 10    | Integrarse con nuestros productos                                    | Apps, claves, pruebas, consumo                     | dev-portal, webhooks    | C     |
| ONE Marketplace y Extensions            | 10    | Ampliar los productos                                                | Publicar, revisar, instalar                        | extensions, marketplace | C     |

## Comparación de los cinco candidatos

Notas de 1 a 5; más es mejor, también en coste y facilidad. **Son juicio propio, no datos.** Se multiplican por el peso.

| Criterio (peso)              | Vértebra | Knowledge | Study  | Workflow | Agent Builder |
| ---------------------------- | -------- | --------- | ------ | -------- | ------------- |
| Necesidad (3)                | 3        | 4         | 3      | 4        | 3             |
| Diferenciación (3)           | 4        | 2         | 2      | 2        | 2             |
| Facilidad (2)                | 4        | 3         | 4      | 2        | 2             |
| Coste de operar (2)          | 5        | 3         | 4      | 3        | 2             |
| Ingresos (2)                 | 3        | 4         | 2      | 4        | 4             |
| Rapidez del MVP (2)          | 5        | 3         | 4      | 2        | 2             |
| Valor para el ecosistema (1) | 3        | 5         | 3      | 4        | 5             |
| **Total (de 75)**            | **58**   | **49**    | **46** | **44**   | **40**        |

Resultado: [recomendación de primer producto](../products/FIRST-PRODUCT-RECOMMENDATION.md).

## ONE PORTAL

Puerta de entrada común, no una pantalla con todo dentro. Se construye junto a la fase 02.

| Zona                          | Particular | Miembro   | Administrador de empresa | Operador interno      |
| ----------------------------- | ---------- | --------- | ------------------------ | --------------------- |
| Inicio y productos permitidos | Sí         | Sí        | Sí                       | Sí                    |
| Perfil, sesiones, privacidad  | Los suyos  | Los suyos | Los suyos                | Los suyos             |
| Miembros e invitaciones       | —          | Ver       | Gestionar                | Con motivo y auditado |
| Plan y consumo                | El suyo    | —         | El de su empresa         | Con motivo y auditado |
| Administración global         | —          | —         | —                        | Según permiso         |

Recorrido: entrar → elegir organización → abrir producto. Todas las pantallas tienen estado de carga, vacío, error, sin permiso y sin conexión.

- **Web corporativa:** dice qué existe hoy y qué está en estudio.
- **PWA:** instalable; sin conexión guarda solo la estructura, nunca datos privados por defecto.
- **App nativa:** solo si un producto necesita algo que la PWA no pueda hacer.
