import type { ReserveARepartir } from "@/lib/ui/activationApi";
import type { AnnonceDeDeplacement } from "@/src/core/rules/annonceDeDeplacement";
import { COUPS_BRUTAUX } from "@/src/core/schemas/brutalStrikes";
import { OWN_INITIATIVE_MAX, OWN_INITIATIVE_MIN, sortByInitiative } from "@/src/core/rules/combat";
import { readUnversionedSpellBlock } from "@/src/core/rules/spellForm";
import { formatFormulaNode } from "@/src/core/formula/format";
import { DAMAGE_TYPE_LABELS_FR } from "@/src/i18n/fr";
import { zEffectsBlockData } from "@/src/core/schemas/rule-blocks";
import { spellGenre, spellSummary } from "@/src/core/rules/spellCast";
import { delaiEnMinutes } from "@/src/core/rules/relever";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import type { ParticipantCharacteristics } from "@/src/server/services/combats";
import type { SortieJet } from "@/lib/ui/outilDes";
import type { DeSaisiUi } from "@/lib/ui/deDeLaTable";
import type { PlayerTargetedRollInput, TargetedRollInput } from "@/lib/combats/schemas";
import type { RollDisplay } from "@/src/core/dice/diceTool";
import type { AdvantageState } from "@/src/core/rules/action";
import { npcSaveActionFromAction } from "@/src/core/rules/actionsDeSauvegarde";
import { abilityKey, abilityName, creatureResourcesFrom, usagesRestants } from "@/src/core/rules/creatureRecharge";
import { areaTargetsInScene, incantationDuPnj, type ZoneDeSort } from "@/src/core/rules/npcSpells";
import type { PlayerCombatParticipant } from "@/src/core/rules/combatPlayerView";
import { zEffectArea } from "@/src/core/schemas/rule-blocks/effectVocabulary";

/**
 * Logique pure de l'outil Initiative (V3.1-38) : la phase d'un combat, l'ordre,
 * qui manque aux jets, la menace restante, les PV et leur anneau, le nom
 * d'origine d'un adversaire renommé, les actions d'un participant et la forme
 * des jets ciblés. Rien ici ne lance un dé ni ne tranche une règle (règle 8) :
 * on décrit le jet que le serveur résoudra, et on lit ce qu'il a rendu.
 */

// ---- la phase d'un combat ----------------------------------------------------

export type PhaseCombat = "draft" | "rolling" | "running" | "paused" | "ended";

const PHASES: readonly PhaseCombat[] = ["draft", "rolling", "running", "paused", "ended"];

/** Le statut de la base, ramené à une phase connue (un statut inconnu vaut « pas engagé »). */
export function phaseDe(status: string): PhaseCombat {
  return PHASES.find((p) => p === status) ?? "draft";
}

// ---- l'ordre et les jets -----------------------------------------------------

/** Initiative décroissante, égalité par ordre d'ajout, sans score en dernier (noyau `sortByInitiative`). */
export function ordonner(participants: readonly CombatParticipantRow[]): CombatParticipantRow[] {
  return sortByInitiative(
    participants.map((row) => ({ id: row.id, initiative: row.initiative, displayOrder: row.display_order, row }))
  ).map((o) => o.row);
}

/** Un participant `entity` est un personnage de joueuse : c'est elle qui lance (ou le MJ à sa place). */
export function estUnPj(p: CombatParticipantRow): boolean {
  return p.source_kind === "entity";
}

/**
 * V4-146 (esquisse A) — les porteurs d'aura dont le MJ peut dire cette ligne « dans l'aura » à la main :
 * sur un allié (PJ ou allié), chaque autre porteur, quand l'un des deux n'a pas de jeton sur le plan
 * (posés tous deux, la distance mesurée l'emporte). Un porteur déjà allumé reste montré, pour l'éteindre.
 * V4-149 : sur un adversaire, seulement les porteurs dont le Nimbe sacré est allumé (l'aura frappe les ennemis).
 */
export function aurasADire(
  p: CombatParticipantRow,
  participants: readonly CombatParticipantRow[],
  porteurs: readonly string[],
  /** V4-149 (esquisse A) : les porteurs dont l'aura frappe les ennemis en ce moment (Nimbe sacré allumé) ; seuls offerts sur un adversaire. */
  contreLesEnnemis: readonly string[] = [],
): CombatParticipantRow[] {
  if (!p.is_ally && !estUnPj(p)) porteurs = porteurs.filter((id) => contreLesEnnemis.includes(id));
  const pose = (q: CombatParticipantRow) => q.pos_x !== null && q.pos_y !== null;
  const allumees = p.in_aura_of ?? [];
  return participants.filter((q) => q.id !== p.id && porteurs.includes(q.id) && (!pose(p) || !pose(q) || allumees.includes(q.id)));
}

/** Les joueuses dont le PJ n'a pas encore de score. */
export function joueusesEnAttente(participants: readonly CombatParticipantRow[]): CombatParticipantRow[] {
  return participants.filter((p) => estUnPj(p) && p.initiative === null);
}

/** Ce que le serveur lance au « Commencer » : tout ce qui n'est pas un PJ et n'a pas de score. */
export function adversairesSansInitiative(participants: readonly CombatParticipantRow[]): CombatParticipantRow[] {
  return participants.filter((p) => !estUnPj(p) && p.initiative === null);
}

/** « Round 1 » quand tout le monde a un score — et qu'il y a quelqu'un. */
export function peutCommencerRound(participants: readonly CombatParticipantRow[]): boolean {
  return participants.length > 0 && participants.every((p) => p.initiative !== null);
}

/** ▲▼ du score : un cran, dans les bornes que la base impose aux scores des joueuses. */
export function pasInitiative(valeur: number, sens: 1 | -1): number {
  return Math.max(OWN_INITIATIVE_MIN, Math.min(OWN_INITIATIVE_MAX, valeur + sens));
}

/** Le score de départ quand on touche un « … » : une valeur médiane plutôt qu'un champ vide. */
export const INITIATIVE_DE_DEPART = 10;

// ---- états ---------------------------------------------------------------------

/** Les états d'un participant (colonne JSON : on rétrécit, on ne suppose pas). */
export function etatsDe(p: CombatParticipantRow): string[] {
  return Array.isArray(p.conditions) ? p.conditions.filter((c): c is string => typeof c === "string") : [];
}

/** Le libellé de concentration d'un participant, s'il se concentre. */
export function concentrationDe(p: CombatParticipantRow): string | null {
  const c = p.concentration;
  if (c !== null && typeof c === "object" && !Array.isArray(c) && typeof (c as { label?: unknown }).label === "string") {
    return (c as { label: string }).label;
  }
  return null;
}

// ---- menace et fin ------------------------------------------------------------

/** Un adversaire est debout tant que ses PV ne sont pas tombés à 0 ; sans PV connus, il compte comme debout. */
function estDebout(p: CombatParticipantRow): boolean {
  return p.hp_max === null || p.hp_max <= 0 || (p.hp_current ?? p.hp_max) > 0;
}

export interface Menace {
  restant: number;
  total: number;
  pourcent: number;
}

/**
 * « Menace restante » : l'XP des adversaires encore debout rapportée à celle de
 * tous les adversaires de la rencontre. Un adversaire dont on ne connaît pas
 * l'XP (saisie libre) ne pèse rien ; sans rien à peser, pas de menace.
 */
export function menaceRestante(participants: readonly CombatParticipantRow[], xpParCle: Readonly<Record<string, number>>): Menace | null {
  let total = 0;
  let restant = 0;
  for (const p of participants) {
    if (p.is_ally || p.rule_key === null) continue;
    const xp = xpParCle[p.rule_key];
    if (xp === undefined || xp <= 0) continue;
    total += xp;
    if (estDebout(p)) restant += xp;
  }
  if (total === 0) return null;
  return { restant, total, pourcent: Math.round((100 * restant) / total) };
}

/**
 * Vrai quand tous les adversaires dont on connaît les PV sont tombés : le MJ
 * confirme alors la fin. Un piège sans PV ne bloque ni ne déclenche rien.
 */
export function tousAdversairesVaincus(participants: readonly CombatParticipantRow[]): boolean {
  const suivis = participants.filter((p) => !p.is_ally && p.hp_max !== null && p.hp_max > 0);
  return suivis.length > 0 && suivis.every((p) => (p.hp_current ?? 0) <= 0);
}

// ---- PV ------------------------------------------------------------------------

/** Les dégâts entament d'abord les PV temporaires ; un soin ne touche qu'aux PV, jusqu'au maximum. Jamais sous 0. */
export function appliquerPv(p: CombatParticipantRow, delta: number): { hpCurrent: number; tempHp: number } {
  const courant = p.hp_current ?? 0;
  const max = p.hp_max ?? courant;
  if (delta >= 0) return { hpCurrent: Math.min(max, courant + delta), tempHp: p.temp_hp };
  const absorbe = Math.min(p.temp_hp, -delta);
  const reste = -delta - absorbe;
  return { hpCurrent: Math.max(0, courant - reste), tempHp: p.temp_hp - absorbe };
}

export type TonAnneau = "plein" | "moyen" | "bas" | "hors";

export interface FractionsAnneau {
  /** 0 à 100 : l'arc des PV. */
  pv: number;
  /** 0 à 100 : l'arc bleu des PV temporaires, autour. */
  temp: number;
  ton: TonAnneau;
}

/** L'anneau d'un participant ; `null` sans PV maximum (rien à jauger). */
export function fractionsAnneau(p: CombatParticipantRow): FractionsAnneau | null {
  if (p.hp_max === null || p.hp_max <= 0) return null;
  const courant = Math.max(0, p.hp_current ?? 0);
  const ratio = Math.min(1, courant / p.hp_max);
  // Un tiers et deux tiers, comparés en entiers : 5 PV sur 15 est « bas », sans erreur d'arrondi.
  const ton: TonAnneau = courant <= 0 ? "hors" : courant * 3 <= p.hp_max ? "bas" : courant * 3 <= 2 * p.hp_max ? "moyen" : "plein";
  return { pv: Math.round(ratio * 100), temp: Math.min(100, Math.round((100 * p.temp_hp) / p.hp_max)), ton };
}

/** « 20/15 » : PV plus PV temporaires, sur le maximum. `null` sans PV maximum. */
export function libellePv(p: CombatParticipantRow): string | null {
  if (p.hp_max === null || p.hp_max <= 0) return null;
  return `${(p.hp_current ?? 0) + p.temp_hp}/${p.hp_max}`;
}

// ---- renommer -------------------------------------------------------------------

/**
 * Le nom d'origine d'un adversaire renommé, que seul le MJ voit. Le serveur ne
 * le garde pas : on le relit du monstre de la fiche de règle. Tant que le nom
 * affiché commence par celui du monstre (« Gobelin 1 »), il n'est pas renommé.
 */
export function nomOrigine(p: CombatParticipantRow, nomsParCle: Readonly<Record<string, string>>): string | null {
  if (p.source_kind !== "statblock" || p.rule_key === null) return null;
  const origine = nomsParCle[p.rule_key];
  if (!origine) return null;
  return p.label.trim().toLowerCase().startsWith(origine.trim().toLowerCase()) ? null : origine;
}

// ---- les actions d'un monstre ------------------------------------------------------

export interface ActionAffichee {
  nom: string;
  description: string;
  /** Bonus de touche (« Touche +5 ») ; `null` sans jet d'attaque. */
  touche: number | null;
  /** Les dés de dégâts (« 1d6 perçant ») ; `null` sans dégâts. */
  degats: string | null;
  /** Le DD d'une sauvegarde que la description annonce ; `null` sinon. */
  dd: number | null;
}

const MOTIF_DD = /\b(?:DD|DC)\s*(\d{1,2})\b/i;

/** Toutes les actions du bloc de monstre (actions, puis actions légendaires), prêtes à afficher. */
export function actionsDeMonstre(caracteristiques: ParticipantCharacteristics): ActionAffichee[] {
  if (caracteristiques.kind !== "monster") return [];
  const entrees = [...(caracteristiques.actions?.actions ?? []), ...(caracteristiques.legendaryActions?.actions ?? [])];
  return entrees.map((a) => ({
    nom: a.name,
    description: a.description,
    touche: a.attack_bonus ?? null,
    // V4-166 : le type de dégâts en français (« tranchants »), la donnée du SRD l'écrit en anglais (« Slashing »).
    degats: a.damage && a.damage.length > 0 ? a.damage.map((d) => `${formatFormulaNode(d.dice)}${d.type ? ` ${(DAMAGE_TYPE_LABELS_FR[d.type.toLowerCase()] ?? d.type).toLowerCase()}` : ""}`).join(" + ") : null,
    dd: a.attack_bonus === undefined ? ddDeLaDescription(a.description) : null,
  }));
}

function ddDeLaDescription(description: string): number | null {
  const m = MOTIF_DD.exec(description);
  return m ? Number(m[1]) : null;
}

// ---- les actions d'un personnage ------------------------------------------------------

/** Ce que la fiche de règle d'une entrée dit d'elle (`useRuleEntryBlocks`). */
export interface BlocDeRegle {
  blockType: string;
  data: unknown;
}

/** Une arme : sa fiche de règle porte un bloc `weapon`. */
export function estUneArme(blocs: readonly BlocDeRegle[] | undefined): boolean {
  return blocs?.some((b) => b.blockType === "weapon") ?? false;
}

export type GenreSort = "spell_attack" | "spell_save" | "heal" | "spell_effect";

/**
 * Quel jet ciblé un sort sait faire, d'après son premier effet : un jet
 * d'attaque, une sauvegarde de la cible, ou une formule sans type de dégâts
 * (un soin). Sans l'un des trois, le sort n'a pas de bouton ici. Le niveau est
 * celui de la fiche (0 : sort mineur, jamais d'emplacement).
 */
/** V4-175 (esquisse A) : ce que dit le bouton d'un sort sans jet du lanceur. */
export type GesteDuSort = "prononcer" | "relever" | "dissiper" | "deceler";

export function classerSort(blocs: readonly BlocDeRegle[] | undefined): { genre: GenreSort | null; niveau: number; geste?: GesteDuSort; /** V4-175 (esquisse A) : le délai d'un sort qui relève, en minutes de jeu. */ delaiMinutes?: number } {
  const casting = blocs?.find((b) => b.blockType === "spell_casting")?.data;
  const niveauLu = casting !== null && typeof casting === "object" ? (casting as { level?: unknown }).level : undefined;
  const niveau = typeof niveauLu === "number" && Number.isInteger(niveauLu) && niveauLu >= 0 ? niveauLu : 0;
  // V4-55 : relu en v2, même une fiche maison encore écrite en v1.
  const effets = zEffectsBlockData.safeParse(readUnversionedSpellBlock("effects", blocs?.find((b) => b.blockType === "effects")?.data));
  // V3.2-96 : le même critère que le solo (`spellGenre`) ; les dégâts sans jet et les effets au récit n'ont pas de bouton ciblé ici.
  const genre = spellGenre(effets.success ? effets.data : undefined);
  if (genre === "attack") return { genre: "spell_attack", niveau };
  if (genre === "save") return { genre: "spell_save", niveau };
  if (genre === "heal") return { genre: "heal", niveau };
  // V4-151 : un mot de pouvoir (selon les PV de la cible) se prononce, sans jet du lanceur.
  if (genre === "threshold") return { genre: "spell_effect", niveau, geste: "prononcer" };
  // V4-175 (esquisse A) : relever un mort, dissiper un effet, déceler ; le serveur tranche (date de la mort, niveau du sort).
  if (genre === "raise") {
    const noeud = effets.success ? spellSummary(effets.data).raise : null;
    return { genre: "spell_effect", niveau, geste: "relever", ...(noeud ? { delaiMinutes: delaiEnMinutes(noeud.within) } : {}) };
  }
  if (genre === "end_effect") return { genre: "spell_effect", niveau, geste: "dissiper" };
  if (genre === "detect") return { genre: "spell_effect", niveau, geste: "deceler" };
  return { genre: null, niveau };
}

/**
 * V4-129 — ce que le magicien Évocateur peut choisir au lancer de ce sort, à la table (esquisse A) :
 * la Surcharge (Évocateur 14 : sort de niveau 1 à 5 qui inflige des dégâts) et l'épargne du Façonneur de
 * sorts (Évocateur 6 : un sort d'évocation à sauvegarde). Le serveur revérifie tout (`castSpell`, `targetedRoll`).
 */
export function choixDuMagicien(p: {
  classes: readonly { class: { kind: string; key?: string }; level: number; subclass: { kind: string; key?: string } | null }[];
  genre: GenreSort | null;
  niveau: number;
  ecole: string | undefined;
}): { surcharge: boolean; epargne: boolean } {
  const magicien = p.classes.find((c) => c.class.kind === "rule" && c.class.key === "wizard");
  const evocateur = magicien?.subclass?.kind === "rule" && magicien.subclass.key === "evoker";
  const niveauMagicien = evocateur ? (magicien?.level ?? 0) : 0;
  const degats = p.genre === "spell_attack" || p.genre === "spell_save";
  return {
    surcharge: niveauMagicien >= 14 && degats && p.niveau >= 1 && p.niveau <= 5,
    epargne: niveauMagicien >= 6 && p.genre === "spell_save" && (p.ecole ?? "").toLowerCase() === "evocation",
  };
}

/**
 * V4-171 (esquisse 2A) — l'Intervention divine se propose au lancer d'un sort du 1er au 5e niveau
 * pour un clerc de niveau 10 ou plus, et Souhait au niveau 20 (Intervention divine suprême). Le
 * serveur revérifie tout : sort de clerc, pas une réaction, usage restant (`interventionPermise`).
 */
export function interventionDivineProposee(p: {
  classes: readonly { class: { kind: string; key?: string }; level: number }[];
  spellKey: string;
  niveau: number;
}): boolean {
  const clerc = p.classes.find((c) => c.class.kind === "rule" && c.class.key === "cleric")?.level ?? 0;
  if (p.spellKey === "wish") return clerc >= 20;
  return clerc >= 10 && p.niveau >= 1 && p.niveau <= 5;
}

/**
 * V4-130 (esquisses A et B) — ce que le barbare peut choisir à une attaque d'arme, d'après son
 * niveau : la Témérité (2), le Coup brutal (9 : Appuyé, Au jarret ; 13 : Stupéfiant, Déchirant ;
 * 17 : deux effets à la fois). Le serveur revérifie tout (première attaque, Force, Témérité prise).
 */
export function choixDuBarbare(p: { classes: readonly { class: { kind: string; key?: string }; level: number }[] }): {
  temerite: boolean;
  coupBrutal: boolean;
  effets: CoupBrutalUi[];
  maxEffets: number;
} {
  const niveau = p.classes.find((c) => c.class.kind === "rule" && c.class.key === "barbarian")?.level ?? 0;
  const coupBrutal = niveau >= 9;
  return {
    temerite: niveau >= 2,
    coupBrutal,
    effets: !coupBrutal ? [] : niveau >= 13 ? ["forceful", "hamstring", "staggering", "sundering"] : ["forceful", "hamstring"],
    maxEffets: !coupBrutal ? 0 : niveau >= 17 ? 2 : 1,
  };
}
type CoupBrutalUi = (typeof COUPS_BRUTAUX)[number];

/**
 * V4-172 (esquisses 1A et 2A) — ce que le moine choisit à la table, d'après ses niveaux : la frappe à mains
 * nues (Arts martiaux, niveau 1) et sa frappe d'action Bonus, le Déluge de coups (2), Étourdir (5), les
 * Techniques de la Paume (Credo de la Paume, 3) et la Paume vibratoire (17). Le serveur revérifie tout.
 */
export function choixDuMoine(p: { classes: readonly { class: { kind: string; key?: string }; level: number; subclass?: { kind: string; key?: string } | null }[] }): {
  mainsNues: boolean;
  deluge: boolean;
  etourdir: boolean;
  paume: boolean;
  vibratoire: boolean;
} {
  const moine = p.classes.find((c) => c.class.kind === "rule" && c.class.key === "monk");
  const niveau = moine?.level ?? 0;
  const paume = moine?.subclass?.kind === "rule" && moine.subclass.key === "warrior-of-the-open-hand";
  return { mainsNues: niveau >= 1, deluge: niveau >= 2, etourdir: niveau >= 5, paume: paume && niveau >= 3, vibratoire: paume && niveau >= 17 };
}

/** V4-146 (esquisse A) — l'Arme sacrée s'offre à l'attaque d'un paladin du Serment de dévotion, dès le niveau 3. */
/** V4-195 (Coup au but) : le sort est connu (bloc de sorts de la fiche) : la pastille rejoint l'attaque d'arme. */
/** V4-195 (Crosse des druides) : la pastille « Dégâts de force » quand le sort est dans les sorts connus ; le serveur vérifie l'arme et le sort actif. */
export function connaitLaCrosse(sorts: { known?: readonly { ref: { kind: string; key?: string } }[] } | null | undefined): boolean {
  return (sorts?.known ?? []).some((k) => k.ref.kind === "rule" && k.ref.key === "shillelagh");
}

export function connaitLeCoupAuBut(sorts: { known?: readonly { ref: { kind: string; key?: string } }[] } | null | undefined): boolean {
  return (sorts?.known ?? []).some((k) => k.ref.kind === "rule" && k.ref.key === "true-strike");
}

export function armeSacreeOfferte(p: { classes: readonly { class: { kind: string; key?: string }; level: number; subclass?: { kind: string; key?: string } | null }[] }): boolean {
  const paladin = p.classes.find((c) => c.class.kind === "rule" && c.class.key === "paladin");
  return !!paladin && paladin.level >= 3 && paladin.subclass?.kind === "rule" && paladin.subclass.key === "oath-of-devotion";
}

/**
 * V4-129 — les sorts que le magicien lance sans emplacement, d'après les réponses de sa fiche : la
 * Maîtrise des sorts (à volonté) et les Sorts de prédilection (une fois par repos). Le serveur compte
 * les usages et refuse quand il n'en reste plus (`freeCast: "only"`).
 */
export function sortsSansEmplacement(choix: Readonly<Record<string, unknown>> | undefined): Map<string, "a_volonte" | "par_repos"> {
  const out = new Map<string, "a_volonte" | "par_repos">();
  for (const [cle, valeur] of Object.entries(choix ?? {})) {
    const genre = cle.startsWith("wizard-spell-mastery.") ? "a_volonte" : cle.startsWith("wizard-signature-spells.") ? "par_repos" : null;
    if (!genre || !Array.isArray(valeur)) continue;
    for (const v of valeur) if (typeof v === "string" && v !== "") out.set(v, genre);
  }
  return out;
}

/** V4-129 — l'école d'un sort, lue sur son bloc `spell_casting` (nom anglais, « Evocation »). */
export function ecoleDuSort(blocs: readonly BlocDeRegle[] | undefined): string | undefined {
  const casting = blocs?.find((b) => b.blockType === "spell_casting")?.data;
  const ecole = casting !== null && typeof casting === "object" ? (casting as { school?: unknown }).school : undefined;
  return typeof ecole === "string" ? ecole : undefined;
}

// ---- les jets ciblés -------------------------------------------------------------------

export type GenreJetCible = TargetedRollInput["kind"];

export interface DemandeJetCible {
  kind: GenreJetCible;
  acteur: TargetedRollInput["actor"];
  action: TargetedRollInput["action"];
  /** Une ligne du combat ; V4-179 : ou un pan de mur, `<objet>:pan:<rang>` (`idDuPan`). */
  cibleId: string;
  /** V4-144 : les autres cibles cochées d'un sort de zone à sauvegarde. */
  autresCibleIds?: readonly string[];
  /** V4-138 (esquisse 3A) : un sort lancé depuis l'espace de la créature liée par la Perception transférée (sa ligne). */
  depuis?: string;
  /** V4-95 (esquisse A) : la pastille « Bouclier de X : à 3 m ? » cochée : la ligne du porteur qui attire le tir. */
  attirePar?: string;
}

/**
 * Le corps de `POST …/targeted-roll` : il décrit le jet, jamais son résultat.
 * Le jet d'un monstre reste caché aux joueuses (le serveur le consigne en
 * secret) ; celui d'une fiche reste public.
 */
/** V4-179 (esquisse A) — l'identifiant d'un pan de mur visé dans la liste des cibles : l'objet du sort du mur et le rang du pan. */
export const idDuPan = (objetId: string, rang: number) => `${objetId}:pan:${rang}`;

/** La cible d'une demande : la ligne du combat, et le pan de mur si c'en est un. */
export function cibleEtPan(cibleId: string): { targetId: string; pan?: number } {
  const m = /^(.+):pan:(\d+)$/.exec(cibleId);
  return m ? { targetId: m[1]!, pan: Number(m[2]) } : { targetId: cibleId };
}

export function corpsJetCible(demande: DemandeJetCible, options: { avantage?: AdvantageState; critique?: boolean; sournoise?: boolean; vingt?: boolean; tableDice?: readonly DeSaisiUi[]; cover?: "none" | "half" | "three_quarters" } = {}): TargetedRollInput {
  return {
    kind: demande.kind,
    actor: demande.acteur,
    action: demande.action,
    ...cibleEtPan(demande.cibleId),
    ...(demande.autresCibleIds && demande.autresCibleIds.length > 0 ? { extraTargetIds: [...demande.autresCibleIds] } : {}),
    ...(demande.depuis ? { depuis: demande.depuis } : {}),
    ...(demande.attirePar ? { attirePar: demande.attirePar } : {}),
    advantage: options.avantage ?? "normal",
    critical: options.critique ?? false,
    ...(options.sournoise !== undefined ? { edge: options.sournoise } : {}),
    ...(options.vingt ? { natural20: true } : {}),
    ...(options.tableDice && options.tableDice.length > 0 ? { tableDice: options.tableDice.map((d) => ({ faces: d.faces, value: d.value })) } : {}),
    // V4-161 : l'abri que le MJ impose ; absent, le serveur lit le plan tout seul.
    ...(options.cover ? { cover: options.cover } : {}),
    secret: demande.acteur.kind === "participant",
  };
}

/** Ce que `targeted-roll` rend quand il réussit (`TargetedRollResult`, côté serveur). */
export interface ReponseJetCible {
  ok: true;
  verdict: "hit" | "miss" | null;
  amount: number | null;
  facts: string[];
  changes: string[];
  hints: string[];
  ignored: string[];
  targetOutOfFight: boolean;
  /** Après une touche : les dégâts à lancer sur la même cible (`ChainedDamage`, côté serveur). */
  chained: { kind: "damage"; actor: TargetedRollInput["actor"]; action: TargetedRollInput["action"]; targetId: string; critical: boolean; edge?: boolean; natural20?: boolean; token?: string; pan?: number } | null;
  /** `null` : le jet attend des réactions (`rollWindowId`), rien n'est encore journalisé ni appliqué. */
  rollEventId: string | null;
  /** V3.1-161 (ADR 0075) : la fenêtre de réaction ouverte sur ce jet ; absente des anciennes réponses. */
  rollWindowId?: string | null;
  saveRequestId: string | null;
  /** V3.1-38 (suite) : les dés du jet (`RollDisplay`, côté serveur) ; `null` sans dés à montrer. */
  dice: RollDisplay | null;
  /** V4-147 : ce que le jet a fait bouger (Vague tonnante, Poussée) ; la table l'annonce, rien ne bouge d'office. */
  annonces?: AnnonceDeDeplacement[];
  /** V4-118 (H4, esquisse A) : la réserve de dégâts d'un sort de zone, à répartir sous le résultat avant « Infliger ». */
  reserve?: ReserveARepartir;
}

/** Après une touche, les dégâts à lancer sur la même cible, critique compris ; `null` sinon. */
export function demandeDegatsApres(reponse: ReponseJetCible): { demande: DemandeJetCible; critique: boolean; jeton: string | null; sournoise?: boolean; vingt?: boolean } | null {
  const suite = reponse.chained;
  if (!suite || suite.kind !== "damage") return null;
  return {
    demande: { kind: "damage", acteur: suite.actor, action: suite.action, cibleId: suite.pan !== undefined ? idDuPan(suite.targetId, suite.pan) : suite.targetId },
    critique: suite.critical,
    jeton: suite.token ?? null,
    // V4-125 : la condition de l'Attaque sournoise, rendue telle quelle au serveur (le jeton signé la porte pour une joueuse).
    ...(suite.edge !== undefined ? { sournoise: suite.edge } : {}),
    ...(suite.natural20 ? { vingt: true } : {}),
  };
}

/**
 * V3.1-107 : le corps de `POST …/player-targeted-roll`. Il décrit le jet d'un
 * PJ ; jamais de critique ni de secret (le critique des dégâts vient du jeton
 * que le serveur a signé à la touche, `damageToken`). Une demande hors de ce
 * que la route d'une joueuse accepte (action de monstre) est une
 * erreur de programmation, pas une saisie.
 */
export function corpsJetJoueur(demande: DemandeJetCible, options: { avantage?: AdvantageState; jeton?: string | null; tableDice?: readonly DeSaisiUi[] } = {}): PlayerTargetedRollInput {
  const { kind, acteur, action } = demande;
  // Son PJ avec ses armes et sorts ; ou (V3.1-184) la créature qu'elle pilote, avec une action de son bloc de stats.
  const avecSonPj = acteur.kind === "character" && action.kind !== "monster_action";
  const avecSaCreature = acteur.kind === "participant" && action.kind === "monster_action";
  if (!avecSonPj && !avecSaCreature) throw new Error("Une joueuse n'agit qu'avec son personnage ou la créature qu'elle pilote.");
  return {
    kind,
    actor: acteur.kind === "character" ? { kind: "character", entityId: acteur.entityId } : { kind: "participant", participantId: acteur.participantId },
    action,
    ...cibleEtPan(demande.cibleId),
    ...(demande.autresCibleIds && demande.autresCibleIds.length > 0 ? { extraTargetIds: [...demande.autresCibleIds] } : {}),
    ...(demande.depuis ? { depuis: demande.depuis } : {}),
    ...(demande.attirePar ? { attirePar: demande.attirePar } : {}),
    advantage: options.avantage ?? "normal",
    ...(options.jeton ? { damageToken: options.jeton } : {}),
    ...(options.tableDice && options.tableDice.length > 0 ? { tableDice: options.tableDice.map((d) => ({ faces: d.faces, value: d.value })) } : {}),
  };
}

/**
 * V3.1-106 : l'effet d'un jet de dégâts ou de soin, lu dans les `changes` de la
 * réponse (« Worg : 7 → 4 PV »), sans la note entre parenthèses que le serveur
 * ajoute au journal. `null` quand rien n'a changé : on garde alors le libellé du jet.
 */
export function effetDesChanges(changes: readonly string[]): string | null {
  const lignes = changes.map((c) => c.replace(/\s*\([^)]*\)\s*$/, "").trim()).filter((c) => c !== "");
  return lignes.length > 0 ? lignes.join(" · ") : null;
}

/**
 * V3.1-106 : le MJ valide la touche d'un monstre ou d'un PNJ (acteur
 * « participant ») sur un allié (un PJ) avant que les dégâts ne partent.
 */
export function validationMjRequise(acteur: TargetedRollInput["actor"], cible: { is_ally: boolean } | undefined): boolean {
  return acteur.kind === "participant" && cible?.is_ally === true;
}

/**
 * Le jet ciblé, tel que l'outil de dés l'affiche : les dés que le serveur a
 * lancés (total de l'attaque ou des dégâts, paire d'avantage, d20 gardé) et le
 * verdict. Sans dés (un sort à sauvegarde, un soin), le montant seul. `libelle` donne le texte de la
 * ligne pour le genre de jet (traduit par l'appelant).
 */
export function sortieDepuisJetCible(
  reponse: ReponseJetCible,
  kind: GenreJetCible,
  contexte: { acteur: string; cible: string; libelle: (cle: "touche" | "rate" | "attaque" | "degats" | "sauvegarde" | "soin" | "prononce" | "attenteReactions", cible: string) => string }
): SortieJet {
  const { acteur, cible, libelle } = contexte;
  // V3.1-161 : une fenêtre de réaction est ouverte ; ni verdict ni total, la suite viendra à la reprise.
  if (reponse.rollWindowId) {
    return {
      who: acteur,
      what: libelle("attenteReactions", cible),
      chips: [],
      total: 0,
      dc: null,
      verdict: null,
      hidden: false,
      trace: reponse.dice?.trace ?? [],
      pair: reponse.dice?.pair ?? null,
      naturalD20: reponse.dice?.naturalD20 ?? null,
      dcPrivate: false,
      sansTotal: true,
    };
  }
  let what: string;
  if (kind === "attack" || kind === "spell_attack") {
    what = libelle(reponse.verdict === "hit" ? "touche" : reponse.verdict === "miss" ? "rate" : "attaque", cible);
  } else if (kind === "damage") {
    // V3.1-106 : l'effet (« Worg : 7 → 4 PV ») à la place de « Dégâts — Worg ».
    what = effetDesChanges(reponse.changes) ?? libelle("degats", cible);
  } else if (kind === "spell_save") {
    what = libelle("sauvegarde", cible);
  } else if (kind === "spell_effect") {
    // V4-151 : un mot de pouvoir — l'effet sur la cible (« Gobelin : 7 → 0 PV »), sinon le mot prononcé (Étourdi).
    // V4-175 : relever, dissiper, déceler — la phrase du moteur (ce que le sort révèle, à qui le lance seul).
    what = effetDesChanges(reponse.changes) ?? reponse.hints.at(-1) ?? reponse.facts.at(-1) ?? libelle("prononce", cible);
  } else {
    what = effetDesChanges(reponse.changes) ?? libelle("soin", cible);
  }
  // V3.1-112 : un sort à sauvegarde laisse la réponse à la cible ; aucun total tant qu'elle n'a pas répondu.
  const attendUneSauvegarde = kind === "spell_save" && reponse.saveRequestId !== null;
  return {
    ...(attendUneSauvegarde ? { sauvegardeId: reponse.saveRequestId ?? undefined, sansTotal: true } : {}),
    who: acteur,
    what,
    chips: [],
    total: reponse.dice?.total ?? reponse.amount ?? 0,
    dc: null,
    verdict: reponse.verdict === "hit" ? "success" : reponse.verdict === "miss" ? "fail" : null,
    hidden: false,
    trace: reponse.dice?.trace ?? [],
    pair: reponse.dice?.pair ?? null,
    naturalD20: reponse.dice?.naturalD20 ?? null,
    dcPrivate: false,
  };
}

// ---- la grille de l'outil de dés (décorative) -------------------------------------

/**
 * Les dés et le modificateur que la grille verrouillée de l'outil montre pour
 * une formule de dégâts (« 2d6+3 perçant »). Décoratif : le serveur lance
 * (règle 8). Une formule illisible donne un d6, jamais un résultat.
 */
export function desDeLaFormule(formule: string | null): { dice: { d4?: number; d6?: number; d8?: number; d10?: number; d12?: number; d20?: number; d100?: number }; modifier: number } {
  const m = formule ? /(\d+)d(\d+)(?:\s*([+-])\s*(\d+))?/.exec(formule) : null;
  const faces = m ? Number(m[2]) : 6;
  if (!m || ![4, 6, 8, 10, 12, 20, 100].includes(faces)) return { dice: { d6: 1 }, modifier: 0 };
  return { dice: { [`d${faces}`]: Math.min(20, Number(m[1])) }, modifier: m[4] ? (m[3] === "-" ? -Number(m[4]) : Number(m[4])) : 0 };
}

// ---- V3.1-184 : forme portée, créature invoquée ----

/** Le libellé de la forme portée par une ligne (colonne JSON : on rétrécit). */
export function formeDe(p: Pick<CombatParticipantRow, "form">): string | null {
  const f = p.form;
  if (f !== null && typeof f === "object" && !Array.isArray(f) && typeof (f as { label?: unknown }).label === "string") return (f as { label: string }).label;
  return null;
}

/** Le nom de la ligne qui a invoqué cette créature, ou `null` si elle n'est pas invoquée (ou si l'invocateur a quitté le combat). */
export function invocateurDe(p: Pick<CombatParticipantRow, "summoned_by">, participants: readonly Pick<CombatParticipantRow, "id" | "label">[]): string | null {
  if (p.summoned_by === null) return null;
  return participants.find((x) => x.id === p.summoned_by)?.label ?? null;
}

// ---- V4-127 : ce qu'un monstre lance par le moteur (esquisse A) ---------------------------

/** Un sort de son incantation, ou une action à sauvegarde, avec ce qu'il en reste. */
export interface Lancable {
  kind: "sort" | "sauvegarde";
  /** `sort` : la clé de la fiche de règle ; `sauvegarde` : le nom exact de l'action. */
  cle: string;
  nom: string;
  /** Usages maximum (`null` : à volonté). */
  usages: number | null;
  /** Ce qu'il en reste (`null` : à volonté). */
  reste: number | null;
  /** Le DD (incantation ou action) ; `null` inconnu. */
  dd: number | null;
  /** Une action à recharge (5–6) : le d6 la rend au début de son tour. */
  recharge: boolean;
  /** Sa zone lue dans le texte d'une action à sauvegarde ; un sort la prend dans sa fiche de règle (`zoneDuSort`). */
  zone: ZoneDeSort | null;
  /** V4-139 : un sort lancé par une action bonus ou une réaction de la fiche (Foulée brumeuse, Magie protectrice). */
  cout?: "bonus" | "reaction";
  /** V4-115 (F3, esquisse A) : une action légendaire, jouée hors de son tour ; son coût part du budget du round. */
  legendaire?: { nom: string; cout: number; possible: boolean; verrouillee: boolean };
}

/**
 * Les sorts de l'incantation d'une fiche (« Spellcasting ») et ses actions à sauvegarde que le moteur
 * sait lire, avec les usages dépensés sur sa ligne de combat (`resources_used`, clés `spell:<clé>` pour
 * un sort, clé de la capacité pour une recharge ou un « x/jour »).
 */
export function lancablesDeMonstre(actions: readonly { name: string; text: string }[], resourcesUsed: unknown): Lancable[] {
  const used = typeof resourcesUsed === "object" && resourcesUsed !== null && !Array.isArray(resourcesUsed) ? (resourcesUsed as Record<string, number>) : {};
  const out: Lancable[] = [];
  const ressources = creatureResourcesFrom(actions);
  for (const a of actions) {
    const cap = npcSaveActionFromAction(a);
    if (!cap) continue;
    const r = ressources.find((x) => x.key === abilityKey(cap.name));
    const max = r ? (r.max.op === "num" ? r.max.value : 1) : null;
    out.push({ kind: "sauvegarde", cle: a.name, nom: abilityName(a.name), usages: max, reste: r ? usagesRestants(used, r) : null, dd: cap.dc, recharge: r?.recharge_roll !== undefined, zone: cap.zone });
  }
  const incantation = incantationDuPnj(actions);
  for (const s of incantation?.sorts ?? []) {
    const deja = used[`spell:${s.key}`] ?? 0;
    out.push({ kind: "sort", cle: s.key, nom: s.nom, usages: s.usages, reste: s.usages === null ? null : Math.max(0, s.usages - deja), dd: incantation?.dd ?? null, recharge: false, zone: null, ...(s.cout ? { cout: s.cout } : {}) });
  }
  return out;
}

/** La zone d'un sort, lue dans le bloc `spell_casting` de sa fiche de règle ; `null` : une cible. */
export function zoneDuSort(blocs: readonly BlocDeRegle[] | undefined): ZoneDeSort | null {
  const casting = blocs?.find((b) => b.blockType === "spell_casting")?.data;
  const area = casting !== null && typeof casting === "object" ? (casting as { area?: unknown }).area : undefined;
  const lu = zEffectArea.safeParse(area);
  return lu.success ? lu.data : null;
}

/**
 * V4-127 — les cibles cochées d'office quand le MJ coche la première : celles que la zone prend, posée sur
 * elle (sphère, cube) ou partant du lanceur vers elle (cône, ligne), d'après les jetons du plan. Sans zone ou
 * sans jetons posés, la première seule. Jamais le lanceur ; un participant à 0 PV n'est pas pris.
 */
/**
 * V4-144 — la même chose depuis la vue filtrée d'une joueuse (positions, camps ; un adversaire « hors de
 * combat » n'est pas pris). Le lanceur est trouvé par sa fiche ; sans lui ou sans jetons, la première seule.
 */
export function ciblesCocheesDOfficeJoueur(p: { zone: ZoneDeSort | null; lanceurEntityId: string; participants: readonly PlayerCombatParticipant[]; premiere: string }): string[] {
  const lanceur = p.participants.find((x) => x.entityId === p.lanceurEntityId);
  const premiere = p.participants.find((x) => x.id === p.premiere);
  if (!p.zone || !lanceur?.position || !premiere?.position) return [p.premiere];
  const autres = p.participants
    .filter((x) => x.id !== lanceur.id && x.spellObject !== true && (x.id === p.premiere || x.wound !== "down") && (x.id === p.premiere || x.hp === null || (x.hp.current ?? 1) > 0))
    .map((x) => ({ id: x.id, pos: x.position, ennemi: x.side !== lanceur.side, zone: "near" as const }));
  // Le personnage peut être pris dans sa propre sphère (V4-120) : il est alors coché aussi.
  return areaTargetsInScene({ zone: p.zone, lanceur: { id: lanceur.id, pos: lanceur.position }, cible: { id: premiere.id, pos: premiere.position }, autres, lanceurDedans: true });
}

export function ciblesCocheesDOffice(p: { zone: ZoneDeSort | null; acteur: CombatParticipantRow; participants: readonly CombatParticipantRow[]; premiere: string; /** V4-144 : le sort d'un PJ prend aussi le lanceur dans sa propre sphère. */ lanceurDedans?: boolean }): string[] {
  const pos = (x: CombatParticipantRow) => (x.pos_x === null || x.pos_y === null ? null : { x: Number(x.pos_x), y: Number(x.pos_y) });
  const premiere = p.participants.find((x) => x.id === p.premiere);
  if (!p.zone || !premiere || !pos(p.acteur) || !pos(premiere)) return [p.premiere];
  const autres = p.participants
    .filter((x) => x.id !== p.acteur.id && (x.id === p.premiere || (x.hp_current ?? 1) > 0))
    .map((x) => ({ id: x.id, pos: pos(x), ennemi: x.is_ally !== p.acteur.is_ally, zone: "near" as const }));
  return areaTargetsInScene({ zone: p.zone, lanceur: { id: p.acteur.id, pos: pos(p.acteur) }, cible: { id: premiere.id, pos: pos(premiere) }, autres, ...(p.lanceurDedans ? { lanceurDedans: true } : {}) });
}
