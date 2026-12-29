# Estado del proyecto

**Fecha:** 29-12-2026 · **Rama:** `feat/escritorio-digital`

| Fase | Estado |
|---|---|
| 00 y 01 | Terminadas |
| 02 ONE CORE y Vértebra | Terminadas en local |
| 03 y 05 a 09 | Una primera parte útil de cada una |
| ONE CLOUD | Archivos, bóveda y expedientes en local |
| 04 (nube) y 10 (marketplace) | Solo copias de seguridad y claves de API |
| Asistente propio (`packages/intelligence`) | Primera versión: órdenes, memoria y respuestas con fuente. No es un modelo de lenguaje |
| Agentes y oficina (`packages/agents`) | 106 fichas: 100 con trabajo real y 6 a la espera de un motor. Apagados de fábrica; trabajan con el programa abierto. [Detalle](docs/architecture/AGENTS.md) |
| Plataforma (`packages/platform`) | Automatizaciones, webhooks, analítica, comentarios, privados, soporte, metas, certificados, incidencias, temas, fuentes, recursos e instrucciones. En local |
| Marca | Logo ONE ECOSYSTEM en portal, PWA, web y programa. Nombre y logo sin comprobar en OEPM y EUIPO |
| Clientes, ventas y finanzas (`packages/business`) | Funcionan en local |
| Portal y PWA | Escritorio nuevo con diez módulos, en local |
| Planes | Todo gratis. PRO y BUSINESS «en desarrollo, disponible en 2028», sin precio |
| Web pública 3D (`apps/web`) | Publicada en https://one-vertebra.vercel.app con el instalador de Windows. Para actualizarla: `node apps/web/build.ts`, copiar `apps/web/dist` **fuera del repositorio** y ahí `vercel deploy --prod --project one-vertebra` |
| Programa para Windows | `npm run package:windows` crea `ONE-Instalar.exe` (código en `apps/desktop`): icono en el escritorio, ventana propia y desinstalador que conserva los datos. Sin firmar, versión de prueba |
| GitHub | https://github.com/thiago629/ONE-ECOSYSTEMM, **público**. Este repositorio usa SHA-256 y GitHub no lo admite: se sube una copia SHA-1 hecha con `git fast-export --signed-commits=strip HEAD` y `git fast-import` en un repositorio vacío. Los identificadores salen siempre iguales |

Qué funciona, qué es parcial y qué falta: [informe](docs/project/PHASE-02-10-REPORT.md).

## Siguiente tarea

Enseñar Vértebra a talleres reales ([guion](docs/products/FIRST-PRODUCT-RECOMMENDATION.md)) antes de construir más motores. En lo técnico: adaptador para PostgreSQL y envío de correos, cuando se elija proveedor.

**Del fundador:** [decisiones pendientes](docs/project/OPEN-DECISIONS.md).

## Registro

- 29-12-2026: ONE para móvil (`apps/web/src/movil`), instalable desde la web en iPhone y Android: tareas, notas, contactos y copia, sin conexión y sin unir con el ordenador. Sin probar en teléfonos reales. Con propietario, la cuenta de ejemplo se anula. 215 pruebas.
- 29-12-2026: el propietario entra sin contraseña en su ordenador si existe `propietario.json` en la carpeta de datos (`{"email","name"}`); en las demás instalaciones esa entrada no existe. Instalado en el escritorio del fundador. 212 pruebas.
- 29-12-2026: ONE SHIELD. Ataque simulado a todas las rutas de la API; cerrados el registro con correo ajeno, el buscador sin permiso, el error al guardar a la vez y el relleno de disco. Pantalla nueva de activos y fallos. 62 motores hechos; 209 pruebas, cobertura 96/87/92 %. Riesgos abiertos en [seguridad](docs/engineering/SECURITY.md).
- 29-12-2026: 61 motores hechos, 13 a medias y 15 pendientes ([catálogo](docs/master/ENGINE-MASTER-CATALOG.md)). Nuevo: secretos y copias cifrados, avisos de accesos raros, citas que se repiten, avisos al instante, normas, resumen y apelaciones en canales, pistas, entorno de pruebas, editor de vídeo y modelado 3D. 195 pruebas pasan; cobertura 95 % de líneas, 85 % de ramas, 88 % de funciones. Instalador probado en una carpeta temporal: instala, abre los datos de la versión publicada, se reinstala con el programa abierto y se quita sin borrar datos. Sin probar: el instalador en otro ordenador y con el aviso de Windows delante. Además: leído por quién, límite detrás de un proxy, cambio de la clave de cifrado y panel de controles. Corregidos siete avisos de la revisión automática de seguridad.
- 29-12-2026: segundo factor, paquete `platform` con quince motores, OpenAPI, cliente de JavaScript, rotación de copias y trece pantallas. 174 pruebas pasan. Cobertura: 95 % de líneas, 85 % de ramas, 86 % de funciones. Pantallas nuevas abiertas a 1280 y 375 px. Sin probar: un webhook contra un servidor real de internet y una aplicación de códigos en un teléfono. El programa de Windows nuevo abre los datos de la versión publicada y los conserva. Web y programa publicados en Vercel; huella comprobada desde internet.
- 29-12-2026: web nueva y programa para Windows publicados en Vercel; archivos y huella comprobados desde internet. Corregido el texto que se pisaba con el robot en ventanas casi cuadradas.
- 29-12-2026: motor de agentes, investigación web con fuentes, oficina ONE HQ y logo nuevo en todo. 144 pruebas; en una prueba real, 76 trabajos terminados sin fallos y 14 consultas a internet. Sin probar: Brave con clave, un modelo real de Ollama y funcionamiento continuo durante días.
- 29-12-2026: escritorio digital nuevo, asistente propio, clientes, ventas, finanzas, proyectos, cursos, editor de imagen, presentaciones y página de planes. 115 pruebas; 32 pantallas revisadas en móvil y las principales en ordenador. Web y descarga actualizadas en Vercel.
- 29-12-2026: landing 3D con descarga, programa para Windows y arreglo de la base de datos que no reabría en carpetas de solo lectura. `npm run check` en verde; paquete final arrancado con `ONE.cmd`.
- 29-12-2026: fases 02 a 10 en su primera versión, ONE CLOUD, API, copias, web y PWA. 90 pruebas.
- 29-12-2026: fases 00 y 01. Prompts guardados, 85 motores sin duplicados, recomendación de producto, arquitectura y base técnica.
