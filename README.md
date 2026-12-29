![ONE ECOSYSTEM](apps/web/public/marca.jpg)

# ONE ECOSYSTEM

Base tecnológica común para crear productos digitales conectados.

**Estado:** funciona en un ordenador, con datos de ejemplo. No está publicado ni listo para clientes: ver el [informe](docs/project/PHASE-02-10-REPORT.md).

```
npm install
npm run check
npm run demo
```
Con el servidor en marcha, abre `http://localhost:3000` (no `127.0.0.1`: por seguridad solo se admite la dirección configurada). Necesita Node.js 24. La cuenta de ejemplo está en `apps/api/src/demo.ts` y solo existe en tu ordenador. `npm start` arranca sin datos de ejemplo.

Los datos se guardan en `.data/`, que no va a GitHub: base de datos, archivos cifrados, clave local, correos sin enviar y copias diarias.

- [Estado del proyecto](PROJECT-STATE.md)
- [La compañía](docs/company/COMPANY-CHARTER.md) · [Negocio y competencia](docs/company/BUSINESS-MODEL.md)
- [Motores](docs/master/ENGINE-MASTER-CATALOG.md) · [Productos](docs/master/PRODUCT-MASTER-CATALOG.md) · [Primer producto](docs/products/FIRST-PRODUCT-RECOMMENDATION.md)
- [Arquitectura](docs/architecture/SYSTEM-ARCHITECTURE.md) · [Decisiones técnicas](docs/architecture/ADR/DECISIONS.md) · [Normas](docs/engineering/STANDARDS.md)
- [Decisiones pendientes y riesgos](docs/project/OPEN-DECISIONS.md) · Informes de las [fases 00 y 01](docs/project/PHASE-00-01-REPORT.md) y [02 a 10](docs/project/PHASE-02-10-REPORT.md)
- [Prompts originales](MASTER-PROMPTS/README.md)
