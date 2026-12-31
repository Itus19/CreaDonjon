import { wieldingAllows, type EquipmentCondition } from "../schemas/rule-blocks/primitives";
import type { WeaponData } from "./srdMapping";

/**
 * V4-137 — le Pacte de la lame (SRD 5.2.1), en fonctions PURES. L'arme de
 * pacte est un effet qui dure, lié à l'arme (`item:<id>`, comme l'Arme sacrée,
 * V4-146) : il tombe quand l'arme quitte la main, ou quand une autre arme de
 * pacte le remplace. Son identifiant dit le type de dégâts choisi
 * (`pact-weapon-necrotic`…) ; `pact-weapon` garde celui de l'arme. Rien n'est
 * stocké d'autre (règle 16) : l'arme, ses propriétés et le Charisme se relisent
 * à chaque jet.
 */

/** La propriété que porte l'arme de pacte : `when.wielding: "pact"` (Frappe occulte, Buveuse de vie) la lit. */
export const PROPRIETE_PACTE = "pact";

/** L'identifiant de l'effet de l'arme de pacte, et son préfixe pour un type de dégâts choisi. */
export const EFFET_ARME_DE_PACTE = "pact-weapon";

/** L'arme `itemId` est-elle liée par le pacte ? Avec le type de dégâts choisi (`null` : celui de l'arme). */
export function armeDePacteLiee(effects: readonly { effectId: string; item?: string }[], itemId: string): { damageType: string | null } | null {
  const lien = effects.find((e) => e.item === `item:${itemId}` && (e.effectId === EFFET_ARME_DE_PACTE || e.effectId.startsWith(`${EFFET_ARME_DE_PACTE}-`)));
  if (!lien) return null;
  return { damageType: lien.effectId === EFFET_ARME_DE_PACTE ? null : lien.effectId.slice(EFFET_ARME_DE_PACTE.length + 1) };
}

/** L'arme telle qu'elle frappe : liée, elle porte `pact` et le type choisi. */
export function avecLePacte(weapon: WeaponData, lien: { damageType: string | null } | null): WeaponData {
  if (!lien) return weapon;
  return { ...weapon, properties: [...weapon.properties, PROPRIETE_PACTE], damageType: lien.damageType ?? weapon.damageType };
}

/**
 * L'action Attaque : Lame assoiffée (2) puis Lame dévorante (3) ne valent
 * qu'avec l'arme de pacte (cible `attacks_per_action.pact`) ; l'Attaque
 * supplémentaire d'une autre classe vaut pour toutes. V5-22 : celle d'une
 * compétence d'arme ne vaut qu'avec ses armes. Le plus grand l'emporte.
 */
export function attaquesParActionAvec(
  fiche: { attacksPerAction: number; pactAttacksPerAction: number; attaquesParCompetence?: readonly { wielding: NonNullable<EquipmentCondition["wielding"]>; value: number }[] },
  properties: readonly string[] | undefined,
): number {
  const deLaCompetence = properties ? (fiche.attaquesParCompetence ?? []).filter((a) => wieldingAllows(a.wielding, properties)).map((a) => a.value) : [];
  return Math.max(fiche.attacksPerAction, properties?.includes(PROPRIETE_PACTE) ? fiche.pactAttacksPerAction : 0, ...deLaCompetence);
}

// --- la phrase du solo ------------------------------------------------------------

/** La règle du Pacte de la lame et son activation (l'action Bonus qui invoque ou lie l'arme). */
export const PACTE_DE_LA_LAME = "pact-of-the-blade";
export const ACTIVATION_ARME_DE_PACTE = "pact-weapon";
/** Les types que l'arme de pacte peut prendre ; chacun est une variante de l'activation, du même nom. */
export const TYPES_DU_PACTE = ["necrotic", "psychic", "radiant"] as const;
export type TypeDuPacte = (typeof TYPES_DU_PACTE)[number];

/** Les armes de corps à corps du SRD 5.2.1 qu'on peut invoquer, par leurs noms français (sans accents ni articles). */
const ARMES_INVOCABLES: Record<string, string> = {
  gourdin: "club",
  dague: "dagger",
  massue: "greatclub",
  hachette: "handaxe",
  javeline: "javelin",
  "marteau leger": "light-hammer",
  masse: "mace",
  "masse d'armes": "mace",
  baton: "quarterstaff",
  serpe: "sickle",
  faucille: "sickle",
  lance: "spear",
  "hache d'armes": "battleaxe",
  hache: "battleaxe",
  fleau: "flail",
  coutille: "glaive",
  "grande hache": "greataxe",
  "epee a deux mains": "greatsword",
  espadon: "greatsword",
  hallebarde: "halberd",
  "lance d'arcon": "lance",
  "epee longue": "longsword",
  epee: "longsword",
  "maillet d'armes": "maul",
  maillet: "maul",
  "morgenstern": "morningstar",
  "etoile du matin": "morningstar",
  pique: "pike",
  rapiere: "rapier",
  cimeterre: "scimitar",
  "epee courte": "shortsword",
  trident: "trident",
  "marteau de guerre": "warhammer",
  "pic de guerre": "war-pick",
  fouet: "whip",
};

/** Les clés du SRD qu'on peut invoquer : les armes courantes et de guerre de corps à corps. */
export const ARMES_DE_PACTE_INVOCABLES: ReadonlySet<string> = new Set(Object.values(ARMES_INVOCABLES));

const sansAccent = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[’]/g, "'");

/**
 * La phrase demande-t-elle l'arme de pacte ? (« j'invoque une épée longue de
 * pacte », « je lie ma rapière à mon pacte », « mon arme de pacte apparaît »).
 * `null` : non. Sinon, l'arme nommée — une arme du sac (`lier`, par l'un de ses
 * noms), une arme à invoquer (`invoquer`, une clé du SRD), ou rien de nommé
 * (`{}` : celle qu'on tient, sinon une épée longue). Le type de dégâts nommé
 * vient avec (`type`, sinon celui de l'arme).
 */
export function armeDePacteDemandee(
  text: string,
  sac: readonly { id: string; noms: readonly string[] }[],
): { lier?: string; invoquer?: string; type: TypeDuPacte | null } | null {
  const t = sansAccent(text);
  if (!/\bpacte\b/.test(t)) return null;
  if (!/(invoqu|appel|li(e|er|ent)\b|lier|fai[st]? (naitre|apparaitre)|materialis|fai[st]? surgir|forg)/.test(t)) return null;
  const type: TypeDuPacte | null = /necrot/.test(t) ? "necrotic" : /psychi/.test(t) ? "psychic" : /radian/.test(t) ? "radiant" : null;
  // Le plus long nom d'abord : « épée longue » avant « épée ».
  const duSac = sac.flatMap((a) => a.noms.map((n) => ({ id: a.id, nom: sansAccent(n) }))).sort((a, b) => b.nom.length - a.nom.length);
  const verbeLier = /\b(li(e|er|ent)|lier)\b/.test(t);
  if (verbeLier) {
    const lie = duSac.find((a) => a.nom.length > 0 && t.includes(a.nom));
    if (lie) return { lier: lie.id, type };
  }
  const noms = Object.keys(ARMES_INVOCABLES).sort((a, b) => b.length - a.length);
  const nomme = noms.find((n) => new RegExp(`\\b${n}\\b`).test(t));
  if (nomme) return { invoquer: ARMES_INVOCABLES[nomme]!, type };
  const lie = duSac.find((a) => a.nom.length > 0 && t.includes(a.nom));
  if (lie) return { lier: lie.id, type };
  return { type };
}

// --- un dé de vie dépensé (Buveuse de vie) ---------------------------------------------

/**
 * La clé de coût réservée « un dé de vie » : l'activation le dépense comme une
 * ressource, et ses formules lisent `hit_die.faces` (Buveuse de vie : 1 dé de
 * vie + mod. CON, au moins 1). Elle n'est pas une ressource de la fiche : le
 * compte vit dans `hit_dice` de l'état de jeu.
 */
export const CLE_DE_DE_VIE = "hit_die";

/**
 * Le dé de vie qu'on dépense : le plus gros qui reste (un multiclassé garde ses
 * petits dés pour plus tard). `restants` : combien de dés en tout restent, pour
 * le plafond du coût. `null` : aucun.
 */
export function deDeVieADepenser(restants: Readonly<Record<string, number>>): { cle: string; faces: number; restants: number } | null {
  const dispo = Object.entries(restants)
    .map(([cle, n]) => ({ cle, n, faces: Number(cle.replace(/^d/, "")) }))
    .filter((d) => d.n > 0 && Number.isInteger(d.faces) && d.faces > 0);
  if (dispo.length === 0) return null;
  const plusGros = dispo.reduce((a, b) => (b.faces > a.faces ? b : a));
  return { cle: plusGros.cle, faces: plusGros.faces, restants: dispo.reduce((s, d) => s + d.n, 0) };
}

/**
 * V4-247 (Vigueur arcanique) — les dés de vie qui restent après en avoir dépensé `n` (la clé `hit_die` d'un coût, son
 * montant), les plus gros d'abord ; jamais sous zéro. Les formules lisent les faces du plus gros (`hit_die.faces`).
 */
export function desDeVieApresDepense(restants: Readonly<Record<string, number>>, n: number): Record<string, number> {
  const out: Record<string, number> = { ...restants };
  let reste = n;
  for (const cle of Object.keys(out).sort((a, b) => Number(b.replace(/^d/, "")) - Number(a.replace(/^d/, "")))) {
    if (reste <= 0) break;
    const pris = Math.min(out[cle] ?? 0, reste);
    out[cle] = (out[cle] ?? 0) - pris;
    reste -= pris;
  }
  return out;
}
