import { z } from "zod";
import type { Notable } from "../intrigues/notables";

/**
 * V3.2-38 — Les absents (`specs/vie-du-monde.md` §3.1).
 *
 * **Les personnalités publiques** : le noble et le prêtre en chef de chaque
 * ville (ses deux premiers notables, toujours tirés), connus de nom de
 * quiconque y arrive (découverte `mentioned`).
 *
 * **Un informateur peut parler d'un absent.** La narration désigne, dans une
 * liste fermée, l'absent dont un présent parle (un notable de la ville, sous
 * sa page quand il en a une) et ce qu'il en dit. Le moteur lui donne une page
 * s'il n'en a pas et y note ce qui a été dit comme un **témoignage attribué**
 * (« selon Mabelle : … »), jamais comme un fait. La vérité reste celle de la
 * simulation (sa routine, son régime) : le joueur la découvre en allant voir.
 *
 * Module PUR.
 */

/** Les archétypes des personnalités publiques, parmi les notables. */
const ARCHETYPES_PUBLICS = ["noble", "pretre"] as const;

/** Au plus vingt-quatre absents dans la liste du tour : le contexte d'un modèle local est compté. */
export const ABSENTS_MAX = 24;

export function figuresPubliques(notables: readonly Notable[]): Notable[] {
  return ARCHETYPES_PUBLICS.map((a) => notables.find((n) => n.archetype === a)).filter((n): n is Notable => n !== undefined);
}

export interface Absent {
  /** L'identifiant donné à la narration : la page du notable s'il en a une, sinon `notable:<ville>:<rang>`. */
  id: string;
  notableId: string;
  label: string;
}

/** Les notables de la ville qui ne sont pas là, dans l'ordre (les personnalités publiques d'abord). */
export function absentsDeLaVille(params: { notables: readonly Notable[]; pages: ReadonlyMap<string, string>; presents: ReadonlySet<string> }): Absent[] {
  return params.notables
    .map((n) => ({ id: params.pages.get(n.id) ?? n.id, notableId: n.id, label: n.label }))
    .filter((a) => !params.presents.has(a.id))
    .slice(0, ABSENTS_MAX);
}

export const zTemoignagePropose = z.object({
  informant_id: z.string().min(1),
  about_id: z.string().min(1),
  claim: z.string().trim().min(1).max(200),
});
export type TemoignagePropose = z.infer<typeof zTemoignagePropose>;

export type RefusTemoignage = "informateur_inconnu" | "absent_inconnu";

export function validerTemoignage(
  p: TemoignagePropose,
  ctx: { informants: readonly string[]; absents: readonly Absent[] }
): { ok: true; absent: Absent } | { ok: false; raison: RefusTemoignage } {
  if (!ctx.informants.includes(p.informant_id)) return { ok: false, raison: "informateur_inconnu" };
  const absent = ctx.absents.find((a) => a.id === p.about_id);
  if (!absent) return { ok: false, raison: "absent_inconnu" };
  return { ok: true, absent };
}

/** La phrase notée sur la page : attribuée, entre guillemets. */
export function segmentDeTemoignage(informant: string, claim: string): string {
  return `Selon ${informant} : « ${claim.trim()} »`;
}
