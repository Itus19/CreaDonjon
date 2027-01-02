import { aNom, deNom } from "./accord";
import type { RecitPersonne, RegistreDuRecit, RichesseDeLaPlume } from "../campaigns/recit";
import { SeededRng } from "../dice/rng";
import { npcNomme } from "../ai/npcAddressed";
import { alternative, aPlat, AUTRE_SUJET, CLITIQUES, ENTREPRENDRE, JE, PAS_ENCORE, sansParoles, vide } from "../psyche/gestesDuTour";
import type { Skill } from "../rules/abilities";
import { deriveSeed } from "../worldgen/seed";
import { TOURNURES_DU_PERSONNAGE } from "@/src/i18n/plume";
import { CHOSES_DU_GESTE, GESTE_D_UNE_COMPETENCE, LEXIQUE_DES_GESTES, type EntreeDeGeste, type VerbeDeGeste } from "@/src/i18n/plume/lexiqueDesGestesFr";
import { conditionsVraies, type Axes } from "./conditions";
import { situationDuFait } from "./fait";
import { developper, enMemoire, grammaireDe, retenir, type Grammaire, type Lot } from "./grammaire";
import { longueurVisee } from "./plan";
import type { SymboleDuPersonnage } from "./symboles";

/**
 * V4-319 (`specs/plume-du-moteur.md` §13 bis) — Le geste du personnage, redit
 * par le moteur d'après ce qu'il a LU de la phrase : un verbe du lexique, une
 * personne présente ou une chose ordinaire, l'issue du jet. Aucun mot tapé
 * n'entre dans le récit, sauf une parole entre guillemets. Ce qui n'a pas été
 * lu n'est pas raconté : un geste tu vaut mieux qu'un geste inventé.
 *
 * Module PUR.
 */
type Vise = Axes["vise"];
type Epreuve = Axes["epreuve"];

export interface GesteARaconter {
  verbe: VerbeDeGeste;
  /** Sous NOTRE nom : celui que le personnage connaît, ou celui de la table des choses. */
  cible: { sorte: Exclude<Vise, "aucune">; nom: string } | null;
  /** Ce qui a été dit entre guillemets. */
  paroles: string | null;
  issue: { epreuve: Epreuve; reussie: boolean; marge: number | null } | null;
}

export interface TourALire {
  phrase: string;
  /** Les gens de la pièce, sous le nom que le personnage leur connaît. */
  presents: readonly { id: string; name: string }[];
  /** À qui ce tour parle, quand le moteur le sait. */
  adresseId: string | null;
  /** Le personnage a bien changé de lieu ou de pièce, et où il est. */
  bouge: { ou: string } | null;
  /** Le détail du tour (`record.detail`) : le jet, l'échange, le sort. */
  detail: Readonly<Record<string, unknown>>;
}

/** Deux gestes au plus : au-delà, la phrase se relit dans sa bulle. */
const GESTES_MAX = 2;
/** Une longue tirade est déjà sous les yeux : le récit ne la recopie pas. */
const PAROLES_MAX = 200;

const LEXIQUE: Readonly<Record<VerbeDeGeste, EntreeDeGeste>> = LEXIQUE_DES_GESTES;
const VERBES = Object.keys(LEXIQUE) as VerbeDeGeste[];

// --- la lecture -----------------------------------------------------------------

const formes = (rang: 0 | 1) => new Map(VERBES.flatMap((v) => LEXIQUE[v].termes.map((t) => [t.split("/")[rang]!, v] as const)));
const PRESENT = formes(0);
const INFINITIF = formes(1);
const INFINITIFS = `(?<c2>${CLITIQUES})(?<infinitif>${alternative([...INFINITIF.keys()])})`;
const PRESENTS = `(?<c1>${CLITIQUES})(?<present>${alternative([...PRESENT.keys()])})`;
/** « (je) vais lui rendre » passe avant « (je) vais ». */
const VERBE = [new RegExp(`^${ENTREPRENDRE}(?:(?:essayer|tenter) d(?:e\\s+|'\\s*))?${INFINITIFS}`, "u"), new RegExp(`^${PRESENTS}`, "u")];
/** « Fouiller la chambre », « fouille la chambre », en tête de phrase. */
const VERBE_NU = [new RegExp(`^${INFINITIFS}`, "u"), new RegExp(`^${PRESENTS}`, "u")];
const CHOSE = new RegExp(`(?<![\\p{L}-])(?:${alternative(Object.keys(CHOSES_DU_GESTE))})`, "u");
const CITATION = /«([^»]+)»|“([^”]+)”|"([^"]+)"/u;

/** Ce qu'un verbe sait viser : ses tournures le disent. */
const VISES = new Map(VERBES.map((v) => [v, new Set(TOURNURES_DU_PERSONNAGE.filter((l) => l.symbole === `pc.${v}`).flatMap((l) => l.si ?? []))]));
const saitViser = (verbe: VerbeDeGeste, vise: Vise) => VISES.get(verbe)!.has(`vise:${vise}`);

/** La personne ou la chose nommée la première dans la suite du verbe, si ce verbe sait la viser. */
function cibleLue(verbe: VerbeDeGeste, suite: string, clitiques: string, t: TourALire): GesteARaconter["cible"] {
  const chose = CHOSE.exec(suite);
  const avantLaChose = chose ? suite.slice(0, chose.index) : suite;
  const personne = (texte: string) => (saitViser(verbe, "personne") ? t.presents.find((p) => p.id === npcNomme(texte, [...t.presents])) : undefined);
  const nommee = personne(avantLaChose);
  if (nommee) return { sorte: "personne", nom: nommee.name };
  if (chose && saitViser(verbe, "chose")) return { sorte: "chose", nom: CHOSES_DU_GESTE[chose[0]]! };
  const apres = personne(suite);
  if (apres) return { sorte: "personne", nom: apres.name };
  // « Je lui parle » : à qui ce tour s'adresse, ou la seule personne présente.
  const aQui = t.presents.find((p) => p.id === t.adresseId) ?? (t.presents.length === 1 ? t.presents[0] : undefined);
  const designe = /(?<!\p{L})lui(?!\p{L})/u.test(`${clitiques} ${suite}`) || (LEXIQUE[verbe].sorte === "parole" && t.adresseId !== null);
  return designe && aQui && saitViser(verbe, "personne") ? { sorte: "personne", nom: aQui.name } : null;
}

/** Les verbes que la phrase attribue au personnage, dans l'ordre. Même prudence que `lireLesGestes` (V4-23). */
function lireLaPhrase(t: TourALire): GesteARaconter[] {
  const plate = sansParoles(aPlat(t.phrase.normalize("NFC")));
  const lus: GesteARaconter[] = [];
  for (const p of plate.matchAll(/[^.!?;…\n]+[.!?;…\n]*/gu)) {
    const question = p[0].includes("?");
    let je = false;
    let premiere = true;
    for (const m of p[0].matchAll(/(?:(?!,|\s(?:et|puis|mais|ou)\s)[^])+/gu)) {
      const segment = m[0].replace(/^\s+(?:et|puis|mais|ou)\s+/u, vide).replace(/^\s*(?:(?:alors|ensuite|puis|enfin|et)\s+)+/u, vide);
      const sujet = JE.exec(segment);
      let corps = segment.trimStart();
      if (sujet) {
        je = !PAS_ENCORE.test(segment.slice(0, sujet.index + (/^[^\p{L}]/u.test(sujet[0]) ? 1 : 0)));
        corps = segment.slice(sujet.index + sujet[0].length);
      } else if (AUTRE_SUJET.test(corps)) je = false;
      const regles = je ? VERBE : premiere && !sujet ? VERBE_NU : [];
      const v = regles.map((r) => r.exec(corps)).find((x) => x !== null);
      premiere = false;
      if (!v) continue;
      je = true;
      const { c1, present, c2, infinitif } = v.groups!;
      const terme = present ?? infinitif!;
      const verbe = (present === undefined ? INFINITIF : PRESENT).get(terme)!;
      const { sauf, exigent, sorte } = LEXIQUE[verbe];
      const suite = corps.slice(v[0].length);
      if (question && sorte !== "parole") continue;
      if (sauf?.some((x) => new RegExp(`^\\s*${alternative([x])}`, "u").test(suite))) continue;
      if (/^\s*(?:pas|plus|jamais|point)(?!\p{L})/u.test(suite)) continue;
      if (sorte === "deplacement") {
        if (!t.bouge || lus.some((l) => LEXIQUE[l.verbe].sorte === "deplacement")) continue;
        // Un lieu sans article (« Auberge du Fanal ») se dit mal après « à » ; la phrase d'arrivée le nomme de toute façon.
        const ou = /^(?:l[ea]s? |l['’])/iu.test(t.bouge.ou) && saitViser(verbe, "lieu") ? ({ sorte: "lieu", nom: t.bouge.ou } as const) : null;
        lus.push({ verbe, cible: ou, paroles: null, issue: null });
        continue;
      }
      const cible = cibleLue(verbe, suite, c1 ?? c2 ?? "", t);
      if (!cible && exigent && (exigent === true || exigent.includes(terme))) continue;
      if (!lus.some((l) => l.verbe === verbe)) lus.push({ verbe, cible, paroles: null, issue: null });
    }
  }
  return lus;
}

const REGARDS: ReadonlySet<VerbeDeGeste> = new Set(["observer", "examiner"]);
/** Qui la phrase regarde exprès (« je regarde Mira », « j'observe le garde ») ; `null` : personne, ou quelque chose. */
export function quiEstRegarde(phrase: string, presents: TourALire["presents"]): string | null {
  const regard = lireLaPhrase({ phrase, presents, adresseId: null, bouge: null, detail: {} }).find((g) => REGARDS.has(g.verbe) && g.cible?.sorte === "personne");
  return regard ? (presents.find((p) => p.name === regard.cible!.nom)?.id ?? null) : null;
}

/** « Je dis « Bonsoir » à Mabelle » : la parole va au verbe qui la porte, sinon elle fait un geste à elle seule. */
function avecParoles(lus: GesteARaconter[], t: TourALire): GesteARaconter[] {
  const c = CITATION.exec(t.phrase);
  const paroles = (c?.[1] ?? c?.[2] ?? c?.[3] ?? "").trim();
  if (paroles === "") return lus;
  const dites = paroles.length <= PAROLES_MAX ? paroles : null;
  const i = lus.findIndex((g) => g.verbe === "parler" || g.verbe === "demander");
  if (i >= 0) return lus.map((g, j) => (j === i ? { ...g, paroles: dites } : g));
  if (lus.some((g) => LEXIQUE[g.verbe].sorte === "parole")) return lus;
  const aQui = t.presents.find((p) => p.id === t.adresseId);
  return [...lus, { verbe: "parler", cible: aQui ? { sorte: "personne", nom: aQui.name } : null, paroles: dites, issue: null }];
}

// --- ce que le moteur a décidé ----------------------------------------------------

const objet = (x: unknown): Record<string, unknown> => (typeof x === "object" && x !== null ? (x as Record<string, unknown>) : {});
const texte = (x: unknown): string | null => (typeof x === "string" && x !== "" ? x : null);

/** Une compétence absente d'ici est une recherche ou une discrétion : son issue ne se raconte pas, le personnage ne sait pas ce qu'il a manqué. */
const EPREUVES: Readonly<Record<string, Epreuve>> = {
  athletics: "corps", acrobatics: "corps", str: "corps", dex: "corps", con: "corps", sleight_of_hand: "mains",
  persuasion: "parole", deception: "parole", intimidation: "parole", animal_handling: "bete", performance: "spectacle", medicine: "soin",
  arcana: "savoir", history: "savoir", nature: "savoir", religion: "savoir",
};

function avecLeJet(lus: GesteARaconter[], detail: TourALire["detail"]): GesteARaconter[] {
  const check = objet(detail.check);
  const intent = objet(detail.intent);
  const cle = texte(intent.action_id);
  if (cle === null || !["skill_check", "ability_check", "saving_throw"].includes(String(intent.kind))) return lus;
  const geste = Object.hasOwn(GESTE_D_UNE_COMPETENCE, cle) ? GESTE_D_UNE_COMPETENCE[cle as Skill] : "s_essayer";
  const gestes = lus.length > 0 ? lus : [{ verbe: geste, cible: null, paroles: null, issue: null }];
  const { verdict, total, dc } = check;
  const epreuve = EPREUVES[cle];
  if (!epreuve || (verdict !== "success" && verdict !== "fail")) return gestes;
  const parLeTest = gestes.findIndex((g) => (LEXIQUE[g.verbe].tests as readonly string[] | undefined)?.includes(cle));
  const i = parLeTest >= 0 ? parLeTest : gestes.length === 1 ? 0 : -1;
  // On ne sait pas lequel des deux le dé jugeait : seul le premier est sûr d'avoir eu lieu.
  if (i < 0) return verdict === "fail" ? gestes.slice(0, 1) : gestes;
  const issue = { epreuve, reussie: verdict === "success", marge: typeof total === "number" && typeof dc === "number" ? total - dc : null };
  // Raté, la suite de la phrase n'a peut-être pas eu lieu.
  return gestes.map((g, j) => (j === i ? { ...g, issue } : g)).slice(0, issue.reussie ? undefined : i + 1);
}

const GESTE_D_UN_ECHANGE: Readonly<Record<string, VerbeDeGeste>> = { buy: "acheter", sell: "vendre", give: "donner", settle: "payer", hire: "engager", dismiss: "congedier", spell: "payer" };
const GESTES_D_ECHANGE: ReadonlySet<VerbeDeGeste> = new Set(["prendre", ...Object.values(GESTE_D_UN_ECHANGE)]);

function avecLEchange(lus: GesteARaconter[], detail: TourALire["detail"]): GesteARaconter[] {
  const trade = objet(detail.trade);
  const service = objet(detail.service);
  const verbe = GESTE_D_UN_ECHANGE[String(trade.direction ?? service.kind)];
  if (!verbe) return lus;
  const article = trade.direction === "settle" ? null : texte(trade.label);
  const conclu = ["settled", "tab", "hired", "cast"].includes(String(trade.status ?? service.status));
  const geste: GesteARaconter = {
    verbe,
    cible: article ? { sorte: "objet", nom: article } : null,
    paroles: null,
    issue: verbe === "congedier" ? null : { epreuve: "echange", reussie: conclu, marge: null },
  };
  const i = lus.findIndex((g) => GESTES_D_ECHANGE.has(g.verbe));
  return i < 0 ? [geste, ...lus] : lus.map((g, j) => (j === i ? geste : g));
}

function avecLeSort(lus: GesteARaconter[], detail: TourALire["detail"]): GesteARaconter[] {
  if (objet(detail.intent).kind !== "cast_spell") return lus;
  const sort = texte(objet(detail.spell).label);
  return [{ verbe: "lancer_un_sort", cible: sort ? { sorte: "objet", nom: sort } : null, paroles: null, issue: null }, ...lus.filter((g) => g.verbe !== "lancer_un_sort" && g.verbe !== "soigner" && g.verbe !== "attaquer")];
}

/** Ce que le tour a montré du personnage. Vide : rien n'a été compris, et rien ne se raconte. */
export function gestesDuTour(t: TourALire): GesteARaconter[] {
  const lus = avecParoles(lireLaPhrase(t), t);
  const decides = avecLeJet(avecLEchange(avecLeSort(lus, t.detail), t.detail), t.detail);
  if (decides.length > 0) return decides.slice(0, GESTES_MAX);
  // Un sujet choisi dans la liste (V4-230) : la phrase n'a pas toujours de verbe.
  const aQui = t.presents.find((p) => p.id === t.adresseId);
  return aQui ? [{ verbe: "parler", cible: { sorte: "personne", nom: aQui.name }, paroles: null, issue: null }] : [];
}

// --- le récit ---------------------------------------------------------------------

const PERSONNES: readonly RecitPersonne[] = ["tu", "vous", "il"];
/** Une grammaire par personne du récit : « [pousses|poussez|pousse] » y est déjà tranché. */
export const grammairesParPersonne = <S extends string>(lots: readonly Lot<S>[]): Record<RecitPersonne, Grammaire<S>> =>
  Object.fromEntries(
    PERSONNES.map((p, i) => [p, grammaireDe(lots.map((l) => ({ ...l, textes: l.textes.map((x) => x.replace(/\[([^[\]]*)\]/gu, (_, trois: string) => trois.split("|")[i]!)) })))])
  ) as Record<RecitPersonne, Grammaire<S>>;
const GRAMMAIRES = grammairesParPersonne<SymboleDuPersonnage>(TOURNURES_DU_PERSONNAGE);

/** « à la porte », « au coffre », « du garde », « d'Anna ». L'article d'un surnom perd sa majuscule. */
export function casesDeLaCible(nom: string): { cible: string; a_cible: string; de_cible: string } {
  const cible = nom.replace(/^(?:(?:Les?|La|Une?)(?= )|L['’])/u, (article) => article.toLowerCase());
  return { cible, a_cible: aNom(cible), de_cible: deNom(cible) };
}

export interface GesteADire {
  gestes: readonly GesteARaconter[];
  personne: RecitPersonne;
  /** Le nom du personnage, pour un récit à la troisième personne. */
  nom: string;
}

/** Refaire ce geste-là se remarque : on s'obstine. Parler deux fois à quelqu'un, non. */
const S_OBSTINE: ReadonlySet<VerbeDeGeste> = new Set(["toquer", "ouvrir"]);
/** Le geste et ce qu'il vise, pour la mémoire (V4-311) ; `null` : rien à compter. */
export function cleDuGeste(g: Pick<GesteARaconter, "verbe" | "cible">): string | null {
  return g.cible && (LEXIQUE[g.verbe].tests || S_OBSTINE.has(g.verbe)) ? `${g.verbe}:${g.cible.nom}` : null;
}

export interface GesteDit {
  texte: string;
  tournures: string[];
}

/** Une entrée par geste, son issue à la suite. */
export function direLesGestes(g: GesteADire, p: { graine: number; tour: string; registre?: RegistreDuRecit | undefined; richesse?: RichesseDeLaPlume | undefined; dejaDites: ReadonlySet<string> }): GesteDit[] {
  const dejaDites = enMemoire(p.dejaDites);
  const grammaire = GRAMMAIRES[g.personne];
  const sujet = g.personne === "il" ? g.nom : g.personne;
  const majuscule = (s: string) => s[0]!.toLocaleUpperCase("fr") + s.slice(1);
  return g.gestes.flatMap(({ verbe, cible, paroles, issue }, rang) => {
    const rng = new SeededRng(deriveSeed(p.graine, "geste", p.tour, String(rang), verbe));
    const vise: Vise = cible && saitViser(verbe, cible.sorte) ? cible.sorte : "aucune";
    const cases = { sujet, ...(paroles ? { paroles } : {}), ...(cible ? (cible.sorte === "objet" ? { objet: cible.nom } : casesDeLaCible(cible.nom)) : {}) };
    const cite = paroles !== null;
    const geste = developper(grammaire, {
      symbole: `pc.${verbe}`,
      vraies: conditionsVraies({ vise, cite, registre: p.registre ?? null }),
      cases,
      dejaDites,
      rng,
      // La cible comprise se dit toujours, et la parole aussi.
      garder: (t) => t.si.includes(`vise:${vise}`) && (!cite || t.si.includes("cite")),
    });
    if (!geste) return [];
    const suite =
      issue &&
      developper(grammaire, {
        symbole: "pc_issue",
        vraies: conditionsVraies({ registre: p.registre ?? null, epreuve: issue.epreuve, ...situationDuFait({ issue: issue.reussie ? "reussite" : "echec", ...(issue.marge === null ? {} : { mesures: { total: issue.marge, dd: 0 } }) }) }),
        cases: { sujet },
        dejaDites,
        rng,
      });
    const dits = suite ? [geste, suite] : [geste];
    const tournures = dits.flatMap((d) => d.tournures);
    for (const x of tournures) retenir(dejaDites, x);
    // Un jet sobre, ou bref (V4-316), tient en une phrase (V4-308) : « Tu forces la porte : l'effort paie. » Un nom propre garde sa majuscule.
    if (suite && longueurVisee("jet", p.registre, p.richesse) === 1 && !cite && !/[.!?:] /.test(geste.texte) && !suite.texte.includes(" : ")) {
      const fin = suite.texte.startsWith(sujet) ? suite.texte : suite.texte[0]!.toLocaleLowerCase("fr") + suite.texte.slice(1);
      return [{ texte: `${majuscule(geste.texte).replace(/\.$/, "")} : ${fin}`, tournures }];
    }
    return [{ texte: dits.map((d) => majuscule(d.texte)).join(" "), tournures }];
  });
}
