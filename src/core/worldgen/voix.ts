import type { HistoryEvent } from "./history/simulate";
import { versionDeLaNouvelle, type VersionDeNouvelle } from "./nouvelles";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import type { RegimeValues } from "./regime";
import { AXES_DU_REGIME, CLES_D_AXES, empriseDe } from "./regimeAxes";
import type { Lettres } from "./savoirs";
import type { Voix } from "./voixListe";

/**
 * V4-346 (`specs/societes.md` §9.2 à §9.4, ADR 0207) — qui parle dans une
 * ville, ce que le pouvoir fait de la parole, et quelle version d'un fait rend
 * chaque voix. Le fait vrai reste seul au journal : une version est une vue
 * calculée, jamais gardée ni écrite. Rien ici ne touche à la stabilité. Module PUR.
 */

/** Le réglage de monde `parole` : `simple`, les nouvelles d'aujourd'hui ; `alive`, les voix et ce que le pouvoir en fait. */
export const CRANS_DE_PAROLE = ["simple", "alive"] as const;
export type CranDeParole = (typeof CRANS_DE_PAROLE)[number];

// ——— Sept voix (§9.2) ———————————————————————————————————————————————————————

export { VOIX, type Voix } from "./voixListe";

/** Qui tient une voix (un groupe du §2.2, en gros). */
export const TENEURS = ["power", "clergy", "nobody", "road_folk", "literate", "voiceless", "patron"] as const;
export type Teneur = (typeof TENEURS)[number];

/** Qui l'entend. */
export const PUBLICS = ["everyone", "faithful", "who_understands", "who_reads"] as const;
export type Public = (typeof PUBLICS)[number];

/** Ce qu'il faut savoir d'une ville pour dire quelles voix y parlent. */
export interface VilleQuiParle {
  /** La ville a un maître ; une bande n'en a pas. */
  maitre: boolean;
  /** La foi admise de son temple ; `null` : pas de temple, ou pas de foi admise. */
  foi: string | null;
  /** Au moins un lien de route ouvert. */
  routeOuverte: boolean;
  lettres: Lettres;
  population: number;
  /** Une fête au calendrier (§1.9). */
  fete: boolean;
  /** Les langues : du pouvoir, de la foi, du peuple d'ici, de commerce ; `null` quand on ne la connaît pas. */
  langues: { pouvoir: string | null; foi: string | null; peuple: string | null; commerce: string | null };
}

export interface VoixPresente {
  voix: Voix;
  tenue: Teneur;
  public: Public;
  langue: string | null;
}

/** Le théâtre demande une ville de tant d'âmes, ou une fête. */
export const AMES_DU_THEATRE = 3_000;
const LISENT_PEU: ReadonlySet<Lettres> = new Set<Lettres>(["few", "trades", "many"]);
const LISENT_UN_METIER: ReadonlySet<Lettres> = new Set<Lettres>(["trades", "many"]);

/** Les voix qui parlent dans cette ville, dans l'ordre de `VOIX`. */
export function voixDe(v: VilleQuiParle): VoixPresente[] {
  const l = v.langues;
  const out: VoixPresente[] = [];
  if (v.maitre) out.push({ voix: "crier", tenue: "power", public: "everyone", langue: l.pouvoir });
  if (v.foi !== null) out.push({ voix: "sermon", tenue: "clergy", public: "faithful", langue: l.foi });
  out.push({ voix: "market", tenue: "nobody", public: "everyone", langue: l.peuple });
  if (v.routeOuverte) out.push({ voix: "pedlars", tenue: "road_folk", public: "who_understands", langue: l.commerce });
  if (LISENT_PEU.has(v.lettres)) out.push({ voix: "letters", tenue: "literate", public: "who_reads", langue: l.pouvoir ?? l.peuple });
  if (LISENT_UN_METIER.has(v.lettres)) out.push({ voix: "placards", tenue: "voiceless", public: "who_reads", langue: l.peuple });
  if (v.population >= AMES_DU_THEATRE || v.fete) out.push({ voix: "stage", tenue: "patron", public: "everyone", langue: l.peuple });
  return out;
}

// ——— Ce que le pouvoir fait de la parole (§9.3) ———————————————————————————

export const CENSURES = ["none", "topics", "licensed"] as const;
export type Censure = (typeof CENSURES)[number];
export const PROCLAMATIONS = ["none", "announcements", "official_story"] as const;
export type Proclamation = (typeof PROCLAMATIONS)[number];
export const SURVEILLANCES = ["none", "informers", "opened_letters"] as const;
export type Surveillance = (typeof SURVEILLANCES)[number];

export interface RegimeDeLaParole {
  censorship: Censure;
  proclamation: Proclamation;
  watch: Surveillance;
}

export const SOURCES_DE_LEGITIMITE = ["tradition", "law", "person", "faith", "force", "people"] as const;
export type SourceDeLegitimite = (typeof SOURCES_DE_LEGITIMITE)[number];

/** Ce qu'il faut savoir d'un État pour dire son régime de la parole ; rien n'est gardé. */
export interface EtatQuiParle {
  /** L'emprise, de −100 à 100 (`grip`). */
  emprise: number;
  /** La légitimité, de −100 à 100. */
  legitimite: number;
  source: SourceDeLegitimite;
  /** Il a un crieur : un maître. */
  crieur: boolean;
  /** Une charte de franchises (trace `charter`). */
  charte: boolean;
  /** Les postes payés cette année (§7.3) ; absent : on ne le sait pas, rien n'est payé. */
  splendour: boolean;
  guard: boolean;
  /** Un tribunal de la foi (trace `inquisition`) ou un pouvoir sans partage (trace `strong_rule`). */
  tribunal: boolean;
  /** Il proscrit un peuple ou un culte (§6). */
  proscrit: boolean;
}

/** Une légitimité « basse » : en dessous de tant, sur −100 à 100 (choix maison). */
export const LEGITIMITE_BASSE = -20;
/** L'emprise sur −100 à 100, lue sur les crans d'`empriseDe` (0 à 1). */
const empriseLue = (e: number) => empriseDe((e + 100) / 200);
const VEUT_UN_RECIT: ReadonlySet<SourceDeLegitimite> = new Set<SourceDeLegitimite>(["person", "faith", "force"]);

/** Les trois axes, chacun par la première ligne vraie de sa table. */
export function regimeDeLaParole(e: EtatQuiParle): RegimeDeLaParole {
  const emprise = empriseLue(e.emprise);
  const brute: Censure = emprise === "mobilizes" ? "licensed" : emprise === "watches" || e.legitimite < LEGITIMITE_BASSE ? "topics" : "none";
  const censorship = e.charte ? CENSURES[Math.max(0, CENSURES.indexOf(brute) - 1)]! : brute;
  const proclamation: Proclamation = VEUT_UN_RECIT.has(e.source) && e.splendour ? "official_story" : e.crieur ? "announcements" : "none";
  const watch: Surveillance = emprise === "mobilizes" && e.guard ? "opened_letters" : e.tribunal ? "informers" : "none";
  return { censorship, proclamation, watch };
}

/** Six sujets, fermés. */
export const SUJETS_INTERDITS = ["ruler", "succession", "defeat", "famine", "faith", "proscribed"] as const;
export type SujetInterdit = (typeof SUJETS_INTERDITS)[number];

/**
 * Ce qui blesse chaque source de légitimité (§2.4), en sujets : la tradition
 * craint l'usurpation, une personne sa mort et qui lui succède, la foi le
 * schisme, la force la défaite, le peuple la famine ; la loi ne craint que la
 * charte violée, qui n'est pas un sujet de nouvelle (choix maison).
 */
const CE_QUI_BLESSE: Readonly<Record<SourceDeLegitimite, readonly SujetInterdit[]>> = {
  tradition: ["succession"],
  law: [],
  person: ["ruler", "succession"],
  faith: ["faith"],
  force: ["defeat"],
  people: ["famine"],
};

/** Ce que l'État tait : rien sans censure, tout sous permis, sinon ce qui le blesse, et le peuple ou le culte qu'il proscrit. */
export function sujetsInterdits(e: EtatQuiParle, regime: RegimeDeLaParole = regimeDeLaParole(e)): SujetInterdit[] {
  if (regime.censorship === "none") return [];
  if (regime.censorship === "licensed") return [...SUJETS_INTERDITS];
  const blesse = new Set<SujetInterdit>(CE_QUI_BLESSE[e.source]);
  if (e.proscrit) blesse.add("proscribed");
  return SUJETS_INTERDITS.filter((s) => blesse.has(s));
}

// ——— L'intérêt d'un fait (§9.4) ————————————————————————————————————————————

export type Effet = "serves" | "wounds" | "none";
export interface InteretDuFait {
  /** Ce que le fait fait au pouvoir de la ville qui l'entend. */
  pouvoir: Effet;
  /** Ce qu'il fait à sa foi. */
  foi: Effet;
  /** Le sujet qu'il touche ; `null` : aucun des six. */
  sujet: SujetInterdit | null;
}

/** D'où l'on regarde un fait : l'État de la ville et ses villes, sa foi. */
export interface Regard {
  stateId: string | null;
  villes: ReadonlySet<string>;
  religionId: string | null;
}

const RIEN: InteretDuFait = { pouvoir: "none", foi: "none", sujet: null };
const camp = (regard: Regard, gagne: string, perd: string, sujet: SujetInterdit | null): InteretDuFait =>
  regard.stateId === perd ? { pouvoir: "wounds", foi: "none", sujet } : regard.stateId === gagne ? { pouvoir: "serves", foi: "none", sujet: null } : RIEN;
const chezSoi = (regard: Regard, siteIds: readonly string[]) => siteIds.some((s) => regard.villes.has(s));

/** Qui le fait sert et qui il blesse, lu sur ses acteurs : une ligne par genre, sans tirage. */
export function interetDuFait(e: HistoryEvent, regard: Regard): InteretDuFait {
  switch (e.kind) {
    case "town_taken":
      return camp(regard, e.toStateId, e.fromStateId, "defeat");
    case "treaty":
    case "uprising":
      return camp(regard, e.toStateId, e.fromStateId, "defeat");
    case "independence":
      return regard.stateId === e.fromStateId ? { pouvoir: "wounds", foi: "none", sujet: "defeat" } : RIEN;
    case "state_fall":
      return regard.stateId === e.stateId ? { pouvoir: "wounds", foi: "none", sujet: "defeat" } : RIEN;
    case "famine":
      return chezSoi(regard, e.siteIds) ? { pouvoir: "wounds", foi: "none", sujet: "famine" } : RIEN;
    case "epidemic":
      return chezSoi(regard, e.siteIds) ? { pouvoir: "wounds", foi: "none", sujet: null } : RIEN;
    case "ruler_death":
      return regard.stateId === e.stateId ? { pouvoir: "none", foi: "none", sujet: "ruler" } : RIEN;
    case "ruler_raised":
      return regard.stateId === e.stateId ? { pouvoir: "serves", foi: "none", sujet: "ruler" } : RIEN;
    case "succession":
      if (regard.stateId !== e.stateId && regard.stateId !== e.otherStateId) return RIEN;
      return { pouvoir: e.outcome === "crisis" || e.outcome === "partition" ? "wounds" : "none", foi: "none", sujet: "succession" };
    case "schism":
      return regard.religionId === e.parentId ? { pouvoir: "none", foi: "wounds", sujet: "faith" } : RIEN;
    case "faith":
      return e.form === "outlawed" && regard.stateId === e.stateId ? { pouvoir: "serves", foi: regard.religionId === e.religionId ? "wounds" : "none", sujet: "faith" } : RIEN;
    case "state_religion":
      return regard.stateId === e.stateId ? { pouvoir: "none", foi: regard.religionId === e.religionId ? "serves" : "wounds", sujet: "faith" } : RIEN;
    case "tax_revolt":
    case "mutiny":
    case "bankruptcy":
    case "debasement":
      return regard.stateId === e.stateId ? { pouvoir: "wounds", foi: "none", sujet: null } : RIEN;
    case "crackdown":
      return chezSoi(regard, [e.siteId]) ? { pouvoir: "none", foi: "none", sujet: "proscribed" } : RIEN;
    default:
      return RIEN;
  }
}

// ——— Le biais de chaque voix, et la version qui arrive (§9.4) —————————————

export const BIAIS = ["plain", "official", "pious", "hostile", "silent"] as const;
export type Biais = (typeof BIAIS)[number];

/** Ce qui, dans la ville qui entend, fait le biais d'une voix. */
export interface ContexteDeLaVoix {
  regime: RegimeDeLaParole;
  interdits: readonly SujetInterdit[];
  /** La foi de cette ville a un grief contre le pouvoir (§2.9). */
  foiLesee: boolean;
  /** Qui écoute a la confiance de qui parle (§6.7) : sous `watch`, le marché ne dit vrai qu'à lui. */
  confiance: boolean;
  /** Le biais de qui paie : un barde payé, la troupe ; absent : personne ne paie (le colporteur) ou le pouvoir (la troupe). */
  payeur?: Biais;
}

/** Le biais d'une voix sur un fait, d'après la table du §9.4. */
export function biaisDeLaVoix(voix: Voix, interet: InteretDuFait, c: ContexteDeLaVoix): Biais {
  const interdit = interet.sujet !== null && c.interdits.includes(interet.sujet);
  switch (voix) {
    case "crier":
      return interdit ? "silent" : "official";
    case "sermon":
      return c.foiLesee ? "hostile" : "pious";
    case "market":
      return c.regime.watch !== "none" && !c.confiance ? "official" : "plain";
    case "pedlars":
      return c.payeur ?? "plain";
    case "letters":
      return c.regime.watch === "opened_letters" && interdit ? "silent" : "plain";
    case "placards":
      return "hostile";
    case "stage":
      return c.payeur ?? "official";
  }
}

export interface FaitDit {
  /** L'identifiant du fait au journal. */
  id: string;
  event: HistoryEvent;
  /** Combien d'étapes de route il a fait jusqu'ici ; `null` : on ne le sait pas. */
  etapes: number | null;
}

export interface VersionParLaVoix {
  voix: Voix;
  biais: Biais;
  /** La déformation de la distance ; les lettres n'en ont pas. */
  version: VersionDeNouvelle;
  corrigeeApres: number;
  interet: InteretDuFait;
}

/**
 * La version que rend une voix : la déformation de la distance
 * (`versionDeLaNouvelle`, inchangée) composée avec le biais de la voix. Une
 * fonction pure : rien n'est gardé ni écrit, le fait reste tel quel.
 */
export function versionPar(fait: FaitDit, ici: { siteId: string; regard: Regard }, voix: Voix, c: ContexteDeLaVoix): VersionParLaVoix {
  const interet = interetDuFait(fait.event, ici.regard);
  const biais = biaisDeLaVoix(voix, interet, c);
  const loin = voix === "letters" ? { version: "fidele" as const, corrigeeApres: 0 } : versionDeLaNouvelle(fait.id, ici.siteId, fait.etapes);
  return { voix, biais, version: loin.version, corrigeeApres: loin.corrigeeApres, interet };
}

/** Le délai d'un sujet interdit : il passe par le marché et les colporteurs, au double du délai des routes (choix maison). */
export const FACTEUR_DU_TU = 2;

// ——— Sur la page d'une ville ——————————————————————————————————————————————

/** L'État d'une ville, lu sur sa page et son régime du jour ; `null` hors du réglage `parole` vivant. */
export function etatQuiParleDeLaVille(ville: Pick<SettlementBlockData, "history_present">, jour: Pick<RegimeValues, "grip" | "legitimacy">): EtatQuiParle | null {
  const h = ville.history_present;
  if (h?.speech !== 1) return null;
  const traces = new Set((h.traces ?? []).map((t) => t.key));
  const rang = h.politics?.axes[CLES_D_AXES.indexOf("legitimacy_source")];
  const source = (rang === undefined ? undefined : AXES_DU_REGIME.legitimacy_source[rang]) ?? "tradition";
  const payes = new Set(h.finances?.funded ?? []);
  return { emprise: jour.grip, legitimite: jour.legitimacy, source, crieur: true, charte: traces.has("charter"), splendour: payes.has("splendour"), guard: payes.has("guard"), tribunal: traces.has("inquisition") || traces.has("strong_rule"), proscrit: traces.has("persecution") };
}
