# Modelo de negocio y competencia

Consultado el 29-12-2026. Los precios vienen de comparadores, no de las webs oficiales: hay que confirmarlos antes de decidir.

## Quién paga

| Modelo                  | Quién paga             | Riesgo principal                | ¿Cuándo?              |
| ----------------------- | ---------------------- | ------------------------------- | --------------------- |
| Suscripción de empresa  | Taller, tienda, equipo | Que no lo usen cada semana      | **Primero**           |
| Suscripción personal    | Usuario                | Coste de captación y bajas      | Fase 06               |
| Consumo de IA           | Quien la usa           | Que el coste supere al precio   | Fase 03, con topes    |
| API de pago             | Desarrollador          | Soporte y abuso                 | Fase 09               |
| Comisión de marketplace | Vendedor               | No hay marketplace sin clientes | Después de la fase 09 |

La suscripción (qué se paga) y los derechos (qué se puede usar) van separados: un pago fallido no borra datos ni corta el acceso de golpe.

## Escenarios del primer producto

**Son cuentas con supuestos inventados para comparar, no previsiones.** Supuestos: 49 €/mes sin IVA, 5 € de coste variable por cliente, y los costes fijos de la tabla. No incluyen sueldos, impuestos ni captación.

| Escenario   | Clientes | Ingreso al mes | Coste variable | Coste fijo | Queda al mes |
| ----------- | -------- | -------------- | -------------- | ---------- | ------------ |
| Conservador | 20       | 980 €          | 100 €          | 150 €      | 730 €        |
| Intermedio  | 150      | 7.350 €        | 750 €          | 1.000 €    | 5.600 €      |
| Ambicioso   | 1.700    | 83.300 €       | 8.500 €        | 15.000 €   | 59.800 €     |

Con 150 € fijos se cubren gastos con 4 clientes: 150 ÷ (49 − 5) = 3,4.

## Competencia del primer producto

| Alternativa                                                                               | Qué hace                      | Precio encontrado       |
| ----------------------------------------------------------------------------------------- | ----------------------------- | ----------------------- |
| [RepairDesk](https://www.capterra.com/p/146659/RepairDesk/pricing/)                       | Gestión completa de talleres  | 99 y 149 $/mes          |
| [RepairShopr](https://www.capterra.com/p/133945/RepairShopr/pricing/)                     | Gestión completa de talleres  | Desde 59,99 $/mes       |
| [Orderry](https://hackceleration.com/es/labs/mejor/programa-gestion-talleres-mecanicos)   | Gestión de talleres           | Desde 39 $/mes          |
| [SAT Talleres de a3ERP](https://www.wolterskluwer.com/es-es/solutions/a3erp/sat-talleres) | Órdenes de trabajo en español | No publicado            |
| Papel, Excel y WhatsApp                                                                   | Lo que ya conocen             | Gratis                  |
| Apps de cada marca                                                                        | Estado de su propio robot     | Suelen ir incluidas [H] |

**Lectura crítica:** por 39–60 $ ya existen programas que gestionan el taller entero. Pedir 49 € solo por un historial es difícil. Vértebra tiene que ahorrar tiempo desde el primer día o funcionar junto al programa que ya usan.

## Competencia de las divisiones

Sirve de orientación; hay que investigarla a fondo al abrir cada fase [H].

| División        | Referentes                           | Barrera                     | Posible hueco                                |
| --------------- | ------------------------------------ | --------------------------- | -------------------------------------------- |
| IA              | OpenAI, Anthropic, Google; LangChain | Capital y datos             | IA con permisos dentro de nuestros productos |
| Cloud           | AWS, Vercel, Coolify                 | Escala                      | Solo uso interno al principio                |
| Seguridad       | Okta, Snyk, Wazuh                    | Confianza y certificaciones | Solo uso interno al principio                |
| Productividad   | Notion, Todoist, Google Workspace    | Costumbre                   | Sectores pequeños mal atendidos              |
| Educación       | Moodle, Khan Academy, Duolingo       | Contenido                   | Tutor que cita sus fuentes                   |
| Creatividad     | Adobe, Canva, CapCut, Blender        | Años de desarrollo          | Flujos concretos para un oficio              |
| Comunicación    | WhatsApp, Slack, Discord             | Efecto red                  | Dentro de otros productos, no suelta         |
| Desarrolladores | Stripe, Twilio, Zapier               | Hace falta una API deseada  | Cuando haya clientes                         |

## Hechos de mercado

- **[V]** En 2025 se vendieron unos 34,2 millones de robots de consumo, un 37 % más, según la [IFR](https://ifr.org/news/global-sales-of-professional-service-robots-surge-24-percent/). Es una estimación mundial, no el mercado de Vértebra.
- **[V]** La directiva europea de reparación debía aplicarse desde el [31-07-2026](https://commission.europa.eu/law/law-topic/consumer-protection-law/directive-repair-goods_en). En octubre se informó de un [expediente contra España](https://euroweeklynews.com/2026/10/18/eu-offers-extra-year-of-warranty-on-phones-but-spain-faces-delays/) por no comunicar la adaptación completa.
- **[V]** El reglamento de aspiradores [666/2013](https://www.legislation.gov.uk/eur/2013/666/data.html) **excluye los robots**. No podemos decir que la ley obligue a reparar robots aspiradores.
- **[V]** El [pasaporte digital de producto](https://single-market-economy.ec.europa.eu/single-market/digital-product-passport_en) de la UE empieza con ciertas baterías el 18-02-2027. Puede ayudar, o hacer que las marcas ofrezcan parte de nuestra ficha.

## Antes de cobrar desde España

Consultar con profesionales: forma de la empresa y edad para contratar, IVA y ventas a otros países, facturación electrónica, condiciones, desistimiento, RGPD y contratos con proveedores. **No se afirma cumplimiento legal.**
