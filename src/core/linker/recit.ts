import { detectEntityReferences, type LinkableEntity } from "./detect";

/**
 * V3.2-120 (ADR 0129) — les noms cités par le récit du solo deviennent des liens.
 *
 * Fonction pure, appelée À L'AFFICHAGE, dans le fil : le journal garde le
 * texte nu, et un texte ancien se relie tout seul quand une fiche est
 * découverte ou renommée. L'index ne contient QUE les fiches que la personne
 * qui joue peut déjà ouvrir (l'onglet Wiki de la colonne Monde) : c'est lui,
 * et lui seul, qui garantit qu'un lien ne révèle rien (règle 5).
 *
 * S'appuie sur le détecteur du wiki (`detectEntityReferences`), plus trois
 * garde-fous propres au récit, qui est écrit par un modèle et non relu :
 * - nom propre seulement : le passage trouvé doit porter une majuscule ;
 * - un nom à article (« Le Fanal ») se cherche aussi sans lui (« du Fanal ») ;
 * - un passage qui désigne deux fiches reste du texte : ne pas lier plutôt
 *   que mal lier.
 * Et une seule mention liée par fiche et par paragraphe.
 */

export interface FicheConnue {
  id: string;
  name: string;
  aliases: string[];
  slug: string;
}

/** Un morceau du texte : nu, ou lié à une fiche par son `slug`. Mis bout à bout, les morceaux redonnent le texte. */
export type MorceauDeRecit = { texte: string; slug?: undefined } | { texte: string; slug: string; entityId: string };

/** « Le », « La », « Les », « L' » (apostrophe droite ou typographique) en tête d'un nom. */
const ARTICLE = /^(?:(?:le|la|les)\s+|l['’]\s*)/iu;
const MAJUSCULE = /\p{Lu}/u;

/** Le nom sans son article, s'il en a un et qu'il reste un nom propre derrière ; sinon `null`. */
function sansArticle(nom: string): string | null {
  const m = ARTICLE.exec(nom);
  if (!m) return null;
  const reste = nom.slice(m[0].length).trim();
  return reste.length > 0 && MAJUSCULE.test(reste[0]) ? reste : null;
}

/** Les termes cherchés pour une fiche : nom, alias, et leur forme sans article — sans doublon ni terme vide. */
function termes(fiche: FicheConnue): string[] {
  const bruts = [fiche.name, ...fiche.aliases].map((t) => t.trim()).filter((t) => t.length > 0);
  const tous = bruts.flatMap((t) => {
    const court = sansArticle(t);
    return court ? [t, court] : [t];
  });
  return [...new Set(tous)];
}

export function lierRecit(texteBrut: string, index: readonly FicheConnue[]): MorceauDeRecit[] {
  // NFC : le détecteur rend des positions dans le texte normalisé NFC.
  const texte = texteBrut.normalize("NFC");
  if (texte.length === 0) return [];
  if (index.length === 0) return [{ texte }];

  const parId = new Map(index.map((f) => [f.id, f]));
  const entites: LinkableEntity[] = index.map((f) => {
    const [name, ...aliases] = termes(f);
    return { id: f.id, name: name ?? "", aliases };
  });

  const dejaLiees = new Set<string>();
  const morceaux: MorceauDeRecit[] = [];
  let curseur = 0;
  for (const ref of detectEntityReferences(texte, entites)) {
    const ids = new Set(ref.candidates.map((c) => c.entityId));
    if (ids.size !== 1) continue; // ambigu : du texte
    if (!MAJUSCULE.test(ref.matchedText)) continue; // nom commun : du texte
    const [id] = ids;
    const fiche = parId.get(id);
    if (!fiche || dejaLiees.has(id)) continue;
    dejaLiees.add(id);
    if (ref.start > curseur) morceaux.push({ texte: texte.slice(curseur, ref.start) });
    morceaux.push({ texte: ref.matchedText, slug: fiche.slug, entityId: id });
    curseur = ref.end;
  }
  if (curseur < texte.length) morceaux.push({ texte: texte.slice(curseur) });
  return morceaux;
}
