import { usageDOutil } from "../rules/outils";
import type { Biome } from "../worldgen/biomes";
import { DD_DE_L_ALTERATION, alteration, nomAltere, nomEtrange, type PiedAltere } from "./alterations";
import { PLANTS } from "./catalogue";
import { nomVu, portionEnKg, seMange, type Rarete, type Trouvaille, type TrouvailleVue } from "./recolte";

/**
 * V4-77 (specs/faune-et-flore.md §5) — reconnaître ce qu'on cueille : un test
 * d'Intelligence (Nature), DD d'après la rareté. Raté de peu, on ne sait pas ;
 * raté de loin, une plante qui a un sosie passe pour lui, et seul le moteur
 * connaît la vraie (règle 5). Pur ; le jet vient du serveur (règle 8).
 */

/** Les DD ordinaires du SRD (facile, moyen, difficile). */
const DD_PAR_RARETE: Record<Rarete, number> = { common: 10, uncommon: 15, rare: 20 };
/** SRD 5.2.1, « Matériel d'herboriste » : identifier une plante, DD 10. */
export const MATERIEL_D_HERBORISTE = "herbalism-kit";
const DD_AVEC_LE_MATERIEL = usageDOutil(MATERIEL_D_HERBORISTE, "identify-a-plant")!.dd;
/** Raté d'au moins autant : on ne doute plus, on se trompe. */
export const ECART_DU_SOSIE = 5;

export function ddPourReconnaitre(rarete: Rarete, materiel: boolean): number {
  return materiel ? Math.min(DD_AVEC_LE_MATERIEL, DD_PAR_RARETE[rarete]) : DD_PAR_RARETE[rarete];
}

/** Ce que le personnage apporte à la cueillette. */
export interface Savoir {
  /** Le total du test de Nature de l'heure : le même pour tout ce qu'on y trouve. */
  total: number;
  /** Le matériel d'herboriste est dans le sac. */
  materiel: boolean;
  /** Les espèces qui ont déjà leur page : on ne désapprend pas. */
  connues: ReadonlySet<string>;
  /** Le pays où le personnage a commencé ; `null` : on ne sait pas. */
  origine: Biome | null;
}

export type Verdict = { kind: "reconnue" } | { kind: "inconnue" } | { kind: "sosie"; sosie: string };

/** Ce que le personnage croit tenir. Une bête se reconnaît toujours. */
export function reconnaitre(t: Pick<Trouvaille, "key" | "kind" | "rarity">, savoir: Savoir): Verdict {
  if (t.kind === "animal" || savoir.connues.has(t.key)) return { kind: "reconnue" };
  const plante = PLANTS.find((p) => p.key === t.key)?.wild;
  if (t.rarity === "common" && savoir.origine !== null && plante?.biomes.includes(savoir.origine)) return { kind: "reconnue" };
  const marge = savoir.total - ddPourReconnaitre(t.rarity, savoir.materiel);
  if (marge >= 0) return { kind: "reconnue" };
  return plante?.lookalike && marge <= -ECART_DU_SOSIE ? { kind: "sosie", sosie: plante.lookalike } : { kind: "inconnue" };
}

/** Ce que la fiche du sosie dit de lui : la plante cueillie en prend le nom, les signes, les usages et la portion, au même poids. */
function commeLeSosie(t: Trouvaille, sosie: string): Trouvaille {
  const p = PLANTS.find((x) => x.key === sosie)!;
  const uses = p.wild?.uses ?? (["edible"] as const);
  const family = p.wild?.family ?? t.family;
  return { ...t, family, portions: Math.max(1, Math.round(t.kg / portionEnKg(family))), key: p.key, name: p.name, signs: p.wild?.signs ?? t.signs, uses, edible: seMange(uses) };
}

/**
 * Les trouvailles de l'heure, telles que le personnage les voit. Une plante
 * prise pour une autre qu'on a aussi trouvée se fond dans son tas : deux
 * lignes du même nom trahiraient l'erreur. `nommer` : le nom de ce monde.
 */
export function voirLesTrouvailles(trouvailles: readonly Trouvaille[], savoir: Savoir, nommer: (key: string, nomReel: string) => string): TrouvailleVue[] {
  const vues: TrouvailleVue[] = [];
  for (const t of trouvailles) {
    const v = reconnaitre(t, savoir);
    const crue = v.kind === "sosie" ? commeLeSosie(t, v.sosie) : t;
    const known = v.kind !== "inconnue";
    const vue: TrouvailleVue = {
      ...crue,
      known,
      nom: nomVu({ known, signs: crue.signs }, nommer(crue.key, crue.name)),
      ...(v.kind === "sosie" ? { fausses: { species: t.key, label: nommer(t.key, t.name), portions: crue.portions } } : {}),
      ...(known ? {} : { vraie: { species: t.key, label: nommer(t.key, t.name) } }),
    };
    const k = vues.findIndex((x) => x.key === vue.key && x.known && vue.known);
    if (k < 0) {
      vues.push(vue);
      continue;
    }
    const tas = vues[k]!;
    const fausses = tas.fausses ?? vue.fausses;
    vues[k] = { ...tas, portions: tas.portions + vue.portions, kg: Math.round((tas.kg + vue.kg) * 100) / 100, ...(fausses ? { fausses } : {}) };
  }
  return vues;
}

/** V4-99 — les espèces de l'heure que le personnage nomme à coup sûr : lui seul peut voir ce qu'un de leurs pieds a de différent. */
export const especesReconnues = (vues: readonly TrouvailleVue[]): Set<string> => new Set(vues.filter((v) => v.known && !v.fausses).map((v) => v.key));

/**
 * V4-99 — le pied altéré parmi les trouvailles, pris sur sa propre espèce. Su
 * (Intelligence (Arcanes), ou déjà appris dans ce monde), il porte le nom de sa
 * variante ; sinon c'est la même plante, avec quelque chose d'étrange, et sa
 * vraie nature reste à part (règle 5).
 */
export function ajouterLePied(vues: readonly TrouvailleVue[], pied: PiedAltere, savoir: { arcanes: () => number; dejaSue: boolean }, nommer: (key: string, nomReel: string) => string): TrouvailleVue[] {
  const { alteration: altered, ...plante } = pied;
  const espece = nommer(pied.key, pied.name);
  const label = nomAltere(altered, espece);
  const sue = savoir.dejaSue || savoir.arcanes() >= DD_DE_L_ALTERATION;
  const vue: TrouvailleVue = { ...plante, known: true, espece, ...(sue ? { nom: label, altered } : { nom: nomEtrange(espece), sign: alteration(altered).sign, cachee: { altered, label } }) };
  const reste = vues.flatMap((v) => (v.key !== pied.key || !v.known ? [v] : v.portions > pied.portions ? [{ ...v, portions: v.portions - pied.portions, kg: Math.round((v.kg - pied.kg) * 100) / 100 }] : []));
  return [...reste, vue];
}
