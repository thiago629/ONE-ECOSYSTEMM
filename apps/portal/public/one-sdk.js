/**
 * Cliente de la API de ONE para Node 18 o superior. Solo lectura, como las claves.
 * No lo uses dentro de una página web: cualquiera podría ver tu clave.
 */
export class One {
  #key;
  constructor({ url, key, organization }) {
    this.base = `${url.replace(/\/+$/, '')}/v1/orgs/${encodeURIComponent(organization)}`;
    this.#key = key;
  }
  async get(path, query = {}) {
    const search = new URLSearchParams(Object.entries(query).filter(([, value]) => value));
    const response = await fetch(`${this.base}${path}${search.size ? `?${search}` : ''}`, {
      headers: { authorization: `Bearer ${this.#key}` },
      signal: AbortSignal.timeout(15_000),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      const error = new Error(body?.error?.message ?? `Error ${response.status}`);
      throw Object.assign(error, { status: response.status, code: body?.error?.code });
    }
    return body;
  }
  tasks = () => this.get('/tasks');
  projects = () => this.get('/projects');
  notes = (q) => this.get('/notes', { q });
  note = (id) => this.get(`/notes/${encodeURIComponent(id)}`);
  robots = (q) => this.get('/robots', { q });
  robot = (id) => this.get(`/robots/${encodeURIComponent(id)}`);
  contacts = (q) => this.get('/contacts', { q });
  deals = () => this.get('/deals');
}
