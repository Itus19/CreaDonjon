import { estDeCesArchetypes } from "../worldgen/archetypes";
import { SeededRng } from "../dice/rng";
import type { PersonalityPoleKey } from "../psyche/keys";
import type { Motive } from "../psyche/motives";
import type { BandeDeRenommee } from "../reputation/rumeur";
import { deriveSeed } from "../worldgen/seed";
import { castIntrigue, type CastPerson, type CastPool, type IntrigueCasting } from "./casting";
import { FOLLOW_UP_TEMPLATES, isLethalTemplate } from "./gabaritsDeSuite";
import type { IntrigueState } from "./progress";
import type { IntrigueDensity } from "./settings";
import type { IntrigueTemplate, RegimeAggregate } from "./template";
import {
  chaineDesTorts,
  eteindre,
  porteursDuTort,
  semaineDuTort,
  SEUIL_DE_REPONSE,
  type FollowUpAnswer,
  type LienEcrit,
  type Porteur,
  type Wrong,
  type WrongAnswer,
  type WrongKind,
  type WrongsBlockData,
} from "./wrongs";

/**
 * V4-236 — Une intrigue naît d'un tort (specs/intrigues.md §13.2, §14, §18.2,
 * ADR 0184).
 *
 * Avant qu'une intrigue se tire au sort, la ville regarde ses torts vivants :
 * le porteur d'un tort y répond d'après sa psyché et la gravité du tort, par
 * une réponse d'une liste fermée. Une réponse qui agit ouvre un gabarit de
 * suite, dont le porteur est l'instigateur et l'auteur la cible ; un porteur
 * qui ne sait pas qui est l'auteur commence par le chercher.
 *
 * La réponse n'est pas tirée au dé : c'est une NOTE, lue dans une table
 * (`TABLE_DES_REPONSES`). La graine ne départage que deux notes égales.
 *
 * Cinq freins (§18.2) empêchent qu'une ville se vide : la borne des intrigues
 * de suite par ville, le rang de la chaîne (plus de vengeance au rang 4), la
 * peur (plus de réponse mortelle après trop de morts dans l'année), l'usure
 * (le poids d'un tort baisse avec le temps, `wrongs.ts`), et la part des torts
 * qui ne donnent rien.
 *
 * Module PUR, à graine fixe.
 */

// ——— La table des réponses (§13.2) ———

/** Les cinq réponses qui se notent. `seek_author` est un passage obligé, `blackmail` vient d'un témoin. */
export const REPONSES_NOTEES = ["avenge", "complain", "demand_redress", "flee", "nothing"] as const;
export type ReponseNotee = (typeof REPONSES_NOTEES)[number];

/** Un critère de la table : une liste fermée, lue par `tient` (règle 7). */
export type Critere =
  | { kind: "pole"; key: PersonalityPoleKey; above?: number; below?: number }
  | { kind: "motive"; in: readonly Motive[] }
  | { kind: "wrong"; in: readonly WrongKind[] }
  | { kind: "regime"; aggregate: RegimeAggregate; above?: number; below?: number }
  | { kind: "weight"; above?: number; below?: number }
  /** L'auteur est bien plus puissant que le porteur. */
  | { kind: "author_powerful" }
  | { kind: "author_notable" }
  | { kind: "author_archetype"; in: readonly string[] }
  | { kind: "carrier_archetype"; in: readonly string[] }
  /** Tous les critères à la fois. */
  | { kind: "all"; of: readonly Critere[] };

export interface LigneDeLaTable {
  base: number;
  /** +1 pour chaque critère qui tient. */
  pousse: readonly Critere[];
  /** −1 pour chaque critère qui tient. */
  retient: readonly Critere[];
}

/** La table du §13.2, telle quelle. Une formule est un point de départ : on la règle ici, pas dans des `if`. */
export const TABLE_DES_REPONSES: Readonly<Record<ReponseNotee, LigneDeLaTable>> = {
  avenge: {
    base: 0,
    pousse: [
      { kind: "pole", key: "impulse_prudence", above: 30 },
      { kind: "pole", key: "empathy_hardness", below: -30 },
      { kind: "motive", in: ["revenge"] },
      { kind: "wrong", in: ["death", "dishonor"] },
    ],
    // Réglage (V4-236) : la prudence et l'empathie retiennent aussi la main ; sans elles, deux psychés
    // opposées (impulsif et tendre, prudent et dur) se vengeaient autant l'une que l'autre.
    retient: [
      { kind: "regime", aggregate: "legitimacy", above: 30 },
      { kind: "author_powerful" },
      { kind: "pole", key: "impulse_prudence", below: -30 },
      { kind: "pole", key: "empathy_hardness", above: 30 },
    ],
  },
  complain: {
    base: 0,
    pousse: [
      { kind: "pole", key: "authority_independence", above: 30 },
      { kind: "regime", aggregate: "legitimacy", above: 0 },
      { kind: "regime", aggregate: "corruption", below: 0 },
    ],
    retient: [
      { kind: "all", of: [{ kind: "author_notable" }, { kind: "regime", aggregate: "corruption", above: 30 }] },
      { kind: "carrier_archetype", in: ["malfrat"] },
    ],
  },
  demand_redress: {
    base: 0,
    pousse: [
      { kind: "pole", key: "impulse_prudence", below: -30 },
      { kind: "motive", in: ["wealth", "comfort"] },
      { kind: "wrong", in: ["theft", "ruin", "injury"] },
    ],
    retient: [{ kind: "all", of: [{ kind: "wrong", in: ["death"] }, { kind: "pole", key: "empathy_hardness", below: -30 }] }],
  },
  flee: {
    base: -1,
    pousse: [
      { kind: "pole", key: "curiosity_caution", below: -30 },
      { kind: "author_powerful" },
      { kind: "all", of: [{ kind: "regime", aggregate: "crime", above: 30 }, { kind: "author_archetype", in: ["malfrat"] }] },
    ],
    retient: [{ kind: "motive", in: ["protection", "duty"] }],
  },
  nothing: {
    base: 1,
    pousse: [{ kind: "weight", below: 1 }, { kind: "pole", key: "empathy_hardness", above: 30 }],
    // Réglage (V4-236) : la spec dit « au-dessus de 2 » ; un tort marquant tout frais pèse 2 pour sa victime, et la
    // laissait les bras croisés une fois sur deux. Qui vit pour l'honneur ou la vengeance ne laisse pas passer.
    retient: [{ kind: "weight", above: 1.2 }, { kind: "motive", in: ["revenge", "reputation"] }],
  },
};

/** Les métiers qui font d'une personne une figure de la ville (« notable » au sens du §13.2). */
export const ARCHETYPES_NOTABLES: readonly string[] = ["noble", "marchand_etabli", "pretre"];

/** Le personnage est « bien plus puissant » à partir de cette renommée dans la ville. */
const RENOMMEES_PUISSANTES: ReadonlySet<BandeDeRenommee> = new Set(["celebre", "legendaire"]);

/** Ce que la ville sait au moment de juger une réponse. */
export interface VilleDuTort {
  regime: Partial<Record<RegimeAggregate, number>>;
  /** Les gens, pour l'auteur (sa puissance, son métier). */
  gens: ReadonlyMap<string, CastPerson>;
  /** La renommée du personnage dans la ville (V4-237 la donne) : un personnage célèbre est bien plus puissant. */
  renommeeDuJoueur?: BandeDeRenommee;
}

/** Le porteur qui répond : sa fiche, et le poids du tort pour lui. */
export type PorteurQuiRepond = Pick<CastPerson, "id" | "motive" | "archetype" | "poles"> & { poids: number };

const estNotable = (p: Pick<CastPerson, "archetype"> | undefined) => p !== undefined && ARCHETYPES_NOTABLES.includes(p.archetype ?? "");

function auteurPuissant(tort: Wrong, porteur: PorteurQuiRepond, ville: VilleDuTort): boolean {
  if (tort.authorId === null) return false;
  const auteur = ville.gens.get(tort.authorId);
  if (auteur?.isPlayer) return ville.renommeeDuJoueur !== undefined && RENOMMEES_PUISSANTES.has(ville.renommeeDuJoueur);
  return estNotable(auteur) && !estNotable(porteur);
}

function entre(v: number, above: number | undefined, below: number | undefined): boolean {
  return (above === undefined || v > above) && (below === undefined || v < below);
}

function tient(c: Critere, porteur: PorteurQuiRepond, tort: Wrong, ville: VilleDuTort): boolean {
  switch (c.kind) {
    case "pole":
      return entre(porteur.poles[c.key] ?? 0, c.above, c.below);
    case "motive":
      return porteur.motive !== null && c.in.includes(porteur.motive);
    case "wrong":
      return c.in.includes(tort.kind);
    case "regime":
      return entre(ville.regime[c.aggregate] ?? 0, c.above, c.below);
    case "weight":
      return entre(porteur.poids, c.above, c.below);
    case "author_powerful":
      return auteurPuissant(tort, porteur, ville);
    case "author_notable":
      return tort.authorId !== null && estNotable(ville.gens.get(tort.authorId));
    case "author_archetype":
      return tort.authorId !== null && estDeCesArchetypes(ville.gens.get(tort.authorId)?.archetype ?? null, c.in);
    case "carrier_archetype":
      return estDeCesArchetypes(porteur.archetype, c.in);
    case "all":
      return c.of.every((x) => tient(x, porteur, tort, ville));
  }
}

/** Au rang 4 et au-delà, la vengeance n'est plus offerte (§18.2, frein 3). */
export const RANG_SANS_VENGEANCE = 4;

/** Les notes des cinq réponses. `avenge` est absente au rang 4 et au-delà. */
export function noterLesReponses(porteur: PorteurQuiRepond, tort: Wrong, ville: VilleDuTort): Partial<Record<ReponseNotee, number>> {
  const out: Partial<Record<ReponseNotee, number>> = {};
  for (const r of REPONSES_NOTEES) {
    if (r === "avenge" && tort.rank >= RANG_SANS_VENGEANCE) continue;
    const ligne = TABLE_DES_REPONSES[r];
    out[r] = ligne.base + ligne.pousse.filter((c) => tient(c, porteur, tort, ville)).length - ligne.retient.filter((c) => tient(c, porteur, tort, ville)).length;
  }
  return out;
}

/** La graine ne départage que deux notes à moins de 0,5 l'une de l'autre. */
const ECART_DE_DEPART = 0.5;

/** La mieux notée parmi `permises`, la graine départageant les ex æquo. */
function meilleure(notes: Partial<Record<ReponseNotee, number>>, permises: readonly ReponseNotee[], graine: number): ReponseNotee | null {
  const candidates = permises.filter((r) => notes[r] !== undefined).map((r) => ({ r, n: notes[r]! }));
  if (candidates.length === 0) return null;
  const top = Math.max(...candidates.map((c) => c.n));
  const proches = candidates.filter((c) => top - c.n < ECART_DE_DEPART);
  return proches[new SeededRng(graine).nextInt(proches.length)]!.r;
}

const graineDeReponse = (graine: number, tort: Wrong, porteurId: string) => deriveSeed(graine, "wrong:answer", tort.id, porteurId);

/**
 * La réponse d'un porteur à un tort (§13.2). Un porteur qui ne sait pas qui
 * est l'auteur (absent de `knownBy`) ne peut que le chercher : `seek_author`.
 * Sinon, la mieux notée des cinq ; la graine ne départage que deux notes égales.
 *
 * V4-240 : un tort sans auteur (une menace, §17.2) n'appelle ni vengeance ni
 * plainte : personne à qui s'en prendre. Son porteur demande de l'aide par
 * une quête (`threats/contact.ts`), ou ne fait rien.
 */
export function reponseAuTort(porteur: PorteurQuiRepond, tort: Wrong, ville: VilleDuTort, graine: number): WrongAnswer {
  if (tort.authorId === null) return "nothing";
  if (tort.authorId !== porteur.id && !tort.knownBy.includes(porteur.id)) return "seek_author";
  return reponseUneFoisTrouve(porteur, tort, ville, graine);
}

/**
 * Ce que le porteur ferait s'il savait : la réponse que prépare une
 * recherche. On ne redemande pas ce qu'on vous a refusé : une réponse que ce
 * porteur a déjà donnée à ce tort, et qui a échoué, n'est plus offerte.
 */
export function reponseUneFoisTrouve(porteur: PorteurQuiRepond, tort: Wrong, ville: VilleDuTort, graine: number): ReponseNotee {
  const echouees = new Set(tort.answers.filter((a) => a.carrierId === porteur.id && a.outcome === "failed").map((a) => a.answer));
  const permises = REPONSES_NOTEES.filter((r) => r === "nothing" || !echouees.has(r));
  return meilleure(noterLesReponses(porteur, tort, ville), permises, graineDeReponse(graine, tort, porteur.id)) ?? "nothing";
}

// ——— Le chantage (§13.2) ———

const MOTIFS_DU_CHANTAGE: readonly Motive[] = ["wealth", "comfort"];

/**
 * Le témoin qui fait chanter l'auteur : il sait qui a commis le tort
 * (`knownBy`), n'en est ni porteur ni complice, vit dans la ville, cherche
 * l'argent ou le confort, et pense d'abord à lui (`altruism_selfishness`
 * sous −20). Le premier par identifiant, pour rester déterministe.
 */
export function temoinQuiFaitChanter(tort: Wrong, vivier: Pick<CastPool, "siteId" | "people">, exclus: ReadonlySet<string> = new Set()): string | null {
  if (tort.authorId === null) return null;
  const gens = new Map(vivier.people.map((p) => [p.id, p]));
  const temoins = tort.knownBy
    .filter((id) => id !== tort.victimId && id !== tort.authorId && !exclus.has(id))
    .map((id) => gens.get(id))
    .filter((p): p is CastPerson => p !== undefined && !p.isPlayer && p.siteId === vivier.siteId)
    .filter((p) => p.motive !== null && MOTIFS_DU_CHANTAGE.includes(p.motive) && (p.poles.altruism_selfishness ?? 0) < -20)
    .sort((a, b) => a.id.localeCompare(b.id));
  return temoins[0]?.id ?? null;
}

// ——— La recherche (§14) ———

/** Ce qui aide à trouver, au-delà des témoins. */
export interface PisteDeRecherche {
  /** Un indice a été laissé (une arme, un objet reconnaissable). */
  indice?: boolean;
  /** La portée de la rumeur dans la ville (`porteeDansLaVille`, pour un acte du personnage, V4-237). De 0 à 1. */
  portee?: number;
  /** Le chercheur a payé quelqu'un pour chercher. */
  paye?: boolean;
  /**
   * La rumeur entendue désigne quelqu'un d'autre (`mauvais_coupable`,
   * `mobile_invente`) : le chercheur croit tenir cette personne.
   */
  innocentId?: string;
  /** V4-237 — Le personnage a menti avec succès : la recherche repart, moitié moins sûre (§15.4). */
  malus?: boolean;
}

/** V4-237 — Un témoin qui a vu sans savoir qui : la moitié d'un témoin qui sait, bornée à trois aussi (réglage, §14). */
const PAR_TEMOIN_SANS_NOM = 0.05;

/** Les complices de l'auteur : ils savent, mais ne parlent pas. */
export function chanceDeTrouver(tort: Wrong, chercheur: Pick<CastPerson, "archetype">, piste: PisteDeRecherche = {}, complices: ReadonlySet<string> = new Set()): number {
  const temoins = Math.min(3, tort.knownBy.filter((id) => !complices.has(id)).length);
  const sansNom = Math.min(3, tort.seenBy ?? 0);
  const p = 0.1 + 0.15 * temoins + PAR_TEMOIN_SANS_NOM * sansNom + (piste.indice || tort.clue ? 0.2 : 0) + 0.2 * Math.max(0, Math.min(1, piste.portee ?? 0));
  const bornee = Math.max(0.05, Math.min(0.8, p));
  const aide = chercheur.archetype === "garde" || piste.paye ? Math.min(1, bornee * 1.5) : bornee;
  return piste.malus ? aide / 2 : aide;
}

/** Douze semaines sans trouver : la recherche s'arrête. */
export const SEMAINES_DE_RECHERCHE = 12;

export type PasDeRecherche =
  | { kind: "searching" }
  | { kind: "found"; state: IntrigueState; targetId: string; innocent: boolean }
  | { kind: "abandoned" };

/**
 * Une semaine de recherche : le chercheur trouve avec la chance de
 * `chanceDeTrouver`, tirée à la graine de l'intrigue et de la semaine. Trouvé,
 * la cible est posée (l'auteur, ou l'innocent que la rumeur désigne) et la
 * première étape repart de cette semaine. Douze semaines sans trouver : abandon.
 *
 * La recherche qui désigne un innocent ne touche pas `knownBy` : seule la
 * vraie découverte y fait entrer le chercheur (le serveur, ou `catchUpCity`).
 */
export function avancerLaRecherche(
  etat: IntrigueState,
  tort: Wrong,
  semaine: number,
  ctx: { template: IntrigueTemplate; chercheur: Pick<CastPerson, "archetype">; piste?: PisteDeRecherche; complices?: ReadonlySet<string> },
): PasDeRecherche {
  if (!etat.seeking || etat.status !== "active" || tort.authorId === null) return { kind: "searching" };
  const p = chanceDeTrouver(tort, ctx.chercheur, { ...ctx.piste, ...(etat.seeking.malus ? { malus: true } : {}) }, ctx.complices);
  const tirage = new SeededRng(deriveSeed(etat.seed, "recherche", semaine)).nextInt(10_000) / 10_000;
  if (tirage < p) {
    const cle = cleDeLaCible(ctx.template);
    const innocent = ctx.piste?.innocentId !== undefined && ctx.piste.innocentId !== tort.authorId;
    const targetId = innocent ? ctx.piste!.innocentId! : tort.authorId;
    // La première étape garde sa durée tirée à la naissance, comptée à partir de la découverte.
    const duree = Math.max(1, etat.stageEndsWeek - etat.seeking.since);
    const { seeking: _fini, ...reste } = etat;
    void _fini;
    return { kind: "found", state: { ...reste, roles: { ...etat.roles, [cle]: targetId }, stageEndsWeek: semaine + duree }, targetId, innocent };
  }
  return semaine - etat.seeking.since >= SEMAINES_DE_RECHERCHE ? { kind: "abandoned" } : { kind: "searching" };
}

/** La clé du rôle que vise une intrigue de suite : sa première cible. */
export function cleDeLaCible(template: IntrigueTemplate): string {
  return template.roles.find((r) => r.kind === "target")!.key;
}

// ——— La germination (§18.2) ———

/** Frein 2 : les intrigues de suite actives par ville. */
export const BORNE_DES_SUITES: Readonly<Record<IntrigueDensity, number>> = { calm: 1, ordinary: 2, turbulent: 3 };
/** Frein 4 : au-delà de tant de morts d'intrigue en cinquante-deux semaines (ville de 5 000 habitants, au prorata), plus de réponse mortelle. */
export const MORTS_AVANT_LA_PEUR = 3;
const POPULATION_MOYENNE = 5_000;
/** Seuls les trois premiers porteurs d'un tort sont regardés (§13.1). */
const PORTEURS_REGARDES = 3;
/** « La colère dépasse le tort » : au-dessus de ce pôle d'impulsivité, une fois sur cinq. */
const COLERE = 60;

/** Le seuil de la peur pour une ville de cette taille : jamais moins d'une mort. */
export function seuilDeLaPeur(population: number): number {
  return Math.max(1, (MORTS_AVANT_LA_PEUR * Math.max(0, population)) / POPULATION_MOYENNE);
}

/**
 * Réglage (V4-236) — Le frein de l'épuisement, ajouté pour tenir la cible du
 * §18.2 (« aucune ville dont plus d'un quart des gens est mort, en prison ou
 * en fuite ») : la banque tirée au sort, à elle seule, y menait en deux ans.
 * Une ville dont 15 % des gens sont hors jeu a peur : plus de réponse mortelle
 * ni de fuite, et le tirage au sort écarte les gabarits qui ôtent quelqu'un.
 */
export const PART_D_EPUISEMENT = 0.15;

/** Réglage (V4-241) — Personne ne vide la ville : au-delà d'un quart de ses gens, plus rien n'ôte quelqu'un, pas même un jugement (§18.2). */
export const PART_MAXIMALE = 0.25;

export function villeEpuisee(vivier: Pick<CastPool, "siteId" | "people">, horsJeu: Readonly<Record<string, unknown>>): boolean {
  const { gens, partis } = departsDeLaVille(vivier, horsJeu);
  return gens > 0 && partis / gens >= PART_D_EPUISEMENT;
}

/** Un départ de plus ferait-il passer la ville au-delà de `PART_MAXIMALE` ? */
export function plusUnDepart(vivier: Pick<CastPool, "siteId" | "people">, horsJeu: Readonly<Record<string, unknown>>): boolean {
  const { gens, partis } = departsDeLaVille(vivier, horsJeu);
  return gens > 0 && (partis + 1) / gens > PART_MAXIMALE;
}

function departsDeLaVille(vivier: Pick<CastPool, "siteId" | "people">, horsJeu: Readonly<Record<string, unknown>>): { gens: number; partis: number } {
  // V4-238 : les proches calculés ne comptent pas, ils noieraient le frein sous leur nombre.
  const habitants = vivier.people.filter((p) => p.siteId === vivier.siteId && !p.isPlayer && !p.familyOnly);
  return { gens: habitants.length, partis: habitants.filter((p) => horsJeu[p.id] !== undefined).length };
}

/**
 * Réglage (V4-241) — Ceux qu'une intrigue en cours ôtera de la ville si elle
 * aboutit. L'épuisement les compte déjà : sans eux, deux intrigues mortelles
 * ouvertes juste sous le seuil menaient la ville au-delà du quart.
 */
export function departsAnnonces(actives: readonly Pick<IntrigueState, "templateKey" | "roles">[], gabaritDe: (cle: string) => IntrigueTemplate | null): Set<string> {
  const out = new Set<string>();
  for (const i of actives) {
    for (const e of gabaritDe(i.templateKey)?.outcomes.success ?? []) {
      if (e.kind !== "state" || e.state === "ruined") continue;
      const qui = i.roles[e.role];
      if (qui) out.add(qui);
    }
  }
  return out;
}

/** Les dernières intrigues nées que l'alternance regarde. */
export const FENETRE_DE_L_ALTERNANCE = 6;

/**
 * Réglage (V4-241) — L'alternance : quand plus de la moitié des dernières
 * intrigues nées dans la ville répondaient à un tort, le tort suivant laisse
 * passer un tirage au sort. Avec un catalogue dont presque chaque issue écrit
 * un tort, les suites l'emportaient (55 %) et la ville ne faisait plus que
 * ressasser. Le tort n'est pas perdu : il attend son tour.
 */
export function suitesTropNombreuses(deLaVille: readonly Pick<IntrigueState, "startedWeek" | "wrongId" | "houseTrigger">[]): boolean {
  const dernieres = [...deLaVille].sort((a, b) => b.startedWeek - a.startedWeek).slice(0, FENETRE_DE_L_ALTERNANCE);
  return dernieres.length === FENETRE_DE_L_ALTERNANCE && dernieres.filter((i) => i.wrongId !== undefined && !i.houseTrigger).length > FENETRE_DE_L_ALTERNANCE / 2;
}

/** Un gabarit qui ôte quelqu'un de la ville : une mort, une geôle, une disparition, une fuite, à une étape ou à la réussite. */
export function oteQuelquUn(t: IntrigueTemplate): boolean {
  return [...t.stages.flatMap((s) => s.effects), ...t.outcomes.success].some((e) => e.kind === "state" && e.state !== "ruined");
}

/** Les morts d'intrigue de la ville dans les cinquante-deux dernières semaines, lues dans la mémoire des torts. */
export function mortsDIntrigueDeLAnnee(bloc: WrongsBlockData, semaine: number): number {
  const dansLAnnee = (w: number | null) => w !== null && w > semaine - 52 && w <= semaine;
  const vivants = bloc.live.filter((t) => t.kind === "death" && t.cause.kind === "intrigue" && dansLAnnee(t.week)).map((t) => t.id);
  const passes = bloc.past.filter((t) => t.kind === "death" && t.cause.kind === "intrigue" && dansLAnnee(semaineDuTort(t.id))).map((t) => t.id);
  return new Set([...vivants, ...passes]).size;
}

export interface ReglageDeGermination {
  density: IntrigueDensity;
  population: number;
  semaine: number;
  /** La cible d'intrigues actives de la ville (`intrigueTarget`). */
  cible: number;
  /** Ceux qui mènent déjà une intrigue, ici ou ailleurs : une personne ne mène qu'une réponse à la fois. */
  occupes: ReadonlySet<string>;
  morts?: ReadonlySet<string>;
  mineurs?: ReadonlySet<string>;
  /** V4-238 — La maison de chacun : un tort légendaire est porté par la maison. */
  maisons?: Readonly<Record<string, string>>;
  joueurId?: string | null;
  /** Les morts d'intrigue de l'année (`mortsDIntrigueDeLAnnee`). */
  mortsDeLAnnee: number;
  /** La ville est épuisée (`villeEpuisee`) : elle a peur, quel que soit le compte des morts. */
  epuisee?: boolean;
  /** Les complices de l'auteur de chaque tort (identifiant du tort → personnes) : ils ne font pas chanter. */
  complices?: ReadonlyMap<string, ReadonlySet<string>>;
  renommeeDuJoueur?: BandeDeRenommee;
  gabarits?: readonly IntrigueTemplate[];
}

export interface IntrigueDeSuite {
  casting: IntrigueCasting;
  template: IntrigueTemplate;
  wrongId: string;
  porteurId: string;
  reponse: FollowUpAnswer;
  /** L'auteur est inconnu du porteur : l'intrigue commence par le chercher. */
  seeking: boolean;
}

export interface Germination {
  /** L'intrigue à ouvrir, ou rien. */
  nee: IntrigueDeSuite | null;
  /** Un tort aurait donné une intrigue, mais la borne est atteinte : rien ne se tire au sort cette semaine. */
  attend: boolean;
  /** Ceux qui fuient (réponse `flee`) : ils quittent la ville. */
  fuites: { wrongId: string; personId: string }[];
}

export const REPONSES_PAR_TORT = 4;

/** Un porteur peut-il (encore) répondre à ce tort ? */
export function peutRepondre(tort: Wrong, porteurId: string): boolean {
  // Quatre réponses au plus par tort (§12.1) : un tort qui les a eues ne fait plus rien naître.
  if (tort.answers.length >= REPONSES_PAR_TORT) return false;
  const siennes = tort.answers.filter((a) => a.carrierId === porteurId);
  if (siennes.length === 0) return true;
  if (siennes.length >= 2) return false;
  const derniere = siennes[siennes.length - 1]!;
  if (derniere.answer === "flee" || derniere.outcome === undefined || derniere.outcome === "succeeded") return false;
  // Une recherche abandonnée se rouvre quand il sait enfin (un témoin a parlé, un aveu).
  if (derniere.outcome === "abandoned") return tort.knownBy.includes(porteurId);
  return true;
}

/**
 * Le gabarit de suite d'une réponse, dans la bande de la gravité : seul un
 * tort `death` ouvre un gabarit dont l'issue tue, ou la colère d'un porteur
 * très impulsif, une fois sur cinq (§13.2). La peur (frein 4) ferme les
 * gabarits mortels.
 */
function gabaritDeLaReponse(gabarits: readonly IntrigueTemplate[], tort: Wrong, reponse: FollowUpAnswer, mortel: boolean): IntrigueTemplate | null {
  const candidats = gabarits.filter((t) => t.follows?.answer === reponse);
  if (mortel) {
    const tue = candidats.find((t) => isLethalTemplate(t));
    if (tue) return tue;
  }
  return candidats.find((t) => !isLethalTemplate(t) && t.follows!.wrongs.includes(tort.kind)) ?? null;
}

/**
 * La germination d'une semaine, d'après les torts de la ville (§18.2). Les
 * torts par poids décroissant ; pour chacun, ses trois premiers porteurs
 * libres, puis un témoin qui ferait chanter l'auteur. Le premier qui agit
 * ouvre l'intrigue de la semaine, si la borne le permet.
 *
 * Coût : linéaire dans le nombre de torts et de relations ; sous 2 ms pour
 * quarante torts vivants (test).
 */
export function germerDUnTort(torts: readonly Wrong[], vivier: CastPool, actives: readonly IntrigueState[], reglage: ReglageDeGermination, graine: number): Germination {
  const gabarits = reglage.gabarits ?? FOLLOW_UP_TEMPLATES;
  const gens = new Map(vivier.people.map((p) => [p.id, p]));
  const ville: VilleDuTort = { regime: vivier.regime, gens, ...(reglage.renommeeDuJoueur ? { renommeeDuJoueur: reglage.renommeeDuJoueur } : {}) };
  const liens = { relations: vivier.relations as readonly LienEcrit[], morts: reglage.morts ?? new Set<string>(), mineurs: reglage.mineurs ?? new Set<string>(), ...(reglage.maisons ? { maisons: reglage.maisons } : {}), joueur: reglage.joueurId ?? null };
  const suitesActives = actives.filter((s) => s.status === "active" && s.wrongId !== undefined && !s.houseTrigger).length;
  const actifs = actives.filter((s) => s.status === "active").length;
  const borne = suitesActives < BORNE_DES_SUITES[reglage.density] && actifs < reglage.cible + 1;
  const peur = reglage.epuisee === true || reglage.mortsDeLAnnee > seuilDeLaPeur(reglage.population);
  const fuites: Germination["fuites"] = [];
  const pris = new Set<string>();

  const ordre = torts
    .filter((t) => (t.status === "live" || t.status === "orphaned") && t.authorId !== null)
    .map((t) => ({ t, porteurs: porteursDuTort(t, liens, reglage.semaine) }))
    .sort((a, b) => (b.porteurs[0]?.poids ?? 0) - (a.porteurs[0]?.poids ?? 0) || a.t.id.localeCompare(b.t.id));

  /** Tente d'ouvrir le gabarit ; `attend` si la borne l'interdit. */
  const ouvrir = (tort: Wrong, porteurId: string, reponse: FollowUpAnswer, mortel: boolean, seeking: boolean): IntrigueDeSuite | "attend" | null => {
    const template = gabaritDeLaReponse(gabarits, tort, reponse, mortel);
    if (!template || !gens.has(tort.authorId!)) return null;
    if (!borne) return "attend";
    const casting = castIntrigue(template, vivier, deriveSeed(graine, "suite", tort.id, porteurId), {
      playerMayTakeRoles: false,
      busyInstigators: reglage.occupes,
      fixed: { [template.roles[0]!.key]: porteurId, [cleDeLaCible(template)]: tort.authorId! },
    });
    if (!casting) return null;
    return { casting, template, wrongId: tort.id, porteurId, reponse, seeking };
  };

  for (const { t: tort, porteurs } of ordre) {
    const regardes = porteurs.filter((p: Porteur) => p.poids > SEUIL_DE_REPONSE).slice(0, PORTEURS_REGARDES);
    for (const porteur of regardes) {
      const fiche = gens.get(porteur.id);
      if (!fiche || fiche.isPlayer || fiche.siteId !== vivier.siteId || porteur.attend) continue;
      if (reglage.occupes.has(porteur.id) || pris.has(porteur.id) || !peutRepondre(tort, porteur.id)) continue;
      const qui: PorteurQuiRepond = { ...fiche, poids: porteur.poids };
      const reponse = reponseAuTort(qui, tort, ville, graine);
      const seeking = reponse === "seek_author";
      let voulue: ReponseNotee = seeking ? reponseUneFoisTrouve(qui, tort, ville, graine) : (reponse as ReponseNotee);
      const colere = (fiche.poles.impulse_prudence ?? 0) > COLERE && deriveSeed(graine, "wrong:colere", tort.id, porteur.id) % 5 === 0;
      let mortel = voulue === "avenge" && (tort.kind === "death" || colere);
      // Frein 4 : la peur rabat une réponse mortelle sur la plainte ou la fuite.
      if (mortel && peur) {
        voulue = meilleure(noterLesReponses(qui, tort, ville), ["complain", "flee"], graineDeReponse(graine, tort, porteur.id)) ?? "nothing";
        mortel = false;
      }
      if (voulue === "nothing") continue;
      // Une ville épuisée ne se vide plus : on reste, et on se tait.
      if (voulue === "flee" && reglage.epuisee) continue;
      if (voulue === "flee") {
        // On ne fuit pas un auteur qu'on ne connaît pas.
        if (!seeking) {
          fuites.push({ wrongId: tort.id, personId: porteur.id });
          pris.add(porteur.id);
        }
        continue;
      }
      const ouverte = ouvrir(tort, porteur.id, voulue, mortel, seeking);
      if (ouverte === "attend") return { nee: null, attend: true, fuites };
      if (ouverte) return { nee: ouverte, attend: false, fuites };
    }
    // Personne ne répond : un témoin qui sait peut faire chanter l'auteur.
    const exclus = new Set([...porteurs.map((p) => p.id), ...(reglage.complices?.get(tort.id) ?? []), ...reglage.occupes, ...pris]);
    const temoin = temoinQuiFaitChanter(tort, vivier, exclus);
    if (temoin && peutRepondre(tort, temoin)) {
      const ouverte = ouvrir(tort, temoin, "blackmail", false, false);
      if (ouverte === "attend") return { nee: null, attend: true, fuites };
      if (ouverte) return { nee: ouverte, attend: false, fuites };
    }
  }
  return { nee: null, attend: false, fuites };
}

// ——— L'issue d'une intrigue de suite ———

/**
 * Comment finit une intrigue de suite qui arrive au bout de ses étapes sans
 * que personne l'arrête. La vengeance et le chantage aboutissent (le modèle
 * de toujours) ; la plainte aboutit d'après la légitimité et la corruption
 * du régime (règle par défaut du §19.3, tant que V4-47 n'est pas fait) ; le
 * prix du sang est refusé par un auteur qui pense d'abord à lui, ou bien
 * plus puissant que celui qui demande.
 */
export function issueDeLaSuite(state: IntrigueState, template: IntrigueTemplate, ville: VilleDuTort): "success" | "failure" {
  const answer = template.follows?.answer;
  const cible = state.roles[cleDeLaCible(template)] ?? null;
  const auteur = cible ? ville.gens.get(cible) : undefined;
  const instigateur = ville.gens.get(state.roles[template.roles[0]!.key] ?? "");
  if (answer === "complain") {
    const v = (k: RegimeAggregate) => ville.regime[k] ?? 0;
    const p = 0.5 + v("legitimacy") / 200 - v("corruption") / 200 - (estNotable(auteur) && v("corruption") > 30 ? 0.2 : 0);
    const tirage = new SeededRng(deriveSeed(state.seed, "jugement")).nextInt(10_000) / 10_000;
    return tirage < Math.max(0.1, Math.min(0.9, p)) ? "success" : "failure";
  }
  if (answer === "demand_redress" && auteur && !auteur.isPlayer) {
    const egoiste = (auteur.poles.altruism_selfishness ?? 0) < -20;
    const puissant = estNotable(auteur) && !estNotable(instigateur);
    return egoiste || puissant ? "failure" : "success";
  }
  return "success";
}

/**
 * Ce que le dénouement d'une intrigue de suite fait au tort dont elle naît
 * (§13.3, §18.3) :
 * - la réponse prend son issue (`answers[].outcome`) ;
 * - aboutie contre le vrai auteur : le tort passe à `avenged` (vengeance,
 *   plainte) ou `repaired` (prix du sang) ; contre un innocent, il reste ouvert ;
 * - échouée : le tort reste ; un prix du sang refusé multiplie son poids par 1,5 ;
 * - les torts que l'issue écrit (`nouveaux`) prennent ce tort pour cause, au rang suivant.
 *
 * Rend les nouveaux torts chaînés et le tort d'origine à jour (ou `null` s'il
 * n'est plus parmi les vivants).
 */
export function apresLeDenouement(
  bloc: WrongsBlockData,
  p: { state: IntrigueState; template: IntrigueTemplate; issue: "succeeded" | "thwarted" | "fizzled"; abandon?: boolean; intrigueId: string; semaine: number; nouveaux: readonly Wrong[] },
): { origine: Wrong | null; nouveaux: Wrong[] } {
  const wrongId = p.state.wrongId;
  const nouveaux = chainer(bloc, wrongId, p.nouveaux);
  const vivant = wrongId ? (bloc.live.find((t) => t.id === wrongId) ?? null) : null;
  if (!vivant) return { origine: null, nouveaux };

  const outcome = p.issue === "succeeded" ? "succeeded" : p.abandon ? "abandoned" : "failed";
  let origine: Wrong = { ...vivant, answers: vivant.answers.map((a) => (a.intrigueId === p.intrigueId && a.outcome === undefined ? { ...a, outcome } : a)) };
  const answer = p.template.follows?.answer;
  const cible = p.state.roles[cleDeLaCible(p.template)] ?? null;
  if (p.issue === "succeeded" && cible === vivant.authorId) {
    if (answer === "avenge" || answer === "complain") origine = eteindre(origine, "avenged", p.semaine);
    else if (answer === "demand_redress") origine = eteindre(origine, "repaired", p.semaine);
  } else if (p.issue === "thwarted" && answer === "demand_redress") {
    origine = { ...origine, aggravation: Math.min(2.25, (origine.aggravation ?? 1) * 1.5) };
  }
  return { origine, nouveaux };
}

/**
 * Les torts qu'écrit une intrigue de suite prennent pour cause le tort dont
 * elle naît, au rang suivant (§12.1), et sa gravité : la riposte vaut le tort,
 * sans le dépasser (§13.2). Une ruine rendue pour une ruine marquante est
 * marquante ; une plainte pour une gifle n'écrit qu'un tort notable.
 */
export function chainer(bloc: WrongsBlockData, wrongId: string | undefined, torts: readonly Wrong[]): Wrong[] {
  if (!wrongId) return [...torts];
  const vivant = bloc.live.find((t) => t.id === wrongId);
  const rang = vivant ? vivant.rank : Math.max(0, chaineDesTorts(bloc, wrongId).length - 1);
  return torts.map((t) => ({ ...t, ...(vivant ? { gravity: vivant.gravity } : {}), cause: { ...t.cause, wrongId }, rank: Math.min(20, rang + 1) }));
}

/** Note la réponse donnée sur le tort, à la naissance de l'intrigue : quatre au plus. */
export function noterLaReponse(tort: Wrong, reponse: { carrierId: string; answer: WrongAnswer; intrigueId?: string; week: number }): Wrong {
  if (tort.answers.length >= REPONSES_PAR_TORT) return tort;
  return { ...tort, answers: [...tort.answers, reponse] };
}
