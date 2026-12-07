import { nomsDitsDans } from "../ai/nomRevele";
import { graineCalculee } from "./sceneLife";
import { textNamesSketch, type SceneSketch, type SceneState } from "./scene";

/**
 * V3.2-268 (ADR 0144) — Les inconnus de la scène : ceux que le personnage voit
 * sans savoir leur nom. Un titre dit ce qu'on voit (esquisse B choisie par
 * l'auteur), le vrai nom reste secret jusqu'à ce que le récit le dise.
 *
 * Module PUR : le service décide qui voiler et écrit en base.
 */

export const TITRE_PAR_DEFAUT = "Une personne inconnue";
const TITRE_MAX = 60;

/**
 * Le titre vu d'après un texte de description visible : sa première
 * proposition (jusqu'à la première virgule, point ou point-virgule), avec une
 * majuscule, tronquée au mot au-delà de 60 signes. Un texte qui dit le vrai nom
 * (entier, sa tête avant la virgule ou un de ses mots de trois lettres et plus)
 * ne sert pas : le titre trahirait ce qu'il cache.
 */
export function titreVu(texte: string | undefined, nomsInterdits: readonly string[]): string {
  const brut = (texte ?? "").trim();
  if (brut === "") return TITRE_PAR_DEFAUT;
  const mots = nomsInterdits.flatMap((n) => [n, ...n.split(/[\s,]+/).filter((m) => m.length >= 3)]);
  if (mots.some((m) => textNamesSketch(brut, m))) return TITRE_PAR_DEFAUT;
  let premiere = brut.split(/[,.;:!?]/)[0]!.trim();
  if (premiere === "") return TITRE_PAR_DEFAUT;
  if (premiere.length > TITRE_MAX) {
    const coupe = premiere.slice(0, TITRE_MAX);
    premiere = `${coupe.slice(0, coupe.lastIndexOf(" ") > 0 ? coupe.lastIndexOf(" ") : TITRE_MAX).trimEnd()}…`;
  }
  return premiere.charAt(0).toUpperCase() + premiere.slice(1);
}

/** Une esquisse est inconnue quand elle garde un vrai nom secret, ou qu'elle est une personne calculée (libellé sans nom, V3.2-45). */
export function esquisseInconnue(s: Pick<SceneSketch, "id" | "trueName">): boolean {
  return s.trueName !== undefined || graineCalculee(s.id) !== null;
}

/** Le récit a dit le vrai nom d'une esquisse : elle le prend. Rend la scène inchangée (même objet) si rien n'est dit. */
export function revelerEsquissesDites(scene: SceneState, texte: string): { scene: SceneState; reveles: string[] } {
  const secrets = scene.sketches.flatMap((s) => (s.trueName ? [{ entityId: s.id, trueName: s.trueName }] : []));
  const dits = new Set(nomsDitsDans(texte, secrets));
  if (dits.size === 0) return { scene, reveles: [] };
  const reveles: string[] = [];
  const sketches = scene.sketches.map((s) => {
    if (!dits.has(s.id) || !s.trueName) return s;
    reveles.push(s.trueName);
    const { trueName, ...reste } = s;
    return { ...reste, name: trueName };
  });
  return { scene: { ...scene, sketches }, reveles };
}

/**
 * Les présents du wiki à voiler (ADR 0144 §2) : de type `character`, jamais
 * découverts (même « mentionnés »), sans nom pour la table déjà posé, et pas
 * un personnage revendiqué par une personne qui joue.
 */
export function presentsAVoiler(
  ids: readonly string[],
  params: { kinds: ReadonlyMap<string, string>; decouverts: ReadonlySet<string>; voiles: ReadonlySet<string>; revendiques: ReadonlySet<string> }
): string[] {
  return ids.filter((id) => params.kinds.get(id) === "character" && !params.decouverts.has(id) && !params.voiles.has(id) && !params.revendiques.has(id));
}
