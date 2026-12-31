import { SeededRng } from "../dice/rng";
import type { FormulaNode } from "../formula/ast";
import { deriveSeed } from "../worldgen/seed";
import type { ActionEntry, StatBlockBlockData, TraitsBlockData } from "../schemas/rule-blocks";
import type { CreatureActionPlay } from "../schemas/rule-blocks/creatureBlocks";
import { moitie } from "./actionsDeSauvegarde";
import { CRANS_DE_PUISSANCE, enTexte, PX, signe, type CreatureEnBlocs } from "./assemblerCreature";
import { DAMAGE_TYPE_LABELS_FR, formuleDeDegats } from "./npcRolls";
import { TAILLES_FR, type Taille } from "./tailles";
import type { EffectNode } from "./triggers";

/**
 * V5-45 (`specs/creatures-uniques.md`) — les créatures uniques : une grammaire
 * fermée de corps (plan, matière, une ou deux attaques, une faiblesse, un cran
 * de danger), d'où sort un bloc entier. Aucune base au bestiaire.
 *
 * Sa **clé** est sa recette (`unique-fauve-givre-renverse-rien-vuln-fire-f02-k3f9a2c`) :
 * le bloc se refait à chaque lecture (règle 16). Les tables vivent ici, et non
 * dans le ruleset : chaque pièce est liée à une brique que le moteur joue, ce
 * que mille graines vérifient à chaque test. Module PUR ; nombres *à régler*.
 */

// --- Les pièces ----------------------------------------------------------------

export type Element = "fire" | "cold" | "bludgeoning" | "necrotic" | "acid" | "poison";
export type Fleau = "fire" | "cold" | "acid" | "thunder" | "radiant" | "bludgeoning" | "slashing";
export type AttaqueSpeciale = "souffle" | "regard" | "touche" | "renverse" | "jet" | "bond";
export type Faiblesse = "vuln" | "regen" | "lente" | "esprit";

interface Coup {
  id: string;
  nom: string;
  faces: number;
  type: "piercing" | "slashing" | "bludgeoning";
  allonge: number;
}
interface Plan {
  taille: Taille;
  de: number;
  vitesses: { walk: number; fly?: number; swim?: number; climb?: number };
  principale: Coup;
  secondaire: Coup;
  /** La caractéristique de ses attaques. */
  carac: "str" | "dex";
  sans: readonly (AttaqueSpeciale | "lente")[];
}
const coup = (id: string, nom: string, faces: number, type: Coup["type"], allonge: number): Coup => ({ id, nom, faces, type, allonge });

const PLANS = {
  fauve: { taille: "large", de: 10, vitesses: { walk: 12 }, principale: coup("bite", "Morsure", 8, "piercing", 1.5), secondaire: coup("claws", "Griffes", 6, "slashing", 1.5), carac: "str", sans: [] },
  serpent: { taille: "huge", de: 12, vitesses: { walk: 9, swim: 9 }, principale: coup("bite", "Morsure", 10, "piercing", 3), secondaire: coup("tail", "Queue", 8, "bludgeoning", 3), carac: "str", sans: ["bond"] },
  rapace: { taille: "large", de: 10, vitesses: { walk: 9, fly: 18 }, principale: coup("talons", "Serres", 8, "slashing", 1.5), secondaire: coup("beak", "Bec", 6, "piercing", 1.5), carac: "dex", sans: ["renverse", "lente"] },
  colosse: { taille: "huge", de: 12, vitesses: { walk: 9 }, principale: coup("fist", "Poing", 10, "bludgeoning", 3), secondaire: coup("stomp", "Piétinement", 8, "bludgeoning", 1.5), carac: "str", sans: ["bond"] },
  araignee: { taille: "large", de: 10, vitesses: { walk: 12, climb: 12 }, principale: coup("bite", "Morsure", 8, "piercing", 1.5), secondaire: coup("legs", "Pattes", 6, "piercing", 3), carac: "dex", sans: ["lente"] },
  amas: { taille: "large", de: 10, vitesses: { walk: 6 }, principale: coup("pseudopod", "Pseudopode", 8, "bludgeoning", 3), secondaire: coup("embrace", "Étreinte", 6, "bludgeoning", 1.5), carac: "str", sans: ["bond"] },
} as const satisfies Record<string, Plan>;
export type PlanDeCorps = keyof typeof PLANS;

interface Substance {
  element: Element;
  type: string;
  ca: number;
  pv: number;
  immunites: readonly string[];
  empoisonnee?: true;
  /** Elle pèse : sa marche perd tant de mètres. */
  lourde?: number;
  fleaux: readonly Fleau[];
  sansPlan?: PlanDeCorps;
}
const MATIERES = {
  cendre: { element: "fire", type: "Élémentaire", ca: 0, pv: 1, immunites: ["fire"], fleaux: ["cold", "acid"] },
  givre: { element: "cold", type: "Élémentaire", ca: 1, pv: 0.9, immunites: ["cold"], fleaux: ["fire", "thunder"] },
  pierre: { element: "bludgeoning", type: "Élémentaire", ca: 2, pv: 0.9, immunites: ["poison"], empoisonnee: true, lourde: 3, fleaux: ["thunder", "acid"], sansPlan: "rapace" },
  os: { element: "necrotic", type: "Mort-vivant", ca: 0, pv: 1, immunites: ["poison", "necrotic"], empoisonnee: true, fleaux: ["radiant", "bludgeoning"], sansPlan: "amas" },
  fange: { element: "acid", type: "Aberration", ca: -1, pv: 1.15, immunites: ["acid"], fleaux: ["fire", "cold"] },
  ronce: { element: "poison", type: "Plante", ca: 0, pv: 1, immunites: ["poison"], empoisonnee: true, fleaux: ["fire", "slashing"] },
} as const satisfies Record<string, Substance>;
export type Matiere = keyof typeof MATIERES;

const plan = (k: PlanDeCorps): Plan => PLANS[k];
const matiere = (k: Matiere): Substance => MATIERES[k];

const ATTAQUES: readonly AttaqueSpeciale[] = ["souffle", "regard", "touche", "renverse", "jet", "bond"];
/** Un seul grand effet de zone ou de peur par corps. */
const S_EXCLUENT: Partial<Record<AttaqueSpeciale, AttaqueSpeciale>> = { souffle: "regard", regard: "souffle" };
const POIDS_DES_FAIBLESSES: Readonly<Record<Faiblesse, number>> = { vuln: 4, regen: 2, lente: 2, esprit: 2 };
/** Ce qui sait arrêter une régénération (`regenerationDesTraits`). */
const ARRETE_UNE_REGENERATION: readonly Fleau[] = ["fire", "acid", "radiant"];

const attaqueAdmise = (a: AttaqueSpeciale, p: PlanDeCorps, m: Matiere, deja?: AttaqueSpeciale): boolean =>
  !plan(p).sans.includes(a) && !(a === "touche" && m === "pierre") && (deja === undefined || (a !== deja && S_EXCLUENT[a] !== deja));
const faiblesseAdmise = (f: Faiblesse, fleau: Fleau | null, p: PlanDeCorps, m: Matiere): boolean => {
  if (f === "lente") return fleau === null && !plan(p).sans.includes("lente");
  if (f === "esprit") return fleau === null;
  return fleau !== null && matiere(m).fleaux.includes(fleau) && (f === "vuln" || ARRETE_UNE_REGENERATION.includes(fleau));
};

// --- La recette et sa clé ---------------------------------------------------------

/** Ce que la graine décide une fois pour toutes ; le cran vient du lieu, à la première rencontre. */
export interface SoucheUnique {
  plan: PlanDeCorps;
  matiere: Matiere;
  attaques: readonly AttaqueSpeciale[];
  faiblesse: Faiblesse;
  fleau: Fleau | null;
  graine: number;
}
export interface RecetteUnique extends SoucheUnique {
  cran: number;
}

const GRAINES = 36 ** 6;
export const CRAN_AU_PLUS = 16;
/** Sous ce cran, une seule attaque spéciale. */
const CRAN_DE_LA_SECONDE = 5;

/** Une créature que personne n'a écrite : la même graine rend toujours la même. */
export function soucheDeLUnique(graine: number): SoucheUnique {
  const rng = new SeededRng(deriveSeed(graine, "corps"));
  const parmi = <T>(xs: readonly T[]): T => xs[rng.nextInt(xs.length)]!;
  const p = parmi(Object.keys(PLANS) as PlanDeCorps[]);
  const m = parmi((Object.keys(MATIERES) as Matiere[]).filter((x) => matiere(x).sansPlan !== p));
  const premiere = parmi(ATTAQUES.filter((a) => attaqueAdmise(a, p, m)));
  const seconde = parmi(ATTAQUES.filter((a) => attaqueAdmise(a, p, m, premiere)));
  const possibles = (Object.keys(POIDS_DES_FAIBLESSES) as Faiblesse[]).filter((f) => f !== "lente" || faiblesseAdmise(f, null, p, m));
  let de = rng.nextInt(possibles.reduce((s, f) => s + POIDS_DES_FAIBLESSES[f], 0));
  const faiblesse = possibles.find((f) => (de -= POIDS_DES_FAIBLESSES[f]) < 0)!;
  const fleaux = matiere(m).fleaux.filter((x) => faiblesseAdmise(faiblesse, x, p, m));
  return { plan: p, matiere: m, attaques: [premiere, seconde], faiblesse, fleau: fleaux.length > 0 ? parmi(fleaux) : null, graine: graine % GRAINES };
}

/** Cette souche, au cran que son lieu lui donne. */
export function recetteAuCran(s: SoucheUnique, cran: number): RecetteUnique {
  return { ...s, attaques: s.attaques.slice(0, cran < CRAN_DE_LA_SECONDE ? 1 : 2), cran };
}

const TETE = "unique";
export const cleDUnique = (r: RecetteUnique): string =>
  [TETE, r.plan, r.matiere, r.attaques[0], r.attaques[1] ?? "rien", r.faiblesse, r.fleau ?? "rien", `f${String(r.cran).padStart(2, "0")}`, `k${r.graine.toString(36).padStart(6, "0")}`].join("-");

const FORME = /^unique-([a-z]+)-([a-z]+)-([a-z]+)-([a-z]+)-([a-z]+)-([a-z]+)-f(\d{2})-k([0-9a-z]{6})$/;

/** La recette d'une clé ; `null` : un mot inconnu, ou un assemblage que la grammaire exclut. */
export function lireLaCleDUnique(cle: string): RecetteUnique | null {
  const m = FORME.exec(cle);
  if (!m) return null;
  const [, p, mat, a, b, f, x, c, k] = m as unknown as [string, PlanDeCorps, Matiere, AttaqueSpeciale, AttaqueSpeciale | "rien", Faiblesse, Fleau | "rien", string, string];
  const cran = Number(c);
  if (!Object.hasOwn(PLANS, p) || !Object.hasOwn(MATIERES, mat) || !ATTAQUES.includes(a) || !Object.hasOwn(POIDS_DES_FAIBLESSES, f) || cran < 1 || cran > CRAN_AU_PLUS) return null;
  if (matiere(mat).sansPlan === p || !attaqueAdmise(a, p, mat) || (b === "rien") !== cran < CRAN_DE_LA_SECONDE) return null;
  if (b !== "rien" && (!ATTAQUES.includes(b) || !attaqueAdmise(b, p, mat, a))) return null;
  const fleau = x === "rien" ? null : x;
  if (!faiblesseAdmise(f, fleau, p, mat)) return null;
  return { plan: p, matiere: mat, attaques: b === "rien" ? [a] : [a, b], faiblesse: f, fleau, cran, graine: parseInt(k, 36) };
}

// --- Le cran de danger -----------------------------------------------------------------

const pxDuCran = (cran: number): number => PX[CRANS_DE_PUISSANCE.indexOf(cran)]!;

/** Le cran le plus haut qui tient dans le budget de ce lieu (en PX) ; `null` : elle ne se montre pas. */
export function cranPourLeBudget(px: number): number | null {
  let cran = 0;
  while (cran < CRAN_AU_PLUS && pxDuCran(cran + 1) <= px) cran++;
  return cran || null;
}

export function nombresDuCran(cran: number) {
  const mod = 3 + Math.floor(cran / 4);
  const maitrise = 2 + Math.floor((cran - 1) / 4);
  return { maitrise, mod, ca: 10 + mod, pv: 15 + 15 * cran, attaque: maitrise + mod, dd: 8 + maitrise + mod, coups: cran < 3 ? 1 : cran < 8 ? 2 : cran < 13 ? 3 : 4, degats: 4 + 6 * cran, px: pxDuCran(cran) };
}

// --- Le bloc -------------------------------------------------------------------------------

const des = (count: number, faces: number, bonus = 0): FormulaNode => formuleDeDegats({ count, faces, bonus, type: "" });
const metres = (value: number) => ({ value, unit: "m" as const });
const nombreFr = (v: number): string => (Number.isInteger(v) ? String(v) : v.toFixed(2).replace(".", ","));
const degatsFr = (f: FormulaNode, type: string): string => `${enTexte(f)} dégâts ${DAMAGE_TYPE_LABELS_FR[type]}`;
const blesser = (amount: FormulaNode, damage_type: string): EffectNode => ({ action: "deal_damage", who: "target", amount, damage_type });
/** Une sauvegarde à la touche ou au regard : à genoux, la cible se relève à son tour. Un état sans fin n'aurait pas de remède. */
const aTerre: EffectNode = { action: "apply_condition", who: "target", key: "prone" };

function attaquesDuCorps(r: RecetteUnique): ActionEntry[] {
  const n = nombresDuCran(r.cran);
  const p = plan(r.plan);
  const element = matiere(r.matiere).element;
  const part = n.degats / n.coups;
  const nombreDeDes = (faces: number) => Math.max(1, Math.round((part - n.mod) / ((faces + 1) / 2)));
  const a = new Set(r.attaques);
  const frappe = (c: Coup, special: boolean): ActionEntry => {
    const total = nombreDeDes(c.faces);
    // Ce que la matière brûle ou ronge remplace une part du coup : le danger ne bouge pas.
    const changes = special && a.has("touche") ? Math.floor(total / 2) : 0;
    const coups = des(total - changes, c.faces, n.mod);
    const enPlus = special && a.has("touche") ? des(Math.max(1, changes), 6) : null;
    const tombe = special && a.has("renverse");
    return {
      id: c.id, name: c.nom,
      description: `Corps à corps : ${signe(n.attaque)}, allonge ${nombreFr(c.allonge)} m. Touché : ${degatsFr(coups, c.type)}${enPlus ? ` plus ${degatsFr(enPlus, element)}` : ""}.${tombe ? ` La cible fait une sauvegarde de Force (DD ${n.dd}) ; en cas d'échec, elle est À terre.` : ""}`,
      play: {
        cost: "action", reach: metres(c.allonge),
        effects: [{ action: "attack", who: "target", bonus: { op: "num", value: n.attaque }, reach: "melee", source: "weapon", on_hit: [blesser(coups, c.type), ...(enPlus ? [blesser(enPlus, element)] : []), ...(tombe ? [{ action: "saving_throw" as const, who: "target", ability: "str" as const, dc: { op: "num" as const, value: n.dd }, on_fail: [aTerre], on_pass: [] }] : [])] }],
      },
    };
  };
  const coups = [frappe(p.principale, true), ...(n.coups > 1 ? [frappe(p.secondaire, false)] : [])];
  const speciales: ActionEntry[] = [];
  if (a.has("jet")) {
    const f = des(nombreDeDes(6), 6, n.mod);
    speciales.push({
      id: "spit", name: "Crachat", description: `À distance : ${signe(n.attaque)}, portée 18/54 m. Touché : ${degatsFr(f, element)}.`,
      play: { cost: "action", range: { normal: metres(18), long: metres(54) }, effects: [{ action: "attack", who: "target", bonus: { op: "num", value: n.attaque }, reach: "ranged", source: "weapon", on_hit: [blesser(f, element)] }] },
    });
  }
  if (a.has("souffle")) {
    const f = des(Math.round((1.5 * n.degats) / 3.5), 6);
    const size = r.cran < 5 ? 4.5 : r.cran < 11 ? 9 : 18;
    speciales.push({
      id: "breath", name: "Souffle (Recharge 5–6)", description: `JS Dextérité : DD ${n.dd}, chaque créature dans un Cône de ${size === 4.5 ? "4,5" : size} m. Échec : ${degatsFr(f, element)}. Réussite : demi-dégâts.`,
      play: { cost: "action", usage: { kind: "recharge", min: 5, max: 6 }, targets: { kind: "area", area: { shape: "cone", size, origin: "self" } }, effects: [{ action: "saving_throw", who: "target", ability: "dex", dc: { op: "num", value: n.dd }, on_fail: [blesser(f, element)], on_pass: [blesser(moitie(f), element)] }] },
    });
  }
  if (a.has("regard")) {
    const f = des(Math.max(1, Math.round(part / 3.5)), 6);
    speciales.push({
      id: "gaze", name: "Regard", description: `JS Sagesse : DD ${n.dd}, une créature qu'elle voit à 18 m au plus. Échec : ${degatsFr(f, "psychic")}, et la cible tombe à genoux (À terre).`,
      play: { cost: "action", range: { normal: metres(18) }, effects: [{ action: "saving_throw", who: "target", ability: "wis", dc: { op: "num", value: n.dd }, on_fail: [blesser(f, "psychic"), aTerre], on_pass: [] }] },
    });
  }
  if (a.has("bond")) speciales.push({ id: "leap", name: "Bond", description: "Action bonus : elle se déplace de 9 m d'un bond.", play: { cost: "bonus", moves: { metres: 9 } } });

  if (n.coups === 1) return [...coups, ...speciales];
  const pas = (id: string, count: number) => ({ attacks: [id], count });
  const suites: NonNullable<CreatureActionPlay["multiattack"]>["options"] = [{ steps: [pas(p.principale.id, 1), pas(p.secondaire.id, n.coups - 1)] }, ...(a.has("jet") ? [{ steps: [pas("spit", n.coups)] }] : [])];
  const nombre = ["", "une", "deux", "trois", "quatre"];
  return [
    { id: "multiattack", name: "Attaques multiples", description: `La créature porte ${nombre[n.coups]} attaques : ${nombre[1]} ${p.principale.nom}, et ${nombre[n.coups - 1]} avec : ${p.secondaire.nom}.${a.has("jet") ? ` Ou bien ${nombre[n.coups]} Crachats.` : ""}`, play: { cost: "action", multiattack: { options: suites } } },
    ...coups, ...speciales,
  ];
}

function traitsDuCorps(r: RecetteUnique): TraitsBlockData["traits"] {
  if (r.faiblesse !== "regen" || !r.fleau) return [];
  const pv = r.cran < 5 ? 5 : r.cran < 11 ? 10 : 15;
  // Les mots sont ceux que `regenerationDesTraits` lit.
  return [{ id: "regeneration", name: "Régénération", description: `Elle récupère ${pv} PV au début de son tour si elle a au moins 1 point de vie. Si la créature subit des dégâts ${DAMAGE_TYPE_LABELS_FR[r.fleau]}, ce trait ne fonctionne pas à son prochain tour.` }];
}

/** Le bloc entier de cette recette. La graine n'y change rien : elle ne sert qu'au nom et à la conduite. */
export function blocDeLUnique(r: RecetteUnique): CreatureEnBlocs {
  const n = nombresDuCran(r.cran);
  const p = plan(r.plan);
  const m = matiere(r.matiere);
  const constitution = n.mod - 1;
  const parDe = (p.de + 1) / 2 + constitution;
  const desDeVie = Math.max(1, Math.round((n.pv * m.pv * (r.faiblesse === "regen" ? 0.85 : 1)) / parDe));
  const forte = 10 + 2 * n.mod;
  const esprit = r.faiblesse === "esprit";
  const { walk, ...autres } = p.vitesses;
  const vitesses: StatBlockBlockData["speed"] = { walk: metres(Math.max(3, walk - (m.lourde ?? 0))) };
  for (const [mode, v] of Object.entries(autres) as ["fly" | "swim" | "climb", number][]) vitesses[mode] = metres(v);
  const traits = traitsDuCorps(r);
  return {
    bloc: {
      size: TAILLES_FR[p.taille],
      creature_type: m.type,
      armor_class: n.ca + m.ca,
      hit_points: Math.floor(desDeVie * parDe),
      hit_dice: `${desDeVie}d${p.de} + ${desDeVie * constitution}`,
      speed: vitesses,
      abilities: { str: p.carac === "str" ? forte : 12, dex: p.carac === "dex" ? forte : r.faiblesse === "lente" ? 6 : 12, con: 10 + 2 * constitution, int: esprit ? 1 : 4, wis: esprit ? 6 : 12, cha: esprit ? 3 : 6 },
      saving_throws: [{ ability: "con", bonus: constitution + n.maitrise }],
      damage_immunities: [...m.immunites],
      ...(m.empoisonnee ? { condition_immunities: ["Poisoned"] } : {}),
      ...(r.faiblesse === "vuln" && r.fleau ? { damage_vulnerabilities: [r.fleau] } : {}),
      challenge_rating: r.cran,
      proficiency_bonus: n.maitrise,
      xp: n.px,
    },
    actions: { actions: attaquesDuCorps(r) },
    ...(traits.length > 0 ? { traits: { traits } } : {}),
  };
}

/** Les types de dégâts dont on peut lui prêter la peur à tort : jamais un qu'elle ignore. */
export const fleauxQuOnLuiPrete = (s: Pick<SoucheUnique, "matiere" | "fleau">): Fleau[] =>
  (["fire", "cold", "acid", "thunder", "radiant", "bludgeoning", "slashing"] as const).filter((f) => f !== s.fleau && !matiere(s.matiere).immunites.includes(f));
