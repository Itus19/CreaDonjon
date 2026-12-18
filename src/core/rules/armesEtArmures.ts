import donnees from "../../../data/srd/armes-et-armures-2024.json";
import { SKILL_ABILITIES, SKILLS, type Ability } from "./abilities";
import type { ArmorTraining } from "../schemas/rule-blocks/featBlocks";
import type { Modifier } from "./sheet";
import type { InventoryBlockData } from "../schemas/blocks/inventory";

/**
 * V4-93 — l'emploi des armes et des armures (SRD 5.2.1), en fonctions PURES.
 * Les chiffres sont lus dans `data/srd/armes-et-armures-2024.json`, jamais
 * écrits ici. Tout est dérivé à chaque calcul (règle 16) : la fiche reçoit des
 * modificateurs, le tour solo reçoit un verdict de portée ; rien n'est stocké,
 * sauf les munitions tirées d'un combat, qui sont un fait de jeu (une marque
 * sur la ligne du combat) et non une valeur dérivée.
 */

const M_PAR_PIED = donnees.metresParPied;
const ARMURE = donnees.armure;

export type CategorieDArmure = "light" | "medium" | "heavy";

export interface ArmurePortee {
  categorie: CategorieDArmure;
  forceMinimale?: number;
  desavantageDiscretion?: boolean;
}

/**
 * Ce que l'armure portée fait à la fiche : Force minimale non atteinte
 * (vitesse réduite), désavantage en Discrétion, et sans formation, le
 * désavantage à tout d20 de Force et de Dextérité (tests, sauvegardes,
 * attaques) et l'interdiction de lancer des sorts. Un bouclier sans formation
 * ne donne pas sa CA : la fiche le retire elle-même (`bouclierSansFormation`).
 *
 * `formationsConnues` : faux pour une fiche sans classe (un PNJ allégé) ; un
 * monstre est formé à ce que dit son profil, on ne lui retire donc rien.
 */
export function effetsDeLArmure(p: {
  armure: ArmurePortee | null;
  bouclier: boolean;
  formations: ReadonlySet<ArmorTraining>;
  formationsConnues: boolean;
  force: number;
  label: string;
  source: string;
}): { modificateurs: Modifier[]; sansFormation: boolean; bouclierSansFormation: boolean } {
  const modificateurs: Modifier[] = [];
  const mod = (target: string, op: Modifier["op"], label: string, value?: number): Modifier => ({ target, op, layer: 6, source: p.source, label, ...(value !== undefined ? { value } : {}) });
  const sansFormation = p.armure !== null && p.formationsConnues && !p.formations.has(p.armure.categorie);
  const bouclierSansFormation = p.bouclier && p.formationsConnues && ARMURE.sansFormation.bouclierSansCa && !p.formations.has("shield");
  if (p.armure) {
    if (p.armure.forceMinimale !== undefined && p.force < p.armure.forceMinimale) {
      modificateurs.push(mod("speed", "add", `${p.label} (Force ${p.armure.forceMinimale} requise)`, -ARMURE.forceMinimale.reductionVitesse));
    }
    if (p.armure.desavantageDiscretion) modificateurs.push(mod(`skill.${ARMURE.discretion.competence}`, "disadvantage", p.label));
  }
  if (sansFormation) {
    const label = `${p.label} (sans formation)`;
    const caracs = ARMURE.sansFormation.desavantage as Ability[];
    for (const a of caracs) {
      modificateurs.push(mod(`save.${a}`, "disadvantage", label), mod(`check.${a}`, "disadvantage", label), mod(`attack.weapon.${a}`, "disadvantage", label));
    }
    for (const s of SKILLS) {
      const deja = modificateurs.some((m) => m.target === `skill.${s}`);
      if (caracs.includes(SKILL_ABILITIES[s]) && !deja) modificateurs.push(mod(`skill.${s}`, "disadvantage", label));
    }
  }
  return { modificateurs, sansFormation, bouclierSansFormation };
}

// --- La portée ------------------------------------------------------------

export interface PorteeM {
  normale: number;
  longue: number | null;
}

/** La portée de la fiche (en pieds) en mètres, 1,5 m pour 5 pieds. */
export function porteeEnMetres(r: { normalFt: number; longFt: number | null }): PorteeM {
  const m = (ft: number) => Math.round(ft * M_PAR_PIED * 10) / 10;
  return { normale: m(r.normalFt), longue: r.longFt === null ? null : m(r.longFt) };
}

/**
 * Le verdict de portée d'un tir (arme à distance ou arme lancée) : refusé
 * au-delà de la longue portée, désavantage au-delà de la normale, désavantage
 * quand un ennemi est au contact du tireur. Sous l'eau, au-delà de la portée
 * normale le tir rate d'office, et en deçà il a le désavantage. Distance
 * inconnue (ni plan ni zone) : seul le contact compte, le MJ tranche le reste.
 */
export function porteeDuTir(p: { distanceM: number | null; portee: PorteeM; ennemiAuContact: boolean; sousLEau?: boolean; /** V4-92 : un vent fort souffle (désavantage aux attaques à distance avec une arme). */ ventFort?: boolean }): {
  refus: "hors_de_portee" | null;
  rateDOffice: boolean;
  desavantages: string[];
} {
  const eps = 1e-6;
  const d = p.distanceM;
  const longue = p.portee.longue ?? p.portee.normale;
  if (d !== null && d > longue + eps) return { refus: "hors_de_portee", rateDOffice: false, desavantages: [] };
  if (p.sousLEau && d !== null && d > p.portee.normale + eps) return { refus: null, rateDOffice: true, desavantages: [] };
  const desavantages: string[] = [];
  if (d !== null && d > p.portee.normale + eps) desavantages.push("longue portée");
  if (p.ennemiAuContact) desavantages.push("un ennemi au contact");
  if (p.sousLEau) desavantages.push("sous l'eau");
  if (p.ventFort) desavantages.push("vent fort");
  return { refus: null, rateDOffice: false, desavantages };
}

/** « Je lance ma dague », « je jette mon javelot » : une arme de corps à corps qu'on lance (propriété Lancer). Lexique fermé. */
export function tirLanceDemande(texte: string): boolean {
  return /\b(lance|lancer|jette|jeter|projette|balance)\b/i.test(texte);
}

// --- Les munitions --------------------------------------------------------

/** Après le combat, la moitié des munitions tirées se retrouve (arrondi en dessous). */
export function munitionsRecuperees(tirees: number): number {
  return Math.floor(Math.max(0, tirees) * donnees.munitions.fractionRecuperee);
}

/**
 * La munition qu'une arme de propriété Munitions tire : celle que dit sa
 * fiche (une arme maison), sinon celle du SRD pour cette arme, sinon aucune
 * (on ne devine pas : l'arme tire sans compter).
 */
export function cleDeMunition(cleArme: string, proprietes: readonly string[], deLaFiche: string | undefined): string | null {
  if (!proprietes.includes("ammunition")) return null;
  if (deLaFiche) return deLaFiche;
  return (donnees.munitions.parArme as Record<string, string>)[cleArme] ?? null;
}

// --- Propriétés ------------------------------------------------------------

/**
 * Arme lourde : désavantage au corps à corps sous 13 en Force, à distance sous
 * 13 en Dextérité. La fiche pose le désavantage sur ces propriétés de jet,
 * que `weaponRollProperties` ajoute à l'arme (`when.wielding`).
 */
export function proprietesDeJetLourdes(w: { properties: readonly string[]; isRanged: boolean }): string[] {
  if (!w.properties.includes("heavy")) return [];
  return [w.isRanged ? "heavy-ranged" : "heavy-melee"];
}

/** Les seuils de l'arme lourde (13 en Force, 13 en Dextérité). */
export const SEUILS_ARME_LOURDE = { force: donnees.lourde.forceMin, dexterite: donnees.lourde.dexMin } as const;

/** Allonge : 1,5 m, et 1,5 m de plus avec une arme qui a la propriété Allonge. */
export function allongeEnMetres(proprietes: readonly string[]): number {
  const pieds = donnees.allonge.contactPieds + (proprietes.includes("reach") ? donnees.allonge.enPlusPieds : 0);
  return pieds * M_PAR_PIED;
}

/** L'arme improvisée : 1d4, sans maîtrise, lancée à 6 m (18 m en longue portée). */
export const ARME_IMPROVISEE = {
  des: donnees.improvisee.des,
  maitrise: donnees.improvisee.maitrise,
  portee: porteeEnMetres({ normalFt: donnees.improvisee.portee.normale, longFt: donnees.improvisee.portee.longue }),
} as const;

// --- Assommer ----------------------------------------------------------------

/** « Je l'assomme », « sans le tuer » : le coup de corps à corps qui mettrait à 0 PV laisse la cible à 1 PV, Inconsciente. */
export function assommeDemande(texte: string): boolean {
  return /\bassomm|\bsans (le |la |les )?tuer\b|\bk\.?o\.?\b/i.test(texte);
}

/** Les PV et l'état laissés à la cible assommée. */
export const ASSOMMER = { pv: donnees.assommer.pv, etat: donnees.assommer.etat } as const;

// --- Sous l'eau ------------------------------------------------------------

/** Au corps à corps sous l'eau, sans vitesse de nage, désavantage, sauf avec des dégâts perforants. */
export function desavantageSousLEau(p: { vitesseDeNage: number; typeDeDegats: string | null }): boolean {
  if (p.vitesseDeNage > 0) return false;
  return !(p.typeDeDegats !== null && donnees.sousLEau.corpsACorpsSansDesavantage.includes(p.typeDeDegats));
}

/** Sous l'eau, tout a la résistance à ce type de dégâts. */
export const RESISTANCE_SOUS_L_EAU = donnees.sousLEau.resistance;

// --- Briser un objet ---------------------------------------------------------

export type TailleDObjet = "tiny" | "small" | "medium" | "large";

/**
 * Le profil d'un objet qu'on brise : la même forme que les pans de mur
 * (V4-179 : CA, PV, immunités, vulnérabilités), plus un seuil de dégâts.
 * CA selon la matière, PV selon la taille et la solidité (valeur fixe du
 * SRD) ; immunisé au poison et au psychique. Matière inconnue : `null`.
 */
export interface ProfilDObjet {
  ac: number;
  hp: number;
  immune: string[];
  vulnerable: string[];
  seuil: number | null;
}

export function profilDObjet(p: { matiere: string; taille: TailleDObjet; solidite: "fragile" | "resilient"; seuil?: number }): ProfilDObjet | null {
  const ac = (donnees.objets.ca as Record<string, number>)[p.matiere];
  if (ac === undefined) return null;
  return {
    ac,
    hp: donnees.objets.pv[p.taille][p.solidite],
    immune: [...donnees.objets.immunites],
    vulnerable: [...((donnees.objets.vulnerabilites as Record<string, string[]>)[p.matiere] ?? [])],
    seuil: p.seuil ?? null,
  };
}

/** Les dégâts qu'un objet subit vraiment d'un coup : sous son seuil, rien ; immunité, rien ; vulnérabilité, le double. */
export function degatsSurLObjet(o: ProfilDObjet, type: string | undefined, montant: number): number {
  if (o.seuil !== null && montant < o.seuil) return 0;
  if (type && o.immune.includes(type)) return 0;
  return type && o.vulnerable.includes(type) ? montant * 2 : montant;
}

/** Frapper l'objet : ses dégâts déjà subis montent ; il cède à 0 PV. */
export function frapperUnObjet(o: ProfilDObjet, dejaSubis: number, coup: readonly { type?: string; montant: number }[]): { subis: number; degats: number; restants: number; cede: boolean } {
  // Le seuil se compare au coup entier (« une seule attaque ou un seul effet »), pas à chacun de ses types.
  const brut = coup.reduce((s, d) => s + d.montant, 0);
  const sansSeuil = { ...o, seuil: null };
  const total = o.seuil !== null && brut < o.seuil ? 0 : coup.reduce((s, d) => s + degatsSurLObjet(sansSeuil, d.type, d.montant), 0);
  const degats = Math.min(o.hp, dejaSubis + total);
  return { subis: degats - dejaSubis, degats, restants: o.hp - degats, cede: degats >= o.hp };
}

/** Une munition tirée pendant le combat : la ligne du sac d'où elle vient, la clé de sa fiche, le nombre. */
export interface MunitionsTirees {
  cle: string;
  nombre: number;
}

/**
 * Retire une munition de la ligne du sac : `null` si la ligne n'est plus là
 * ou vide (le tir est refusé avant, ce cas ne se voit qu'en course). La ligne
 * vidée quitte le sac, comme une composante consumée.
 */
export function retirerUneMunition(inv: InventoryBlockData, ligne: string): InventoryBlockData | null {
  const l = inv.items.find((i) => i.id === ligne);
  if (!l || l.qty < 1) return null;
  const reste = l.qty - 1;
  return { ...inv, items: reste > 0 ? inv.items.map((i) => (i.id === ligne ? { ...i, qty: reste } : i)) : inv.items.filter((i) => i.id !== ligne) };
}

/**
 * Après le combat, la moitié de chaque munition tirée revient au sac : sur sa
 * ligne si elle y est encore, sinon une ligne neuve de la même fiche (le
 * carquois vidé). Rend le sac et ce qui est revenu, par clé.
 */
export function rendreLesMunitions(inv: InventoryBlockData, tirees: Readonly<Record<string, MunitionsTirees>>, nouvelId: () => string): { inventaire: InventoryBlockData; rendues: { cle: string; tirees: number; rendues: number }[] } {
  let items = inv.items;
  const rendues: { cle: string; tirees: number; rendues: number }[] = [];
  for (const [ligne, t] of Object.entries(tirees)) {
    const n = munitionsRecuperees(t.nombre);
    rendues.push({ cle: t.cle, tirees: t.nombre, rendues: n });
    if (n === 0) continue;
    const memeLigne = items.find((i) => i.id === ligne);
    const memeCle = memeLigne ?? items.find((i) => "ref" in i && i.ref.kind === "rule" && i.ref.key === t.cle && !i.magic);
    items = memeCle ? items.map((i) => (i.id === memeCle.id ? { ...i, qty: i.qty + n } : i)) : [...items, { id: nouvelId(), qty: n, ref: { kind: "rule", key: t.cle } }];
  }
  return { inventaire: { ...inv, items }, rendues };
}

/** Le don qui fait ignorer la propriété Chargement (Expert en arbalète, Manuel des joueurs 2024). */
export const IGNORE_CHARGEMENT = "crossbow-expert";

/**
 * Chargement : une seule munition par action, quel que soit le nombre
 * d'attaques (Attaque supplémentaire) ; un don peut l'ignorer.
 */
export function attaquesSelonChargement(attaques: number, proprietes: readonly string[] | undefined, ignore: boolean): number {
  return proprietes?.includes("loading") && !ignore ? Math.min(1, attaques) : attaques;
}

/**
 * V4-184 — un objet de métal (Antennes de l'oxydeur), d'après la clé de sa règle : l'armure et sa CA de base, ou
 * l'arme. `null` : un objet qui n'est pas de métal, ou inconnu (un objet magique a sa propre clé et n'y figure pas).
 */
export function objetDeMetal(cle: string): { genre: "armure"; base: number } | { genre: "arme" } | null {
  const base = (donnees.enMetal.armures as Record<string, number>)[cle];
  if (base !== undefined) return { genre: "armure", base };
  return donnees.enMetal.armes.includes(cle) ? { genre: "arme" } : null;
}

/** V4-184 — la rouille d'une arme : −n à ses jets d'attaque, « avec cette arme » seulement (ne la rend pas magique). */
export function modificateurDeRouille(corrosion: number, source: string, label: string): Modifier {
  return { target: "attack.weapon", op: "add", value: -corrosion, layer: 6, source, label: `${label} (rouillée)`, when: { this_item: true } };
}
