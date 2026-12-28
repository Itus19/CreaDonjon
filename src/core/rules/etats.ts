import type { ActionRestriction, DurableEffect, RollsBrick, SaveOutcome, SourceLinkBrick } from "../schemas/rule-blocks/effectVocabulary";
import type { Modifier as DeclaredModifier } from "../schemas/rule-blocks/primitives";
import { ABILITIES, type Ability } from "./abilities";
import { SPELL_DAMAGE_TYPES } from "../schemas/rule-blocks/spellBlocks";
import type { TurnBudget, TurnSpend } from "./turnBudget";
import { distance, type Point } from "./geometry";
import { lireMarqueDeCoupBrutal } from "./barbare";

/**
 * V4-105 — les ÉTATS en briques, en fonctions pures.
 *
 * Un état s'écrit comme un effet qui dure (`zDurableEffect`) fait de briques :
 * les états qu'il inclut (`conditions` : Paralysé inclut Neutralisé), ses
 * modificateurs (ses propres jets), ses restrictions d'actions (D8), les jets
 * qu'il subit (D9) et son lien à la source (D10). Le moteur lit le PROFIL
 * qu'ils composent (`profilDEtats`) pour le compte du tour, les attaques, les
 * sauvegardes, la concentration et le tour des PNJ, de la même façon pour un
 * PNJ et un PJ (`docs/CAP.md` §2 ter).
 *
 * V4-124 : le moteur lit les états sur leur FICHE (`condition_effects.effect`,
 * chargée une fois par ruleset côté serveur, `definitionsDEtats.ts`) ; le
 * profil garde ces définitions, et tout ce qui en découle (noms, sauvegardes,
 * tests, attaques) les relit là. `SRD_CONDITION_EFFECTS` n'est plus que le
 * repli d'une fiche sans briques, et la source de l'import du SRD.
 * Les dés restent au serveur (règle 8) : rien ici ne lance un dé.
 */

export const SRD_CONDITION_KEYS = [
  "blinded",
  "charmed",
  "deafened",
  "exhaustion",
  "frightened",
  "grappled",
  "incapacitated",
  "invisible",
  "paralyzed",
  "petrified",
  "poisoned",
  "prone",
  "restrained",
  "stunned",
  "unconscious",
] as const;

/** Les états qui ne s'écrivent pas encore en briques, et pourquoi (`docs/briques-de-regles.md` §7, V4-110). */
export const ETATS_EN_ATTENTE: Readonly<Record<string, string>> = {};

/** Aveuglé et Invisible changent l'avantage selon QUI VOIT QUI : la perception (ADR 0078) les lit quand elle est calculée. */
const ETATS_DE_PERCEPTION = new Set(["blinded", "invisible"]);

const defaut = { duration: { unit: "permanent" as const }, concentration: false, ends_on: [], token: null };
const etat = (id: string, fr: string, p: Partial<DurableEffect>): DurableEffect => ({ id, label: { fr }, conditions: [], modifiers: [], ...defaut, ...p });
const mod = (target: string, op: DeclaredModifier["op"], value?: number): DeclaredModifier => ({ target, op, ...(value !== undefined ? { value } : {}) });
const tests = (op: "advantage" | "disadvantage") => ABILITIES.map((a) => mod(`check.${a}`, op));
const contreAvantage = { roll: "advantage" as const, range: "any" as const };
const echecForceDex = { abilities: ["str", "dex"] as Ability[], outcome: "fail" as const };

/** Les états du SRD 5.2.1, en briques. Une règle de plus s'écrit ici en données, jamais en code dans un appelant. */
export const SRD_CONDITION_EFFECTS: Readonly<Record<string, DurableEffect>> = {
  blinded: etat("blinded", "Aveuglé", { modifiers: [mod("attack", "disadvantage")], rolls: { attacks_against: [contreAvantage] } }),
  // V4-110 : la capacité de monde `hearing.none` (`estSourd`, perception.ts) : le bruit ne réveille pas, le test d'ouïe du tour rate d'office.
  deafened: etat("deafened", "Assourdi", { modifiers: [mod("hearing.none", "set", 1)] }),
  // V4-118 (H9) : l'état à niveaux du glossaire 2024 (−2 par niveau aux d20, −5 pieds de Vitesse, mort au niveau 6, −1 par repos long).
  exhaustion: etat("exhaustion", "Épuisement", { levels: { max: 6, d20_penalty: 2, speed_ft: 5, fatal: 6, long_rest_loss: 1 } }),
  charmed: etat("charmed", "Charmé", { source_link: { no_harm: true, source_social_advantage: true } }),
  frightened: etat("frightened", "Effrayé", { source_link: { no_approach: true, disadvantage_in_sight: ["attack", "check"] } }),
  grappled: etat("grappled", "Empoigné", { restrictions: ["no_movement"], source_link: { others_attack_disadvantage: true } }),
  incapacitated: etat("incapacitated", "Neutralisé", {
    restrictions: ["no_action", "no_bonus_action", "no_reaction", "no_speech", "no_concentration"],
    modifiers: [mod("initiative", "disadvantage")],
  }),
  invisible: etat("invisible", "Invisible", {
    modifiers: [mod("attack", "advantage"), mod("initiative", "advantage")],
    rolls: { attacks_against: [{ roll: "disadvantage", range: "any" }] },
  }),
  paralyzed: etat("paralyzed", "Paralysé", {
    conditions: ["incapacitated"],
    restrictions: ["no_movement"],
    rolls: { attacks_against: [contreAvantage], critical_against: "auto_on_contact", saves: [echecForceDex] },
  }),
  petrified: etat("petrified", "Pétrifié", {
    conditions: ["incapacitated"],
    restrictions: ["no_movement"],
    modifiers: [...SPELL_DAMAGE_TYPES.filter((t) => t !== "poison").map((t) => mod(`resist.${t}`, "set", 1)), mod("immune.poison", "set", 1)],
    rolls: { attacks_against: [contreAvantage], saves: [echecForceDex] },
  }),
  poisoned: etat("poisoned", "Empoisonné", { modifiers: [mod("attack", "disadvantage"), ...tests("disadvantage")] }),
  prone: etat("prone", "À terre", {
    modifiers: [mod("attack", "disadvantage")],
    rolls: { attacks_against: [{ roll: "advantage", range: "contact" }, { roll: "disadvantage", range: "beyond_contact" }] },
  }),
  restrained: etat("restrained", "Entravé", {
    restrictions: ["no_movement"],
    modifiers: [mod("attack", "disadvantage"), mod("save.dex", "disadvantage")],
    rolls: { attacks_against: [contreAvantage] },
  }),
  stunned: etat("stunned", "Étourdi", { conditions: ["incapacitated"], rolls: { attacks_against: [contreAvantage], saves: [echecForceDex] } }),
  unconscious: etat("unconscious", "Inconscient", {
    conditions: ["incapacitated", "prone"],
    restrictions: ["no_movement"],
    rolls: { attacks_against: [contreAvantage], critical_against: "auto_on_contact", saves: [echecForceDex] },
  }),
};

const sansAccents = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
const CLE_PAR_LIBELLE: ReadonlyMap<string, string> = new Map([
  ...Object.values(SRD_CONDITION_EFFECTS).map((d) => [sansAccents(d.label.fr ?? d.id), d.id] as const),
  ["assourdi", "deafened"],
  ["epuisement", "exhaustion"],
]);

/** V4-124 — les définitions des états d'un ruleset, par clé (`poisoned`, ou la clé d'une fiche maison). */
export type DefinitionsDEtats = Readonly<Record<string, DurableEffect>>;

/**
 * V4-124 — les définitions d'un ruleset, d'après ses fiches d'états : une
 * fiche qui porte ses briques (`effect`) l'emporte ; une fiche sans briques
 * retombe sur le SRD quand il connaît l'état, et ce repli est rendu
 * (`replis`) pour être signalé. Un état du SRD sans fiche du tout dans le
 * ruleset reste joué d'après le SRD, signalé de même. Une fiche maison sans
 * briques n'est que décrite. Un état que la variante a désactivé (`desactivees`)
 * n'est plus joué du tout, même s'il est au SRD.
 */
export function definitionsDesFiches(
  fiches: readonly { key: string; name?: string; effect?: DurableEffect | null }[],
  desactivees: readonly string[] = []
): { definitions: DefinitionsDEtats; replis: string[] } {
  const horsJeu = new Set(desactivees.map(cleDEtat));
  const definitions: Record<string, DurableEffect> = {};
  const replis: string[] = [];
  for (const f of fiches) {
    const key = cleDEtat(f.key);
    // Sans nom français sur ses briques, l'état prend le nom de sa fiche (celui que le menu « + État » pose).
    if (f.effect) definitions[key] = f.effect.label.fr || !f.name ? f.effect : { ...f.effect, label: { ...f.effect.label, fr: f.name } };
  }
  for (const f of fiches) {
    const key = cleDEtat(f.key);
    if (definitions[key] || !SRD_CONDITION_EFFECTS[key]) continue;
    definitions[key] = SRD_CONDITION_EFFECTS[key]!;
    replis.push(key);
  }
  for (const [key, def] of Object.entries(SRD_CONDITION_EFFECTS)) {
    if (definitions[key] || horsJeu.has(key)) continue;
    definitions[key] = def;
    replis.push(key);
  }
  return { definitions, replis };
}

/** Le nom français d'un état, d'après ses définitions (une fiche maison comprise) ; la clé à défaut. */
export function nomDEtat(key: string, definitions: DefinitionsDEtats = SRD_CONDITION_EFFECTS): string {
  const def = definitions[key] ?? SRD_CONDITION_EFFECTS[key];
  return def?.label.fr ?? Object.values(def?.label ?? {}).find((v): v is string => typeof v === "string") ?? key;
}

/** Les états qui ont une source (D10) : Charmé, Effrayé, Empoigné. Posés à la main, le MJ dit par qui (esquisse A, 9 décembre 2026). */
export const ETATS_A_SOURCE: ReadonlySet<string> = new Set(
  Object.values(SRD_CONDITION_EFFECTS)
    .filter((d) => d.source_link !== undefined)
    .map((d) => d.id)
);

/** Cet état (clé ou nom lisible) a-t-il une source à demander ? V4-124 : avec les définitions du ruleset, d'après sa fiche (D10). */
export function demandeUneSource(etat: string, definitions?: DefinitionsDEtats): boolean {
  if (!definitions) return ETATS_A_SOURCE.has(cleDEtat(etat));
  return definitions[cleDansLesDefinitions(etat, definitions)]?.source_link !== undefined;
}

/** V4-124 — les noms (toutes langues) des états du ruleset dont la fiche porte un lien à la source : le menu « par qui ? » s'ouvre pour eux. */
export function nomsDesEtatsASource(definitions: DefinitionsDEtats): string[] {
  const noms = new Set<string>();
  for (const [key, def] of Object.entries(definitions)) {
    if (def.source_link === undefined) continue;
    noms.add(key);
    for (const l of Object.values(def.label)) if (typeof l === "string" && l.length > 0) noms.add(l);
  }
  return [...noms];
}

/** La clé de l'effet qui tient un état posé à la main avec sa source, sur une ligne de combat. */
export const CLE_ETAT_POSE = (etat: string) => `etat_pose:${cleDEtat(etat)}`;

/**
 * La clé d'un état tel qu'il est stocké : l'état d'un personnage est écrit
 * par NOM lisible (« Empoisonné », « Poisoned ») ou par clé (« poisoned »)
 * selon l'écran qui l'a posé. Un nom inconnu (état maison) reste tel quel.
 */
export function cleDEtat(texte: string): string {
  const net = sansAccents(texte);
  if ((SRD_CONDITION_KEYS as readonly string[]).includes(net)) return net;
  return CLE_PAR_LIBELLE.get(net) ?? texte;
}

/**
 * V4-124 — la clé d'un état d'après les définitions d'un ruleset : celles du
 * SRD d'abord (`cleDEtat`), puis un état maison posé par son nom (« Maudit »)
 * ou par sa clé (« maudit »).
 */
export function cleDansLesDefinitions(texte: string, definitions: DefinitionsDEtats): string {
  const srd = cleDEtat(texte);
  if (srd !== texte || definitions[texte]) return srd;
  const net = sansAccents(texte);
  for (const [key, def] of Object.entries(definitions)) {
    if (sansAccents(key) === net || Object.values(def.label).some((l) => typeof l === "string" && sansAccents(l) === net)) return key;
  }
  return texte;
}

// ---------------------------------------------------------------------------
// Le profil d'états : ce que l'ensemble des états et des effets d'un porteur lui fait.
// ---------------------------------------------------------------------------

/** Un état porté, avec la source de l'effet qui le pose (`conditionsWithSource`) ; `null` : inconnue (posé à la main). */
export interface EtatPorte {
  key: string;
  sourceId: string | null;
}

/** Les briques d'un effet qui dure actif (Rage, Témérité, Lenteur…), et les états qu'il pose avec sa source. */
export interface BriquesDEffet {
  sourceId: string | null;
  conditions?: readonly string[];
  restrictions?: readonly ActionRestriction[];
  rolls?: RollsBrick;
  source_link?: SourceLinkBrick;
  /** V4-193 : un état posé par une source de ces types n'a aucun effet (Protection contre le mal et le bien, Cercle magique). */
  immuniteContre?: { conditions: readonly string[]; creature_types: readonly string[] };
}

/** D'où vient une restriction : la clé de l'état, ou `effect` pour un effet qui dure qui n'est pas un état. */
type Origine = string;

export interface ProfilDEtats {
  /** Les états portés, inclus compris (Paralysé → Neutralisé), sans doublon, dans l'ordre de lecture. */
  etats: string[];
  restrictions: ActionRestriction[];
  /** La première origine de chaque restriction, pour le dire au journal. */
  originesDesRestrictions: Partial<Record<ActionRestriction, Origine>>;
  attaquesContre: NonNullable<RollsBrick["attacks_against"]>;
  /** V4-247 (Voile défensif) : les dés que chaque attaque contre le porteur retire de son jet. */
  desContre: NonNullable<RollsBrick["dice_against"]>[];
  critiqueContre: { auContact: boolean; jamais: boolean };
  sauvegardes: Partial<Record<Ability, SaveOutcome>>;
  liens: { sourceId: string; lien: SourceLinkBrick }[];
  /** Les modificateurs déclarés des ÉTATS (ses propres jets) : sur la fiche d'un PJ, ou lus ici pour un PNJ. */
  modificateurs: DeclaredModifier[];
  /** V4-124 : les définitions lues (celles des fiches du ruleset, ou le SRD), pour nommer les états et relire leurs briques. */
  definitions: DefinitionsDEtats;
}

export function profilDEtats(p: {
  conditions: readonly EtatPorte[];
  effets?: readonly BriquesDEffet[];
  /** Les définitions des états : celles des fiches du ruleset (V4-124, `definitionsDEtats.ts`) ; par défaut le SRD. */
  definitions?: DefinitionsDEtats;
  /** Vrai quand l'appelant calcule la perception (ADR 0078) : Aveuglé et Invisible ne changent pas l'attaque ici. */
  sansPerception?: boolean;
  /**
   * V4-146 : les états dont le porteur est immunisé (sa fiche, une aura qui le couvre : Aura de dévotion). Un tel état
   * déjà posé reste sur la ligne, mais n'a aucun effet tant que l'immunité dure ; ni lui ni ce qu'il inclut ne compte.
   */
  immunites?: readonly string[];
  /** V4-193 : le type d'une source d'état (clé du SRD), pour les immunités réservées à certains types ; inconnu : `null`. */
  typeDeLaSource?: (sourceId: string) => string | null;
}): ProfilDEtats {
  const defs = p.definitions ?? SRD_CONDITION_EFFECTS;
  const profil: ProfilDEtats = {
    etats: [],
    restrictions: [],
    originesDesRestrictions: {},
    attaquesContre: [],
    desContre: [],
    critiqueContre: { auContact: false, jamais: false },
    sauvegardes: {},
    liens: [],
    modificateurs: [],
    definitions: defs,
  };
  const restreindre = (rs: readonly ActionRestriction[] | undefined, origine: Origine) => {
    for (const r of rs ?? []) {
      if (!profil.restrictions.includes(r)) profil.restrictions.push(r);
      profil.originesDesRestrictions[r] ??= origine;
    }
  };
  const jets = (r: RollsBrick | undefined, perception: boolean) => {
    if (!r) return;
    if (!perception) profil.attaquesContre.push(...(r.attacks_against ?? []));
    if (r.dice_against) profil.desContre.push(r.dice_against);
    if (r.critical_against === "auto_on_contact") profil.critiqueContre.auContact = true;
    if (r.critical_against === "never") profil.critiqueContre.jamais = true;
    for (const s of r.saves ?? []) {
      // L'échec d'office l'emporte sur le désavantage.
      for (const a of s.abilities) if (profil.sauvegardes[a] !== "fail") profil.sauvegardes[a] = s.outcome;
    }
  };
  const lier = (l: SourceLinkBrick | undefined, sourceId: string | null) => {
    if (l && sourceId !== null) profil.liens.push({ sourceId, lien: l });
  };

  // Les états, puis ceux qu'ils incluent, avec la source de l'état qui les inclut.
  const file: EtatPorte[] = [...p.conditions, ...(p.effets ?? []).flatMap((e) => (e.conditions ?? []).map((key) => ({ key, sourceId: e.sourceId })))];
  const vus = new Set<string>();
  const immunes = new Set((p.immunites ?? []).map((i) => cleDansLesDefinitions(i, defs)));
  const contre = (p.effets ?? []).flatMap((e) => (e.immuniteContre ? e.immuniteContre.conditions.map((etat) => ({ etat, types: e.immuniteContre!.creature_types })) : []));
  while (file.length > 0) {
    const porte = file.shift()!;
    // « Empoisonné », « Poisoned » et « poisoned » sont le même état.
    const key = cleDansLesDefinitions(porte.key, defs);
    const sourceId = porte.sourceId;
    const def = defs[key];
    // Un même état venu de deux sources : chaque source garde son lien.
    if (vus.has(key)) {
      if (def?.source_link && sourceId !== null && !profil.liens.some((l) => l.sourceId === sourceId && l.lien === def.source_link)) lier(def.source_link, sourceId);
      continue;
    }
    if (immunes.has(key)) {
      vus.add(key);
      continue;
    }
    // V4-193 : posé par une source contre laquelle le porteur est protégé, l'état n'a aucun effet (ni lui ni ce qu'il inclut).
    const typeSource = sourceId !== null && p.typeDeLaSource ? p.typeDeLaSource(sourceId) : null;
    if (typeSource && contre.some((c) => cleDansLesDefinitions(c.etat, defs) === key && c.types.includes(typeSource))) continue;
    vus.add(key);
    profil.etats.push(key);
    if (!def) continue;
    const perception = p.sansPerception === true && ETATS_DE_PERCEPTION.has(key);
    restreindre(def.restrictions, key);
    jets(def.rolls, perception);
    lier(def.source_link, sourceId);
    profil.modificateurs.push(...(perception ? def.modifiers.filter((m) => !m.target.startsWith("attack")) : def.modifiers));
    for (const inclus of def.conditions) file.push({ key: inclus, sourceId });
  }
  // Les briques des effets qui durent eux-mêmes (leurs modificateurs passent déjà par la fiche, `activeEffectsForSheet`).
  for (const e of p.effets ?? []) {
    restreindre(e.restrictions, "effect");
    jets(e.rolls, false);
    lier(e.source_link, e.sourceId);
  }
  return profil;
}

// ---------------------------------------------------------------------------
// D8 — ce que le porteur peut encore faire.
// ---------------------------------------------------------------------------

/** Un geste du tour : une dépense du compte de tour, ou un geste hors compte. */
export type GesteDuTour = TurnSpend | "movement" | "speech" | "concentration";

/**
 * Le geste est-il interdit par les états ? Rend l'origine de l'interdit (la
 * clé de l'état, `effect` pour un effet qui dure), ou `null`. `budget` : le
 * compte du tour, pour « une seule chose par tour ». Jamais bloquant pour la
 * table (ADR 0029) : l'appelant le signale, le MJ tranche ; le moteur des PNJ,
 * lui, s'y tient.
 */
export function interditParEtats(profil: ProfilDEtats, geste: GesteDuTour, budget: TurnBudget): Origine | null {
  const r = (x: ActionRestriction) => (profil.restrictions.includes(x) ? (profil.originesDesRestrictions[x] ?? "effect") : null);
  switch (geste) {
    case "none":
    case "free":
      return null;
    case "reaction":
      return r("no_reaction");
    case "movement":
      return r("no_movement");
    case "speech":
      return r("no_speech");
    case "concentration":
      return r("no_concentration");
    case "bonus":
      return r("no_bonus_action") ?? (budget.action < 1 ? r("one_thing_per_turn") : null);
    case "magic":
      return r("no_action") ?? r("no_spellcasting") ?? (budget.bonus < 1 ? r("one_thing_per_turn") : null);
    case "attack":
      // Les attaques suivantes d'une action Attaque ouverte appartiennent à la même action.
      if (r("no_attack")) return r("no_attack");
      if (budget.attacks > 0) return null;
      return r("no_action") ?? (budget.bonus < 1 ? r("one_thing_per_turn") : null);
    case "action":
      return r("no_action") ?? (budget.bonus < 1 ? r("one_thing_per_turn") : null);
  }
}

/** Ni action ni action Bonus : la créature ne fait rien de son tour (Neutralisé et ce qui l'inclut). */
export function nePeutRienFaire(profil: ProfilDEtats): boolean {
  return profil.restrictions.includes("no_action") && profil.restrictions.includes("no_bonus_action");
}

/** Neutralisé (et ce qui l'inclut) rompt la concentration ; la Rage l'interdit aussi. */
export function rompLaConcentration(profil: ProfilDEtats): boolean {
  return profil.restrictions.includes("no_concentration");
}

/** Le nom de l'état qui retire son tour, pour le récit ; le plus précis d'abord. */
const NOMS_SANS_TOUR: readonly (readonly [string, string])[] = [
  ["petrified", "pétrification"],
  ["paralyzed", "paralysie"],
  ["unconscious", "inconscience"],
  ["stunned", "étourdissement"],
  ["incapacitated", "neutralisation"],
];

/**
 * V3.2-118, repris par V4-105 — les états retirent-ils son tour à la
 * créature ? Rend le nom de l'état pour le récit, ou `null`. Lu dans le
 * profil (D8), plus dans une liste écrite en dur.
 */
export function empecheDAgir(conditions: readonly string[], effets: readonly BriquesDEffet[] = [], definitions?: DefinitionsDEtats): string | null {
  const profil = profilDEtats({ conditions: conditions.map((key) => ({ key, sourceId: null })), effets, ...(definitions ? { definitions } : {}) });
  if (!nePeutRienFaire(profil)) return null;
  const connu = NOMS_SANS_TOUR.find(([cle]) => profil.etats.includes(cle))?.[1];
  if (connu) return connu;
  // V4-124 : un état maison qui retire le tour se dit par son nom.
  const maison = profil.etats.find((k) => !(k in SRD_CONDITION_EFFECTS) && (profil.definitions[k]?.restrictions ?? []).includes("no_action"));
  return maison ? nomDEtat(maison, profil.definitions).toLowerCase() : "un effet qui l'en empêche";
}

// ---------------------------------------------------------------------------
// D9 — les jets subis.
// ---------------------------------------------------------------------------

export type Avantage = "normal" | "advantage" | "disadvantage";

export interface SituationDAttaque {
  avantage: Avantage;
  /** Un coup qui touche au contact est un critique (Paralysé, Inconscient). */
  critiqueAuContact: boolean;
  /** Aucun critique contre la cible (Armure en adamantium) : l'emporte sur le reste. */
  critiqueJamais: boolean;
  /** L'assaillant ne peut pas attaquer cette cible (Charmé par elle). */
  interdite: boolean;
  /** Ce qui a joué, en clair, pour le journal. */
  raisons: string[];
}

/**
 * Ce que les états de l'assaillant et de la cible font à UNE attaque.
 * `cibleIds` : les identifiants de la cible (entité, instance de combat),
 * comparés aux sources des liens. `jetsPropres` : faux quand la fiche de
 * l'assaillant porte déjà ses modificateurs sur sa fiche (aujourd'hui, aucune fiche ne lit ses états),
 * pour ne pas les compter deux fois. Un avantage et un désavantage, quel
 * qu'en soit le nombre, s'annulent (règles 2024).
 */
export function situationDAttaque(p: {
  assaillant: ProfilDEtats;
  cible: ProfilDEtats;
  cibleIds: readonly string[];
  auContact: boolean;
  jetsPropres: boolean;
  /** La source d'un lien est-elle en vue de l'assaillant ? Par défaut oui (sans plan, on la voit). */
  sourceEnVue?: (sourceId: string) => boolean;
  /** V4-192 : le type de l'assaillant, clé du SRD, pour les jets subis réservés à certains types. Inconnu : ils ne jouent pas. */
  typeDeLAssaillant?: string | null;
  /** V4-195 (Flou) : les sens de l'assaillant, en mètres ; absent : aucun sens connu. */
  sensDeLAssaillant?: Partial<Record<string, number>>;
}): SituationDAttaque {
  let avantages = 0;
  let desavantages = 0;
  const raisons: string[] = [];
  const nom = (k: string) => nomDEtat(k, p.cible.definitions);
  let parLeType = false;
  for (const a of p.cible.attaquesContre) {
    const joue = a.range === "any" || (a.range === "contact") === p.auContact;
    if (!joue) continue;
    if (a.unless_attacker_senses?.some((s) => (p.sensDeLAssaillant?.[s] ?? 0) > 0)) continue;
    if (a.from_creature_types) {
      if (!p.typeDeLAssaillant || !a.from_creature_types.includes(p.typeDeLAssaillant)) continue;
      parLeType = true;
    }
    if (a.roll === "advantage") avantages++;
    else desavantages++;
  }
  if (p.cible.attaquesContre.some((a) => !a.from_creature_types) && p.cible.etats.length > 0) raisons.push(`états de la cible (${p.cible.etats.map(nom).join(", ")})`);
  if (parLeType) raisons.push("la cible est protégée contre les créatures de ce type");
  if (p.jetsPropres) {
    for (const m of p.assaillant.modificateurs) {
      if (m.target !== "attack" && m.target !== "attack.weapon") continue;
      if (m.op === "advantage") avantages++;
      if (m.op === "disadvantage") desavantages++;
    }
  }
  let interdite = false;
  const enVue = p.sourceEnVue ?? (() => true);
  for (const { sourceId, lien } of p.assaillant.liens) {
    const cEstLaSource = p.cibleIds.includes(sourceId);
    if (lien.no_harm && cEstLaSource) interdite = true;
    if (lien.disadvantage_in_sight?.includes("attack") && enVue(sourceId)) {
      desavantages++;
      raisons.push("la source de sa peur est en vue");
    }
    if (lien.others_attack_disadvantage && !cEstLaSource) {
      desavantages++;
      raisons.push("il est empoigné par une autre créature");
    }
    if (lien.source_attack_disadvantage && cEstLaSource) {
      desavantages++;
      raisons.push("une malédiction de sa cible le gêne");
    }
  }
  const avantage: Avantage = avantages > 0 && desavantages > 0 ? "normal" : avantages > 0 ? "advantage" : desavantages > 0 ? "disadvantage" : "normal";
  const jamais = p.cible.critiqueContre.jamais;
  return { avantage, critiqueAuContact: !jamais && p.cible.critiqueContre.auContact && p.auContact, critiqueJamais: jamais, interdite, raisons };
}

/** Le coup est-il critique, une fois les états lus ? Un coup raté ne l'est jamais. */
export function critiqueSelonEtats(touche: boolean, critiqueDuDe: boolean, s: Pick<SituationDAttaque, "critiqueAuContact" | "critiqueJamais">): boolean {
  if (!touche || s.critiqueJamais) return false;
  return critiqueDuDe || s.critiqueAuContact;
}

/**
 * Combine toutes les sources d'avantage d'un jet (règles 2024) : au moins un
 * avantage ET au moins un désavantage, quel qu'en soit le nombre, donnent un
 * jet normal. Jamais deux à deux : (avantage, désavantage, désavantage) est normal.
 */
export function combinerTous(...etats: readonly Avantage[]): Avantage {
  const avec = etats.includes("advantage");
  const sans = etats.includes("disadvantage");
  return avec && sans ? "normal" : avec ? "advantage" : sans ? "disadvantage" : "normal";
}

/** Combine deux états d'avantage : opposés, ils s'annulent ; jamais ne s'empilent. */
export function combinerAvantages(a: Avantage, b: Avantage): Avantage {
  if (a === "normal") return b;
  if (b === "normal") return a;
  return a === b ? a : "normal";
}

/**
 * Une sauvegarde du porteur selon ses états : ratée d'office (D9), ou avec
 * l'avantage, le désavantage de ses modificateurs (`save`, `save.<car>`).
 * L'échec l'emporte. `null` : rien ne change.
 */
export function sauvegardeSelonEtats(profil: ProfilDEtats, ability: Ability): "fail" | "advantage" | "disadvantage" | null {
  const brique = profil.sauvegardes[ability];
  if (brique === "fail") return "fail";
  const sources: Avantage[] = brique === "disadvantage" ? ["disadvantage"] : [];
  // V4-130 : stupéfiée par un Coup brutal, le désavantage à ses sauvegardes (jusqu'au début du prochain tour de la source).
  if (profil.etats.some((e) => lireMarqueDeCoupBrutal(e)?.kind === "staggersave")) sources.push("disadvantage");
  for (const m of profil.modificateurs) {
    if (m.target !== "save" && m.target !== `save.${ability}`) continue;
    if (m.op === "advantage" || m.op === "disadvantage") sources.push(m.op);
  }
  const etat = combinerTous(...sources);
  return etat === "normal" ? null : etat;
}

/** Les états qui pèsent sur une sauvegarde du porteur (ratée d'office ou avec l'avantage, le désavantage), par leur nom français. */
export function raisonsDeSauvegarde(profil: ProfilDEtats, ability: Ability): string[] {
  const nom = (k: string) => nomDEtat(k, profil.definitions);
  return profil.etats.filter((k) => {
    const def = profil.definitions[k];
    if (!def) return false;
    return (def.rolls?.saves ?? []).some((s) => s.abilities.includes(ability)) || def.modifiers.some((m) => m.target === "save" || m.target === `save.${ability}`);
  }).map(nom);
}

/**
 * Un TEST du porteur (caractéristique, compétence, Initiative) selon ses
 * états : l'avantage ou le désavantage de leurs modificateurs (`check`,
 * `check.<car>`, et `initiative` pour l'Initiative, qui est aussi un test de
 * Dextérité), plus le désavantage d'Effrayé tant que la source est en vue
 * (D10). Un avantage et un désavantage s'annulent. `raisons` : les états qui
 * ont joué, en clair, pour le journal.
 */
export function testSelonEtats(
  profil: ProfilDEtats,
  p: { ability: Ability; initiative?: boolean; sourceEnVue?: (sourceId: string) => boolean }
): { avantage: Avantage; raisons: string[] } {
  const cibles = new Set(["check", `check.${p.ability}`, ...(p.initiative ? ["initiative"] : [])]);
  const sources: Avantage[] = [];
  const raisons = new Set<string>();
  const nom = (k: string) => nomDEtat(k, profil.definitions);
  const joue = (m: DeclaredModifier) => cibles.has(m.target) && (m.op === "advantage" || m.op === "disadvantage");
  for (const m of profil.modificateurs) if (joue(m)) sources.push(m.op === "advantage" ? "advantage" : "disadvantage");
  for (const k of profil.etats) if (profil.definitions[k]?.modifiers.some(joue)) raisons.add(nom(k));
  const enVue = p.sourceEnVue ?? (() => true);
  for (const { sourceId, lien } of profil.liens) {
    if (!lien.disadvantage_in_sight?.includes("check") || !enVue(sourceId)) continue;
    sources.push("disadvantage");
    raisons.add("la source de sa peur est en vue");
  }
  return { avantage: combinerTous(...sources), raisons: [...raisons] };
}

// ---------------------------------------------------------------------------
// D10 — le lien à la source.
// ---------------------------------------------------------------------------

/** Le porteur peut-il s'approcher volontairement de cette créature (ses identifiants) ? Effrayé par elle : non. */
export function peutSApprocher(profil: ProfilDEtats, creatureIds: readonly string[]): boolean {
  return !profil.liens.some((l) => l.lien.no_approach && creatureIds.includes(l.sourceId));
}

/** Le porteur peut-il nuire à cette créature (l'attaquer, la viser d'un effet nuisible) ? Charmé par elle : non. */
export function peutNuireA(profil: ProfilDEtats, creatureIds: readonly string[]): boolean {
  return !profil.liens.some((l) => l.lien.no_harm && creatureIds.includes(l.sourceId));
}

/**
 * Les créatures dont un pas de `avant` à `apres` rapproche le porteur alors
 * qu'il ne peut pas s'en approcher volontairement (Effrayé par elles, D10).
 * Rend leur premier identifiant, dans l'ordre reçu. Un pas qui garde la même
 * distance, ou qui s'éloigne, ne compte pas.
 */
export function approchesInterdites(
  profil: ProfilDEtats,
  p: { avant: Point; apres: Point; creatures: readonly { ids: readonly string[]; pos: Point }[] }
): string[] {
  if (!profil.liens.some((l) => l.lien.no_approach)) return [];
  return p.creatures
    .filter((c) => c.ids.length > 0 && !peutSApprocher(profil, c.ids) && distance(p.apres, c.pos) < distance(p.avant, c.pos) - 1e-9)
    .map((c) => c.ids[0]!);
}

/**
 * L'assaillant est-il « au contact » (1,5 m ou moins) ? Sur le plan, par la
 * distance des deux jetons ; sans plan, une attaque au corps à corps l'est
 * (elle se fait à allonge), une attaque à distance non.
 */
export function estAuContact(p: { assaillant?: { x: number; y: number } | null; cible?: { x: number; y: number } | null; corpsACorps: boolean }): boolean {
  if (p.assaillant && p.cible) return Math.hypot(p.assaillant.x - p.cible.x, p.assaillant.y - p.cible.y) <= 1.5 + 1e-9;
  return p.corpsACorps;
}

/**
 * Ce que le moteur ne joue pas encore d'un état écrit en briques : la
 * couverture (`coverage.ts`) le montre en lacune, l'état passe « en partie ».
 * Un état absent de cette liste (et écrit en briques) est joué en entier.
 */
const NEUTRALISE = ["Ne peut pas parler : pas encore signalé"];
export const ECARTS_DES_ETATS: Readonly<Record<string, readonly string[]>> = {
  // V4-195 : Charmé est joué en entier : en solo (`charmeeParLaSource`) et à la table (pastille « Charmé par toi »,
  // en combat comme hors combat, `creaturesCharmeesALaTable`).
  incapacitated: NEUTRALISE,
  paralyzed: NEUTRALISE,
  stunned: NEUTRALISE,
  petrified: [...NEUTRALISE, "L'immunité à l'état Empoisonné"],
  unconscious: [...NEUTRALISE, "Lâche ce qu'il tient"],
  // V4-118 (H9) : le niveau, ses malus, le repos long et la mort au niveau qui tue sont joués (`mortParEpuisement`).
};

/**
 * V4-130 (Rage aveugle) — les états dont des modificateurs immunisent leur
 * porteur (`immune_condition.<état>`), lus sur les effets qui durent qu'il porte.
 */
export function immunitesDEtat(modifiers: readonly { target: string }[]): string[] {
  const prefixe = "immune_condition.";
  return [...new Set(modifiers.filter((m) => m.target.startsWith(prefixe)).map((m) => m.target.slice(prefixe.length)))];
}
