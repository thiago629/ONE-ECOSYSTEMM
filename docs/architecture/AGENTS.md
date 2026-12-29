# Agentes y ONE HQ

## Qué es

106 agentes con ficha propia: 10 centrales y 12 en cada departamento. Las fichas están en `packages/agents/data/`. **96 tienen un trabajo que se ejecuta de verdad; 10 dicen qué motor les falta** y no se pueden encender.

No son modelos de lenguaje. Cada uno usa una herramienta programada que mira datos reales y devuelve resumen, pruebas, hallazgos y fuentes. Con un modelo local (`ONE_AI_MODEL`) también escriben borradores, siempre marcados como «sin comprobar»; con un modelo real aún no se ha probado.

## Cómo trabaja

1. **Origen:** horario, evento interno, encargo tuyo o propuesta de otro agente. El mismo trabajo no se abre dos veces.
2. **Cola:** cuatro a la vez por organización y uno por agente, por prioridad. Un trabajo espera a los que necesita.
3. **Ejecución:** 60 segundos y 3 intentos, con espera creciente. Si el programa se cierra, el trabajo se recupera al volver. Los turnos perdidos se hacen una sola vez.
4. **Resultado:** «verificado» solo si trae pruebas. Eso confirma que se hizo la revisión, no que el resultado sea perfecto.
5. **Hallazgos:** no se repiten y se cierran solos. Los importantes avisan una vez.

## Seguridad

- Apagados de fábrica. Al encender empieza un piloto de 10. Internet se permite aparte.
- Solo administradores y propietario. Los agentes trabajan con los permisos de quien los enciende; si pierde el acceso, se apagan.
- Cada agente tiene su lista de herramientas y su nivel de internet, y el servidor los comprueba en cada uso.
- La única acción que cambia datos es crear una tarea, y espera tu sí.
- El registro de actividad no se puede editar desde la aplicación. Se borra a los 90 días.
- Privacidad: no se leen mensajes ni la bóveda, y el aviso de datos personales no copia el dato.

## Internet

- Solo `https` y direcciones públicas, comprobadas al conectar. Máximo 3 redirecciones, 15 segundos y 600 KB. Se respeta `robots.txt` al leer páginas.
- El texto de internet es siempre un dato, nunca una orden. Los textos sospechosos se marcan, pero ese filtro no lo detecta todo.
- Buscadores: Wikipedia y Crossref, gratis. Brave, con tu clave y de pago; su conexión no se ha probado con una clave real.
- **Google no:** no se leen sus páginas de resultados sin permiso, y su API de búsqueda está cerrada a clientes nuevos.

## Límites conocidos

- Trabajan mientras el programa está abierto. **No es un servicio 24/7:** haría falta un servidor permanente y un periodo de observación.
- Un solo proceso hace el trabajo. Para varios servidores habrá que añadir reserva de cola en PostgreSQL.
- Las fuentes se guardan con título, resumen y fecha; nadie las ha leído ni contrastado.
