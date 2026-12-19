import donnees from "../../../data/srd/armes-et-armures-2024.json";
import { normalizeForMatching } from "../linker/normalize";
import type { CoverLevel } from "../worldgen/spacePlan";
import type { Ability } from "./abilities";
import { premiereTournure } from "./actionsCommunes";
import { RESISTANCE_SOUS_L_EAU } from "./armesEtArmures";
import { coverAcBonus } from "./planCover";
import { TAILLES, type Taille } from "./tailles";

/**
 * V4-188 — les combats particuliers du SRD 5.2.1 (« Combat sous l'eau »,
 * « Combat monté ») et l'abri quand le combat se joue sans plan. Les chiffres
 * viennent de `data/srd/armes-et-armures-2024.json` (`sousLEau`, `monte`,
 * `abriSansPlan`).
 */

const M_PAR_PIED = donnees.metresParPied;
const CONTACT_M = donnees.monte.porteeMonterPieds * M_PAR_PIED;

// --- Le feu sous l'eau -------------------------------------------------------

/**
 * La marque d'une ligne de combat qui se tient sous l'eau. Le solo la pose
 * d'après la scène (le personnage plongé, et qui se bat au contact avec lui) ;
 * à la table, c'est le MJ.
 */
export const MARQUE_SOUS_L_EAU = "sous_l_eau";

export function sousLEauParMarque(etats: readonly string[]): boolean {
  return etats.includes(MARQUE_SOUS_L_EAU);
}

/** Les défenses rendues : des listes neuves, qui conviennent aux deux formes du code (`TurnActor`, la fiche). */
interface DefensesNeuves {
  resist: string[];
  vulnerable: string[];
  immune: string[];
}

/**
 * « Tout ce qui est sous l'eau a la Résistance au feu. » Ajoutée aux défenses
 * de la fiche (sans doublon) ; hors de l'eau, les défenses ne changent pas.
 */
export function defensesSousLEau(
  defenses: { resist: readonly string[]; vulnerable: readonly string[]; immune: readonly string[] } | undefined,
  sousLEau: boolean,
): DefensesNeuves | undefined {
  if (!defenses && !sousLEau) return undefined;
  const base = defenses ?? { resist: [], vulnerable: [], immune: [] };
  const resist = sousLEau && !base.resist.includes(RESISTANCE_SOUS_L_EAU) ? [...base.resist, RESISTANCE_SOUS_L_EAU] : [...base.resist];
  // V4-195 : le reste des défenses (la réduction d'un dé de Résistance) passe tel quel.
  return { ...base, resist, vulnerable: [...base.vulnerable], immune: [...base.immune] };
}

/**
 * Qui est sous l'eau parmi les acteurs d'un lot d'effets. Une ligne marquée
 * (`sous_l_eau`, la table) l'est ; en solo, le personnage plongé
 * (`scene.sousLEau`) l'est, et quiconque se bat au contact avec lui : on ne
 * frappe pas un nageur depuis la berge sans y être. Une créature à distance
 * n'est sous l'eau que marquée.
 */
export function cleesSousLEau(p: {
  lignes: readonly { cle: string; entityId: string | null; etats: readonly string[]; auContactDuPj: boolean }[];
  /** Les personnages plongés : les clés de `scene.sousLEau`. */
  pjsPlonges: readonly string[];
}): Set<string> {
  const plonges = new Set(p.pjsPlonges);
  const out = new Set<string>(p.pjsPlonges);
  for (const l of p.lignes) {
    if (sousLEauParMarque(l.etats) || (l.entityId !== null && plonges.has(l.entityId)) || (plonges.size > 0 && l.auContactDuPj)) out.add(l.cle);
  }
  return out;
}

// --- L'abri sans plan --------------------------------------------------------

const MOTS_ABRI: readonly { level: Exclude<CoverLevel, "none" | "total">; mots: readonly string[] }[] = [
  { level: "three_quarters", mots: donnees.abriSansPlan.three_quarters },
  { level: "half", mots: donnees.abriSansPlan.half },
];

const contientUnMot = (texte: string, mots: readonly string[]): boolean => {
  const t = ` ${normalizeForMatching(texte)} `;
  return mots.some((m) => t.includes(` ${m} `));
};

/**
 * Sans plan, on ne sait pas qui se tient derrière quoi : le mobilier que la
 * pièce contient (ses éléments, son nom, le nom du lieu) abrite toute cible
 * qui n'est pas au contact de son attaquant, comme on se bat de part et
 * d'autre d'un comptoir. Le plus fort abri l'emporte ; `source` le nomme.
 * `null` : rien pour s'abriter, ou la cible est au contact.
 */
export function abriSansPlan(p: { noms: readonly string[]; elements: readonly string[]; auContact: boolean }): { level: CoverLevel; bonus: number; source: string } | null {
  if (p.auContact) return null;
  for (const { level, mots } of MOTS_ABRI) {
    const source = [...p.elements, ...p.noms].find((t) => contientUnMot(t, mots));
    if (source !== undefined) return { level, bonus: coverAcBonus(level) ?? 0, source };
  }
  return null;
}

// --- Le combat monté ---------------------------------------------------------

export type RefusDeSelle = "mount_too_far" | "mount_too_small" | "not_enough_movement";

/** La moitié de la vitesse, arrondie à l'inférieur en pieds comme le dit la règle, rendue en mètres. */
function moitieDeLaVitesse(vitesseM: number): number {
  const pieds = Math.round(vitesseM / M_PAR_PIED);
  return Math.round(Math.floor(pieds * donnees.monte.coutMonterPart) * M_PAR_PIED * 10) / 10;
}

/**
 * Monter une créature à 1,5 m, pendant son déplacement, coûte la moitié de sa
 * vitesse. La monture fait au moins une taille de plus que le cavalier. Sans
 * plan (`distanceM` nul), la monture doit être au contact.
 */
export function monterEnSelle(p: {
  vitesseM: number;
  restantM: number;
  cavalier: Taille;
  monture: { taille: Taille; distanceM: number | null; auContact?: boolean };
}): { cout: number } | { refus: RefusDeSelle } {
  const proche = p.monture.distanceM === null ? p.monture.auContact === true : p.monture.distanceM <= CONTACT_M + 1e-6;
  if (!proche) return { refus: "mount_too_far" };
  if (TAILLES.indexOf(p.monture.taille) < TAILLES.indexOf(p.cavalier) + 1) return { refus: "mount_too_small" };
  const cout = moitieDeLaVitesse(p.vitesseM);
  if (p.restantM + 1e-6 < cout) return { refus: "not_enough_movement" };
  return { cout };
}

/** Descendre de selle coûte aussi la moitié de la vitesse. */
export function descendreDeSelle(p: { vitesseM: number; restantM: number }): { cout: number } | { refus: "not_enough_movement" } {
  const cout = moitieDeLaVitesse(p.vitesseM);
  return p.restantM + 1e-6 < cout ? { refus: "not_enough_movement" } : { cout };
}

const ACTIONS_CONTROLEE: readonly string[] = donnees.monte.actionsMontureControlee;

/** Une monture contrôlée n'a que trois actions : Foncer, Se désengager, Esquiver. */
export function actionDeMontureControlee(action: string): boolean {
  return ACTIONS_CONTROLEE.includes(action);
}

/**
 * Une monture se contrôle si elle est dressée à porter un cavalier : un
 * cheval, une mule, un chameau… Lu sur son nom ; une autre (un loup) reste
 * libre : elle garde son tour et agit à sa guise.
 */
export function montureDressee(nom: string): boolean {
  return contientUnMot(nom, donnees.monte.montureDresseeMots);
}

const PREFIXE_CAVALIER = "en_selle_sur:";
const PREFIXE_MONTURE = "monture_de:";

/**
 * Les marques posées sur les deux lignes du combat : le cavalier nomme sa
 * monture et, contrôlée, les mètres que sa vitesse ajoute à la sienne à
 * chaque tour (`bonusM`) ; la monture nomme son cavalier et si elle est
 * contrôlée.
 */
export function marquesDeSelle(p: { cavalierId: string; montureId: string; controlee: boolean; bonusM?: number }): { cavalier: string; monture: string } {
  const bonus = p.controlee && p.bonusM && p.bonusM > 0 ? `:${p.bonusM}` : "";
  return { cavalier: `${PREFIXE_CAVALIER}${p.montureId}${bonus}`, monture: `${PREFIXE_MONTURE}${p.cavalierId}:${p.controlee ? "controlee" : "libre"}` };
}

export type SelleLue = { role: "cavalier"; autreId: string; bonusM: number; marque: string } | { role: "monture"; autreId: string; controlee: boolean; marque: string };

/** Ce que les marques d'une ligne disent de la selle ; `null` hors selle. */
export function lireSelle(etats: readonly string[]): SelleLue | null {
  for (const e of etats) {
    if (e.startsWith(PREFIXE_CAVALIER)) {
      const [autreId, bonus] = e.slice(PREFIXE_CAVALIER.length).split(":");
      const b = Number(bonus);
      if (autreId) return { role: "cavalier", autreId, bonusM: Number.isFinite(b) && b > 0 ? b : 0, marque: e };
    }
    if (e.startsWith(PREFIXE_MONTURE)) {
      const [autreId, mode] = e.slice(PREFIXE_MONTURE.length).split(":");
      if (autreId) return { role: "monture", autreId, controlee: mode === "controlee", marque: e };
    }
  }
  return null;
}

/** Une monture contrôlée n'a plus de tour à elle : elle agit à celui de son cavalier. */
export function montureControlee(etats: readonly string[]): boolean {
  const s = lireSelle(etats);
  return s?.role === "monture" && s.controlee;
}

/** Le déplacement d'un tour neuf du cavalier d'une monture contrôlée : la vitesse de sa monture (le bonus sur la sienne). */
export function mouvementEnSelle<B extends { extraMovement?: number }>(budget: B, etats: readonly string[], neuf: boolean): B {
  if (!neuf) return budget;
  const s = lireSelle(etats);
  if (s?.role !== "cavalier" || s.bonusM <= 0) return budget;
  return { ...budget, extraMovement: (budget.extraMovement ?? 0) + s.bonusM };
}

/** La marque d'une chute de selle à trancher (la monture vient d'être déplacée de force) : le tour la tranche ensuite. */
export const MARQUE_SELLE_SECOUEE = "selle_secouee";

export type CauseDeChute = "monture_deplacee" | "monture_a_terre" | "cavalier_a_terre";

const RAISON_DE_CHUTE: Record<CauseDeChute, string> = {
  monture_deplacee: "sa monture est déplacée contre son gré",
  monture_a_terre: "sa monture tombe À terre",
  cavalier_a_terre: "il est mis À terre en selle",
};

/**
 * La monture déplacée contre son gré, le cavalier ou la monture mis À terre :
 * le cavalier fait une sauvegarde de Dextérité DD 10, ou tombe À terre à 1,5 m
 * de sa monture. La cause ne change pas le jet ; elle se dit dans le fait.
 */
export function chuteDeSelle(cause: CauseDeChute): { dd: number; caracteristique: Ability; raison: string } {
  return { dd: donnees.monte.ddChute, caracteristique: "dex", raison: RAISON_DE_CHUTE[cause] };
}

/** À la table : la sauvegarde de chute du cavalier est demandée, et attend sa réponse (rien ne la redemande). */
export const MARQUE_CHUTE_DEMANDEE = "selle_en_peril";

/**
 * Ce qui fait tomber le cavalier, lu sur sa ligne et celle de sa monture :
 * la monture À terre, déplacée de force, ou lui-même À terre. `null` si rien,
 * ou si la sauvegarde est déjà demandée (la table attend la réponse).
 */
export function causeDeChute(cavalier: readonly string[], monture: readonly string[]): CauseDeChute | null {
  if (cavalier.includes(MARQUE_CHUTE_DEMANDEE)) return null;
  if (monture.includes("prone")) return "monture_a_terre";
  if (monture.includes(MARQUE_SELLE_SECOUEE)) return "monture_deplacee";
  if (cavalier.includes("prone")) return "cavalier_a_terre";
  return null;
}

/**
 * La sauvegarde tranchée : ratée, il quitte la selle et tombe À terre ;
 * réussie, il reste en selle (et ne reste pas À terre), sauf si sa monture
 * tombe : il saute alors à terre et retombe sur ses pieds.
 */
export function apresLaSauvegardeDeSelle(cause: CauseDeChute, reussie: boolean): { quitte: boolean; aTerre: boolean } {
  if (!reussie) return { quitte: true, aTerre: true };
  return { quitte: cause === "monture_a_terre", aTerre: false };
}

/** La ligne dont le début de tour éteint l'esquive : le cavalier, pour une monture contrôlée (elle n'a plus de tour à elle). */
export function porteurDeLEsquive(ligneId: string, etats: readonly string[]): string {
  const s = lireSelle(etats);
  return s?.role === "monture" && s.controlee ? s.autreId : ligneId;
}

export const GESTES_DE_SELLE = ["monter", "descendre", "dash", "disengage", "dodge", "autre"] as const;
export type GesteDeSelle = (typeof GESTES_DE_SELLE)[number];

/**
 * Le geste de selle de la phrase (lexique fermé, ADR 0145) : monter,
 * descendre, ou un ordre à la monture. `reste` : ce qui suit (le nom de la
 * monture visée). `null` : rien de tel (« je monte l'escalier »).
 */
export function lireGesteDeSelle(texte: string, lexique: Readonly<Record<GesteDeSelle, readonly string[]>>): { geste: GesteDeSelle; reste: string } | null {
  const lue = premiereTournure(texte, lexique, GESTES_DE_SELLE);
  return lue ? { geste: lue.cle, reste: lue.reste } : null;
}

/**
 * Le libellé d'une marque du combat monté ou de l'eau, lu sur la ligne (« En
 * selle », « Monture contrôlée », « Sous l'eau ») ; `null` pour une autre.
 */
export function libelleDeCombatParticulier(condition: string): string | null {
  if (condition === MARQUE_SOUS_L_EAU) return "Sous l'eau";
  if (condition === MARQUE_SELLE_SECOUEE) return "Selle secouée";
  if (condition === MARQUE_CHUTE_DEMANDEE) return "Doit tenir en selle";
  const s = lireSelle([condition]);
  if (!s) return null;
  if (s.role === "cavalier") return "En selle";
  return s.controlee ? "Monture contrôlée" : "Monture libre";
}

/** Les marques de selle, montrées par la ligne « Monter… » du volet et non parmi les états (« Sous l'eau » y reste). */
export function sansMarquesDeSelle(conditions: readonly string[]): string[] {
  return conditions.filter((c) => c !== MARQUE_SELLE_SECOUEE && c !== MARQUE_CHUTE_DEMANDEE && !lireSelle([c]));
}

const HUIT_DIRECTIONS: readonly (readonly [number, number])[] = [
  [1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1],
];

/**
 * La place où retombe le cavalier qui quitte sa selle (chute, ou saut quand
 * sa monture tombe) : à 1,5 m de sa monture, la première des huit cases
 * voisines qu'aucune autre créature n'occupe (et dans le plan, coordonnées
 * positives) ; toutes prises, la première.
 */
export function placeDeChute(monture: { x: number; y: number }, occupees: readonly { x: number; y: number }[]): { x: number; y: number } {
  const places = HUIT_DIRECTIONS.map(([dx, dy]) => ({ x: Math.round((monture.x + dx * CONTACT_M) * 100) / 100, y: Math.round((monture.y + dy * CONTACT_M) * 100) / 100 })).filter((p) => p.x >= 0 && p.y >= 0);
  const libre = places.find((p) => occupees.every((o) => Math.hypot(o.x - p.x, o.y - p.y) > CONTACT_M / 2));
  return libre ?? places[0] ?? { x: monture.x + CONTACT_M, y: monture.y };
}
