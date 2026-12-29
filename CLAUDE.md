# ONE ECOSYSTEM

Compañía de tecnología propia: ONE CORE, ocho divisiones y productos conectados. Responde en español sencillo.

## Al empezar

1. Lee solo `PROJECT-STATE.md`. Abre otro documento si la tarea lo necesita.
2. De `MASTER-PROMPTS/`, abre únicamente el de la fase aprobada.
3. Usa ECC: `/ecc:plan` y `tdd-workflow` para motores, `frontend-design-direction` para diseño, `security-review` antes de publicar. Dos skills como máximo. Si no está instalado, dilo y para.

## Reglas

- Una fase cada vez. **No empieces la siguiente sin un sí del fundador.**
- Primero la prueba que falla, después el código. Nada está hecho sin `npm run check` en verde.
- No dupliques motores: mira `catalog/engines.json`. Tras cambiarlo, `npm run catalog`.
- No crees carpetas, documentos ni pantallas vacías o simuladas.
- Permisos siempre en el servidor. Los datos de una organización nunca llegan a otra.
- No inventes clientes, cifras ni resultados. Separa hechos de hipótesis.
- Sin permiso expreso: no publicar, no gastar, no cobrar, no usar datos reales, no subir a GitHub.
- Claves solo en `.env`. Nada de criptografía propia.
- No lances subagentes salvo petición. Respuestas cortas.

## Al terminar

Actualiza `PROJECT-STATE.md`: qué se hizo, qué se probó y qué sigue.
