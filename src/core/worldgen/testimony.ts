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
 * **Les personnages du wiki** sont aussi des absents (choix de l'auteur,
 * 2026-12-05) : ceux qu'on a écrits à la main, pas seulement les notables
 * tirés. Ceux qui vivent ou travaillent dans la ville passent avant les
 * notables ordinaires ; les autres ferment la liste.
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
  /** L'identifiant donné à la narration : la page de la personne si elle en a une, sinon `notable:<ville>:<rang>`. */
  id: string;
  /** Le notable tiré qu'elle est, ou le proche calculé d'un présent (`kin:`, V4-238) ; `null` pour un personnage écrit dans le wiki. */
  notableId: string | null;
  label: string;
  /** V4-22 — une personnalité publique : tout le monde sait où la trouver. */
  enVue?: true;
  /** V4-22 — elle vit ou travaille dans la ville. */
  deLaVille?: true;
  /** V4-22 — le présent dont elle est la proche. */
  deQui?: string;
}

/** Un personnage du wiki (ni le personnage joué, ni une page de notable). */
export interface PersonneDuWiki {
  id: string;
  name: string;
}

/**
 * Les absents dont on peut parler, dans l'ordre : les personnalités publiques,
 * les personnages du wiki rattachés à la ville, les autres notables, puis les
 * autres personnages du wiki. Jamais un présent, jamais deux fois la même page.
 */
export function absentsDeLaVille(params: {
  notables: readonly Notable[];
  pages: ReadonlyMap<string, string>;
  presents: ReadonlySet<string>;
  wiki?: readonly PersonneDuWiki[];
  /** Les personnages du wiki qui vivent ou travaillent dans la ville. */
  wikiDeLaVille?: ReadonlySet<string>;
}): Absent[] {
  const publics = new Set(figuresPubliques(params.notables).map((n) => n.id));
  const notable = (n: Notable): Absent => ({ id: params.pages.get(n.id) ?? n.id, notableId: n.id, label: n.label, deLaVille: true, ...(publics.has(n.id) ? { enVue: true as const } : {}) });
  const pagesDeNotables = new Set(params.pages.values());
  const wiki = (params.wiki ?? []).filter((p) => !pagesDeNotables.has(p.id)).map((p): Absent => ({ id: p.id, notableId: null, label: p.name, ...(params.wikiDeLaVille?.has(p.id) ? { deLaVille: true as const } : {}) }));
  const deLaVille = (a: Absent) => params.wikiDeLaVille?.has(a.id) ?? false;
  const ordre = [
    ...params.notables.filter((n) => publics.has(n.id)).map(notable),
    ...wiki.filter(deLaVille),
    ...params.notables.filter((n) => !publics.has(n.id)).map(notable),
    ...wiki.filter((a) => !deLaVille(a)),
  ];
  return ordre.filter((a) => !params.presents.has(a.id)).slice(0, ABSENTS_MAX);
}

interface Lien {
  source_entity_id: string;
  target_entity_id: string;
}

/**
 * Les personnes rattachées à la ville : un lien `located_in` ou `works_at`
 * (`liens`) vers la ville ou un lieu qui en fait partie, à toute profondeur
 * de l'arbre `part_of` (`partOf` : la source fait partie de la cible).
 */
export function rattachesALaVille(cityId: string, partOf: readonly Lien[], liens: readonly Lien[]): Set<string> {
  const lieux = new Set([cityId]);
  const file = [cityId];
  while (file.length > 0) {
    const ici = file.shift()!;
    for (const e of partOf) {
      if (e.target_entity_id === ici && !lieux.has(e.source_entity_id)) {
        lieux.add(e.source_entity_id);
        file.push(e.source_entity_id);
      }
    }
  }
  return new Set(liens.filter((l) => lieux.has(l.target_entity_id)).map((l) => l.source_entity_id));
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

/** Le bloc public où s'alignent les témoignages d'une page. */
export const TEMOIGNAGES_LABEL = "Témoignages";

/** La phrase notée sur la page : attribuée, entre guillemets. */
export function segmentDeTemoignage(informant: string, claim: string): string {
  return `Selon ${informant} : « ${claim.trim()} »`;
}
