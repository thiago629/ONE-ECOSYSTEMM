import type { Route } from './server.ts';

const docs: Record<string, [summary: string, search?: true]> = {
  '/robots': ['Robots del taller', true],
  '/robots/:id': ['Ficha de un robot con sus reparaciones'],
  '/tasks': ['Tareas'],
  '/notes': ['Notas', true],
  '/notes/:id': ['Una nota completa'],
  '/projects': ['Proyectos y su avance'],
  '/contacts': ['Clientes y proveedores', true],
  '/deals': ['Ventas'],
};

/** Sale de las rutas que de verdad admiten clave: no se puede documentar algo que no existe. */
export function describeApi(routes: Route[], origin: string) {
  const parameter = (name: string, where: 'path' | 'query') => ({
    name,
    in: where,
    required: where === 'path',
    schema: { type: 'string' },
  });
  const paths = routes
    .filter((route) => route.key)
    .map((route) => {
      const path = route.path.split(' ')[1] ?? '';
      const [summary = '', search] = docs[path.replace('/v1/orgs/:org', '')] ?? [];
      const names = [...path.matchAll(/:(\w+)/g)].map(([, name]) => parameter(name ?? '', 'path'));
      return [
        path.replace(/:(\w+)/g, '{$1}'),
        {
          get: {
            summary,
            parameters: [...names, ...(search ? [parameter('q', 'query')] : [])],
            responses: {
              200: { description: 'Datos en JSON' },
              401: { description: 'La clave no vale' },
              404: { description: 'No existe o no tienes acceso' },
            },
          },
        },
      ];
    });
  return {
    openapi: '3.1.0',
    info: { title: 'API de ONE', version: '1', description: 'Solo lectura, con clave.' },
    servers: [{ url: origin }],
    security: [{ clave: [] }],
    components: { securitySchemes: { clave: { type: 'http', scheme: 'bearer' } } },
    paths: Object.fromEntries(paths),
  };
}
