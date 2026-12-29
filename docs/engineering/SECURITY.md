# ONE SHIELD: seguridad de ONE

Fecha: 29-12-2026. Esto describe lo comprobado, no una garantía: ningún sistema es completamente seguro.

## Activos reales

| Activo | Dónde está | Expuesto a internet |
|---|---|---|
| Programa ONE (portal, API, base de datos y archivos) | El ordenador de cada persona, solo en `127.0.0.1` | No |
| Web pública y descarga | Vercel, proyecto `one-vertebra` | Sí, sin cuentas ni datos |
| Código | GitHub, `thiago629/ONE-ECOSYSTEMM` | Sí, público |
| Servidor, dominio propio, correo, pagos, copias fuera del ordenador | **No conectados** | — |

## Entradas y protecciones

| Ataque | Protección | Prueba | Estado |
|---|---|---|---|
| Entrar sin cuenta | Toda ruta que no esté marcada como abierta exige sesión | `attack.test.ts`, todas las rutas | Verificado |
| Ver o cambiar datos de otra organización (BOLA) | Permiso en servidor y filas aisladas en la base de datos | `attack.test.ts`: todas las rutas, con identificadores robados y comparando la base antes y después | Verificado |
| Registrarse con el correo de otra persona | Confirmar pide también la contraseña elegida; 10 intentos | `registration.test.ts` | Verificado |
| Adivinar contraseñas | Argon2id, límite por cuenta y conexión, segundo factor | `accounts`, `second-factor` | Verificado |
| Aluvión de peticiones | 1200 por minuto y conexión, tamaños y tiempos máximos | `attack.test.ts` | Verificado en local. No sustituye a un WAF |
| Llenar el disco | Cuota y destino comprobados antes de escribir | `cloud.test.ts` | Verificado |
| XSS, SQL y otra web actuando por ti | Texto como texto, consultas con parámetros, CSP estricta, `Origin` obligatorio | `attack.test.ts`, `app.test.ts` | Verificado |
| Meter ONE en un marco ajeno | `frame-ancestors`, `X-Frame-Options` | `attack.test.ts` | Verificado |
| Usar ONE para llegar a la red interna (SSRF) | Solo https público, comprobado al conectar | `packages/agents/test` | Verificado |
| Instrucciones escondidas en páginas (IA) | Lo externo es dato; herramientas en lista cerrada y aprobación humana | `packages/agents/test` | Verificado con ejemplos |
| Datos que quedan en el navegador | La PWA no guarda `/v1`; salir borra lo local | Revisión del código | Implementado, sin prueba automática |
| Dependencias y código | `npm audit`, versiones fijadas, Dependabot y CodeQL | `.github/` | CodeQL y Dependabot sin comprobar hasta que GitHub los ejecute |

## Riesgos abiertos

- En el ordenador del propietario (el que tiene `propietario.json` en la carpeta de datos), ONE entra sin contraseña. Quien use su sesión de Windows, entra: hay que bloquearla al levantarse. La llave vale una vez y ninguna otra instalación tiene esta entrada.
- El instalador **no está firmado**: Windows avisa y nadie puede comprobar el autor. Hace falta comprar un certificado.
- Quien use la misma sesión de Windows puede leer la clave de cifrado del programa: protege una copia robada, no un ordenador ya comprometido.
- La rama principal de GitHub no está protegida desde aquí. Actívalo en Settings → Branches.
- Sin auditoría externa ni evaluación jurídica (RGPD).

**Antes de abrir ONE a internet:** HTTPS, WAF del proveedor, `TRUSTED_PROXIES` bien puesto, base de datos en red privada, claves en un gestor de secretos, copias fuera del servidor con restauración probada, y segundo factor obligatorio para quien administre.

## Si pasa algo

Se apunta en **Security → Incidencias**; el fallo, en **Security → ONE SHIELD**. Solo se cierra repitiendo la prueba.

1. **Cuenta robada:** cerrar sus sesiones, cambiar la contraseña, activar el segundo factor y mirar el registro.
2. **Clave filtrada:** revocarla en Ajustes y crear otra. La de cifrado se cambia con `ENCRYPTION_KEY_PREVIOUS`.
3. **Datos de personas afectados:** guardar pruebas y avisar a un profesional ese día; puede haber 72 horas para notificar a la AEPD.
4. **Dependencia vulnerable:** actualizar, repetir `npm run check` y publicar versión nueva.
5. **Agente que hace algo indebido:** apagarlo en ONE HQ y revisar sus trabajos.
