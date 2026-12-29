# Informe de las fases 00 y 01

29-12-2026

## Resultado

| Entrega                                 | Estado                                               |
| --------------------------------------- | ---------------------------------------------------- |
| Compañía, divisiones y hoja de ruta     | Completado; falta aprobación                         |
| Catálogo de motores                     | Completado y comprobado por programa                 |
| Catálogo de productos y recomendación   | Completado; la demanda **no está validada**          |
| Competencia                             | Parcial: investigada solo para el primer producto    |
| Arquitectura, seguridad, privacidad, IA | Diseñado; sin construir ni revisar por expertos      |
| Base técnica                            | Completado y verificado en local                     |
| CI en GitHub                            | Implementado, **sin ejecutar**: no se ha subido nada |

## Cambios respecto a los prompts

- **Menos documentos.** Los prompts piden más de 70 para estas dos fases, muchos sobre lo mismo. Se han reunido en unos pocos para que se lean y no se contradigan.
- **Motores agrupados.** Los nombres repetidos se han unido en 85 motores con dueño único. Tienen función, fase, origen y dependencias. La ficha de 30 puntos de cada uno se escribirá al construirlo.
- **Productos resumidos.** La ficha de 28 puntos solo tiene sentido con investigación reciente, al abrir su fase.
- **Sin carpetas vacías**, como piden los propios prompts.

## Pruebas (método TDD de ECC)

Rojo: 4 archivos de prueba fallaban porque el código no existía. Verde: 30 de 30. Los dos momentos están en el historial de Git.

| Garantía                                                                | Dónde                                          |
| ----------------------------------------------------------------------- | ---------------------------------------------- |
| Configuración inválida detenida, sin mostrar valores                    | `packages/config/test`                         |
| Los registros ocultan contraseñas, claves y correos por nombre de campo | `packages/observability/test`                  |
| Una dependencia caída o colgada da 503 sin revelar el motivo            | `packages/observability/test`, `apps/api/test` |
| Error estándar, cabeceras de seguridad y parámetros fuera del registro  | `apps/api/test`                                |
| Sin motores duplicados, ciclos ni dependencias de fases posteriores     | `tests/repo.test.ts`                           |
| Sin enlaces rotos, fronteras cruzadas ni claves de formato conocido     | `tests/repo.test.ts`                           |

Cobertura: 90 % de líneas, 92 % de ramas, 93 % de funciones. `apps/api/src/main.ts` no entra en esa cifra; se probó arrancando el servidor. También se probó con una copia limpia del repositorio.

## Límites

- No hay cuentas, base de datos, pantallas ni IA. Eso empieza en la fase 02.
- El buscador de secretos reconoce formatos conocidos, no todos los posibles.
- Los precios de competidores vienen de comparadores. Las notas de los productos son juicio propio.
- Se instaló ECC durante la sesión y sus skills aún no estaban cargadas; se siguieron sus instrucciones leyendo los archivos `plan` y `tdd-workflow`.

## Siguiente fase propuesta: 02, ONE CORE

Orden: base de datos → cuentas y sesiones → organizaciones → permisos y aislamiento → productos y derechos → consumo → eventos y avisos → auditoría y privacidad.

Se acepta cuando las pruebas de ataque entre organizaciones pasen y el servidor rechace todo acceso no concedido. **No se ha empezado.**
