import "server-only";
import type { Point } from "@/src/core/rules/geometry";
import type { AnnonceDeDeplacement } from "@/src/core/rules/annonceDeDeplacement";
import { pousserSansMurs, sensDe } from "@/src/core/rules/deplacementForce";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { engineSigningKeyFromEnv } from "@/src/server/services/engineSigning";
import { signerPlacement } from "@/src/server/services/jetonsDeDeplacement";

const pos = (l: CombatParticipantRow): Point | null => (l.pos_x !== null && l.pos_y !== null ? { x: Number(l.pos_x), y: Number(l.pos_y) } : null);

/**
 * V4-147 (esquisse A) — l'annonce d'une poussée ou d'une traction à la table
 * pour une cible donnée (Vague tonnante ratée, Décharge répulsive) : la place
 * se calcule dans le plan ouvert de la table quand les deux jetons y sont, et
 * se signe pour « Placer les jetons » ; sinon l'annonce seule. Rien n'est écrit.
 */
export function annonceDePoussee(p: {
  combatId: string;
  lignes: readonly CombatParticipantRow[];
  cibleId: string;
  sourceId: string | null;
  sourceLabel?: string;
  metres: number;
  direction: "away" | "toward";
  cause: string;
}): AnnonceDeDeplacement | null {
  const cible = p.lignes.find((l) => l.id === p.cibleId);
  if (!cible) return null;
  const source = p.sourceId ? (p.lignes.find((l) => l.id === p.sourceId) ?? null) : null;
  const sens = sensDe(p.direction);
  const at: Record<string, Point> = {};
  for (const l of p.lignes) {
    const q = pos(l);
    if (q) at[l.id] = q;
  }
  const r = source ? pousserSansMurs({ at, sourceId: source.id, cibleId: cible.id, metres: p.metres, sens }) : null;
  const nomSource = source?.label ?? p.sourceLabel;
  return {
    cause: p.cause,
    cible: cible.label,
    metres: r ? r.metres : p.metres,
    sens,
    ...(nomSource ? { source: nomSource } : {}),
    ...(r?.arrete ? { note: "un obstacle l'arrête" } : {}),
    ...(r && r.metres > 0 ? { placement: signerPlacement({ combatId: p.combatId, participantId: cible.id, point: r.point }, engineSigningKeyFromEnv()) } : {}),
  };
}
