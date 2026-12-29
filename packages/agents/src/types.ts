import type { Actor } from '@one/core';
import type { Agent } from './roster.ts';
import type { Item, Level } from './web.ts';

export interface Finding {
  /** Igual mientras el problema sea el mismo: así no se repite. */
  key: string;
  severity: 'high' | 'medium' | 'info';
  title: string;
  detail?: string;
  href?: string;
}
export interface Outcome {
  summary: string;
  /** Qué se ha mirado. Sin pruebas, el trabajo no se verifica. */
  evidence: string[];
  findings?: Finding[];
  sources?: (Item & { level: Level })[];
}
export interface ToolContext {
  actor: Actor;
  org: string;
  on: string;
  agent: Agent;
  taskId: string;
  now: Date;
  /** Cuenta la consulta y se detiene si se llega al límite diario. */
  spend(kind: 'requests' | 'paid' | 'model'): Promise<void>;
}
export interface Tool {
  id: string;
  does: string;
  risk: 'read' | 'write' | 'web' | 'model';
  /** Nivel de internet que exige. */
  web?: 1 | 2 | 3;
  run(context: ToolContext): Promise<Outcome>;
}
/** Límite diario: el trabajo no falla, espera a mañana. */
export class LimitReached extends Error {
  override name = 'LimitReached';
}
