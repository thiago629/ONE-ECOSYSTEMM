# Estado del proyecto

**Fecha:** 29-12-2026 · **Rama:** `feat/web-landing`

| Fase | Estado |
|---|---|
| 00 y 01 | Terminadas |
| 02 ONE CORE y Vértebra | Terminadas en local |
| 03 y 05 a 09 | Una primera parte útil de cada una |
| ONE CLOUD | Archivos, bóveda y expedientes en local |
| 04 (nube) y 10 (marketplace) | Solo copias de seguridad y claves de API |
| Portal y PWA | Funcionan en local |
| Web pública 3D (`apps/web`) | Publicada en https://one-vertebra.vercel.app. Para actualizarla: `node apps/web/build.ts`, copiar `apps/web/dist` **fuera del repositorio** y ahí `vercel deploy --prod --project one-vertebra` |
| Programa para Windows | `npm run package:windows`. Sin firmar, versión de prueba |

Qué funciona, qué es parcial y qué falta: [informe](docs/project/PHASE-02-10-REPORT.md).

## Siguiente tarea

Enseñar Vértebra a talleres reales ([guion](docs/products/FIRST-PRODUCT-RECOMMENDATION.md)) antes de construir más motores. En lo técnico: adaptador para PostgreSQL y envío de correos, cuando se elija proveedor.

**Del fundador:** [decisiones pendientes](docs/project/OPEN-DECISIONS.md).

## Registro

- 29-12-2026: landing 3D con descarga, programa para Windows y arreglo de la base de datos que no reabría en carpetas de solo lectura. `npm run check` en verde; paquete final arrancado con `ONE.cmd`.
- 29-12-2026: fases 02 a 10 en su primera versión, ONE CLOUD, API, copias, web y PWA. 90 pruebas.
- 29-12-2026: fases 00 y 01. Prompts guardados, 85 motores sin duplicados, recomendación de producto, arquitectura y base técnica.
