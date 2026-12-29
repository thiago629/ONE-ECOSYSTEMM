# Arquitectura del sistema

Lo marcado **[hecho]** existe y tiene pruebas. El resto es diseño para fases futuras. Motivos: [decisiones técnicas](ADR/DECISIONS.md).

## Forma general

Un monolito modular en un solo repositorio: una aplicación, módulos separados y una base de datos.

```
Navegador / PWA
      │ HTTPS
   apps/api ──────────── apps/portal (fase 02)
      │
 packages/core-*  ← cada módulo expone solo su entrada pública
      │
 PostgreSQL · archivos · adaptadores externos (IA, correo, pagos)
```

| Carpeta                  | Contenido                      | Estado           |
| ------------------------ | ------------------------------ | ---------------- |
| `apps/api`               | Servidor y rutas de salud      | **[hecho]**      |
| `packages/config`        | Configuración validada         | **[hecho]**      |
| `packages/observability` | Registros sin secretos y salud | **[hecho]**      |
| `packages/core-*`        | Módulos de ONE CORE            | Fase 02          |
| `packages/lab-*`         | Motores de cada división       | Desde la fase 03 |

**Fronteras [hecho]:** un paquete no puede importar una app ni el interior de otro paquete. Lo comprueba `npm run check:repo`.

**Cuándo separar un servicio:** si necesita otro lenguaje, otra escala medida o un aislamiento mayor, como el vídeo o las extensiones de terceros.

## Datos

- Cada módulo es dueño de sus tablas, en su propio esquema de PostgreSQL. Los demás se las piden por su interfaz.
- Toda tabla de cliente lleva `organization_id`. Doble barrera: comprobación en el código y **seguridad por filas** en PostgreSQL. La app usa un usuario sin permiso para saltársela.
- Las cuentas personales tienen una organización propia: así hay una sola regla de propiedad.
- Identificadores UUID, fechas en UTC e importes en céntimos enteros.
- Migraciones numeradas y solo hacia delante; un cambio destructivo se hace en dos versiones.

| Módulo                      | Entidades                                                  |
| --------------------------- | ---------------------------------------------------------- |
| identity, auth              | User, EmailAddress, Session, RecoveryToken                 |
| orgs                        | Organization, Member, Invitation, Workspace                |
| access                      | Role, Permission, ServiceAccount                           |
| registry, entitlements      | Product, Feature, Entitlement                              |
| subscriptions, usage        | Plan, PlanVersion, Subscription, UsageRecord               |
| dev-apps, billing           | ApiKey, InvoiceReference, PaymentReference (fases futuras) |
| audit, notifications, files | AuditEvent, Notification, File                             |

**Conservación (propuesta sin revisión legal):** tokens de recuperación, 1 hora; sesiones caducadas, 30 días; registros técnicos, 30 días; auditoría, 1 año; cuenta borrada, 30 días antes de anonimizar. **Copias:** diarias, y no cuentan hasta haber restaurado una.

## API

REST con JSON en `/v1/...`; las rutas de salud no llevan versión.

- **Error estándar [hecho]:** `{ "error": { "code", "message", "requestId" } }`. Nunca incluye detalles internos.
- Códigos: 400 entrada, 401 sin sesión, 403 sin permiso, 404 no existe **o pertenece a otra organización**, 409 conflicto, 429 demasiadas peticiones.
- Listas con cursor (`?cursor=&limit=`, máximo 100). Las operaciones repetibles aceptan `Idempotency-Key`.
- Una versión publicada no se rompe: se crea otra y se avisa.

| Ruta                | Respuesta                    | Estado      |
| ------------------- | ---------------------------- | ----------- |
| `GET /health/live`  | 200 `{status}`               | **[hecho]** |
| `GET /health/ready` | 200 o 503 `{status, checks}` | **[hecho]** |

## Eventos y tareas

Dentro del monolito se llama directamente a las funciones. Para efectos secundarios se usa una tabla de salida en PostgreSQL, guardada en la misma transacción.

Formato: `{ id, type, version, occurredAt, organizationId, data }`, por ejemplo `organization.member.added`. Lleva identificadores, no datos personales. Un evento puede llegar dos veces, así que el consumidor recuerda su `id`. Cinco intentos con espera creciente; luego queda apartado para revisión.

## Seguridad

| Amenaza                          | Defensa                                                           | Prueba obligatoria                                 |
| -------------------------------- | ----------------------------------------------------------------- | -------------------------------------------------- |
| Ver datos de otra empresa        | Permiso en servidor y seguridad por filas                         | Cambiar el ID nunca da acceso                      |
| Robo de contraseña               | Argon2id, límite de intentos y segundo factor                     | Bloqueo y respuesta idéntica exista o no la cuenta |
| Robo de sesión                   | Cookie `HttpOnly`, `Secure`, `SameSite`; token guardado como hash | Una sesión revocada deja de servir                 |
| Peticiones falsas desde otra web | `SameSite` y comprobación de origen                               | Rechazo de origen ajeno                            |
| Abuso de administración          | Permisos separados y auditoría                                    | Un usuario normal recibe 403                       |
| Secretos filtrados               | `.env` ignorado y búsqueda automática **[hecho]**                 | `npm run check:repo`                               |
| Dependencia vulnerable           | Pocas dependencias y `npm audit`                                  | CI                                                 |

- **Antes de una prueba con personas externas:** pruebas de aislamiento en verde, copias restauradas y textos de privacidad revisados.
- **Antes de producción:** además, revisión de seguridad por una persona experta. Un hallazgo crítico o alto bloquea la salida.
- **Incidente:** contener, guardar pruebas, cambiar claves, avisar a quien corresponda y escribir lo aprendido. El RGPD fija plazos de aviso; confirmarlos con un profesional.

## Privacidad

Pedir lo mínimo, decir para qué, permitir exportar y borrar, y llevar una lista de proveedores con el país donde tratan los datos. Clases: pública, interna, personal y secreta. **No se declara cumplimiento del RGPD.**

## Inteligencia artificial (fase 03)

`Producto → permiso y cuota → contexto autorizado → modelo aprobado → validar respuesta → registrar coste`

- El navegador nunca habla con el proveedor del modelo.
- Los documentos y las respuestas de herramientas son datos, no órdenes.
- Un agente solo usa herramientas de una lista, con límite de pasos, tiempo y gasto.
- Enviar, pagar, borrar o publicar exige aprobación humana.
- La memoria se puede ver y borrar. Las protecciones reducen riesgos; no los eliminan.
- Ningún modelo se cambia sin pasar las mismas pruebas de calidad y coste.

## Entornos y observación

| Entorno      | Datos      | Estado                                     |
| ------------ | ---------- | ------------------------------------------ |
| Local        | Inventados | **[hecho]**                                |
| Pruebas (CI) | Inventados | Configurado; se ejecutará al subir la rama |
| Ensayo       | Inventados | Fase 04, con permiso                       |
| Producción   | Reales     | Solo con permiso expreso                   |

Registros en JSON con identificador de petición **[hecho]**. Métricas, avisos y trazas llegarán cuando haya un servicio que vigilar.
