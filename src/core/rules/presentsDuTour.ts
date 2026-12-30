import { SeededRng } from "../dice/rng";
import { fait, ref, type FaitNarrable } from "../plume/fait";
import { tirerLaVoix } from "../plume/voix";
import { bandTierFor } from "../psyche/bands";
import { PERSONALITY_POLE_KEYS, RELATIONSHIP_AXIS_KEYS, type PersonalityPoleKey } from "../psyche/keys";
import type { Motive } from "../psyche/motives";
import type { Axes } from "../psyche/perception";
import { archetypeParCle } from "../worldgen/archetypes";
import { deriveSeed } from "../worldgen/seed";
import { npcAddressedBy } from "../ai/npcAddressed";
import { texteDeParole } from "./observations";
import {
  AIRS_DE_LA_NUIT,
  AIRS_DU_JOUR,
  AIRS_PAR_AXE,
  AIRS_PAR_POLE,
  AIR_NEUTRE,
  APPEL_FR,
  GESTES_ATTABLES,
  GESTES_A_L_OUVRAGE,
  GESTES_COMMUNS,
  GESTES_PROPRES,
  PARLERS_COMMUNS,
  PARLERS_PAR_ARCHETYPE,
  TENTATIVES_PAR_ARCHETYPE,
  TENTATIVES_PAR_MOTIF,
  TENTATIVE_MEFIANTE,
  type FaconDeParler,
  type Geste,
  type Tentative,
} from "../../i18n/presentsFr";

/**
 * V4-21 (ADR 0148) — Ce que les présents font et montrent, tiré par le moteur
 * AVANT le récit. L'ancienne IA le proposait ; la conteuse le reçoit en faits.
 *
 * Tout se tire à graine fixe (la partie, le tour, la personne) : la même scène
 * au même tour donne la même chose. Trois rythmes différents :
 * - le geste et la tentative changent à chaque tour ;
 * - l'air tient trois heures de jeu, sinon il clignoterait d'un tour à l'autre ;
 * - la façon de parler ne se tire qu'une fois.
 *
 * Peu de chose par tour (`FAITS_MAX`) et un fait par personne au plus : le
 * budget du récit est court (V4-19). Module PUR.
 */

export interface ObjetVisible {
  /** Le libellé d'un objet sans règle (« Torchon »), ou la clé de règle (« spear »). */
  nom: string;
}

export interface PresentATirer {
  id: string;
  name: string;
  archetype: string | null;
  poles: readonly { key: PersonalityPoleKey; value: number }[];
  motive: Motive | null;
  /** Ce qu'il ressent envers le personnage. */
  ressenti: Axes;
  /** Ce qu'il laisse voir ; `null` : ce qu'il ressent. */
  facade: Axes | null;
  /** Les objets de sa fiche portés à découvert : jamais un objet caché. */
  objets: readonly ObjetVisible[];
  /** Un objet ordinaire du métier peut entrer dans son inventaire (il en a un, et n'en a pas encore reçu). */
  peutRecevoir: boolean;
  /** Sa façon de parler, si sa fiche la dit. */
  parle: FaconDeParler | null;
  /** Le personnage l'a déjà entendu parler : inutile de le redire. */
  parlerDejaEntendu: boolean;
  /** L'air que le personnage lui a déjà vu : inchangé, il ne se redit pas. */
  humeur?: string;
  /** Il a une fiche : il peut tenter quelque chose, et une façon de parler s'y garde. */
  aUneFiche: boolean;
}

export interface TirageDesPresents {
  graine: number;
  /** L'identifiant du tour. */
  tour: string;
  day: number;
  hour: number;
  /** Une taverne ou une auberge : qui n'y travaille pas s'attable. */
  aTable: boolean;
  /** À qui le personnage parle ce tour. */
  adresseId: string | null;
  presents: readonly PresentATirer[];
  /** Les derniers gestes vus, pour ne pas les refaire : l'identifiant de la personne, puis le geste. */
  dejaVus?: Readonly<Record<string, readonly string[]>>;
}

export interface FaitDePresent {
  id: string;
  texte: string;
  geste: string;
  /** V4-226 — les mêmes choses en morceaux, pour la scène que le moteur dit lui-même. */
  nom: string;
  /** L'air qu'on lui voit, quand il vaut d'être dit. */
  air: string | null;
  /** Sa façon de parler, la première fois qu'on l'entend. */
  voix: string | null;
}

export interface PresentsTires {
  faits: FaitDePresent[];
  /** V4-303 : les mêmes faits, en données. */
  types: FaitNarrable[];
  /** L'air de chaque présent, à garder dans la scène. */
  humeurs: { id: string; humeur: string }[];
  /** Une façon de parler tirée pour la première fois (`nouvelle`, à écrire sur la fiche) ou simplement entendue. */
  parole: { id: string; parle: FaconDeParler; nouvelle: boolean } | null;
  /** L'objet ordinaire qu'un geste montre et que la fiche n'a pas encore. */
  objetsAAjouter: { id: string; nom: string }[];
  /** Les présents qui ont une fiche : ce qu'on y apprend s'y garde. */
  fiches: string[];
  tentative: { id: string; tentative: Tentative } | null;
}

/** Au plus tant de faits par tour, tentative comprise. */
export const FAITS_MAX = 3;
/** Un présent à qui l'on ne parle pas fait quelque chose une fois sur deux. */
const CHANCE_DE_FAIRE = 50;
/** Une tentative environ tous les six tours. */
const CHANCE_DE_TENTER = 16;
/** L'air tient tant d'heures de jeu. */
const HEURES_D_UN_AIR = 3;
/** Un sentiment ou un trait compte à partir de là (bandes « fort » de la psyché). */
const FORT = 34;

const tirer = <T>(rng: SeededRng, liste: readonly T[]): T => liste[rng.nextInt(liste.length)]!;

/** Les archétypes qui ont un ouvrage, et le lieu où il se fait. */
function aLOuvrage(archetype: string, hour: number, aTable: boolean): boolean {
  if (!GESTES_A_L_OUVRAGE[archetype]) return false;
  if (aTable && archetype !== "personnel_de_lieu") return false;
  const creneaux = archetypeParCle(archetype)?.routine.filter((s) => s.where !== "home" && s.where !== "tavern") ?? [];
  return creneaux.some((s) => dansLesHeures([s.from, s.to], hour));
}

function dansLesHeures([de, a]: readonly [number, number], hour: number): boolean {
  return de < a ? hour >= de && hour < a : hour >= de || hour < a;
}

const memeObjet = (a: string, b: string) => a.localeCompare(b, "fr", { sensitivity: "base" }) === 0;

/** Les gestes que cette personne peut faire ici, à cette heure, avec ce qu'elle a. */
export function gestesPossibles(p: Pick<PresentATirer, "archetype" | "objets" | "peutRecevoir">, moment: { hour: number; aTable: boolean }): Geste[] {
  const cle = p.archetype;
  const propres = cle === null ? [] : aLOuvrage(cle, moment.hour, moment.aTable) ? GESTES_A_L_OUVRAGE[cle]! : (GESTES_PROPRES[cle] ?? []);
  const attable = moment.aTable && cle !== "personnel_de_lieu" ? GESTES_ATTABLES : [];
  const a = (nom: string) => p.objets.some((o) => memeObjet(o.nom, nom));
  const permis = (g: Geste) =>
    (!g.heures || dansLesHeures(g.heures, moment.hour)) && (g.porte === undefined || a(g.porte)) && (g.tient === undefined || a(g.tient) || p.peutRecevoir);
  const choisis = [...propres, ...attable].filter(permis);
  // Sans métier ni table, il reste les gestes de tout le monde.
  return choisis.length > 0 ? choisis : [...GESTES_COMMUNS];
}

/** Le mot de l'axe le plus marqué ; `null` si rien n'est marqué. */
function airDesAxes(axes: Axes, seuil: number, rng: SeededRng): string | null {
  let fort: { axe: (typeof RELATIONSHIP_AXIS_KEYS)[number]; v: number } | null = null;
  for (const axe of RELATIONSHIP_AXIS_KEYS) {
    const v = axes[axe] ?? 0;
    if (Math.abs(v) >= seuil && (fort === null || Math.abs(v) > Math.abs(fort.v))) fort = { axe, v };
  }
  return fort ? tirer(rng, fort.v > 0 ? AIRS_PAR_AXE[fort.axe].plus : AIRS_PAR_AXE[fort.axe].moins) : null;
}

/**
 * L'air qu'a cette personne. Une façade l'emporte entièrement : on montre ce
 * qu'elle montre, et une façade sans relief donne un air calme, jamais le
 * ressenti. Sinon un sentiment fort, sinon le tempérament ou l'air du moment.
 */
export function airDuPresent(p: Pick<PresentATirer, "id" | "poles" | "ressenti" | "facade">, moment: { graine: number; day: number; hour: number }): string {
  const rng = new SeededRng(deriveSeed(moment.graine, "air", p.id, moment.day, Math.floor(moment.hour / HEURES_D_UN_AIR)));
  if (p.facade !== null) return airDesAxes(p.facade, 12, rng) ?? AIR_NEUTRE;
  const cache = p.poles.some((x) => x.key === "frankness_concealment" && x.value <= -FORT);
  if (!cache) {
    const senti = airDesAxes(p.ressenti, FORT, rng);
    if (senti) return senti;
  }
  const duCaractere = PERSONALITY_POLE_KEYS.flatMap((key) => {
    const v = p.poles.find((x) => x.key === key)?.value ?? 0;
    return Math.abs(v) < FORT ? [] : v > 0 ? AIRS_PAR_POLE[key].plus : AIRS_PAR_POLE[key].moins;
  });
  const duMoment = moment.hour >= 22 || moment.hour < 6 ? AIRS_DE_LA_NUIT : AIRS_DU_JOUR;
  return tirer(rng, duCaractere.length > 0 && rng.nextInt(2) === 0 ? duCaractere : duMoment);
}

/** Tous les airs que le moteur sait poser : il ne remplace que les siens. */
const AIRS: ReadonlySet<string> = new Set([
  AIR_NEUTRE,
  ...AIRS_DU_JOUR,
  ...AIRS_DE_LA_NUIT,
  ...Object.values(AIRS_PAR_AXE).flatMap((a) => [...a.plus, ...a.moins]),
  ...Object.values(AIRS_PAR_POLE).flatMap((a) => [...a.plus, ...a.moins]),
]);

/**
 * Cette humeur peut être remplacée : il n'y en a pas, ou c'est le moteur qui
 * l'avait tirée. « familier », « compagnon » ou « mort-anime » disent un lien,
 * pas une humeur ; « hostile » posé par une embuscade reste ce qu'il est.
 */
export function humeurDuMoteur(disposition: string | undefined): boolean {
  return disposition === undefined || (disposition !== "hostile" && AIRS.has(disposition));
}

/** Sa façon de parler et sa voix : toujours les mêmes pour une même partie et une même personne. */
export function faconDeParler(graine: number, id: string, archetype: string | null): FaconDeParler {
  const rng = new SeededRng(deriveSeed(graine, "parler", id));
  const parle = tirer(rng, [...((archetype && PARLERS_PAR_ARCHETYPE[archetype]) || []), ...(archetype && PARLERS_PAR_ARCHETYPE[archetype] ? [] : PARLERS_COMMUNS)]);
  return { ...parle, voice: tirerLaVoix(new SeededRng(deriveSeed(graine, "voix", id)), parle.register) };
}

/** Ce que cette personne pourrait tenter : la défiance d'abord, puis son but, puis son métier. */
function tentativesPossibles(p: PresentATirer): readonly Tentative[] {
  const defie = ["slight_neg", "strong_neg", "extreme_neg"];
  if (defie.includes(bandTierFor(p.ressenti.trust_distrust ?? 0)) || defie.includes(bandTierFor(p.ressenti.friendship_hostility ?? 0))) return [TENTATIVE_MEFIANTE];
  const duBut = p.motive ? TENTATIVES_PAR_MOTIF[p.motive] : undefined;
  return [...(duBut ? [duBut] : []), ...((p.archetype && TENTATIVES_PAR_ARCHETYPE[p.archetype]) || [])];
}

export function tirerLesPresents(t: TirageDesPresents): PresentsTires {
  const humeurs = t.presents.map((p) => ({ id: p.id, humeur: airDuPresent(p, t) }));
  const airDe = new Map(humeurs.map((h) => [h.id, h.humeur]));
  const duTour = new SeededRng(deriveSeed(t.graine, "presents", t.tour));

  // Au plus une tentative, et jamais de qui l'on interpelle : il répond.
  let tentative: PresentsTires["tentative"] = null;
  const capables = t.presents.filter((p) => p.aUneFiche && p.id !== t.adresseId && tentativesPossibles(p).length > 0);
  if (duTour.nextInt(100) < CHANCE_DE_TENTER && capables.length > 0) {
    const qui = tirer(duTour, capables);
    tentative = { id: qui.id, tentative: tirer(duTour, tentativesPossibles(qui)) };
  }

  const faits: FaitDePresent[] = [];
  const types: FaitNarrable[] = [];
  const objetsAAjouter: PresentsTires["objetsAAjouter"] = [];
  let parole: PresentsTires["parole"] = null;
  const pris = new Set<string>();
  const place = FAITS_MAX - (tentative ? 1 : 0);
  // La personne à qui l'on parle d'abord, puis les autres dans un ordre tiré : à dix dans la salle, ce ne sont pas toujours les mêmes.
  const ordre = t.presents
    .filter((p) => p.id !== tentative?.id)
    .map((p) => ({ p, rang: p.id === t.adresseId ? -1 : deriveSeed(t.graine, "ordre", t.tour, p.id) }))
    .sort((a, b) => a.rang - b.rang);
  for (const { p } of ordre) {
    if (faits.length >= place) break;
    const rng = new SeededRng(deriveSeed(t.graine, "geste", t.tour, p.id));
    const interpelle = p.id === t.adresseId;
    if (!interpelle && rng.nextInt(100) >= CHANCE_DE_FAIRE) continue;
    const possibles = gestesPossibles(p, t).filter((g) => !pris.has(g.texte));
    const neufs = possibles.filter((g) => !(t.dejaVus?.[p.id] ?? []).includes(g.texte));
    const choix = neufs.length > 0 ? neufs : possibles;
    if (choix.length === 0) continue;
    const geste = tirer(rng, choix);
    pris.add(geste.texte);
    const { tient } = geste;
    if (tient !== undefined && p.aUneFiche && !p.objets.some((o) => memeObjet(o.nom, tient))) objetsAAjouter.push({ id: p.id, nom: tient });
    let voix: string | null = null;
    if (interpelle && !p.parlerDejaEntendu) {
      const parle = p.parle ?? faconDeParler(t.graine, p.id, p.archetype);
      parole = { id: p.id, parle, nouvelle: p.parle === null };
      voix = texteDeParole(parle);
    }
    const montre = airDe.get(p.id)!;
    const air = interpelle || montre !== p.humeur ? montre : null;
    const acteur = ref(p.id, p.name);
    const texte = [
      fait(types, { sorte: "geste_d_un_present", acteur, texte: geste.texte, ...(air ? { moyen: { cle: "air", nom: air } } : {}) }),
      ...(voix ? [fait(types, { sorte: "facon_de_parler", acteur, texte: voix })] : []),
    ].join(" ");
    faits.push({ id: p.id, nom: p.name, air, voix, texte, geste: geste.texte });
  }
  return { faits, types, humeurs, parole, objetsAAjouter, fiches: t.presents.filter((p) => p.aUneFiche).map((p) => p.id), tentative };
}

/** Le décor en entrant : deux repères du plan au plus, et une sortie. Rien qui n'y soit. */
export function reperesEnEntrant(plan: { reperes: readonly string[]; sorties: readonly string[] }, graine: number): string[] {
  const rng = new SeededRng(graine);
  const reste = [...plan.reperes];
  const vus: string[] = [];
  while (vus.length < 2 && reste.length > 0) vus.push(...reste.splice(rng.nextInt(reste.length), 1));
  if (plan.sorties.length > 0) vus.push(`une sortie, ${tirer(rng, plan.sorties)}`);
  return vus;
}

/** Le même décor, en un fait à raconter. */
export function decorEnEntrant(vus: readonly string[]): string | null {
  return vus.length > 0 ? `Ce qui se remarque en entrant : ${vus.join(" ; ")}.` : null;
}

const net = (s: string) => s.toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, " ").trim();
const enMotif = (liste: readonly string[]) => [...liste].sort((a, b) => b.length - a.length).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
const APPEL = new RegExp(
  `(?<![\\p{L}])(?:${enMotif(APPEL_FR.verbes)})(?![\\p{L}])(?!\\s+(?:pas|plus|jamais)(?![\\p{L}]))\\s+(?:vite\\s+|encore\\s+)?(?:(?:un|une|le|la|les|des)\\s+(?:autre\\s+)?)?(${enMotif(APPEL_FR.personnes)})(?![\\p{L}-])`,
  "u"
);
const CRI = new RegExp(`(?<![\\p{L}])(?:${enMotif(APPEL_FR.cris)})(?![\\p{L}])`, "u");

/**
 * La phrase appelle-t-elle quelqu'un qui n'est pas là ? Rend qui (« garde »),
 * `quelqu'un` si peu importe, `null` sinon. Une personne présente que la phrase
 * désigne répond elle-même : personne ne vient.
 */
export function quiEstAppele(phrase: string, presents: readonly { id: string; name: string }[]): string | null {
  const texte = net(phrase);
  const appel = APPEL.exec(texte);
  const qui = appel ? appel[1]! : CRI.test(texte) ? "quelqu'un" : null;
  if (qui === null) return null;
  return npcAddressedBy(phrase, [...presents]) === null ? qui : null;
}
