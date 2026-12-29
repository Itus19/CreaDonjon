import type { ResolvedEffect } from "./triggers";
import { estNeutralise } from "./roublard";
import { COUPS_BRUTAUX } from "../schemas/brutalStrikes";
import { MARQUE_HESITATION } from "./moine";
import { MARQUE_LETHARGIE } from "./lethargie";

/**
 * V4-130 — le barbare complet (SRD 5.2.1), en fonctions PURES : ce que le
 * moteur tranche pour la Rage (prolongée de tour en tour, interrompue),
 * la Témérité, le Coup brutal et ses effets, la Frénésie du Berserker, la
 * Rage implacable et la Puissance indomptable. Les services du solo et de la
 * table les appliquent ; les dés passent par le serveur (règle 8), jamais par
 * un modèle.
 */

export const RAGE = "barbarian-rage";
export const RAGE_EFFECT = "rage";
export const TEMERITE = "barbarian-reckless-attack";
export const TEMERITE_EFFECT = "reckless";
export const COUP_BRUTAL = "barbarian-brutal-strike";
export const COUP_BRUTAL_AMELIORE_13 = "barbarian-improved-brutal-strike-1";
export const COUP_BRUTAL_AMELIORE_17 = "barbarian-improved-brutal-strike-2";
export const FRENESIE = "berserker-frenzy";
export const RAGE_IMPLACABLE = "barbarian-relentless-rage";
export const RAGE_PERSISTANTE = "barbarian-persistent-rage";

/** Les clés du compte de tour (`turn_usage.once`) : la valeur est l'horodatage du tour où c'est arrivé. */
export const ONCE_RAGE_PROLONGEE = "rage:prolongee";
export const ONCE_RAGE_ENTREE = "rage:entree";
export const ONCE_PREMIERE_ATTAQUE = "attaque:premiere";
export const ONCE_FRENESIE = "frenesie";
export const ONCE_COUP_BRUTAL = "coup-brutal";
/** À la table, le Coup brutal pris ce tour a déjà joué ses dés et son effet (les dégâts suivent la touche). */
export const ONCE_COUP_BRUTAL_JOUE = "coup-brutal:joue";

// --- la Rage ----------------------------------------------------------------------

/**
 * « La Rage persiste jusqu'à la fin de votre tour suivant » ; à chaque tour,
 * une attaque contre un ennemi, une sauvegarde imposée à un ennemi ou une
 * action Bonus la prolongent d'un round. Lu à la FIN du tour du porteur : la
 * Rage entrée ce tour-ci tient encore (elle dure jusqu'à la fin du suivant),
 * une Rage prolongée ce tour-ci aussi ; sinon elle finit. Rage persistante
 * (niveau 15) : plus besoin de la prolonger, elle tient ses 10 minutes.
 */
export function rageTientApresLeTour(p: { entreeCeTour: boolean; prolongeeCeTour: boolean; persistante: boolean }): boolean {
  return p.persistante || p.entreeCeTour || p.prolongeeCeTour;
}

/**
 * La Rage finit tôt « si vous subissez l'état Neutralisé » (et les états qui le
 * contiennent) ; avec Rage persistante, seulement Inconscient. L'armure lourde
 * est lue par les modificateurs de l'effet (`when.armor`), qui cessent alors de
 * compter : la Rage finit aussi, par ce test (`armureLourde`).
 */
export function rageInterrompue(p: { conditions: readonly string[]; persistante: boolean; armureLourde?: boolean }): boolean {
  if (p.armureLourde) return true;
  if (p.persistante) return p.conditions.some((c) => ["unconscious", "inconscient"].includes(c.trim().toLowerCase()));
  return estNeutralise(p.conditions);
}

/**
 * En solo, la phrase prolonge la Rage par une action Bonus (« je prolonge ma
 * rage », « je garde ma rage », « je reste en rage »). Une Rage déjà active
 * qu'on « entre » de nouveau se prolonge aussi, sans dépenser d'usage.
 */
export function prolongeLaRage(text: string): boolean {
  const t = text.toLowerCase();
  return /\b(prolong\w*|entreten\w*|gard\w*|maint\w*|nourri\w*|reste\w*|attis\w*)\b[^.]{0,30}\brage\b/.test(t) || /\brage\b[^.]{0,20}\bprolong\w*/.test(t);
}

/** En solo, la phrase fait entrer en Rage : « j'entre en rage », « je laisse éclater ma rage », « je m'enrage ». */
export function entreEnRage(text: string): boolean {
  const t = text.toLowerCase();
  return /\b(entr\w*|pass\w*|bascul\w*|plong\w*)\s+(en|dans (ma|la|sa))\s+rage\b/.test(t) || /\bm'enrag\w*/.test(t) || /\b(laisse\w*|fai\w*)\s+(\w+\s+){0,2}(éclater|exploser|monter)\s+(ma|la|sa)\s+rage\b/.test(t);
}

// --- Témérité --------------------------------------------------------------------

/**
 * Témérité (niveau 2) : « quand vous effectuez le premier jet d'attaque de votre
 * tour » — seulement la première attaque, et l'avantage ne vaut que pour les
 * attaques basées sur la Force (`attack.weapon.str`). L'effet, « Téméraire »,
 * dure jusqu'au début du prochain tour du porteur (`playable-2024.json`).
 */
export function temeritePermise(p: { premiereAttaqueDuTour: boolean }): boolean {
  return p.premiereAttaqueDuTour;
}

/** En solo, la phrase choisit la Témérité : « sans retenue », « avec témérité », « témérairement », « je me découvre ». */
export function temeriteDansLaPhrase(text: string): boolean {
  const t = text.toLowerCase();
  return /t[ée]m[ée]r(it[ée]|aire\w*)/.test(t) || /sans (retenue|me (prot[ée]ger|d[ée]fendre|m[ée]nager))/.test(t) || /\bje me d[ée]couvre\b/.test(t) || /\btout pour l'attaque\b/.test(t);
}

// --- Coup brutal -----------------------------------------------------------------

export { COUPS_BRUTAUX };
export type CoupBrutal = (typeof COUPS_BRUTAUX)[number];

export const FICHES_DE_COUP_BRUTAL: Record<CoupBrutal, { nom: string; aptitude: string; aide: string }> = {
  forceful: { nom: "Coup appuyé", aptitude: COUP_BRUTAL, aide: "la cible est repoussée de 4,5 m ; vous pouvez la suivre de la moitié de votre Vitesse" },
  hamstring: { nom: "Coup au jarret", aptitude: COUP_BRUTAL, aide: "la Vitesse de la cible baisse de 4,5 m jusqu'au début de votre tour suivant" },
  staggering: { nom: "Coup stupéfiant", aptitude: COUP_BRUTAL_AMELIORE_13, aide: "désavantage à sa prochaine sauvegarde, pas d'attaque d'opportunité jusqu'au début de votre tour suivant" },
  sundering: { nom: "Coup déchirant", aptitude: COUP_BRUTAL_AMELIORE_13, aide: "+5 à la prochaine attaque d'une autre créature contre elle avant votre tour suivant" },
};

/** Les effets de Coup brutal que le personnage connaît : deux au niveau 9, quatre au niveau 13. */
export function coupsBrutauxConnus(aptitudes: readonly string[]): CoupBrutal[] {
  if (!aptitudes.includes(COUP_BRUTAL)) return [];
  return COUPS_BRUTAUX.filter((c) => aptitudes.includes(FICHES_DE_COUP_BRUTAL[c].aptitude));
}

/** Niveau 17 : deux effets différents à la fois, et 2d10 au lieu de 1d10. */
export function coupBrutalAuMax(aptitudes: readonly string[]): { effets: number; des: number } {
  return aptitudes.includes(COUP_BRUTAL_AMELIORE_17) ? { effets: 2, des: 2 } : { effets: 1, des: 1 };
}

/**
 * « Si vous recourez à Témérité, vous pouvez renoncer à l'Avantage pour un jet
 * d'attaque basé sur la Force, de votre choix et à votre tour. Le jet retenu ne
 * doit pas avoir le Désavantage. » Une fois par tour : la clé du compte de tour.
 */
export type RefusDeCoupBrutal = "sans_aptitude" | "sans_temerite" | "pas_la_force" | "desavantage" | "deja_fait";
export function coupBrutalPermis(p: {
  aptitudes: readonly string[];
  temeraire: boolean;
  caracteristique: string | null;
  /** L'avantage du jet SANS la Témérité : un désavantage d'une autre source l'interdit. */
  desavantageAilleurs: boolean;
  dejaCeTour: boolean;
}): RefusDeCoupBrutal | null {
  if (!p.aptitudes.includes(COUP_BRUTAL)) return "sans_aptitude";
  if (!p.temeraire) return "sans_temerite";
  if (p.caracteristique !== "str") return "pas_la_force";
  if (p.desavantageAilleurs) return "desavantage";
  if (p.dejaCeTour) return "deja_fait";
  return null;
}

/**
 * En solo, la phrase choisit le Coup brutal et ses effets : « coup brutal »
 * est exigé (« pour le repousser » seul reste la botte de l'arme) ; seul, il
 * prend le premier effet connu ; « pour le repousser » (appuyé), « au
 * jarret » / « pour le ralentir » / « l'entraver », « pour l'étourdir » /
 * « le sonner » (stupéfiant), « pour l'ouvrir » / « déchirer sa garde »
 * (déchirant). Rend `null` sans mention ; sinon les effets connus, au plus le
 * nombre permis, dans l'ordre de la phrase.
 */
export function coupBrutalDansLaPhrase(text: string, connus: readonly CoupBrutal[], max: number): CoupBrutal[] | null {
  const t = text.toLowerCase();
  const cites: { c: CoupBrutal; at: number }[] = [];
  const chercher = (c: CoupBrutal, re: RegExp) => {
    const m = re.exec(t);
    if (m) cites.push({ c, at: m.index });
  };
  chercher("forceful", /coup appuy[ée]|\b(re)?pouss(e|er|ant|es|ez)\b|\bfaire reculer\b/);
  chercher("hamstring", /jarret|\bralenti(r|ssant|s|t)?\b|\bentrav(e|er|ant)\b/);
  chercher("staggering", /stup[ée]fi\w*|[ée]tourdi(r|ssant)?|\bsonn(e|er|ant)\b|\b[ée]branl(e|er|ant)\b/);
  chercher("sundering", /d[ée]chir\w*|\bfend(re|ant)\b|\bouvrir sa garde\b|\bbriser sa garde\b/);
  const brutal = /coup(s)? brutal|coup(s)? brutaux|\bbrutalement\b/.test(t);
  if (!brutal) return null;
  const choisis = cites
    .sort((a, b) => a.at - b.at)
    .map((x) => x.c)
    .filter((c, i, l) => connus.includes(c) && l.indexOf(c) === i)
    .slice(0, max);
  return choisis.length > 0 ? choisis : connus.slice(0, 1);
}

/**
 * Les marques des effets qui durent, dans les états de la cible (comme les
 * bottes : `botte:<genre>:<source>:<round>`, `weaponMastery.ts`) :
 * - `hamstring` : −4,5 m de Vitesse jusqu'au début du prochain tour de la source, seulement le plus récent ;
 * - `stagger` : pas d'attaque d'opportunité jusqu'au début du prochain tour de la source ;
 * - `staggersave` : désavantage à la prochaine sauvegarde, consommée par elle ;
 * - `sunder` : +5 à la prochaine attaque d'une AUTRE créature, consommée, jusqu'au début du prochain tour de la source.
 */
export type MarqueDeCoupBrutal = "hamstring" | "stagger" | "staggersave" | "sunder";
export function marqueDeCoupBrutal(kind: MarqueDeCoupBrutal, source: string, round: number): string {
  return `botte:${kind}:${source}:${round}`;
}
export function lireMarqueDeCoupBrutal(condition: string): { kind: MarqueDeCoupBrutal; source: string; round: number } | null {
  const m = /^botte:(hamstring|stagger|staggersave|sunder):([^:]+):(\d+)$/.exec(condition);
  return m ? { kind: m[1] as MarqueDeCoupBrutal, source: m[2]!, round: Number(m[3]) } : null;
}

/** Coup appuyé : 15 pieds ; Coup au jarret : 15 pieds. */
export const COUP_APPUYE_METRES = 4.5;
export const COUP_AU_JARRET_METRES = 4.5;

export interface IssueDeCoupBrutal {
  /** Les dés de dégâts en plus, du type de l'arme. */
  des: { count: number; faces: 10 };
  /** Les états posés sur la cible (marques). */
  effects: ResolvedEffect[];
  /** Coup appuyé : la cible repoussée (déplacement forcé, `deplacementForce.ts`) ; l'auteur peut la suivre. */
  push?: { metres: number; suivre: true };
  notes: string[];
}

/**
 * Ce que fait un Coup brutal qui touche. Coup au jarret remplace un Coup au
 * jarret précédent sur la même cible (« le plus récent ») : l'appelant passe
 * les états actuels de la cible pour en retirer l'ancien.
 */
export function coupBrutalALaTouche(p: {
  coups: readonly CoupBrutal[];
  aptitudes: readonly string[];
  targetKey: string;
  sourceId: string;
  round: number;
  etatsDeLaCible: readonly string[];
}): IssueDeCoupBrutal {
  const { des } = coupBrutalAuMax(p.aptitudes);
  const effects: ResolvedEffect[] = [];
  const notes: string[] = [];
  let push: IssueDeCoupBrutal["push"];
  for (const c of p.coups) {
    notes.push(`${FICHES_DE_COUP_BRUTAL[c].nom} : ${FICHES_DE_COUP_BRUTAL[c].aide}`);
    switch (c) {
      case "forceful":
        push = { metres: COUP_APPUYE_METRES, suivre: true };
        break;
      case "hamstring":
        for (const ancien of p.etatsDeLaCible.filter((e) => lireMarqueDeCoupBrutal(e)?.kind === "hamstring")) effects.push({ action: "remove_condition", who: p.targetKey, key: ancien });
        effects.push({ action: "apply_condition", who: p.targetKey, key: marqueDeCoupBrutal("hamstring", p.sourceId, p.round) });
        break;
      case "staggering":
        effects.push({ action: "apply_condition", who: p.targetKey, key: marqueDeCoupBrutal("stagger", p.sourceId, p.round) });
        effects.push({ action: "apply_condition", who: p.targetKey, key: marqueDeCoupBrutal("staggersave", p.sourceId, p.round) });
        break;
      case "sundering":
        effects.push({ action: "apply_condition", who: p.targetKey, key: marqueDeCoupBrutal("sunder", p.sourceId, p.round) });
        break;
    }
  }
  return { des: { count: des, faces: 10 }, effects, ...(push ? { push } : {}), notes };
}

/** Coup au jarret : −4,5 m de Vitesse tant que la marque est là (une seule compte). */
export function vitesseAuJarret(vitesseMetres: number, conditions: readonly string[]): number {
  return conditions.some((c) => lireMarqueDeCoupBrutal(c)?.kind === "hamstring") ? Math.max(0, vitesseMetres - COUP_AU_JARRET_METRES) : vitesseMetres;
}

/** Coup stupéfiant (et V4-172, l'Hésitation de la Technique de la Paume ; V4-258, la léthargie d'une aura) : la cible ne peut pas faire d'attaque d'opportunité. */
export function opportuniteInterdite(conditions: readonly string[]): boolean {
  return conditions.some((c) => lireMarqueDeCoupBrutal(c)?.kind === "stagger" || c === MARQUE_HESITATION || c === MARQUE_LETHARGIE);
}

/** Coup stupéfiant : la prochaine sauvegarde a le désavantage ; la marque à retirer, s'il y en a une. */
export function sauvegardeStupefiee(conditions: readonly string[]): string | null {
  return conditions.find((c) => lireMarqueDeCoupBrutal(c)?.kind === "staggersave") ?? null;
}

/** Coup déchirant : +5 à la prochaine attaque d'une AUTRE créature que la source ; la marque à consommer. */
export function bonusDechirant(conditions: readonly string[], attaquant: string): { bonus: number; marque: string | null } {
  const marque = conditions.find((c) => {
    const m = lireMarqueDeCoupBrutal(c);
    return m?.kind === "sunder" && m.source !== attaquant;
  });
  return marque ? { bonus: 5, marque } : { bonus: 0, marque: null };
}

/** Au changement de tour : les marques du Coup brutal finissent au début du prochain tour de leur source (la sauvegarde stupéfiée aussi : simplification, elle vaut pour toutes ses sauvegardes jusque-là). */
export function marquesDeCoupBrutalEteintes(conditions: readonly string[], p: { startingSource: string | null }): string[] {
  return conditions.filter((c) => {
    const m = lireMarqueDeCoupBrutal(c);
    return m !== null && m.source === p.startingSource;
  });
}

/** Le nom à l'écran d'une marque de Coup brutal, sinon `null`. */
export function nomDeMarqueDeCoupBrutal(condition: string): string | null {
  const m = lireMarqueDeCoupBrutal(condition);
  if (!m) return null;
  return m.kind === "hamstring" ? "Au jarret" : m.kind === "sunder" ? "Garde déchirée" : "Stupéfié";
}

// --- Frénésie (Berserker 3) ------------------------------------------------------

/**
 * « Si vous recourez à Témérité alors que votre Rage est active, vous infligez
 * des dégâts supplémentaires à la première cible que vous touchez à votre tour
 * avec une attaque basée sur la Force » : autant de d6 que le bonus de Rage aux
 * dégâts. Une fois par tour (la clé du compte de tour).
 */
export function frenesieSApplique(p: { aptitudes: readonly string[]; enRage: boolean; temeraire: boolean; caracteristique: string | null; dejaCeTour: boolean }): boolean {
  return p.aptitudes.includes(FRENESIE) && p.enRage && p.temeraire && p.caracteristique === "str" && !p.dejaCeTour;
}

export function desDeFrenesie(bonusDeRage: number): { count: number; faces: 6 } {
  return { count: Math.max(0, bonusDeRage), faces: 6 };
}

// --- Rage implacable (niveau 11) -------------------------------------------------

/** Le DD : 10, puis +5 à chaque usage depuis le dernier repos (court ou long). */
export function ddRageImplacable(usagesDepuisLeRepos: number): number {
  return 10 + 5 * Math.max(0, usagesDepuisLeRepos);
}

/** Réussie, les points de vie passent au double du niveau de Barbare. */
export function pvRageImplacable(niveauDeBarbare: number): number {
  return 2 * Math.max(1, niveauDeBarbare);
}

/**
 * Tomber à 0 PV « alors que votre Rage est active et que vous ne mourez pas sur
 * le coup » : la sauvegarde de Constitution est tentée d'office (rien à perdre).
 */
export function rageImplacableTentee(p: { aptitudes: readonly string[]; enRage: boolean; tueSurLeCoup: boolean }): boolean {
  return p.aptitudes.includes(RAGE_IMPLACABLE) && p.enRage && !p.tueSurLeCoup;
}

// --- Puissance indomptable (niveau 18), Sens du danger (niveau 2) ------------------

/** « Si le total d'un test ou d'une sauvegarde de Force est inférieur à votre valeur de Force, utilisez celle-ci. » */
export function totalIndomptable(total: number, valeurDeForce: number, actif: boolean): number {
  return actif ? Math.max(total, valeurDeForce) : total;
}

/** Sens du danger : l'avantage aux sauvegardes de Dextérité, « sauf si vous subissez l'état Neutralisé ». */
export function sensDuDangerJoue(p: { sensDuDanger: boolean; caracteristique: string; conditions: readonly string[] }): boolean {
  return p.sensDuDanger && p.caracteristique === "dex" && !estNeutralise(p.conditions);
}

// --- Savoir primal (niveau 3) ----------------------------------------------------

/** Les compétences que la Rage permet de tenter avec la Force. */
export const COMPETENCES_PRIMALES = ["acrobatics", "stealth", "intimidation", "perception", "survival"] as const;
