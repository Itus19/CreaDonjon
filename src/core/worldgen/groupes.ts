import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { CLASSES, INSTITUTIONS, type Classe, type CleDInstitution } from "./societe";
import type { CleDeTrace } from "./reponses";
import { admetUneFormeDure } from "./servitude";
import type { StatutDeFoi } from "./courants";
import { rangDeValeur, valeursDe, type Valeur } from "./valeurs";

/**
 * V4-277 (`specs/societes.md` §2.2 et §2.3, ADR 0200) — la forme d'une
 * société, et les groupes qui y portent un intérêt. Rien n'est gardé ni tiré :
 * les deux se déduisent de ce que la ville porte déjà, dans l'histoire simulée
 * comme au présent du jeu. Les seuils et les mesures sont des choix maison.
 *
 * Module PUR.
 */

// ——— Ce qu'on lit d'une ville ————————————————————————————————————————————————

/** Les mesures d'une ville, d'où qu'elles viennent : l'histoire simulée ou la page. Une part va de 0 à 1. */
export interface VilleDesGroupes {
  population: number;
  /** De −1 (misère) à 1 (opulence) ; 0 : une ville ordinaire. */
  richesse: number;
  /** L'emprise du pouvoir, de −1 à 1. */
  emprise: number;
  /** Les vingt-huit valeurs, dans l'ordre de `VALEURS` ; `null` : la ville ne la porte pas. */
  valeurs: readonly (number | null)[];
  /** Les parts des cinq classes ; `null` pour une ville sans histoire. */
  classes: readonly number[] | null;
  institutions: readonly { cle: CleDInstitution; force: number }[];
  metiers: readonly { cle: string; part: number }[];
  fois: readonly { cle: string; part: number; statut: StatutDeFoi }[];
  /** Le peuple qui règne n'est pas un groupe : c'est lui qui fait la loi. */
  peuples: readonly { cle: string; part: number; regne: boolean }[];
  /** La part tenue par une forme dure, et si la loi l'admet. */
  asservis: number;
  servitudeAdmise: boolean;
  traces: ReadonlySet<CleDeTrace>;
  bandes: readonly { cle: string; effectif: number }[];
  /** Les maisons connues ; une société de maisons qui n'en nomme aucune en a quand même. */
  maisons: readonly { cle: string; part: number }[];
}

/** Ce que la seule forme d'une société lit : bien moins que ses groupes. */
export type VilleDeForme = Pick<VilleDesGroupes, "population" | "richesse" | "emprise" | "valeurs" | "classes" | "institutions" | "asservis" | "servitudeAdmise">;

/** La page d'une ville, lue comme une ville à groupes. `emprise` : l'agrégat `grip` du jour (−100 à 100). */
export function villeDuPresent(
  s: Pick<SettlementBlockData, "population" | "wealth" | "trades" | "peoples" | "history_present">,
  emprise = 0,
): VilleDesGroupes {
  const h = s.history_present;
  const enParts = (l: readonly { key: string; share: number }[]) => {
    const total = l.reduce((n, x) => n + x.share, 0);
    return l.map((x) => ({ cle: x.key, part: x.share / total }));
  };
  const peuples = enParts(s.peoples).sort((a, b) => b.part - a.part || (a.cle < b.cle ? -1 : 1));
  return {
    population: s.population,
    richesse: { modeste: -0.5, correcte: 0, reputee: 0.6 }[s.wealth],
    emprise: emprise / 100,
    valeurs: valeursDe(h),
    classes: h?.society ? h.society.classes.map((c) => c / 100) : null,
    institutions: (h?.society?.institutions ?? []).map((i) => ({ cle: i.key, force: i.force / 10 })),
    metiers: enParts(s.trades),
    fois: (h?.faiths ?? []).map((f) => ({ cle: f.id, part: f.share / 10, statut: f.status })),
    peuples: peuples.map((p, r) => ({ ...p, regne: r === 0 })),
    asservis: (h?.bondage?.share ?? 0) / 100,
    servitudeAdmise: h?.bondage !== undefined && admetUneFormeDure(h.bondage.law),
    traces: new Set((h?.traces ?? []).map((t) => t.key)),
    bandes: (h?.bands ?? []).map((b) => ({ cle: b.id, effectif: b.effectif })),
    maisons: [],
  };
}

const borner = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));
const force = (v: Pick<VilleDesGroupes, "institutions">, cle: CleDInstitution) => v.institutions.find((i) => i.cle === cle)?.force ?? 0;

// ——— La forme de société ————————————————————————————————————————————————————

/** Liste fermée, dans l'ordre où l'on essaie : la première dont les conditions tiennent l'emporte. */
export const FORMES_DE_SOCIETE = ["bands", "lineages", "castes", "slave", "temple", "merchant", "scribal", "orders"] as const;
export type FormeDeSociete = (typeof FORMES_DE_SOCIETE)[number];

/** Ce que la forme fait à la vie des gens, pour la page et le récit. */
export const PHRASE_DE_LA_FORME: Record<FormeDeSociete, string> = {
  bands: "personne n'y commande, et qui se croit au-dessus des autres s'y fait moquer",
  lineages: "chaque maison y répond des siens, et les querelles s'y règlent entre maisons",
  castes: "on y naît dans son métier, et l'on n'y touche pas tout le monde",
  slave: "des gens y appartiennent à d'autres, et tout le reste en dépend",
  temple: "le temple y tient les terres, les coffres et la loi",
  merchant: "la guilde et le contrat y pèsent plus que la naissance",
  scribal: "les charges y vont à qui sait lire la loi, et tout s'y écrit",
  orders: "chacun y tient sa place : qui possède, qui prie, qui se bat, qui travaille",
};

/** En dessous, tout le monde se connaît : on peut vivre sans que personne commande. */
const AMES_D_UNE_BANDE = 400;
/** Une valeur est haute au-dessus. Les valeurs nouvelles (V4-270) bougent dans une bande plus étroite que les mœurs : sur Anteau, 0,2 y est déjà rare. */
const MOEURS_HAUTES = 0.4;
const HAUTE = 0.2;
/** Une société de castes est rare : il lui faut un goût du pur et du rang que presque aucune ville n'atteint. */
const TRES_HAUTE = 0.5;
/** Au-delà de cette part, qui possède est déjà une classe et non quelques maisons plus riches. */
const PEU_DE_POSSEDANTS = 0.08;
const PART_D_UNE_SOCIETE_A_ESCLAVES = 0.2;
const CLERGE_LARGE = 0.05;
const INSTITUTION_FORTE = 0.5;
const EMPRISE_HAUTE = 0.2;

/**
 * La forme d'une société. Une ville qui ne porte pas les valeurs nouvelles
 * (un monde plus ancien, une page écrite à la main) est à ordres : c'est la
 * société d'avant ce ticket.
 */
export function formeDeSociete(v: VilleDeForme): FormeDeSociete {
  const val = (cle: Valeur) => v.valeurs[rangDeValeur(cle)] ?? 0;
  if (v.valeurs[rangDeValeur("rank")] == null) return "orders";
  const possedants = v.classes?.[0] ?? 0;
  if (v.population < AMES_D_UNE_BANDE && val("rank") <= -0.2 && val("freedom") >= 0.2 && v.institutions.length === 0) return "bands";
  if (val("kinship") >= HAUTE && Math.abs(val("rank")) < HAUTE && possedants < PEU_DE_POSSEDANTS) return "lineages";
  if (val("purity") >= TRES_HAUTE && val("kinship") >= HAUTE && val("rank") >= TRES_HAUTE) return "castes";
  if (v.servitudeAdmise && v.asservis > PART_D_UNE_SOCIETE_A_ESCLAVES) return "slave";
  if (val("piety") >= MOEURS_HAUTES && force(v, "temple_order") >= INSTITUTION_FORTE && (v.classes?.[2] ?? 0) >= CLERGE_LARGE) return "temple";
  // La guilde forte fait l'essentiel : il suffit que le négoce y soit au moins pas méprisé.
  if (val("commerce") >= 0 && v.richesse > 0 && Math.max(force(v, "merchant_guild"), force(v, "craft_guilds")) >= INSTITUTION_FORTE) return "merchant";
  if (val("law") >= HAUTE && val("knowledge") >= HAUTE && v.emprise >= EMPRISE_HAUTE && force(v, "school") > 0) return "scribal";
  return "orders";
}

/** Là où la maison porte les intérêts, une loi ne lèse pas « qui travaille » : elle lèse telle maison. */
const PAR_MAISONS: ReadonlySet<FormeDeSociete> = new Set(["bands", "lineages"]);

// ——— Les groupes ————————————————————————————————————————————————————————————

/** Liste fermée. `body`, un corps de plusieurs villes, est posé par V4-278 : aucune ville n'en rend encore. */
export const GENRES_DE_GROUPE = ["class", "institution", "trade", "faith", "people", "house", "age_set", "bonded", "band", "body"] as const;
export type GenreDeGroupe = (typeof GENRES_DE_GROUPE)[number];

/** Les classes d'âge des sociétés qui en ont : par le rite de majorité, on y entre ensemble. */
export const CLASSES_D_AGE = ["young", "elders"] as const;

export interface Groupe {
  genre: GenreDeGroupe;
  /** Unique dans son genre : une classe, une institution, un métier, une foi, un peuple… */
  cle: string;
  /** Sa part des gens de la ville. */
  part: number;
  /** Ce qu'il possède, l'honneur qu'on lui fait, sa capacité à agir ensemble : de 0 à 1. */
  bourse: number;
  rang: number;
  organisation: number;
  /** Il s'organise sans se montrer : une foi persécutée, une résistance, une compagnie sans enseigne. */
  secret: boolean;
}

/** Ce que possède chaque classe dans une ville ordinaire, et l'honneur qu'on lui fait là où le rang compte. */
const MESURES_DE_CLASSE: Record<Classe, { bourse: number; rang: number }> = {
  owners: { bourse: 0.8, rang: 0.85 },
  workers: { bourse: 0.3, rang: 0.35 },
  clergy: { bourse: 0.55, rang: 0.75 },
  arms: { bourse: 0.4, rang: 0.65 },
  outcasts: { bourse: 0.05, rang: 0.05 },
};

const PEU_ORGANISE = 0.1;
/** Par le sang ou par le rite, on répond des siens sans avoir à se réunir. */
const ORGANISE_PAR_LE_SANG = 0.7;
const ORGANISE_PAR_LES_ARMES = 0.9;
/** Ce qu'une institution donne à qui elle rassemble : à peine née, déjà quelque chose. */
const parLInstitution = (f: number) => (f > 0 ? 0.3 + 0.6 * f : PEU_ORGANISE);
/** Qui est d'une institution : jamais plus de la moitié de sa classe. */
const PART_DES_MEMBRES = 0.5;
/** Ce qui reste de son rang à qui vit sous une loi d'exception. */
const RANG_DU_MINORITAIRE = 0.4;

/** Le nombre de maisons d'une société de maisons qui n'en nomme aucune : une par cent cinquante âmes, de deux à six. */
const maisonsSansNom = (population: number) => {
  const n = borner(Math.round(population / 150), 2, 6);
  return Array.from({ length: n }, (_, k) => ({ cle: `${k + 1}`, part: 1 / n }));
};

/** V4-332 (§5.4) : la part des possédants d'une ville ordinaire, celle où la bourse des classes vaut celle de `MESURES_DE_CLASSE`. */
export const POSSEDANTS_ORDINAIRES = 0.2;

/**
 * La bourse d'une classe, d'après la part que « qui possède » retient du
 * travail (V4-332, §5.4) : ce que les possédants gagnent au-delà d'une ville
 * ordinaire, qui travaille en perd la moitié (choix maison). Sans cette part (un
 * monde où le travail est resté simple), la bourse de la table.
 */
function bourseDeClasse(c: Classe, possedants: number | undefined): number {
  const base = MESURES_DE_CLASSE[c].bourse;
  if (possedants === undefined) return base;
  const ecart = possedants - POSSEDANTS_ORDINAIRES;
  return c === "owners" ? borner(base + ecart) : c === "workers" ? borner(base - ecart / 2) : base;
}

/**
 * Les groupes d'une ville : dix genres, trois mesures chacun. Un ordre fixe
 * (celui de `GENRES_DE_GROUPE`, puis celui des données), aucun tirage.
 * `possedants` : la part des possédants du travail (V4-332), là où le monde lit le travail.
 */
export function groupesDe(v: VilleDesGroupes, forme: FormeDeSociete = formeDeSociete(v), possedants?: number): Groupe[] {
  const rank = v.valeurs[rangDeValeur("rank")] ?? 0;
  // L'égalité rapproche les rangs, la gloire les écarte.
  const rangDit = (base: number) => borner(0.5 + (base - 0.5) * (0.6 + 0.6 * rank));
  const boursier = (base: number) => borner(base * (1 + 0.4 * v.richesse));
  const out: Groupe[] = [];
  const ajouter = (genre: GenreDeGroupe, cle: string, part: number, bourse: number, rang: number, organisation: number, secret = false) =>
    out.push({ genre, cle, part: borner(part), bourse: boursier(bourse), rang: rangDit(rang), organisation: borner(organisation), secret });
  const parMaisons = PAR_MAISONS.has(forme);

  if (v.classes && !parMaisons && forme !== "castes")
    for (const [k, c] of CLASSES.entries()) {
      const portee = Math.max(0, ...v.institutions.filter((i) => INSTITUTIONS[i.cle].classe === c && INSTITUTIONS[i.cle].cachee !== true).map((i) => i.force));
      ajouter("class", c, v.classes[k]!, bourseDeClasse(c, possedants), MESURES_DE_CLASSE[c].rang, parLInstitution(portee));
    }

  for (const { cle, force: f } of v.institutions) {
    const d = INSTITUTIONS[cle];
    const m = MESURES_DE_CLASSE[d.classe];
    const part = (v.classes?.[CLASSES.indexOf(d.classe)] ?? 0.05) * f * PART_DES_MEMBRES;
    ajouter("institution", cle, part, borner(m.bourse + 0.2 * f), m.rang, parLInstitution(f), d.cachee === true);
  }

  const guilde = Math.max(force(v, "merchant_guild"), force(v, "craft_guilds"));
  // Là où l'on naît dans son métier, le métier tient ses gens sans guilde.
  const metier = Math.max(parLInstitution(guilde), forme === "castes" ? ORGANISE_PAR_LE_SANG : 0);
  for (const m of v.metiers) ajouter("trade", m.cle, m.part, 0.4, 0.4, metier);

  if (v.fois.length > 1)
    for (const f of v.fois) {
      const cachee = f.statut === "hidden";
      ajouter("faith", f.cle, f.part, 0.4, (f.statut === "first" ? 0.7 : 0.45) * (cachee ? RANG_DU_MINORITAIRE : 1), 0.5, cachee);
    }

  const minorite = v.traces.has("persecution") ? RANG_DU_MINORITAIRE : 1;
  for (const p of v.peuples) if (!p.regne) ajouter("people", p.cle, p.part, 0.35 * minorite, 0.4 * minorite, v.traces.has("diaspora") ? 0.5 : PEU_ORGANISE);

  const maisons = v.maisons.length === 0 && parMaisons ? maisonsSansNom(v.population) : v.maisons;
  for (const m of maisons) ajouter("house", m.cle, m.part, parMaisons ? 0.4 : 0.8, parMaisons ? 0.5 : 0.85, ORGANISE_PAR_LE_SANG);

  if (parMaisons) {
    ajouter("age_set", "young", 0.3, 0.15, 0.35, ORGANISE_PAR_LE_SANG);
    ajouter("age_set", "elders", 0.1, 0.4, 0.8, ORGANISE_PAR_LE_SANG);
  }

  if (v.asservis > 0) {
    const reseau = v.traces.has("hidden_resistance");
    ajouter("bonded", "bonded", v.asservis, 0, 0, reseau ? 0.5 : PEU_ORGANISE / 2, reseau);
  }

  for (const b of v.bandes) ajouter("band", b.cle, b.effectif / Math.max(1, v.population), 0.3, 0.15, ORGANISE_PAR_LES_ARMES);
  return out;
}
