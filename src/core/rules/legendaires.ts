import type { CreatureActionPlay, CreatureUsage } from "../schemas/rule-blocks/creatureBlocks";
import type { PeriodicBrick } from "../schemas/rule-blocks/effectVocabulary";
import { usageDe } from "./creatureRecharge";
import { coutLegendaireDuNom } from "./actionDeCreature";
import { readMultiattack } from "./multiattaque";
import { sortsLancesDuTexte, type IncantationPnj, type SortDePnj } from "./npcSpells";

/**
 * V4-115 (briques F3 et F5) — les créatures légendaires et la régénération.
 *
 * F3 : un budget d'actions HORS TOUR (trois par défaut), dépensé par les actions
 * légendaires de la créature à la fin du tour d'une autre, rendu au début de
 * son propre tour ; la Résistance légendaire, x fois par jour, qui change une
 * sauvegarde ratée en réussite (la décision vit dans `resolveEffect` de
 * `triggers.ts`, qui lance toutes les sauvegardes).
 *
 * F5 : la créature se souvient des types de dégâts subis depuis le début de
 * son dernier tour (une marque `subi:<type>` dans ses états, posée par
 * `applyEffects`, effacée au début de son tour) ; un effet de chaque tour peut
 * ne pas jouer s'il en a subi (« sauf s'il a subi des dégâts de feu ou
 * d'acide » : Régénération du troll).
 *
 * L'état vit dans l'instance de combat, comme les autres usages d'une créature
 * (`resources_used`) : `legendary-actions` compte les utilisations dépensées
 * depuis son tour, `legendary-lock:<action>` verrouille une action « qu'elle ne
 * peut plus entreprendre jusqu'au début de son prochain tour »,
 * `legendary-resistance` compte les Résistances du jour.
 *
 * Module PUR (règle 19) : aucun dé ici ; le moteur décide, le récit raconte.
 */

/** La clé du budget dépensé depuis le début du dernier tour de la créature. */
export const CLE_BUDGET_LEGENDAIRE = "legendary-actions";
/** La clé des Résistances légendaires dépensées depuis le dernier repos long. */
export const CLE_RESISTANCE_LEGENDAIRE = "legendary-resistance";
const VERROU = "legendary-lock:";

type Usages = Readonly<Record<string, number>>;

/** Le budget d'actions légendaires : celui que dit la fiche (« Legendary Action Uses: 3 (4 in Lair) »), sinon 3 ; 0 sans action légendaire. */
export function budgetLegendaire(p: { nbActions: number; uses?: { count: number; lair_count?: number } | undefined; dansLAntre?: boolean }): number {
  if (p.nbActions <= 0) return 0;
  if (!p.uses) return 3;
  return p.dansLAntre && p.uses.lair_count ? p.uses.lair_count : p.uses.count;
}

/**
 * Ce qu'une fiche dit une fois pour toutes de légendaire : son budget par round et ses Résistances par jour
 * (`null` : le trait manque). Le reste se lit dans la ligne (`resources_used`). `null` : rien de légendaire.
 */
export function profilLegendaire(p: { nbActions: number; uses?: { count: number; lair_count?: number } | undefined; traits: readonly TraitLu[] }): ProfilLegendaire | null {
  const uses = usesLegendaires(p.uses, p.traits, p.nbActions);
  const r = resistanceLegendaireDesTraits(p.traits);
  const budget = budgetLegendaire({ nbActions: p.nbActions, uses });
  if (budget === 0 && !r) return null;
  const rAntre = resistanceLegendaireDesTraits(p.traits, true);
  const budgetAntre = budgetLegendaire({ nbActions: p.nbActions, uses, dansLAntre: true });
  const resistanceAntre = rAntre ? rAntre.parJour : null;
  const resistance = r ? r.parJour : null;
  return { budget, resistance, ...(budgetAntre !== budget || resistanceAntre !== resistance ? { antre: { budget: budgetAntre, resistance: resistanceAntre } } : {}) };
}

/** Budget et Résistances par jour ; `antre` : les valeurs dans son antre, quand elles diffèrent. */
export interface ProfilLegendaire {
  budget: number;
  resistance: number | null;
  antre?: { budget: number; resistance: number | null };
}

/** Les valeurs qui jouent, dans son antre ou non. */
export function valeursLegendaires(p: ProfilLegendaire, dansLAntre: boolean): { budget: number; resistance: number | null } {
  return dansLAntre && p.antre ? p.antre : { budget: p.budget, resistance: p.resistance };
}

/**
 * V4-115 — la créature est dans son antre : une marque sur sa ligne (bouton « Antre » à la table, posée par le
 * moteur à l'ouverture d'un combat solo dans le lieu où le wiki la relie). Esquisses A et A de l'auteur.
 */
export const MARQUE_ANTRE = "dans_son_antre";

export function dansSonAntre(conditions: unknown): boolean {
  return Array.isArray(conditions) && conditions.includes(MARQUE_ANTRE);
}

/**
 * V4-115 (antre en solo, esquisse A) : les créatures entrées au combat qui sont dans leur antre — celles qui ont
 * une différence d'antre et que le wiki lie (« situé dans » ou « possède ») au lieu du combat ou à l'un de ses
 * lieux parents (`lieuIds` : le lieu puis ses parents). Le moteur décide.
 */
export function creaturesDansLeurAntre(p: {
  profils: ReadonlyMap<string, ProfilLegendaire | null>;
  liens: readonly { source: string; target: string }[];
  lieuIds: readonly string[];
}): string[] {
  if (p.lieuIds.length === 0) return [];
  const lieux = new Set(p.lieuIds);
  const liees = new Set(p.liens.filter((l) => lieux.has(l.target)).map((l) => l.source));
  return [...p.profils].flatMap(([id, profil]) => (profil?.antre && liees.has(id) ? [id] : []));
}

/** Le lieu du combat puis ses parents (`part_of`), du plus proche au plus lointain, sans boucle. */
export function lieuEtParents(lieuId: string, parents: ReadonlyMap<string, string>, profondeur = 8): string[] {
  const out = [lieuId];
  let courant = lieuId;
  for (let i = 0; i < profondeur; i++) {
    const parent = parents.get(courant);
    if (!parent || out.includes(parent)) break;
    out.push(parent);
    courant = parent;
  }
  return out;
}

/**
 * Les usages légendaires écrits de la fiche ; sans eux (bloc de stats du wiki), une Résistance « 3/Day, or
 * 4/Day in Lair » dit que la créature a un antre, où elle a aussi une action de plus (règles 2024).
 */
export function usesLegendaires(uses: { count: number; lair_count?: number } | undefined, traits: readonly TraitLu[], nbActions: number): { count: number; lair_count?: number } | undefined {
  if (uses || nbActions === 0) return uses;
  const hors = resistanceLegendaireDesTraits(traits);
  const dedans = resistanceLegendaireDesTraits(traits, true);
  return hors && dedans && dedans.parJour > hors.parJour ? { count: 3, lair_count: 4 } : undefined;
}

/** Ce qui reste du budget. */
export function budgetRestant(used: Usages, budget: number): number {
  return Math.max(0, budget - (used[CLE_BUDGET_LEGENDAIRE] ?? 0));
}

/** « The dragon can't take this action again until the start of its next turn » : l'action se verrouille jusqu'à son prochain tour. */
export function seVerrouille(texte: string): boolean {
  return /can't take this action again until the start of its next turn|ne peut (?:alors )?plus (?:entreprendre|effectuer|prendre) cette action jusqu/i.test(texte);
}

/** Le coût d'une action légendaire en utilisations (« Costs 2 Actions » : 2 ; sinon 1), écrit en briques ou lu dans son nom. */
export function coutLegendaire(a: Pick<ActionLegendaire, "name" | "play">): number {
  return a.play?.legendary_cost ?? coutLegendaireDuNom(a.name) ?? 1;
}

export interface ActionLegendaire {
  /** L'identifiant stable de l'action (sa clé de nom anglais du SRD), pour le verrou. */
  id: string;
  name: string;
  text: string;
  play?: Pick<CreatureActionPlay, "legendary_cost">;
}

/** L'action peut-elle se jouer maintenant ? Le budget la paie, et elle n'est pas verrouillée depuis son dernier usage. */
export function actionLegendairePossible(a: ActionLegendaire, used: Usages, budget: number): boolean {
  return coutLegendaire(a) <= budgetRestant(used, budget) && !(used[`${VERROU}${a.id}`] ?? 0);
}

/** L'action « une fois jusqu'à son prochain tour » a-t-elle déjà été jouée ? */
export function estVerrouillee(a: Pick<ActionLegendaire, "id">, used: Usages): boolean {
  return (used[`${VERROU}${a.id}`] ?? 0) > 0;
}

/** Dépense l'action : son coût sur le budget, et son verrou si son texte le dit. */
export function depenserActionLegendaire(used: Usages, a: ActionLegendaire): Record<string, number> {
  const out: Record<string, number> = { ...used, [CLE_BUDGET_LEGENDAIRE]: (used[CLE_BUDGET_LEGENDAIRE] ?? 0) + coutLegendaire(a) };
  if (seVerrouille(a.text)) out[`${VERROU}${a.id}`] = 1;
  return out;
}

/** Au début du tour de la créature : le budget revient entier, les verrous tombent. Les autres usages ne bougent pas. */
export function rendreLeBudgetLegendaire(used: Usages): Record<string, number> {
  return Object.fromEntries(Object.entries(used).filter(([k]) => k !== CLE_BUDGET_LEGENDAIRE && !k.startsWith(VERROU)));
}

/** Le budget a-t-il été entamé (un verrou compris) ? Sinon, rien à rendre ni à écrire. */
export function budgetEntame(used: Usages): boolean {
  return Object.keys(used).some((k) => k === CLE_BUDGET_LEGENDAIRE || k.startsWith(VERROU));
}

/**
 * V4-115 — la règle des PNJ, décidée par le moteur (symétrie PJ/PNJ, ADR 0104) :
 * à la fin du tour d'une autre créature, une créature légendaire debout et libre
 * d'agir joue une action légendaire si son budget le permet, la plus forte
 * qu'elle sait jouer contre un ennemi : une attaque d'abord (l'action, ou celle
 * qu'elle cite : « makes one Rend attack »), sinon une capacité à sauvegarde,
 * sinon un sort de son incantation (« uses Spellcasting to cast Scorching Ray »).
 * Une action que le moteur ne sait pas jouer (un déplacement seul) n'est jamais
 * choisie. `jouable` dit ce que
 * l'appelant sait jouer de l'action (le tour de PNJ en solo).
 */
/** Ce que l'appelant sait jouer d'une action légendaire, dans l'ordre de préférence. */
export type GenreLegendaire = "attaque" | "sauvegarde" | "sort";

export function choisirActionLegendaire<T extends ActionLegendaire>(
  actions: readonly T[],
  used: Usages,
  budget: number,
  jouable: (a: T) => GenreLegendaire | null,
): { action: T; genre: GenreLegendaire } | null {
  const possibles = actions.filter((a) => actionLegendairePossible(a, used, budget)).map((a) => ({ action: a, genre: jouable(a) }));
  for (const genre of ["attaque", "sauvegarde", "sort"] as const) {
    const p = possibles.find((x) => x.genre === genre);
    if (p) return { action: p.action, genre };
  }
  return null;
}

/**
 * « The dragon moves up to half its Speed, and it makes one Rend attack » : les
 * attaques qu'une action légendaire cite parmi celles de la fiche. Texte anglais
 * par le lecteur de multiattaque (F2), français par « effectue une attaque de
 * Saignée ». `null` si elle n'en cite aucune.
 */
export function attaquesCitees(texte: string, nomsDesActions: readonly string[]): string[] | null {
  const lue = readMultiattack(texte, nomsDesActions);
  const pas = lue?.options[0]?.steps;
  if (pas && pas.length > 0) return pas.flatMap((s) => Array.from({ length: s.count }, () => s.attacks[0]!));
  const fr = /effectue (?:une|deux) attaques? (?:de |d['’])\s*([^.,]+?)(?:[.,]|$)/i.exec(texte);
  if (!fr) return null;
  const nom = nomsDesActions.find((n) => n.toLowerCase() === fr[1]!.trim().toLowerCase());
  return nom ? [nom] : null;
}

/**
 * « The dragon uses Spellcasting to cast Scorching Ray » : le sort de son incantation qu'une action légendaire
 * lance, au niveau qu'elle dit (« Command (level 2 version) ») ou à celui de l'incantation ; `null` sinon.
 */
export function sortDeLegendaire(texte: string, incantation: Pick<IncantationPnj, "sorts">): SortDePnj | null {
  // La caractéristique ne sert pas ici : seule la clé du sort, retrouvée dans l'incantation.
  const lu = sortsLancesDuTexte(texte, { ability: "cha", spells: [] })?.spells[0];
  const sort = lu ? incantation.sorts.find((s) => s.key === lu.key) : undefined;
  if (!lu || !sort) return null;
  return lu.level !== undefined ? { ...sort, niveauLance: lu.level } : sort;
}

// ---------------------------------------------------------------------------
// La Résistance légendaire
// ---------------------------------------------------------------------------

/** Ce qu'il faut d'un trait : son nom, son texte, son usage s'il est écrit en briques. */
export interface TraitLu {
  id?: string;
  name: string;
  text: string;
  usage?: CreatureUsage;
}

/** La Résistance légendaire d'une fiche (« Legendary Resistance (3/Day, or 4/Day in Lair) ») : son nom et son nombre par jour. */
export function resistanceLegendaireDesTraits(traits: readonly TraitLu[], dansLAntre = false): { label: string; parJour: number } | null {
  for (const t of traits) {
    if (t.id !== "legendary-resistance" && !/legendary resistance|résistance légendaire/i.test(t.name)) continue;
    const usage = usageDe(t);
    if (usage?.kind !== "per_day") return { label: nomSansUsage(t.name), parJour: 3 };
    return { label: nomSansUsage(t.name), parJour: dansLAntre && usage.lair_times ? usage.lair_times : usage.times };
  }
  return null;
}

/** Les usages d'une ligne de combat (`resources_used`, JSON) : on rétrécit, on ne suppose pas. */
export function usagesDeLaLigne(brut: unknown): Record<string, number> {
  if (typeof brut !== "object" || brut === null || Array.isArray(brut)) return {};
  return Object.fromEntries(Object.entries(brut).filter((e): e is [string, number] => typeof e[1] === "number"));
}

/** Les Résistances légendaires qui restent à une ligne, d'après les traits de sa fiche ; `undefined` sans le trait. */
export function resistancesDeLaLigne(resourcesUsed: unknown, traits: readonly TraitLu[], dansLAntre = false): number | undefined {
  const r = resistanceLegendaireDesTraits(traits, dansLAntre);
  return r ? resistancesRestantes(usagesDeLaLigne(resourcesUsed), r.parJour) : undefined;
}

/** Les Résistances légendaires qui restent aujourd'hui. */
export function resistancesRestantes(used: Usages, parJour: number): number {
  return Math.max(0, parJour - (used[CLE_RESISTANCE_LEGENDAIRE] ?? 0));
}

/** Dépense des Résistances (celles qu'un lot de sauvegardes a employées). */
export function depenserResistances(used: Usages, n: number): Record<string, number> {
  return n > 0 ? { ...used, [CLE_RESISTANCE_LEGENDAIRE]: (used[CLE_RESISTANCE_LEGENDAIRE] ?? 0) + n } : { ...used };
}

function nomSansUsage(nom: string): string {
  return nom.replace(/\s*\([^)]*\)\s*$/, "").trim();
}

// ---------------------------------------------------------------------------
// F5 : les dégâts subis depuis son dernier tour
// ---------------------------------------------------------------------------

const MARQUE_DEGATS = "subi:";

/**
 * La marque d'une créature tombée à 0 PV qui régénère encore (« The troll dies only if it starts its turn with
 * 0 Hit Points and doesn't regenerate ») : elle garde sa place dans l'ordre jusqu'au début de son tour.
 */
export const MARQUE_REGENERE_A_ZERO = "regeneration_a_zero";

/** La marque d'un type de dégâts subi (`subi:fire`), posée dans les états de la créature. */
export function marqueDeDegats(type: string): string {
  return `${MARQUE_DEGATS}${type.toLowerCase()}`;
}

/** Les types de dégâts subis depuis son dernier tour, lus dans ses états. */
export function typesSubis(conditions: readonly string[]): string[] {
  return conditions.filter((c) => c.startsWith(MARQUE_DEGATS)).map((c) => c.slice(MARQUE_DEGATS.length));
}

/** Les marques de dégâts subis, à retirer au début de son tour. */
export function marquesDeDegats(conditions: readonly string[]): string[] {
  return conditions.filter((c) => c.startsWith(MARQUE_DEGATS));
}

/** Le nom français d'un type de dégâts (« feu ») ; exporté pour les phrases du moteur (V4-166). */
export const TYPES_FR: Record<string, string> = {
  acid: "acide", fire: "feu", radiant: "radiant", cold: "froid", lightning: "foudre", necrotic: "nécrotique", poison: "poison",
  psychic: "psychique", thunder: "tonnerre", force: "force", slashing: "tranchant", piercing: "perforant", bludgeoning: "contondant",
};

/** Le nom français d'un type de dégâts (« cold » → « froid ») ; un type inconnu reste tel quel. */
export function typeDeDegatsFr(type: string): string {
  return TYPES_FR[type] ?? type;
}

/** Le nom d'une marque à l'écran (« Feu subi ») ; `null` pour un autre état. */
export function libelleDeMarqueDeDegats(condition: string): string | null {
  if (condition === MARQUE_REGENERE_A_ZERO) return "Régénère à 0 PV";
  if (!condition.startsWith(MARQUE_DEGATS)) return null;
  const t = condition.slice(MARQUE_DEGATS.length);
  const fr = TYPES_FR[t] ?? t;
  return `${fr.charAt(0).toUpperCase()}${fr.slice(1)} subi`;
}

/** F5 : l'effet de chaque tour est-il empêché par les dégâts subis depuis son dernier tour ? */
export function periodiqueEmpeche(p: Pick<PeriodicBrick, "unless_damaged_by">, subis: readonly string[]): string | null {
  return (p.unless_damaged_by ?? []).find((t) => subis.includes(t.toLowerCase())) ?? null;
}

// ---------------------------------------------------------------------------
// La Régénération (D11 + F5)
// ---------------------------------------------------------------------------

const TYPES_EN: Record<string, string> = { acid: "acid", fire: "fire", radiant: "radiant", cold: "cold", lightning: "lightning", necrotic: "necrotic", acide: "acid", feu: "fire", radiants: "radiant" };

export interface Regeneration {
  label: string;
  /** L'effet de chaque tour du vocabulaire commun (D11), avec son exception sur les dégâts subis (F5). */
  brique: PeriodicBrick;
  /** « The troll dies only if it starts its turn with 0 Hit Points and doesn't regenerate » : à 0 PV, il garde son tour. */
  revientDeZero: boolean;
  /** « if it has at least 1 Hit Point » (vampire 2014) : rien à 0 PV. */
  auMoinsUnPv: boolean;
}

/**
 * La Régénération d'un bloc de stats, lue dans son texte (anglais du SRD ou
 * français) : « regains 15 Hit Points at the start of each of its turns. If the
 * troll takes Acid or Fire damage, this trait doesn't function on the troll's
 * next turn ». Rend l'effet de chaque tour en briques. `null` pour tout autre trait.
 */
export function regenerationDesTraits(traits: readonly TraitLu[]): Regeneration | null {
  for (const t of traits) {
    if (t.id !== "regeneration" && !/^(regeneration|régénération)\b/i.test(t.name.trim())) continue;
    const x = t.text.replace(/\s+/g, " ");
    const pv = /regains? (\d+) hit points? at the start of (?:each of )?its turns?/i.exec(x) ?? /r[ée]cup[eè]re (\d+) (?:points de vie|pv) au d[ée]but de (?:chacun de )?son tour/i.exec(x);
    if (!pv) continue;
    const sauf = /(?:if|si) (?:the|it|le|la|l['’])[^.]*?(?:takes?|subit) (?:des dégâts )?(?:d['’]|de )?([a-zé]+(?:(?:,\s*|\s+(?:or|ou)\s+)(?:d['’]|de )?[a-zé]+)*)(?: damage| \(?dégâts)?/i.exec(x);
    const types = sauf ? [...new Set(sauf[1]!.split(/,\s*|\s+(?:or|ou)\s+/i).map((m) => TYPES_EN[m.replace(/^(?:d['’]|de )/i, "").toLowerCase()]).filter((m): m is string => m !== undefined))] : [];
    return {
      label: t.name.trim(),
      brique: { when: "turn_start", kind: "heal", amount: { op: "num", value: Number(pv[1]) }, ...(types.length > 0 ? { unless_damaged_by: types } : {}) },
      revientDeZero: /dies only if it starts its turn with 0 hit points|ne meurt que s'il commence son tour à 0/i.test(x),
      auMoinsUnPv: /if it has at least 1 hit point|(?:s'il|si elle) a au moins 1 point de vie/i.test(x),
    };
  }
  return null;
}

export interface DebutDeTourRegenere {
  /** Les PV regagnés (0 : rien). */
  soin: number;
  /** La créature à 0 PV qui ne régénère pas meurt (le troll). */
  meurt: boolean;
  /** Le fait, en clair, pour le fil et le journal. */
  fait: string;
}

/** Au début du tour de la créature : régénère-t-elle, et meurt-elle faute de régénérer ? Les PV ne dépassent pas le maximum. */
export function regenererAuDebutDuTour(r: Regeneration, p: { qui: string; pv: number; pvMax: number; subis: readonly string[]; /** V4-248 : il ne peut pas regagner de PV pour l'instant. */ soinsBloques?: boolean }): DebutDeTourRegenere {
  const empeche = periodiqueEmpeche(r.brique, p.subis);
  const montant = r.brique.amount.op === "num" ? r.brique.amount.value : 0;
  if (empeche || p.soinsBloques || (r.auMoinsUnPv && p.pv <= 0)) {
    const raison = empeche ? `il a subi des dégâts ${TYPES_FR_DE[empeche] ?? empeche}` : p.soinsBloques ? "ses soins sont bloqués" : "il est à 0 PV";
    const meurt = p.pv <= 0 && r.revientDeZero;
    return { soin: 0, meurt, fait: `${p.qui} ne régénère pas (${r.label} : ${raison})${meurt ? " et meurt" : ""}.` };
  }
  const soin = Math.max(0, Math.min(montant, p.pvMax - p.pv));
  return { soin, meurt: false, fait: soin > 0 ? `${p.qui} régénère ${soin} PV (${r.label}).` : `${p.qui} est déjà à ses PV maximum (${r.label}).` };
}

const TYPES_FR_DE: Record<string, string> = { acid: "d'acide", fire: "de feu", radiant: "radiants", cold: "de froid", lightning: "de foudre", necrotic: "nécrotiques" };
