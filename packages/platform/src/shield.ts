import { type Actor, audit, type Core, notFound, text, uuid } from '@one/core';
import type { Sql } from '@one/database';
import { oneOf, room } from './shared.ts';

const KINDS = [
  'web',
  'app',
  'api',
  'server',
  'database',
  'storage',
  'repository',
  'account',
  'integration',
  'agent',
  'device',
] as const;
const DATA = ['public', 'internal', 'confidential', 'sensitive', 'critical'] as const;
const DAYS_VALID = 180;

/** El estado sale de lo que consta. No existe «protegido»: como mucho, revisado hace poco y sin fallos abiertos. */
export function stateOf(
  asset: { reviewedAt: Date | null; open: number; serious: number },
  now: Date,
): 'vulnerable' | 'partial' | 'reviewed' | 'review' | 'unknown' {
  if (asset.serious > 0) return 'vulnerable';
  if (!asset.reviewedAt) return 'unknown';
  if (now.getTime() - asset.reviewedAt.getTime() > DAYS_VALID * 86_400_000) return 'review';
  return asset.open > 0 ? 'partial' : 'reviewed';
}

/** ONE SHIELD: inventario de activos y seguimiento de fallos de seguridad. */
export function createShield({ access, now }: Core) {
  const manage = <T>(actor: Actor, org: string, work: (sql: Sql) => Promise<T>) =>
    access.run(actor, org, 'security.manage', work);
  return {
    assets: (actor: Actor, org: string) =>
      manage(actor, org, async (sql) => {
        const rows = await sql<{
          id: string;
          name: string;
          kind: string;
          exposure: string;
          data: string;
          owner: string;
          evidence: string;
          reviewedAt: Date | null;
          open: number;
          serious: number;
        }>(
          `SELECT a.id, a.name, a.kind, a.exposure, a.data, coalesce(n.name, 'Sin responsable') AS owner,
             a.evidence, a.reviewed_at AS "reviewedAt", count(f.id)::int AS open,
             count(f.id) FILTER (WHERE f.severity IN ('high', 'critical'))::int AS serious
           FROM platform.shield_assets a LEFT JOIN core.member_names() n ON n.user_id = a.owner_id
             LEFT JOIN platform.shield_findings f ON f.asset_id = a.id AND f.status = 'open'
           GROUP BY a.id, n.name ORDER BY a.seq`,
        );
        return rows.map((row) => ({ ...row, state: stateOf(row, now()) }));
      }),
    addAsset: (
      actor: Actor,
      org: string,
      input: { name?: unknown; kind?: unknown; exposure?: unknown; data?: unknown },
    ) =>
      manage(actor, org, async (sql) => {
        await room(sql, 'shield_assets', 500);
        const [row] = await sql<{ id: string }>(
          'INSERT INTO platform.shield_assets(organization_id, name, kind, exposure, data, owner_id) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
          [
            org,
            text(input.name, 'Nombre', 120),
            oneOf(input.kind, KINDS, 'Tipo'),
            oneOf(input.exposure, ['public', 'private'], 'Exposición'),
            oneOf(input.data, DATA, 'Datos'),
            actor.userId,
          ],
        );
        return { id: row?.id ?? '' };
      }),
    /** Sin explicar qué se comprobó, no cuenta como revisado. */
    review: (actor: Actor, org: string, id: string, evidence: unknown) =>
      manage(actor, org, async (sql) => {
        const rows = await sql(
          'UPDATE platform.shield_assets SET evidence = $2, reviewed_at = $3, reviewed_by = $4 WHERE id = $1 RETURNING id',
          [uuid(id), text(evidence, 'Qué se ha comprobado', 1000), now(), actor.userId],
        );
        if (rows.length === 0) throw notFound();
        await audit(sql, { actor: actor.userId, org, action: 'asset.reviewed', target: id });
      }),
    findings: (actor: Actor, org: string) =>
      manage(actor, org, (sql) =>
        sql<{
          id: string;
          title: string;
          severity: string;
          source: string;
          status: string;
          evidence: string;
          asset: string;
          at: Date;
        }>(
          `SELECT f.id, f.title, f.severity, f.source, f.status, f.evidence, a.name AS asset, f.found_at AS at
           FROM platform.shield_findings f JOIN platform.shield_assets a ON a.id = f.asset_id
           ORDER BY f.status <> 'open', array_position(ARRAY['critical', 'high', 'medium', 'low'], f.severity), f.seq DESC LIMIT 200`,
        ),
      ),
    addFinding: (
      actor: Actor,
      org: string,
      input: { asset?: unknown; title?: unknown; severity?: unknown; source?: unknown },
    ) =>
      manage(actor, org, async (sql) => {
        await room(sql, 'shield_findings', 2000);
        const asset = uuid(input.asset);
        const found = await sql('SELECT 1 FROM platform.shield_assets WHERE id = $1', [asset]);
        if (found.length === 0) throw notFound();
        const [row] = await sql<{ id: string }>(
          'INSERT INTO platform.shield_findings(organization_id, asset_id, title, severity, source, found_at) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
          [
            org,
            asset,
            text(input.title, 'Qué falla', 200),
            oneOf(input.severity, ['low', 'medium', 'high', 'critical'], 'Gravedad'),
            text(input.source, 'Cómo se ha encontrado', 200),
            now(),
          ],
        );
        await audit(sql, {
          actor: actor.userId,
          org,
          action: 'finding.opened',
          target: row?.id ?? '',
        });
        return { id: row?.id ?? '' };
      }),
    /** Corregido o aceptado, siempre diciendo con qué prueba o por qué. */
    resolve: (
      actor: Actor,
      org: string,
      id: string,
      input: { status?: unknown; evidence?: unknown },
    ) =>
      manage(actor, org, async (sql) => {
        const status = oneOf(input.status, ['fixed', 'accepted'], 'Resultado');
        const rows = await sql(
          "UPDATE platform.shield_findings SET status = $2, evidence = $3, resolved_at = $4, resolved_by = $5 WHERE id = $1 AND status = 'open' RETURNING id",
          [uuid(id), status, text(input.evidence, 'Prueba o motivo', 1000), now(), actor.userId],
        );
        if (rows.length === 0) throw notFound();
        await audit(sql, { actor: actor.userId, org, action: `finding.${status}`, target: id });
      }),
  };
}
