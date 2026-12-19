import type { Rng } from "../dice/rng";
import { formeSauvageInterrompue } from "./druide";

/**
 * V4-171 — le clerc, en fonctions PURES : les soins renforcés du Domaine de
 * la Vie (Disciple de la Vie, Guérisseur béni, Guérison suprême), la
 * répartition de Survivance, l'Intervention divine et les phrases du solo.
 *
 * Les soins renforcés sont des DRAPEAUX de la fiche (cibles `heal.*` d'un
 * modificateur, lus par `characterSheet()` en `healing`) : une règle maison
 * peut les poser comme le Domaine de la Vie, sans code de plus. Les dés sont
 * lancés par le serveur (règle 8) ; ici, on ne fait que compter.
 */

export const INCANTATION_DU_CLERC = "cleric-spellcasting";
export const INTERVENTION_DIVINE = "cleric-divine-intervention";
export const INTERVENTION_DIVINE_SUPREME = "cleric-greater-divine-intervention";
/** La ressource d'Intervention divine (fiche `cleric-divine-intervention`) : 1, rendue d'un cran à chaque repos long. */
export const RESSOURCE_INTERVENTION = "divine-intervention";
export const SOUHAIT = "wish";
/** Le plus haut niveau de sort qu'Intervention divine lance (Souhait à part, au niveau 20). */
export const NIVEAU_MAX_INTERVENTION = 5;

/** Conduit divin du clerc : la règle qui pose l'effet « Renvoyée ». */
export const CONDUIT_DU_CLERC = "cleric-channel-divinity";
export const EFFET_RENVOYEE = "turned";

/** Impacts bénis améliorés (Clerc 14) : la règle et son activation « vitalité » (Incantation puissante améliorée). */
export const IMPACTS_BENIS_AMELIORES = "cleric-improved-blessed-strikes";
export const VITALITE_PUISSANTE = "potent-vitality";
/** L'usage daté du tour : un sort mineur de clerc a infligé des dégâts (nombre `turn.cantrip_damage` de l'activation). */
export const ONCE_SORT_MINEUR_BLESSANT = "sort_mineur:degats";
/** L'option Incantation puissante d'Impacts bénis, telle que `has_feature` la lit. */
export const CHOIX_INCANTATION_PUISSANTE = "choice:cleric-blessed-strikes.strikes=potent-spellcasting";

/** Un sort mineur de la liste du clerc. */
export function sortMineurDeClerc(sort: { level?: number; lists?: readonly string[] } | null | undefined): boolean {
  return sort?.level === 0 && (sort.lists ?? []).includes("cleric");
}

/**
 * Renvoi des morts-vivants : « L'effet prend fin [...] si vous subissez l'état
 * Neutralisé ou si vous mourez. » Les mêmes états que la fin de la Forme
 * sauvage (Neutralisé et ceux qui l'impliquent), plus 0 PV.
 */
export function renvoiInterrompu(p: { conditions: readonly string[]; mort?: boolean }): boolean {
  return formeSauvageInterrompue(p);
}

/** Ce que les règles du personnage ajoutent à ses soins (`DerivedSheet.healing`). */
export interface SoinsDeLaFiche {
  /** Disciple de la Vie (`heal.slot_bonus`) : un sort de soin lancé par un emplacement rend `slotBonus` + niveau de l'emplacement de plus. 0 : aucun. */
  slotBonus: number;
  /** Guérisseur béni (`heal.self_on_others`) : soigner autrui par un emplacement rend au lanceur `selfOnOthers` + niveau de l'emplacement. 0 : aucun. */
  selfOnOthers: number;
  /** Guérison suprême (`heal.max_dice`) : les dés de soin d'un sort ou d'une aptitude valent leur maximum. */
  maxDice: boolean;
  /** V4-195 (Lueur d'espoir, `heal.received_max`) : les soins que ce personnage REÇOIT valent leur maximum. Absent : non. */
  receivedMax?: boolean;
}

export const AUCUN_SOIN_RENFORCE: SoinsDeLaFiche = { slotBonus: 0, selfOnOthers: 0, maxDice: false };

/** Le lancer d'un sort de soin, tel que `castSpell` le connaît. */
export interface LancerDeSoin {
  /** Le niveau de l'emplacement dépensé ; 0 pour un sort mineur. */
  niveauEmplacement: number;
  /** Un emplacement a-t-il vraiment été dépensé ? Un rituel, un lancer gratuit, un objet, l'Intervention divine : non. */
  emplacementDepense: boolean;
}

/** Disciple de la Vie : « 2 plus le niveau de l'emplacement de sort » de plus, à chaque créature soignée, si un emplacement a payé. */
export function bonusDeDisciple(soins: SoinsDeLaFiche, l: LancerDeSoin): number {
  return soins.slotBonus > 0 && l.emplacementDepense && l.niveauEmplacement > 0 ? soins.slotBonus + l.niveauEmplacement : 0;
}

/**
 * Guérisseur béni : « aussitôt après avoir lancé par un emplacement un sort qui
 * restitue des points de vie à une ou plusieurs créatures autres que vous »,
 * le lanceur regagne 2 + le niveau de l'emplacement. 0 si personne d'autre n'a
 * été soigné (soi seul ne compte pas).
 */
export function soinDuGuerisseurBeni(soins: SoinsDeLaFiche, l: LancerDeSoin & { autruiSoigne: boolean }): number {
  return soins.selfOnOthers > 0 && l.autruiSoigne && l.emplacementDepense && l.niveauEmplacement > 0 ? soins.selfOnOthers + l.niveauEmplacement : 0;
}

/**
 * Survivance : la réserve se répartit dans l'ordre donné, chaque créature
 * remontant au plus à la moitié de son maximum (arrondie à l'inférieur). Une
 * créature déjà au-dessus ne reçoit rien. Le reste de la réserve est perdu.
 * La même règle que l'effet `heal` à `pool` et `up_to_half` (`effectList.ts`),
 * ici pour l'aperçu de la carte et le choix des cibles en solo.
 */
export function repartirSurvivance(reserve: number, creatures: readonly { id: string; current: number; max: number }[]): { id: string; soin: number }[] {
  let reste = Math.max(0, Math.floor(reserve));
  return creatures.map((c) => {
    const soin = Math.min(reste, plafondMoitie(c.current, c.max));
    reste -= soin;
    return { id: c.id, soin };
  });
}

/** Ce qui manque à une créature pour atteindre la moitié de son maximum (jamais négatif). */
export function plafondMoitie(current: number, max: number): number {
  return Math.max(0, Math.floor(max / 2) - current);
}

/** En péril (règles 2024) : à la moitié de ses points de vie ou moins, et encore debout ou à 0. */
export function enPeril(current: number, max: number): boolean {
  return max > 0 && current <= Math.floor(max / 2);
}

/** Les créatures en péril, les plus blessées d'abord (en proportion) : l'ordre du solo pour Survivance. */
export function ciblesDeSurvivance<T extends { current: number; max: number }>(creatures: readonly T[]): T[] {
  return creatures.filter((c) => enPeril(c.current, c.max)).sort((a, b) => a.current / a.max - b.current / b.max);
}

export type RefusIntervention = "not_cleric_spell" | "level_too_high" | "reaction_spell" | "intervention_spent" | "no_divine_intervention";

/**
 * Intervention divine (Clerc 10) : un sort de clerc du 5e niveau ou moins dont
 * l'incantation n'est pas une réaction, sans emplacement ni composante
 * matérielle ; une fois par repos long. Souhait au niveau 20 (Intervention
 * divine suprême), qui coûte alors 2d4 repos longs.
 */
export function interventionPermise(p: {
  aptitude: boolean;
  supreme: boolean;
  disponible: boolean;
  cle: string;
  niveauDuSort: number;
  listes: readonly string[];
  reaction: boolean;
}): { ok: true; souhait: boolean } | { ok: false; reason: RefusIntervention } {
  if (!p.aptitude) return { ok: false, reason: "no_divine_intervention" };
  if (!p.disponible) return { ok: false, reason: "intervention_spent" };
  if (p.cle === SOUHAIT && p.supreme) return { ok: true, souhait: true };
  if (!p.listes.includes("cleric")) return { ok: false, reason: "not_cleric_spell" };
  if (p.niveauDuSort > NIVEAU_MAX_INTERVENTION) return { ok: false, reason: "level_too_high" };
  if (p.reaction) return { ok: false, reason: "reaction_spell" };
  return { ok: true, souhait: false };
}

/**
 * Ce que l'Intervention divine laisse « dépensé » sur sa ressource : 1 (rendue
 * au prochain repos long) ; 2d4 après Souhait (un cran rendu par repos long,
 * soit 2d4 repos longs avant de recommencer). Les dés au serveur.
 */
export function usureDeLIntervention(souhait: boolean, rng: Rng): number {
  if (!souhait) return 1;
  return rng.nextInt(4) + 1 + rng.nextInt(4) + 1;
}

const plat = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[’']/g, " ");

/** « j'invoque une intervention divine », « intervention divine : Rappel à la vie » : le sort nommé part par l'Intervention divine. */
export function interventionDemandee(texte: string): boolean {
  return /intervention divine|divine intervention/.test(plat(texte));
}

/** « je renvoie les morts-vivants », « Renvoi des morts-vivants ». `sear` : « en les calcinant », « avec Calcination ». */
export function renvoiDemande(texte: string): { calcination: boolean } | null {
  const t = plat(texte);
  if (!/renvoi|renvoie|turn undead|chasse les morts|repousse les morts/.test(t) || !/mort|undead/.test(t)) return null;
  return { calcination: /calcin|brul|sear/.test(t) };
}

/**
 * « étincelle divine sur Brann » (soin si la phrase soigne, ou vise un allié
 * nommé par l'appelant) ; « étincelle divine radiante sur le zombie »,
 * « nécrotique ». `null` si la phrase ne la demande pas ; `soin` si elle
 * soigne, sinon le type nommé, ou `degats` sans type (l'appelant choisit).
 */
export function etincelleDemandee(texte: string): "heal" | "necrotic" | "radiant" | "degats" | null {
  const t = plat(texte);
  if (!/etincelle divine|divine spark/.test(t)) return null;
  if (/necrot/.test(t)) return "necrotic";
  if (/radian/.test(t)) return "radiant";
  if (/soign|soin|guer|rend .*vie|heal/.test(t)) return "heal";
  return "degats";
}

/** « Survivance », « je libère Survivance » (Domaine de la Vie). */
export function survivanceDemandee(texte: string): boolean {
  return /survivance|preserve life/.test(plat(texte));
}

/**
 * Le présent que la phrase nomme, parmi `noms` : le nom entier d'abord (le plus
 * long gagne), sinon un mot de quatre lettres ou plus du nom. `null` : personne.
 */
export function nommeDansLaPhrase(texte: string, noms: readonly string[]): number | null {
  const t = ` ${plat(texte).replace(/[^a-z0-9 ]/g, " ")} `;
  const entiers = noms
    .map((n, i) => ({ i, n: plat(n).replace(/[^a-z0-9 ]/g, " ").trim() }))
    .filter((x) => x.n.length > 0 && t.includes(` ${x.n} `))
    .sort((a, b) => b.n.length - a.n.length);
  if (entiers[0]) return entiers[0].i;
  for (let i = 0; i < noms.length; i++) {
    const mots = plat(noms[i]!).split(/[^a-z0-9]+/).filter((m) => m.length >= 4);
    if (mots.some((m) => t.includes(` ${m} `))) return i;
  }
  return null;
}
