import type { RuleEntryDetail } from "@/src/server/services/rules";

/**
 * V4-164 — la lecture d'une fiche de règle pour la fiche courte : la route de
 * fenêtre qui existe déjà (`/api/worlds/<monde>/regles/<clé>/window`), une
 * seule fois par fiche et par visite de l'écran (docs/QUOTAS.md : aucune
 * lecture à l'avance, la fiche déjà lue n'est pas redemandée).
 *
 * Le cache vit dans le navigateur seulement (docs/CABLAGE.md, réflexe 7) ; une
 * lecture en échec n'y reste pas, pour qu'un second geste réessaie.
 */
const dejaLues = new Map<string, Promise<RuleEntryDetail>>();

async function lire(worldSlug: string, cle: string, id: string): Promise<RuleEntryDetail> {
  try {
    const res = await fetch(`/api/worlds/${encodeURIComponent(worldSlug)}/regles/${encodeURIComponent(cle)}/window`);
    if (!res.ok) throw new Error(`fiche courte : ${res.status}`);
    return (await res.json()) as RuleEntryDetail;
  } catch (erreur) {
    dejaLues.delete(id);
    throw erreur;
  }
}

export function chargerFicheCourte(worldSlug: string, cle: string): Promise<RuleEntryDetail> {
  const id = `${worldSlug}/${cle}`;
  const connue = dejaLues.get(id);
  if (connue) return connue;
  const lecture = lire(worldSlug, cle, id);
  dejaLues.set(id, lecture);
  return lecture;
}
