import { z } from "zod";
import type { IntrigueEvent, IntrigueState, ResolvedEffect } from "./progress";
import type { IntrigueTemplate, RoleKind } from "./template";
import { habitantsDeLaRancune, type Grudge } from "./sifting";
import { eventsAt, type EventCity } from "../worldgen/events";
import type { RegimeValues } from "../worldgen/regime";
import { deriveSeed } from "../worldgen/seed";
import { habitantId } from "../family/links";

/**
 * V4-235 — La mémoire des torts (specs/intrigues.md §12 et §13, ADR 0184).
 *
 * Un tort est un fait daté : quelqu'un a subi quelque chose de quelqu'un.
 * Le moteur seul l'écrit, d'après ses propres faits (règle 9, ADR 0148) : un
 * état qu'une intrigue a voulu (une mort, une ruine, une geôle, une
 * disparition), un effet `wrong` d'un gabarit, une rancune que le tamis lit
 * dans la chronique. Le récit n'en crée jamais.
 *
 * Ce qui est stocké : le tort lui-même, dans le bloc `wrongs` de la ville de
 * la victime (réservé au MJ). Ce qui ne l'est pas (règle 16) : qui le porte
 * et avec quel poids, recalculés à chaque lecture par `porteursDuTort`.
 *
 * Module PUR, sans hasard : le même monde donne les mêmes torts.
 */

// ——— Les listes fermées ———

/** Les douze natures d'un tort (§12.2). */
export const WRONG_KINDS = [
  "death",
  "injury",
  "theft",
  "ruin",
  "humiliation",
  "betrayal",
  "abandonment",
  "imprisonment",
  "dishonor",
  "abduction",
  "dispossession",
  "broken_oath",
] as const;
export type WrongKind = (typeof WRONG_KINDS)[number];

/** Les mots des hauts faits (`DEED_GRAVITIES`), moins `mineur` : un fait mineur n'écrit pas de tort. */
export const WRONG_GRAVITIES = ["notable", "marquant", "legendaire"] as const;
export type WrongGravity = (typeof WRONG_GRAVITIES)[number];

/** D'où vient un tort. */
export const WRONG_CAUSES = ["intrigue", "deed", "city_event", "combat", "history", "threat"] as const;

/**
 * - `live` : vivant ; `orphaned` : l'auteur est mort d'autre chose, le tort vit encore, au tiers de son poids ;
 * - `repaired`, `avenged`, `faded` : éteint, il passe dans `past`.
 */
export const WRONG_STATUSES = ["live", "orphaned", "repaired", "avenged", "faded"] as const;
export type WrongStatus = (typeof WRONG_STATUSES)[number];

/** Les sept réponses à un tort (§13.2), choisies par `reponseAuTort` (V4-236, `germination.ts`). */
export const WRONG_ANSWERS = ["avenge", "seek_author", "complain", "demand_redress", "blackmail", "flee", "nothing"] as const;
export type WrongAnswer = (typeof WRONG_ANSWERS)[number];
/** V4-236 — Les réponses qui ouvrent un gabarit de suite (`follows.answer`). */
export const FOLLOW_UP_ANSWERS = ["avenge", "complain", "demand_redress", "blackmail"] as const;
export type FollowUpAnswer = (typeof FOLLOW_UP_ANSWERS)[number];
/** V4-236 — Comment une réponse a fini : aboutie, échouée, ou recherche abandonnée (douze semaines sans trouver). */
export const ANSWER_OUTCOMES = ["succeeded", "failed", "abandoned"] as const;

const zId = z.string().min(1).max(200);

export const zWrongCause = z.object({
  kind: z.enum(WRONG_CAUSES),
  /** L'intrigue, le haut fait, l'événement, le combat, l'entrée de la chronique, la menace. */
  id: zId,
  /** Le tort auquel celui-ci répond : c'est ce qui fait la chaîne. */
  wrongId: zId.optional(),
});

export const zWrong = z.object({
  /** Stable : `wrong:<semaine>:<victime>:<nature>`. */
  id: zId,
  kind: z.enum(WRONG_KINDS),
  gravity: z.enum(WRONG_GRAVITIES),
  /** La semaine de jeu (l'horloge des intrigues) ; négative pour un tort venu de l'histoire. */
  week: z.number().int(),
  /** Pour un tort ancien, son année au calendrier du monde. */
  year: z.number().int().optional(),
  /** La ville de la victime (la page qui porte le bloc). */
  siteId: zId,
  victimId: zId,
  victimHouseId: zId.optional(),
  /** Une personne, le personnage, ou `null` quand personne n'en est l'auteur (une menace : `threatId`). */
  authorId: zId.nullable(),
  /** La maison de l'auteur : un tort légendaire s'y reporte quand l'auteur meurt (§16.3). */
  authorHouseId: zId.optional(),
  threatId: zId.optional(),
  /**
   * Qui sait qui est l'auteur, l'auteur mis à part : douze au plus. Que le tort a eu
   * lieu, tous les porteurs le savent ; *qui* l'a commis, seulement ceux-là.
   * Jamais le personnage joué, jamais une victime morte.
   */
  knownBy: z.array(zId).max(12),
  cause: zWrongCause,
  /** La place dans la chaîne : 0 sans tort en cause, sinon le rang de sa cause plus un. */
  rank: z.number().int().min(0).max(20),
  status: z.enum(WRONG_STATUSES),
  /** La semaine où il a changé de statut. */
  statusWeek: z.number().int().optional(),
  /** Les réponses déjà données (V4-236) : quatre au plus ; un tort qui les a eues ne fait plus rien naître. */
  answers: z
    .array(z.object({ carrierId: zId, answer: z.enum(WRONG_ANSWERS), intrigueId: zId.optional(), week: z.number().int(), outcome: z.enum(ANSWER_OUTCOMES).optional() }))
    .max(4)
    .default([]),
  /** V4-236 — Un prix du sang refusé rend le tort plus lourd : ×1,5 par refus, deux fois au plus (§18.3). */
  aggravation: z.number().min(1).max(2.25).optional(),
  /**
   * V4-237 — Ceux qui ont vu l'acte sans savoir qui l'a commis : des figurants,
   * des témoins à qui le nom de l'auteur ne dit rien. Ils ne sont pas dans
   * `knownBy`, mais aident la recherche (§14).
   */
  seenBy: z.number().int().min(0).max(999).optional(),
  /** V4-237 — Un indice a été laissé (une arme, un objet reconnaissable) : la recherche en est plus facile (§14). */
  clue: z.boolean().optional(),
});
export type Wrong = z.infer<typeof zWrong>;

/** La forme courte d'un tort éteint : assez pour remonter une chaîne. */
export const zWrongTrace = z.object({
  id: zId,
  kind: z.enum(WRONG_KINDS),
  victimId: zId,
  authorId: zId.nullable(),
  cause: zWrongCause,
  status: z.enum(WRONG_STATUSES),
  /** La semaine de fin. */
  endedWeek: z.number().int(),
});
export type WrongTrace = z.infer<typeof zWrongTrace>;

export const LIVE_MAX = 40;
export const PAST_MAX = 60;

export const zWrongsBlockData = z.object({
  __v: z.literal(1),
  live: z.array(zWrong).max(LIVE_MAX),
  // Un bloc écrit sans `past` se relit sans casser.
  past: z.array(zWrongTrace).max(PAST_MAX).default([]),
});
export type WrongsBlockData = z.infer<typeof zWrongsBlockData>;

export const DEFAULT_WRONGS_BLOCK_DATA: WrongsBlockData = { __v: 1, live: [], past: [] };

// ——— Le poids et l'usure (§13.1) ———

const G: Record<WrongGravity, number> = { notable: 1, marquant: 2, legendaire: 3 };
/** Les demi-vies, en années. */
const DEMI_VIE: Record<WrongGravity, number> = { notable: 1, marquant: 10, legendaire: 30 };
const SEMAINES_PAR_AN = 52;
const RANG = 0.7;
/** Un porteur ne répond qu'au-dessus de ce poids (V4-236 le lit). */
export const SEUIL_DE_REPONSE = 0.5;
/** Sous ce poids, le tort s'éteint de lui-même (`faded`). */
export const SEUIL_D_EXTINCTION = 0.2;

/** L'usure : 0,5 ^ (âge du tort / demi-vie). 1 pour un tort de la semaine, jamais plus. */
export function usure(tort: Pick<Wrong, "gravity" | "week">, semaine: number): number {
  const ans = Math.max(0, semaine - tort.week) / SEMAINES_PAR_AN;
  return Math.pow(0.5, ans / DEMI_VIE[tort.gravity]);
}

/** Le poids du tort pour sa victime (lien 1) : gravité × usure × 0,7^rang, au tiers si l'auteur est mort, × l'aggravation d'un prix du sang refusé. */
export function poidsDuTort(tort: Pick<Wrong, "gravity" | "week" | "rank" | "status" | "aggravation">, semaine: number): number {
  const orphelin = tort.status === "orphaned" ? 1 / 3 : 1;
  return G[tort.gravity] * usure(tort, semaine) * Math.pow(RANG, tort.rank) * orphelin * (tort.aggravation ?? 1);
}

// ——— Qui porte un tort (§13.1) ———

/** Les liens qui font porter un tort, du plus fort au plus faible. */
export type LienDuPorteur = "victim" | "spouse" | "parent" | "child" | "loves" | "sibling" | "friend" | "serves" | "mentor" | "house" | "faction";

const L: Record<LienDuPorteur, number> = {
  victim: 1,
  spouse: 0.9,
  parent: 0.9,
  child: 0.9,
  loves: 0.8,
  sibling: 0.7,
  friend: 0.5,
  serves: 0.4,
  mentor: 0.4,
  house: 0.3,
  faction: 0.3,
};

export interface LienEcrit {
  from: string;
  type: string;
  to: string;
}

export interface LiensDuTort {
  /** Les relations écrites au wiki, et celles de la famille calculée quand V4-238 les donne. */
  relations: readonly LienEcrit[];
  /** Ceux qui ne vivent plus. */
  morts?: ReadonlySet<string>;
  /** Ceux qui n'ont pas encore l'âge adulte de leur espèce (V4-41) : ils portent et attendent. */
  mineurs?: ReadonlySet<string>;
  /** La maison de chacun (V4-239), quand elle est connue. */
  maisons?: Readonly<Record<string, string>>;
  /** Le personnage joué : il ne porte pas un tort pour le moteur, il en décide lui-même. */
  joueur?: string | null;
}

export interface Porteur {
  id: string;
  lien: LienDuPorteur;
  poids: number;
  /** Un enfant porte un tort et attend : aucune réponse avant l'âge adulte. */
  attend: boolean;
  /** Reçu d'un porteur mort, à demi-poids. */
  herite: boolean;
}

/** Ce que le candidat est pour la victime, d'après une relation écrite entre eux (`candidatEstSource` : il en est la source). */
function lienDe(type: string, candidatEstSource: boolean): LienDuPorteur | null {
  switch (type) {
    case "married_to":
    case "partner_of":
      return "spouse";
    case "parent_of":
      return candidatEstSource ? "parent" : "child";
    case "adopted_by":
      return candidatEstSource ? "child" : "parent";
    case "sibling_of":
    case "half_sibling_of":
      return "sibling";
    case "friend_of":
      return "friend";
    case "mentor_of":
      return "mentor";
    // Seul celui qui aime, ou qui sert, porte le tort de l'autre.
    case "loves":
      return candidatEstSource ? "loves" : null;
    case "serves":
      return candidatEstSource ? "serves" : null;
    default:
      return null;
  }
}

type Adjacence = Map<string, { autre: string; type: string; sortant: boolean }[]>;

function adjacence(relations: readonly LienEcrit[]): Adjacence {
  const adj: Adjacence = new Map();
  const ajoute = (k: string, v: { autre: string; type: string; sortant: boolean }) => {
    const l = adj.get(k);
    if (l) l.push(v);
    else adj.set(k, [v]);
  };
  for (const r of relations) {
    ajoute(r.from, { autre: r.to, type: r.type, sortant: true });
    ajoute(r.to, { autre: r.from, type: r.type, sortant: false });
  }
  return adj;
}

/** Les enfants de `id` : `id parent_of x`, ou `x adopted_by id`. */
function enfantsDe(id: string, adj: Adjacence): string[] {
  return (adj.get(id) ?? []).filter((e) => (e.type === "parent_of" && e.sortant) || (e.type === "adopted_by" && !e.sortant)).map((e) => e.autre);
}

/**
 * Qui porte un tort, trié par poids décroissant (puis par identifiant, pour
 * rester déterministe). Recalculé à chaque lecture, jamais stocké (règle 16).
 *
 * poids = G × L × U × 0,7^rang (au tiers si l'auteur est mort d'autre chose).
 * - La victime si elle vit, puis ses proches d'après les relations écrites.
 * - L'auteur et le personnage joué ne portent jamais le tort.
 * - Un proche mort ne porte rien ; un tort `marquant` ou `legendaire` passe
 *   alors à ses enfants, à demi-poids. C'est la seule façon dont un tort
 *   traverse une génération.
 * - Un enfant porte et attend (`attend`).
 *
 * Coût : linéaire dans le nombre de relations (une adjacence construite une fois).
 */
export function porteursDuTort(tort: Wrong, liens: LiensDuTort, semaine: number): Porteur[] {
  const base = poidsDuTort(tort, semaine);
  const morts = liens.morts ?? new Set<string>();
  const exclus = new Set([tort.authorId, liens.joueur].filter((x): x is string => typeof x === "string"));
  const meilleur = new Map<string, { lien: LienDuPorteur; l: number; herite: boolean }>();
  const propose = (id: string, lien: LienDuPorteur, l: number, herite: boolean) => {
    if (exclus.has(id) || id === tort.victimId) return;
    const deja = meilleur.get(id);
    if (!deja || l > deja.l) meilleur.set(id, { lien, l, herite });
  };

  const adj = adjacence(liens.relations);
  const victime = tort.victimId;
  // Les proches, d'après les relations écrites.
  const proches: { id: string; lien: LienDuPorteur }[] = [];
  for (const e of adj.get(victime) ?? []) {
    const lien = lienDe(e.type, !e.sortant);
    if (lien) proches.push({ id: e.autre, lien });
  }
  // La même faction : ceux qui sont `member_of` d'un groupe dont la victime est membre.
  const groupes = (adj.get(victime) ?? []).filter((e) => e.type === "member_of" && e.sortant).map((e) => e.autre);
  for (const g of groupes) for (const e of adj.get(g) ?? []) if (e.type === "member_of" && !e.sortant) proches.push({ id: e.autre, lien: "faction" });
  // La même maison.
  const maison = tort.victimHouseId ?? liens.maisons?.[victime];
  if (maison && liens.maisons) for (const [id, h] of Object.entries(liens.maisons)) if (h === maison) proches.push({ id, lien: "house" });

  const transmis = tort.gravity !== "notable";
  for (const p of proches) {
    if (!morts.has(p.id)) {
      propose(p.id, p.lien, L[p.lien], false);
      continue;
    }
    if (!transmis) continue;
    for (const enfant of enfantsDe(p.id, adj)) if (!morts.has(enfant)) propose(enfant, p.lien, L[p.lien] * 0.5, true);
  }

  const out: Porteur[] = [];
  // Un tort de mort dit lui-même que sa victime n'est plus (V4-237 : un meurtre du personnage n'a pas d'état d'intrigue qui le dise).
  if (tort.kind !== "death" && !morts.has(victime) && !exclus.has(victime)) out.push({ id: victime, lien: "victim", poids: base, attend: liens.mineurs?.has(victime) ?? false, herite: false });
  for (const [id, m] of meilleur) out.push({ id, lien: m.lien, poids: base * m.l, attend: liens.mineurs?.has(id) ?? false, herite: m.herite });
  return out.sort((a, b) => b.poids - a.poids || a.id.localeCompare(b.id));
}

// ——— Ce que devient un tort (§13.3) ———

/** Change le statut d'un tort. Un tort déjà éteint ne se rallume pas. */
export function eteindre(tort: Wrong, statut: Exclude<WrongStatus, "live">, semaine: number): Wrong {
  if (tort.status !== "live" && tort.status !== "orphaned") return tort;
  if (tort.status === statut) return tort;
  return { ...tort, status: statut, statusWeek: semaine };
}

const estVivant = (t: Wrong) => t.status === "live" || t.status === "orphaned";

function enTrace(t: Wrong, semaine: number): WrongTrace {
  return { id: t.id, kind: t.kind, victimId: t.victimId, authorId: t.authorId, cause: t.cause, status: t.status, endedWeek: t.statusWeek ?? semaine };
}

/** Verse les éteints dans `past`, borne `live` (les plus légers s'éteignent) et `past` (les plus anciens partent). */
function borner(bloc: WrongsBlockData, semaine: number): WrongsBlockData {
  let live = bloc.live.filter(estVivant);
  const past = [...bloc.past, ...bloc.live.filter((t) => !estVivant(t)).map((t) => enTrace(t, semaine))];
  if (live.length > LIVE_MAX) {
    const tries = [...live].sort((a, b) => poidsDuTort(a, semaine) - poidsDuTort(b, semaine) || a.id.localeCompare(b.id));
    const ecartes = new Set(tries.slice(0, live.length - LIVE_MAX).map((t) => t.id));
    for (const t of live.filter((x) => ecartes.has(x.id))) past.push(enTrace({ ...t, status: "faded", statusWeek: semaine }, semaine));
    live = live.filter((t) => !ecartes.has(t.id));
  }
  const pastBorne = past.length > PAST_MAX ? [...past].sort((a, b) => b.endedWeek - a.endedWeek || a.id.localeCompare(b.id)).slice(0, PAST_MAX) : past;
  return { __v: 1, live, past: pastBorne };
}

/**
 * Ajoute un tort au bloc de sa ville. Un tort déjà connu (même identifiant,
 * vivant ou éteint) ne s'ajoute pas deux fois. Le bloc reste borné : quarante
 * vivants, soixante éteints.
 */
export function ajouterAuBloc(bloc: WrongsBlockData, tort: Wrong, semaine: number = tort.week): WrongsBlockData {
  if (bloc.live.some((t) => t.id === tort.id) || bloc.past.some((t) => t.id === tort.id)) return bloc;
  return borner({ ...bloc, live: [...bloc.live, tort] }, semaine);
}

/**
 * L'entretien d'une semaine : un tort dont l'auteur est mort devient
 * `orphaned` (son poids tombe au tiers) ; un tort dont le poids est passé
 * sous 0,2 s'éteint (`faded`). Rend le bloc lui-même quand rien ne change,
 * pour que le serveur n'écrive rien.
 */
export function entretenirLeBloc(bloc: WrongsBlockData, semaine: number, morts: ReadonlySet<string> = new Set()): WrongsBlockData {
  // Un tort éteint ailleurs (une réparation) et resté parmi les vivants passe aussi dans `past`.
  let change = bloc.live.some((t) => !estVivant(t));
  const live = bloc.live.map((t) => {
    let u = t;
    if (u.status === "live" && u.authorId !== null && morts.has(u.authorId)) u = eteindre(u, "orphaned", semaine);
    if (poidsDuTort(u, semaine) < SEUIL_D_EXTINCTION) u = eteindre(u, "faded", semaine);
    if (u !== t) change = true;
    return u;
  });
  return change ? borner({ ...bloc, live }, semaine) : bloc;
}

/**
 * La chaîne des causes : le tort `id`, puis celui auquel il répond, et ainsi
 * de suite jusqu'au premier. Lit les vivants et les éteints ; s'arrête sur un
 * maillon absent (sorti du bloc) ou sur une boucle.
 */
export function chaineDesTorts(bloc: WrongsBlockData, id: string): (Wrong | WrongTrace)[] {
  const tous = new Map<string, Wrong | WrongTrace>([...bloc.past.map((t) => [t.id, t] as const), ...bloc.live.map((t) => [t.id, t] as const)]);
  const out: (Wrong | WrongTrace)[] = [];
  const vus = new Set<string>();
  let courant: string | undefined = id;
  while (courant && !vus.has(courant)) {
    const t = tous.get(courant);
    if (!t) break;
    out.push(t);
    vus.add(courant);
    courant = t.cause.wrongId;
  }
  return out;
}

/**
 * V4-241 — Le témoin parle (effet `reveal`, §18.3 `temoin_genant`) : pour
 * chaque tort vivant de l'auteur que ce témoin connaît, ceux qui le portent
 * apprennent qui l'a commis. Rend le bloc lui-même quand personne n'apprend rien.
 */
export function revelerLAuteur(bloc: WrongsBlockData, p: { temoin: string; auteur: string }, liens: LiensDuTort, semaine: number): WrongsBlockData {
  let change = false;
  const live = bloc.live.map((t) => {
    if (t.authorId !== p.auteur || !t.knownBy.includes(p.temoin)) return t;
    const apprennent = porteursDuTort(t, liens, semaine).map((x) => x.id).filter((id) => !t.knownBy.includes(id));
    if (apprennent.length === 0) return t;
    change = true;
    // Les porteurs les plus lourds d'abord : ce sont eux qui répondront.
    return { ...t, knownBy: [...t.knownBy, ...apprennent].slice(0, 12) };
  });
  return change ? { ...bloc, live } : bloc;
}

/** Un identifiant de tort, dont la victime a changé de nom (`wrong:<semaine>:<victime>:<nature>`). */
export function renommerLIdentifiantDuTort(id: string, sw: (id: string) => string): string {
  return renommerLIdentifiant(id, sw);
}

function renommerLIdentifiant(id: string, sw: (id: string) => string): string {
  const m = /^wrong:(-?\d+):(.+):([a-z_]+)$/.exec(id);
  return m ? `wrong:${m[1]}:${sw(m[2]!)}:${m[3]}` : id;
}

/**
 * Un tort dont des personnes ont changé d'identifiant (un notable devenu
 * page) : victime, auteur, témoins, porteurs des réponses, et les
 * identifiants de tort qui nomment la victime, le sien et celui de sa cause.
 */
export function renommerUnTort(t: Wrong, sw: (id: string) => string): Wrong {
  const cause = t.cause.wrongId ? { ...t.cause, wrongId: renommerLIdentifiant(t.cause.wrongId, sw) } : t.cause;
  return {
    ...t,
    id: renommerLIdentifiant(t.id, sw),
    victimId: sw(t.victimId),
    authorId: t.authorId === null ? null : sw(t.authorId),
    knownBy: t.knownBy.map(sw),
    cause,
    answers: t.answers.map((a) => ({ ...a, carrierId: sw(a.carrierId) })),
  };
}

/** Remplace des personnes par d'autres dans tout le bloc. Rend le bloc lui-même quand rien ne change. */
export function renommerLesPersonnes(bloc: WrongsBlockData, pages: ReadonlyMap<string, string>): WrongsBlockData {
  if (pages.size === 0) return bloc;
  const sw = (id: string) => pages.get(id) ?? id;
  const live = bloc.live.map((t) => renommerUnTort(t, sw));
  const past = bloc.past.map((t) => ({
    ...t,
    id: renommerLIdentifiant(t.id, sw),
    victimId: sw(t.victimId),
    authorId: t.authorId === null ? null : sw(t.authorId),
    cause: t.cause.wrongId ? { ...t.cause, wrongId: renommerLIdentifiant(t.cause.wrongId, sw) } : t.cause,
  }));
  const next = { ...bloc, live, past };
  return JSON.stringify(next) === JSON.stringify(bloc) ? bloc : next;
}

/**
 * V4-236 — Une intrigue née pendant le rattrapage porte un identifiant
 * provisoire, que le serveur remplace par sa fiche : dans la cause des torts
 * qu'elle a écrits et dans les réponses qui la nomment. V4-240 : une menace
 * née pendant le rattrapage, de même. Rend le bloc lui-même quand rien ne change.
 */
export function renommerLesIntrigues(bloc: WrongsBlockData, fiches: ReadonlyMap<string, string>): WrongsBlockData {
  if (fiches.size === 0) return bloc;
  const sw = (id: string) => fiches.get(id) ?? id;
  const cause = <C extends Wrong["cause"]>(c: C): C => ((c.kind === "intrigue" || c.kind === "threat") && fiches.has(c.id) ? { ...c, id: sw(c.id) } : c);
  const live = bloc.live.map((t) => ({ ...t, ...(t.threatId ? { threatId: sw(t.threatId) } : {}), cause: cause(t.cause), answers: t.answers.map((a) => (a.intrigueId && fiches.has(a.intrigueId) ? { ...a, intrigueId: sw(a.intrigueId) } : a)) }));
  const past = bloc.past.map((t) => ({ ...t, cause: cause(t.cause) }));
  const next = { ...bloc, live, past };
  return JSON.stringify(next) === JSON.stringify(bloc) ? bloc : next;
}

// ——— Ce qui écrit un tort (§12.2) ———

/** La semaine que dit un identifiant de tort ; `null` s'il n'en est pas un. */
export function semaineDuTort(id: string): number | null {
  const m = /^wrong:(-?\d+):/.exec(id);
  return m ? Number(m[1]) : null;
}

export const wrongId = (semaine: number, victime: string, nature: WrongKind) => `wrong:${semaine}:${victime}:${nature}`;

/** Les états voulus qui donnent un tort. `fled` n'en donne pas. */
const NATURE_DE_L_ETAT: Partial<Record<Extract<ResolvedEffect, { kind: "state" }>["state"], WrongKind>> = {
  dead: "death",
  ruined: "ruin",
  imprisoned: "imprisonment",
  missing: "abduction",
};

/** La victime ne sait pas qui l'a frappée quand elle est morte, enlevée, volée en secret ou jetée en prison sur dénonciation. */
const LA_VICTIME_IGNORE: ReadonlySet<WrongKind> = new Set(["death", "abduction", "theft", "imprisonment"]);

export interface DistributionDuTort {
  template: IntrigueTemplate;
  state: Pick<IntrigueState, "roles" | "siteId">;
  /** L'issue dont vient l'effet : une étape ou la réussite (l'instigateur l'a voulu), ou l'échec. */
  outcome: "stage" | "success" | "failure";
  /** La fiche de l'intrigue. */
  intrigueId: string;
  /** Le personnage joué : il n'entre jamais dans `knownBy`. */
  playerId?: string | null;
}

function porteurDuRole(template: IntrigueTemplate, roles: Record<string, string | null>, kinds: readonly RoleKind[], sauf: string): string | null {
  for (const role of template.roles) {
    if (!kinds.includes(role.kind)) continue;
    const id = roles[role.key] ?? null;
    if (id && id !== sauf) return id;
  }
  return null;
}

/**
 * Le tort qu'un effet d'intrigue écrit, ou `null`.
 *
 * - Un état `dead`, `ruined`, `imprisoned`, `missing` voulu par une étape ou
 *   par la réussite : la victime est la personne touchée, l'auteur
 *   l'instigateur, la gravité `marquant`. L'instigateur touché par sa propre
 *   intrigue n'est pas une victime.
 * - À l'échec, seule une mort écrit un tort : l'auteur est la cible ou la
 *   victime de l'intrigue qui l'a causée (le maître chanteur tué par celui
 *   qu'il faisait chanter, le proche tué par la menace). Une geôle ou une
 *   fuite à l'échec est la justice, pas un tort.
 * - Un effet `wrong` dit lui-même sa nature, sa victime et son auteur ;
 *   gravité `notable` par défaut.
 *
 * `knownBy` : les complices et les témoins distribués, et la victime vivante
 * qui a vu qui l'a frappée. Jamais l'auteur (il le sait), jamais le
 * personnage joué. Sans complice ni témoin, l'auteur d'une mort est inconnu de tous.
 */
export function tortDeLEffet(effet: ResolvedEffect, d: DistributionDuTort, semaine: number): Wrong | null {
  const instigateur = d.state.roles[d.template.roles[0]!.key] ?? null;
  let nature: WrongKind;
  let victime: string;
  let auteur: string | null;
  let gravite: WrongGravity;
  if (effet.kind === "state") {
    const n = NATURE_DE_L_ETAT[effet.state];
    if (!n) return null;
    if (d.outcome === "failure" && effet.state !== "dead") return null;
    nature = n;
    victime = effet.person;
    auteur = d.outcome === "failure" ? porteurDuRole(d.template, d.state.roles, ["target", "victim"], victime) : instigateur;
    gravite = "marquant";
  } else if (effet.kind === "wrong") {
    nature = effet.wrong;
    victime = effet.victim;
    auteur = effet.author;
    gravite = effet.gravity ?? "notable";
  } else {
    return null;
  }
  if (!auteur || auteur === victime) return null;

  const temoins = d.template.roles
    // V4-239 : une querelle de maison se fait au grand jour, la maison visée sait qui la mène.
    .filter((r) => r.kind === "accomplice" || r.kind === "witness" || (d.template.opensOn !== undefined && r.kind === "target"))
    .map((r) => d.state.roles[r.key] ?? null)
    .filter((id): id is string => id !== null);
  const victimeSait = d.template.opensOn !== undefined || !LA_VICTIME_IGNORE.has(nature);
  const knownBy = [...new Set([...(victimeSait ? [victime] : []), ...temoins])].filter((id) => id !== auteur && id !== d.playerId).slice(0, 12);

  return {
    id: wrongId(semaine, victime, nature),
    kind: nature,
    gravity: gravite,
    week: semaine,
    siteId: d.state.siteId,
    victimId: victime,
    authorId: auteur,
    knownBy,
    cause: { kind: "intrigue", id: d.intrigueId },
    rank: 0,
    status: "live",
    answers: [],
  };
}

/**
 * Les torts d'un événement d'intrigue, dans l'ordre de ses effets. Une
 * intrigue éteinte d'elle-même (`fizzled`) n'écrit rien.
 */
export function tortsDeLEvenement(event: IntrigueEvent, state: IntrigueState, template: IntrigueTemplate, intrigueId: string, playerId: string | null = null): Wrong[] {
  if (event.kind === "fizzled") return [];
  const outcome = event.kind === "succeeded" ? "success" : event.kind === "thwarted" ? "failure" : "stage";
  const out: Wrong[] = [];
  for (const e of event.effects) {
    const t = tortDeLEffet(e, { template, state, outcome, intrigueId, playerId }, event.week);
    if (t && !out.some((x) => x.id === t.id)) out.push(t);
  }
  return out;
}

/**
 * Les rancunes du tamis (`siftGrudges`) deviennent des torts anciens : une
 * dépossession, légendaire, venue de l'histoire, portée par la maison déchue.
 * La victime et l'auteur sont les deux habitants calculés de la rancune
 * (`grudgeNotables`), avec les mêmes identifiants. Seules les rancunes de
 * cette ville comptent, et seulement celles que l'usure n'a pas encore
 * éteintes (un tort légendaire passe sous 0,2 vers cent dix-sept ans).
 */
export function tortsDesRancunes(grudges: readonly Grudge[], ville: { cityId: string; siteId: string | undefined }, presentYear: number, semaine: number): Wrong[] {
  if (!ville.siteId) return [];
  const out: Wrong[] = [];
  for (const g of grudges) {
    if (g.exileSiteId !== ville.siteId) continue;
    const { heir, envoy } = habitantsDeLaRancune(g, ville.cityId);
    // La semaine 0 est le début de la partie, l'année du présent de l'histoire : la date reste stable d'un passage à l'autre.
    const week = -Math.max(0, presentYear - g.sinceYear) * SEMAINES_PAR_AN;
    const tort: Wrong = {
      id: wrongId(week, heir, "dispossession"),
      kind: "dispossession",
      gravity: "legendaire",
      week,
      year: g.sinceYear,
      siteId: ville.cityId,
      victimId: heir,
      victimHouseId: g.seeker.id,
      authorId: envoy,
      authorHouseId: g.target.id,
      knownBy: [heir],
      cause: { kind: "history", id: g.sourceId },
      rank: 0,
      status: "live",
      answers: [],
    };
    if (poidsDuTort(tort, semaine) < SEUIL_D_EXTINCTION || out.some((t) => t.id === tort.id)) continue;
    out.push(tort);
  }
  return out;
}

// ——— Les événements de la ville (V4-238, §12.2) ———

/**
 * Les crimes de la ville qui laissent un tort : ceux d'une gravité de 2 au
 * moins qui ont une victime et un coupable. Le seul aujourd'hui : le
 * cambriolage (un vol). Le vol à la tire, la rixe sont mineurs (gravité 1) ;
 * le marché noir n'a pas de victime ; un incendie ou une émeute n'a pas
 * d'auteur à qui répondre.
 */
const CRIMES_QUI_FONT_TORT: Readonly<Record<string, WrongKind>> = { cambriolage: "theft" };
const TYPES_DES_CRIMES = new Set(Object.keys(CRIMES_QUI_FONT_TORT));

/**
 * Les torts des crimes de la ville pendant ces semaines, tirés comme le jeu
 * les tire heure par heure (`eventsAt`, mêmes identifiants) : la victime est
 * un habitant tiré à graine fixe (`deriveSeed(ville, "event_victim", id de
 * l'événement)`), le coupable celui de l'événement. Personne ne sait qui l'a
 * fait (`knownBy` vide) : la victime cherche d'abord (§13.2). Un tort par
 * événement ; le serveur les ajoute au bloc par `ajouterAuBloc`.
 *
 * Coût : 168 heures × 1 type par semaine ; sous 1 ms la semaine.
 */
export function tortsDesCrimesDeLaVille(city: EventCity, cityId: string, semaines: readonly { week: number; regime: RegimeValues }[]): Wrong[] {
  const out: Wrong[] = [];
  for (const { week, regime } of semaines) {
    for (let d = 1; d <= 7; d++) {
      const day = week * 7 + d;
      for (let hour = 0; hour < 24; hour++) {
        for (const ev of eventsAt(city, regime, day, hour, TYPES_DES_CRIMES)) {
          const kind = CRIMES_QUI_FONT_TORT[ev.key];
          if (!kind || ev.culpritSeed === undefined) continue;
          const victimId = habitantId(cityId, deriveSeed(city.seed, "event_victim", ev.id));
          out.push({
            id: wrongId(week, victimId, kind),
            kind,
            gravity: "notable",
            week,
            siteId: cityId,
            victimId,
            authorId: habitantId(cityId, ev.culpritSeed),
            knownBy: [],
            cause: { kind: "city_event", id: ev.id },
            rank: 0,
            status: "live",
            answers: [],
          });
        }
      }
    }
  }
  return out;
}
