/** Lo que se anuncia. Los mensajes privados no: hasta saber que existen sería contar algo. */
const TOPICS = ['channels', 'tasks', 'projects', 'notes', 'appointments', 'comments'];
const MAX_PER_PERSON = 10;

export interface Listener {
  send(topic: string): void;
  close(): void;
}

/** Avisa a las pantallas abiertas de que algo cambió. Nunca envía el contenido. */
export function createLive() {
  const orgs = new Map<string, Map<Listener, string>>();
  return {
    join(org: string, person: string, listener: Listener): () => void {
      const listeners = orgs.get(org) ?? new Map<Listener, string>();
      orgs.set(org, listeners);
      const mine = [...listeners].filter(([, owner]) => owner === person);
      const [oldest] = mine[0] ?? [];
      if (oldest && mine.length >= MAX_PER_PERSON) {
        listeners.delete(oldest);
        oldest.close();
      }
      listeners.set(listener, person);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && orgs.get(org) === listeners) orgs.delete(org);
      };
    },
    publish(path: string, org: string | undefined): void {
      const topic = path.split('/')[4] ?? '';
      if (!org || !TOPICS.includes(topic)) return;
      for (const listener of orgs.get(org)?.keys() ?? []) listener.send(topic);
    },
    close(): void {
      for (const listeners of [...orgs.values()])
        for (const listener of [...listeners.keys()]) listener.close();
    },
  };
}
