import { bandTierFor, BAND_TIERS } from "../psyche/bands";
import type { Disposition } from "../psyche/disposition";
import { SeededRng } from "../dice/rng";
import { deriveSeed } from "../worldgen/seed";
import type { CleDeFait } from "../reputation/savoirVendu";
import type { GameTime } from "./scene";
import { AU_SUJET_FR, SUJETS_FIXES_FR } from "@/src/i18n/conversationFr";

/**
 * V4-228 (ADR 0183, `specs/module-joueur-et-solo.md` §B4) — Parler à un présent
 * par sujets : la liste qu'on montre, ce que le moteur décide de répondre, et
 * la patience de la personne à qui l'on parle.
 *
 * Un sujet est une suite d'ÉTAPES (`savoirDesSujets.ts`), chacune d'une des trois
 * couches de la spécification. Reposer un sujet demande l'étape suivante. La
 * réponse est l'une de quatre issues fermées ; « hésite » passe d'abord par
 * l'action Influence.
 *
 * Module PUR : tout se tire à graine fixe.
 */
export const SUJETS_FIXES = ["self", "job", "place", "news", "trade", "quest", "me", "family", "offer", "ask"] as const;
export type SujetFixe = (typeof SUJETS_FIXES)[number];
/** V4-275 : ce qu'on demande contre du renom (`savoirVendu.ts`). */
export type CleDeDemande = "ask-secret" | "ask-recette" | "ask-adresse" | "ask-service" | "ask-lecon";
export type CleDeSujet = SujetFixe | `ent-${string}` | CleDeFait | CleDeDemande;

/** La clé reçue de l'écran : un sujet fixe, une entité du wiki, un fait à vendre ou une demande (V4-275). */
export const CLE_DE_SUJET = /^(?:self|job|place|news|trade|quest|me|family|offer|ask|ask-(?:secret|recette|adresse|service|lecon)|fact-[a-z]{1,12}-[0-9a-f-]{1,36}|ent-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i;

export const entiteDuSujet = (cle: CleDeSujet): string | null => (cle.startsWith("ent-") ? cle.slice(4) : null);

/** V4-275 : un fait proposé, ou une demande contre du renom : `monnaieDuSavoir.ts` y répond, pas les étapes d'un sujet. */
export const estUnMarche = (cle: CleDeSujet): cle is CleDeFait | CleDeDemande => cle.startsWith("fact-") || cle.startsWith("ask-");

/** La facette de `npc_knowledge` : cette personne sait qu'on lui a demandé cela. */
export const facetteDemandee = (cle: CleDeSujet, rang: number) => `asked:${cle}-${rang + 1}`;

/** Les sujets dont une personne se souvient qu'on lui a parlé, d'après ce qu'elle sait. */
export function sujetsDejaDemandes(sait: readonly { facet: string | null }[]): Set<string> {
  return new Set(sait.flatMap((k) => /^asked:(.+)-\d+$/.exec(k.facet ?? "")?.[1] ?? []));
}

export interface EntiteConnue {
  id: string;
  name: string;
  /** Elle est dans la pièce. */
  present: boolean;
  /** Une quête en cours la nomme. */
  enQuete: boolean;
}

/** Ce que l'écran reçoit d'un sujet : rien d'autre ne part (règle 5). */
export interface Sujet {
  cle: CleDeSujet;
  libelle: string;
  etat: "neuf" | "aborde";
}

export const SUJETS_MAX = 12;

/** Les compétences par lesquelles on fait parler quelqu'un qui hésite (l'action Influence). */
export const POUR_FAIRE_PARLER: ReadonlySet<string> = new Set(["persuasion", "intimidation", "deception", "performance"]);

/**
 * La liste des sujets : les fixes qui valent pour cette personne, puis les
 * entités que le personnage connaît de nom ET qu'elle connaît aussi. Le neuf
 * d'abord, puis les fixes, les présents, ce qui touche une quête, l'alphabet.
 */
export function dresserLesSujets(p: { fixes: readonly SujetFixe[]; connues: readonly EntiteConnue[]; duSavoir: ReadonlySet<string>; abordes: ReadonlySet<string> }): Sujet[] {
  const etat = (cle: string) => (p.abordes.has(cle) ? ("aborde" as const) : ("neuf" as const));
  const lignes = [
    ...SUJETS_FIXES.filter((c) => p.fixes.includes(c)).map((cle, i) => ({ cle: cle as CleDeSujet, libelle: SUJETS_FIXES_FR[cle], rang: 0, ordre: i })),
    ...p.connues
      .filter((e) => p.duSavoir.has(e.id))
      .sort((a, b) => a.name.localeCompare(b.name, "fr"))
      .map((e, i) => ({ cle: `ent-${e.id}` as CleDeSujet, libelle: e.name, rang: e.present ? 1 : e.enQuete ? 2 : 3, ordre: i })),
  ].map((l) => ({ ...l, etat: etat(l.cle) }));
  return lignes
    .sort((a, b) => Number(a.etat === "aborde") - Number(b.etat === "aborde") || a.rang - b.rang || a.ordre - b.ordre)
    .slice(0, SUJETS_MAX)
    .map(({ cle, libelle, etat }) => ({ cle, libelle, etat }));
}

/** Les trois couches d'un sujet (§B4.3). */
export type Couche = "ouverte" | "reservee" | "gardee";

export type SorteDeReplique =
  | "se_presenter"
  | "renseigner"
  | "nouvelle"
  | "oui_dire"
  | "se_confier"
  | "offrir_travail"
  | "montrer_carte"
  | "refuser"
  | "eluder"
  | "ignorer"
  | "renvoyer"
  | "rien_de_plus"
  | "deja_dit"
  | "prendre_conge"
  | "saluer"
  | "hesiter";

export type IssueDeConversation = "dit" | "refuse" | "ment" | "ignore" | "hesite";

/** Ce qui est dit d'une étape, et ce que cela change une fois dit. */
export interface Etape {
  /** Ce qui la désigne d'une fois sur l'autre, même quand d'autres étapes disparaissent. */
  rang: number;
  couche: Couche;
  sorte: Extract<SorteDeReplique, "se_presenter" | "renseigner" | "nouvelle" | "oui_dire" | "se_confier" | "offrir_travail" | "montrer_carte">;
  dit: string;
  /** Écrit sur sa fiche à la troisième personne : le fait le rapporte, sans le lui mettre en bouche. */
  brut?: true;
  /** Les entités que la réponse nomme : le personnage les connaît désormais de nom. */
  nomme: readonly string[];
  /** Elle expose quelqu'un à qui la personne est liée : jamais dite (ADR 0173, « trahir »). */
  trahit?: true;
  /** Elle nuirait à la personne ou aux siens. */
  aProteger?: true;
  /** Une légende se raconte en dix minutes ; le reste en une. */
  longue?: true;
  /** V4-379 : le genre d'événement d'une nouvelle, pour qui la traduirait à son avantage. */
  genre?: string;
  /** Un proche calculé dont on parle : il reçoit sa page comme au témoignage (V4-238). */
  proche?: { id: string; label: string };
  /** V4-325 : la page qui reçoit ce qui est dit, quand ce n'est ni celle du sujet ni celle du lieu (l'État d'une nouvelle du trône). */
  surLaPage?: { id: string; label: string };
  /** Ce qu'une autre brique du moteur applique quand c'est dit. */
  effet?: { genre: "aveu"; repere: string } | { genre: "reputation"; deedId: string } | { genre: "confidence"; faitId: string; tu: boolean };
}

export interface SavoirDuSujet {
  /** La personne sait quelque chose du sujet. */
  connait: boolean;
  etapes: readonly Etape[];
  /** Vers qui elle renvoie quand elle ne sait pas. */
  renvoi: { id: string | null; vers: string } | null;
  /** La version fausse, prête si elle ment ; `null` : elle feint de ne rien savoir. */
  versionFausse: string | null;
}

export type ResultatInfluence = "reussie" | "ratee";

/**
 * L'échange que joue un tour. Il voyage avec le tour jusqu'à ses suites, et
 * jusque dans la réponse à l'écran : il ne dit donc rien que la personne qui
 * joue n'ait demandé.
 */
export interface EchangeDuTour {
  npcId: string;
  cle: CleDeSujet;
  minutes: number;
  /** Ce qu'a donné l'action Influence, quand la personne hésitait. */
  influence?: ResultatInfluence;
}

/** L'échange d'un tour, relu de ce que le tour a noté de l'intention (`detail.intent`). */
export function echangeDuDetail(detail: Record<string, unknown>): EchangeDuTour | null {
  const e = (detail.intent as { echange?: Partial<EchangeDuTour> } | undefined)?.echange;
  return typeof e?.npcId === "string" && typeof e.cle === "string" && CLE_DE_SUJET.test(e.cle) && typeof e.minutes === "number" ? (e as EchangeDuTour) : null;
}

/** Une étape déjà dite dans cette partie ; `menti` : c'est un mensonge qui a été dit. */
export interface EtapeDite {
  cle: string;
  /** Son `rang`. */
  etape: number;
  menti?: true;
}

export interface ContexteDeLaDecision {
  savoir: SavoirDuSujet;
  dites: readonly EtapeDite[];
  cle: CleDeSujet;
  disposition: Disposition;
  /** Elle porte une façade envers le personnage, ou dissimule par tempérament. */
  dissimule: boolean;
  influence?: ResultatInfluence | null;
  /** V4-376 : le personnage parle la langue des siens ; une confidence demande un cran de confiance de moins. */
  langueDesSiens?: boolean;
}

export interface Decision {
  issue: IssueDeConversation;
  sorte: SorteDeReplique;
  /** L'étape demandée ; `null` : il n'y a rien (de plus) à savoir d'elle. */
  etape: Etape | null;
  /** Elle se répète : ce qu'elle a déjà dit, vrai ou faux. */
  rappel?: string;
}

/** Au-delà, elle ne se répète pas en entier. */
const RAPPEL_MAX = 160;

const TABLE: Readonly<Record<Couche, Readonly<Record<Disposition, "dit" | "refuse" | "hesite">>>> = {
  ouverte: { fermee: "refuse", reservee: "dit", neutre: "dit", ouverte: "dit", acquise: "dit" },
  reservee: { fermee: "refuse", reservee: "refuse", neutre: "hesite", ouverte: "dit", acquise: "dit" },
  gardee: { fermee: "refuse", reservee: "refuse", neutre: "hesite", ouverte: "hesite", acquise: "dit" },
};

/** Qui en veut au personnage ne lui dit rien de plus, dans aucune langue. */
const CRAN_DE_PLUS: Readonly<Record<Disposition, Disposition>> = { fermee: "fermee", reservee: "neutre", neutre: "ouverte", ouverte: "acquise", acquise: "acquise" };

/** L'issue d'une étape que la personne connaît (§B4.4). */
export function issueDeLEtape(e: Pick<Etape, "couche" | "trahit" | "aProteger">, c: Pick<ContexteDeLaDecision, "disposition" | "dissimule" | "influence" | "langueDesSiens">): Exclude<IssueDeConversation, "ignore"> {
  const fermee = e.trahit === true || (e.aProteger === true && c.disposition !== "acquise");
  if (fermee) return e.aProteger && c.dissimule ? "ment" : "refuse";
  const issue = TABLE[e.couche][c.langueDesSiens && e.couche !== "ouverte" ? CRAN_DE_PLUS[c.disposition] : c.disposition];
  if (issue !== "hesite") return issue;
  return c.influence === "reussie" ? "dit" : c.influence === "ratee" ? "refuse" : "hesite";
}

/**
 * L'étape que la question demande : la première qui n'a pas encore été dite.
 * Une étape sur laquelle la personne a menti se redemande si elle dirait vrai
 * aujourd'hui ; sinon la question porte sur la suite, comme après une vérité.
 */
function etapeDemandee(c: ContexteDeLaDecision): Etape | null {
  return (
    c.savoir.etapes.find((e) => {
      const dite = c.dites.find((d) => d.cle === c.cle && d.etape === e.rang);
      return !dite || (dite.menti === true && issueDeLEtape(e, c) === "dit");
    }) ?? null
  );
}

export function decider(c: ContexteDeLaDecision): Decision {
  if (!c.savoir.connait || c.savoir.etapes.length === 0) {
    // Une personne qui en veut au personnage ne dit pas qu'elle ne sait pas : elle refuse.
    if (c.disposition === "fermee") return { issue: "refuse", sorte: "refuser", etape: null };
    return { issue: "ignore", sorte: c.savoir.renvoi ? "renvoyer" : "ignorer", etape: null };
  }
  const etape = etapeDemandee(c);
  const redit = (rappel: string | undefined) => (rappel !== undefined && rappel.length <= RAPPEL_MAX && c.disposition !== "fermee" ? { sorte: "deja_dit" as const, rappel } : null);
  if (etape === null) {
    const derniere = c.dites.filter((d) => d.cle === c.cle).at(-1);
    // Une ignorance feinte se tient jusqu'au bout : « rien de plus » avouerait qu'il y avait quelque chose.
    if (derniere?.menti && c.savoir.versionFausse === null) return { issue: "ignore", sorte: c.savoir.renvoi ? "renvoyer" : "ignorer", etape: null };
    const dit = derniere?.menti ? c.savoir.versionFausse! : c.savoir.etapes.find((e) => e.rang === derniere?.etape && !e.brut)?.dit;
    return { issue: "ignore", etape: null, ...(redit(dit) ?? { sorte: "rien_de_plus" as const }) };
  }
  const issue = issueDeLEtape(etape, c);
  // Le même mensonge ne se donne pas deux fois comme une nouvelle.
  if (issue === "ment" && c.savoir.versionFausse !== null && c.dites.some((d) => d.cle === c.cle && d.menti)) {
    const encore = redit(c.savoir.versionFausse);
    if (encore) return { issue, etape, ...encore };
  }
  switch (issue) {
    case "dit":
      return { issue, sorte: etape.sorte, etape };
    case "ment":
      return { issue, sorte: c.savoir.versionFausse !== null ? "renseigner" : c.savoir.renvoi ? "renvoyer" : "ignorer", etape };
    case "refuse":
      return { issue, sorte: c.disposition === "fermee" ? "refuser" : "eluder", etape };
    case "hesite":
      return { issue, sorte: "eluder", etape };
  }
}

/** Le verdict d'un mensonge : l'Intuition passive du personnage contre la Tromperie de la personne. */
export const mensongeDecele = (p: { tromperie: number; intuitionPassive: number }): boolean => p.intuitionPassive >= p.tromperie;

// ---- La patience ---------------------------------------------------------------------

/** Ce que la scène garde d'une conversation (`scene.conversations`). */
export interface ConversationEnCours {
  avec: string;
  /** Combien d'échanges depuis la dernière reprise. */
  echanges: number;
  derniere: GameTime;
  dites: EtapeDite[];
  /** Les sujets abordés avec une personne sans fiche, que `npc_knowledge` ne peut pas retenir. */
  abordes?: string[];
  /** La tournure de sa dernière réplique, qui ne revient pas aussitôt (V4-229). */
  tournure?: string;
}

export const CONVERSATIONS_GARDEES = 12;
export const ETAPES_GARDEES = 60;
/** Après avoir pris congé, une heure de jeu avant de reparler. */
export const REPRISE_MINUTES = 60;

/** Le nombre d'échanges qu'elle accorde ; `null` : sans limite. */
export function patienceDe(p: { interet: number; disposition: Disposition }): number | null {
  if (p.disposition === "acquise") return null;
  const rang = BAND_TIERS.indexOf(bandTierFor(p.interet));
  const neutre = BAND_TIERS.indexOf("neutral");
  return rang < neutre ? 3 : rang > neutre ? 8 : 5;
}

const enMinutes = (t: GameTime) => (t.day * 24 + t.hour) * 60 + t.minute;

/** Les échanges qui comptent encore : une heure sans se parler, et la patience est revenue. */
export function echangesFaits(c: ConversationEnCours | undefined, maintenant: GameTime): number {
  if (!c) return 0;
  const ecart = enMinutes(maintenant) - enMinutes(c.derniere);
  return ecart >= 0 && ecart < REPRISE_MINUTES ? c.echanges : 0;
}

/**
 * La conversation après un échange. Une fois la patience épuisée, insister ne
 * repousse pas l'heure où l'on pourra reparler.
 */
export function conversationSuivante(
  avant: ConversationEnCours | undefined,
  p: { avec: string; maintenant: GameTime; cle: CleDeSujet; conge: boolean; dite: { etape: number; menti: boolean } | null; sansFiche: boolean; tournure?: string }
): ConversationEnCours {
  const base = avant ?? { avec: p.avec, echanges: 0, derniere: p.maintenant, dites: [] };
  const tournure = p.tournure ? { tournure: p.tournure } : {};
  if (p.conge) return { ...base, ...tournure };
  const { dite } = p;
  const dites = dite
    ? [...base.dites.filter((d) => !(d.cle === p.cle && d.etape === dite.etape)), { cle: p.cle, etape: dite.etape, ...(dite.menti ? { menti: true as const } : {}) }].slice(-ETAPES_GARDEES)
    : base.dites;
  return {
    avec: p.avec,
    echanges: echangesFaits(avant, p.maintenant) + 1,
    derniere: p.maintenant,
    dites,
    ...tournure,
    ...(p.sansFiche ? { abordes: [...new Set([...(base.abordes ?? []), p.cle])].slice(-ETAPES_GARDEES) } : {}),
  };
}

/** Les conversations de la scène, la dernière à la fin : c'est elle qu'une phrase sans nom poursuit. */
export function rangerLaConversation(toutes: readonly ConversationEnCours[] | undefined, c: ConversationEnCours): ConversationEnCours[] {
  return [...(toutes ?? []).filter((x) => x.avec !== c.avec), c].slice(-CONVERSATIONS_GARDEES);
}

// ---- Les mots du sujet --------------------------------------------------------------------

/** « au sujet de Mabelle », « au sujet du Chaudron », « au sujet d'Odon ». */
export function auSujetDe(cle: CleDeSujet, nom: string): string {
  if (entiteDuSujet(cle) === null) return AU_SUJET_FR[cle as SujetFixe];
  return `au sujet ${deLe(nom)}`;
}

export function deLe(nom: string): string {
  const article = /^(le|la|les)\s+(.+)$/i.exec(nom);
  if (article) {
    const mot = article[1]!.toLowerCase();
    return mot === "le" ? `du ${article[2]}` : mot === "les" ? `des ${article[2]}` : `de la ${article[2]}`;
  }
  if (/^l['’]/i.test(nom)) return `de l'${nom.slice(2)}`;
  return /^[aeiouyàâäéèêëîïôöùûüœæh]/i.test(nom) ? `d'${nom}` : `de ${nom}`;
}

/** Ce que la réplique porte : la réponse, vraie ou fausse, ou ce qu'elle a déjà dit. */
export function contenuDeLaReponse(decision: Decision, savoir: SavoirDuSujet): string | null {
  if (decision.rappel !== undefined) return decision.rappel;
  if (decision.issue === "ment") return savoir.versionFausse;
  return decision.issue === "dit" ? (decision.etape?.dit ?? null) : null;
}

/** Ce que la personne retient de la question, en fait qu'elle peut répéter (« le personnage … »). */
export const questionPosee = (nom: string, cle: CleDeSujet, sujet: string): string => `a posé des questions à ${nom} ${auSujetDe(cle, sujet)}`;

/** Feindre l'ignorance, plutôt que donner une version fausse : une fois sur deux, toujours pareil pour ce sujet. */
export function feintDIgnorer(p: { graine: number; pnj: string; cle: CleDeSujet }): boolean {
  return new SeededRng(deriveSeed(p.graine, "feint", p.pnj, p.cle)).nextInt(2) === 0;
}
