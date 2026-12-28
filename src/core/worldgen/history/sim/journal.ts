import type { HistoryEvent } from "../simulate";
import type { GenreDeFait } from "./faits";

/**
 * V3.2-186 — Le journal de la simulation : chaque événement daté, avec son
 * importance (ce qui résiste au plafond, puis au tamis de V3.2-193) et, quand
 * le moteur la connaît, sa cause structurée. La cause est un fait, jamais une
 * phrase : l'explication rédigée viendra après coup (spec §3, principe 2).
 */
export type Cause =
  | { kind: "voisinage" }
  /**
   * V3.2-187 (spec §12.5) — ce qui a affamé une région : le terme de perte le
   * plus lourd (`part` : sa part de la perte, 0 à 1) et les événements dont la
   * famine découle (`because`, leurs identifiants `eventId`).
   */
  | { kind: "secheresse" | "eruption" | "froid" | "pluies" | "sauterelles"; part: number; because: string[] }
  /** V3.2-188 — une crue (la pluie de l'année), un incendie (la sécheresse en cours), une épidémie (ce qui pesait à sa naissance). */
  | { kind: "pluie" | "densite" | "famine" | "guerre"; because: string[] }
  /** V3.2-189 — une fondation : la pression d'une ville mère, ou la date limite du plan ; `because` : la fondation de la ville mère. */
  | { kind: "pression" | "limite" | "depart"; because: string[] }
  /** V3.2-190 — un âge d'or (la paix, le commerce) ou une crise (la guerre, la famine, le commerce perdu). */
  | { kind: "paix" | "commerce"; because: string[] }
  /** V3.2-191 — une guerre déclarée : le facteur le plus lourd ; pour une rancune, les paix qui l'ont fait naître. */
  | { kind: "rapport_de_force" | "rancune" | "disette" | "hostilite" | "expansion"; because: string[] }
  /** V3.2-192 — un fait du règlement final ; `because` : la rancune ou la guerre qui le rend plausible. */
  | { kind: "reglement"; because: string[] }
  /**
   * V4-223 — ce qui a vidé une ville ou chassé un exode, relié après coup au
   * fléau que le moteur a noté (`relierLesCauses`) : une épidémie,
   * l'oppression, le surpeuplement, une catastrophe, ou le déclin sans fléau.
   */
  | { kind: "epidemie" | "oppression" | "surpeuplement" | "catastrophe" | "declin"; because: string[] }
  /** V4-220 (spec §13.8) — un fait de la partie : le personnage, ou la vie d'une ville qu'il a vue ; `because` : le fait (`genre:année:sujet`). */
  | { kind: "personnage" | "vie_du_monde"; because: string[] }
  /** V4-214 — ce qui a perdu une route : la ruine d'un de ses bouts (`because` : cette ruine). */
  | { kind: "ruine"; because: string[] }
  /** V4-216 — ce qui jette des gens sur les routes : la paix qui licencie, une route riche et mal gardée ; et la bande qui fonde un État. */
  | { kind: "licenciement" | "route_mal_gardee" | "bande"; because: string[] };

/**
 * V3.2-187 (spec §12.5) — l'identifiant stable d'un événement,
 * `genre:année:sujet`. Même monde, même graine : mêmes identifiants. La frise
 * le reprend (`history:` devant).
 */
export function eventId(kind: HistoryEvent["kind"], year: number, subject: string): string {
  return `${kind}:${year}:${subject}`;
}

/** L'identifiant d'un événement du journal. */
export function idOf(event: HistoryEvent): string {
  switch (event.kind) {
    case "founding":
    case "refounding":
    case "ruin":
      return eventId(event.kind, event.year, event.siteId);
    case "exodus":
      return eventId(event.kind, event.year, `${event.regionId}:${event.reason}`);
    case "war":
    case "war_end":
      return eventId(event.kind, event.year, [...event.attackers, ...event.defenders].join("+"));
    case "town_taken":
    case "rallying":
    case "independence":
      return eventId(event.kind, event.year, event.siteId);
    case "treaty":
    case "uprising":
      return eventId(event.kind, event.year, `${event.fromStateId}>${event.toStateId}:${event.siteIds[0] ?? ""}`);
    case "capital_moved":
    case "state_fall":
      return eventId(event.kind, event.year, event.stateId);
    case "ruler_death":
      return eventId(event.kind, event.year, `${event.stateId}:${event.rulerOrdinal}`);
    case "eruption":
      return eventId(event.kind, event.year, event.volcanoId);
    case "drought":
    case "famine":
    case "flood":
    case "earthquake":
    case "locusts":
    case "storm":
      return eventId(event.kind, event.year, event.regionId);
    case "fire":
      return eventId(event.kind, event.year, event.siteId);
    case "epidemic":
      return eventId(event.kind, event.year, event.originSiteId);
    case "economic_era":
    case "state_birth":
      return eventId(event.kind, event.year, event.stateId);
    case "climate_era":
      return eventId(event.kind, event.year, event.tone);
    case "state_religion":
      return eventId(event.kind, event.year, event.stateId);
    case "schism":
      return eventId(event.kind, event.year, event.religionId);
    case "played_fact":
      return event.factId;
    case "road_built":
    case "road_lost":
      return eventId(event.kind, event.year, event.siteIds.join("|"));
    case "fair_founded":
    case "fair_lost":
    case "band":
      return eventId(event.kind, event.year, event.siteId);
  }
}

/**
 * V3.2-187 (spec §12.10) — la famille d'un événement. Le tamis de V3.2-193
 * (`tamis.ts`) n'en laisse aucune dépasser 30 % de la frise.
 */
export type Famille = "climat" | "catastrophes" | "population" | "economie" | "politique" | "fondations" | "regnes";

const FAMILLE_D_UN_FAIT: Readonly<Record<GenreDeFait, Famille>> = {
  mort_de_notable: "regnes",
  reserves_detruites: "catastrophes",
  richesse_deplacee: "economie",
  bande_touchee: "politique",
  captifs_liberes: "population",
  choc_de_regime: "economie",
  fleau_porte: "catastrophes",
  haut_fait: "politique",
};

export function familleOf(event: HistoryEvent): Famille {
  switch (event.kind) {
    case "climate_era":
    case "drought":
    case "famine":
      return "climat";
    case "eruption":
    case "flood":
    case "earthquake":
    case "locusts":
    case "storm":
    case "fire":
    case "epidemic":
      return "catastrophes";
    case "war":
      return "politique";
    case "economic_era":
    case "road_built":
    case "road_lost":
    case "fair_founded":
    case "fair_lost":
      return "economie";
    case "state_birth":
    case "war_end":
    case "town_taken":
    case "capital_moved":
    case "state_fall":
    case "treaty":
    case "rallying":
    case "independence":
    case "uprising":
    case "band":
      return "politique";
    case "founding":
    case "refounding":
      return "fondations";
    case "ruin":
    case "exodus":
      return "population";
    case "ruler_death":
      return "regnes";
    // V3.2-199 — les religions comptent avec la politique (le tamis n'a pas de famille à elles).
    case "state_religion":
    case "schism":
      return "politique";
    case "played_fact":
      return FAMILLE_D_UN_FAIT[event.fact];
  }
}

export type SimEvent = HistoryEvent & { importance: number; cause?: Cause };

/** Une guerre que la carte impose vaut le maximum (lignes directrices de V3.2-193). */
export const IMPORTANCE_MAX = 10;

/**
 * V3.2-193 — ce que l'importance lit de l'état au moment où l'événement
 * s'écrit : la population d'une ville (pour compter les morts d'une
 * catastrophe), les capitales du moment, les cités et les États de la carte.
 * Sans contexte (tests), seuls les chiffres de l'événement comptent.
 */
export interface ContexteImportance {
  presentYear: number;
  population(siteId: string): number;
  estCapitale(siteId: string): boolean;
  estCite(siteId: string): boolean;
  etatDeLaCarte(stateId: string): boolean;
}

/** Les États et les villes qu'un événement met en cause : l'importance (rang) et le tamis (couverture par sujet) les lisent. */
export function sujetsDe(event: HistoryEvent): { etats: string[]; villes: string[] } {
  switch (event.kind) {
    case "founding":
    case "refounding":
    case "ruin":
      return { etats: event.stateId === null ? [] : [event.stateId], villes: [event.siteId] };
    case "war":
      return { etats: [...event.attackers, ...event.defenders], villes: [] };
    case "war_end":
      return { etats: [...event.attackers, ...event.defenders], villes: event.siteIds };
    case "town_taken":
      return { etats: [event.fromStateId, event.toStateId], villes: [event.siteId] };
    case "capital_moved":
      return { etats: [event.stateId], villes: [event.fromSiteId, event.toSiteId] };
    case "state_fall":
    case "ruler_death":
    case "economic_era":
      return { etats: [event.stateId], villes: [] };
    case "state_birth":
      return { etats: event.fromStateId === null ? [event.stateId] : [event.stateId, event.fromStateId], villes: [event.capitalSiteId] };
    case "treaty":
    case "uprising":
      return { etats: [event.fromStateId, event.toStateId], villes: event.siteIds };
    case "rallying":
      return { etats: [event.toStateId], villes: [event.siteId] };
    case "independence":
      return { etats: [event.fromStateId], villes: [event.siteId] };
    case "fire":
      return { etats: [], villes: [event.siteId] };
    case "epidemic":
      return { etats: [], villes: [event.originSiteId, ...event.siteIds.filter((id) => id !== event.originSiteId)] };
    case "exodus":
      return { etats: [], villes: event.toSiteIds };
    case "eruption":
    case "drought":
    case "famine":
    case "flood":
    case "earthquake":
    case "locusts":
    case "storm":
      return { etats: [], villes: event.siteIds };
    case "climate_era":
      return { etats: [], villes: [] };
    case "state_religion":
      return { etats: [event.stateId], villes: [] };
    case "schism":
      return { etats: [event.stateId], villes: event.siteIds };
    case "road_built":
    case "road_lost":
      return { etats: event.stateIds, villes: event.siteIds };
    case "fair_founded":
    case "fair_lost":
      return { etats: event.stateId === null ? [] : [event.stateId], villes: [event.siteId] };
    case "band":
      return { etats: event.stateId === null ? [] : [event.stateId], villes: [event.siteId, ...event.linkedSiteIds] };
    case "played_fact":
      return { etats: event.stateId === null ? [] : [event.stateId], villes: event.siteId === null ? [] : [event.siteId] };
  }
}

/** Les morts qu'un événement compte, quand il les connaît : l'épidémie les écrit, une catastrophe donne sa part de morts. */
function mortsDe(event: HistoryEvent, ctx: ContexteImportance | undefined): number {
  if (event.kind === "epidemic") return event.deaths;
  if (ctx === undefined) return 0;
  if (event.kind === "fire") return event.deathShare * ctx.population(event.siteId);
  if (event.kind === "flood" || event.kind === "earthquake" || event.kind === "locusts" || event.kind === "storm") {
    return event.deathShare * event.siteIds.reduce((n, id) => n + ctx.population(id), 0);
  }
  return 0;
}

/** Les villes touchées : un âge du climat les touche toutes. */
function villesTouchees(event: HistoryEvent): number {
  if (event.kind === "climate_era") return Number.POSITIVE_INFINITY;
  if (event.kind === "epidemic") return event.siteCount;
  return sujetsDe(event).villes.length;
}

/** La durée en années ; ce qui dure encore au présent compte jusqu'au présent. */
function dureeDe(event: HistoryEvent, presentYear: number | undefined): number {
  if (event.kind === "war_end") return event.year - event.warYear;
  if ("endYear" in event) return (event.endYear ?? presentYear ?? event.year) - event.year;
  return 0;
}

/** Ce qui change la carte : une ville change de maître, un État naît ou meurt, une ville se vide ou renaît. */
function rompt(event: HistoryEvent): boolean {
  switch (event.kind) {
    case "town_taken":
    case "state_birth":
    case "state_fall":
    case "ruin":
    case "refounding":
    case "capital_moved":
    case "rallying":
    case "independence":
      return true;
    case "treaty":
    case "uprising":
    case "war_end":
      return event.siteIds.length > 0;
    default:
      return false;
  }
}

/**
 * V3.2-193 (lignes directrices) — l'importance, de 0 à 10, calculée à
 * l'écriture à partir de chiffres, jamais d'un genre seul :
 * `log10(1 + morts)` + villes touchées (1 point pour 5, au plus 2) + rang
 * (2 si une capitale ou un État de la carte est en cause, 1 pour une cité)
 * + durée (1 point pour 5 ans, au plus 2) + rupture (2 pour ce qui change la
 * carte), bornée à 10. Une guerre imposée par la carte vaut 10.
 */
export function importanceOf(event: HistoryEvent, ctx?: ContexteImportance): number {
  if (event.kind === "war" && event.imposed) return IMPORTANCE_MAX;
  // V4-220 — un fait de la partie : ce qu'il a changé, jamais assez pour être su partout (`IMPORTANCE_PUBLIQUE`).
  if (event.kind === "played_fact") return event.fact === "haut_fait" ? 6 : Math.round((2 + 4 * Math.min(1, Math.abs(event.force))) * 100) / 100;
  // V4-214 — un chemin compte par ses deux bouts, jamais plus : une route de plus ne vaut pas une ville prise.
  if (event.kind === "road_built" || event.kind === "road_lost") {
    const deux = event.siteIds.every((id) => ctx?.estCapitale(id));
    return deux ? 2 : event.siteIds.some((id) => ctx?.estCapitale(id)) ? 1 : 0.5;
  }
  // V4-215 — une foire est l'affaire de sa ville : un peu plus dans une cité.
  if (event.kind === "fair_founded" || event.kind === "fair_lost") return ctx?.estCapitale(event.siteId) ? 2 : ctx?.estCite(event.siteId) ? 1.5 : 1;
  // V4-216 — une bande compte par son plus grand effectif et par sa fin : un repris de justice de plus ne vaut pas une guerre, un seigneur né de la route, si.
  if (event.kind === "band") return Math.round(((event.end === "seigneur" ? 3 : 0) + Math.min(3, event.size / 60) + (ctx?.estCapitale(event.siteId) ? 1 : 0)) * 100) / 100;
  const { etats, villes } = sujetsDe(event);
  const morts = Math.log10(1 + Math.max(0, mortsDe(event, ctx)));
  const touchees = Math.min(2, villesTouchees(event) / 5);
  const capitaleOuCarte =
    (event.kind === "founding" && event.isStateFounding) ||
    (ctx !== undefined && (etats.some((id) => ctx.etatDeLaCarte(id)) || villes.some((id) => ctx.estCapitale(id))));
  const rang = capitaleOuCarte ? 2 : ctx !== undefined && villes.some((id) => ctx.estCite(id)) ? 1 : 0;
  const duree = Math.min(2, dureeDe(event, ctx?.presentYear) / 5);
  const rupture = rompt(event) ? 2 : 0;
  return Math.min(IMPORTANCE_MAX, Math.round((morts + touchees + rang + duree + rupture) * 100) / 100);
}

/**
 * V4-220 — les faits de la partie qui ont leur entrée de frise : des greniers
 * détruits, la mort d'un notable, un haut fait. Un souverain mort a déjà
 * l'avènement qui le suit, un fléau porté a son épidémie ; l'argent et les
 * chocs de régime restent au journal.
 */
export function seRaconte(event: HistoryEvent): boolean {
  if (event.kind !== "played_fact") return false;
  return event.fact === "reserves_detruites" || (event.title !== null && (event.fact === "haut_fait" || (event.fact === "mort_de_notable" && event.rank !== "souverain")));
}

/** L'événement tel que la chronique le rend : sans importance ni cause. */
export function toHistoryEvent(event: SimEvent): HistoryEvent {
  const copy: Partial<SimEvent> = { ...event };
  delete copy.importance;
  delete copy.cause;
  return copy as HistoryEvent;
}

export interface CenturySummary {
  /** Première année du siècle simulé (le premier commence à l'année de départ). */
  from: number;
  /** Dernière année, incluse. */
  to: number;
  total: number;
  byKind: Partial<Record<SimEvent["kind"], number>>;
}

/** Le journal siècle par siècle, pour l'aperçu (`npm run apercu:histoire`). Chaque siècle a sa ligne, même vide. */
export function summarizeByCentury(journal: readonly SimEvent[], startYear: number, presentYear: number): CenturySummary[] {
  const out: CenturySummary[] = [];
  for (let from = startYear; from < presentYear; from += 100) {
    out.push({ from, to: Math.min(from + 99, presentYear), total: 0, byKind: {} });
  }
  for (const event of journal) {
    const row = out[Math.min(out.length - 1, Math.max(0, Math.floor((event.year - startYear) / 100)))];
    if (!row) continue;
    row.total += 1;
    row.byKind[event.kind] = (row.byKind[event.kind] ?? 0) + 1;
  }
  return out;
}

/** V3.2-196 — dès cette importance (une guerre, un avènement, une chute), un événement d'après le présent se sait partout. */
export const IMPORTANCE_PUBLIQUE = 8;

/**
 * V3.2-196 (spec §8, lignes directrices) — qui sait un événement d'après le
 * présent : public si le personnage peut l'avoir appris (il touche l'État où
 * il se trouve, une ville qu'il connaît à moins de trois liens, ou il pèse
 * `IMPORTANCE_PUBLIQUE` et plus), réservé au MJ sinon. Un événement public
 * arrive au récit comme une nouvelle, pas comme un fait su à l'instant.
 */
export function visibiliteApres(event: SimEvent, ici: { etat: string | null; villesConnuesProches: ReadonlySet<string> }): "public" | "gm" {
  if (event.importance >= IMPORTANCE_PUBLIQUE) return "public";
  const { etats, villes } = sujetsDe(event);
  if (ici.etat !== null && etats.includes(ici.etat)) return "public";
  return villes.some((v) => ici.villesConnuesProches.has(v)) ? "public" : "gm";
}

/**
 * V4-223 (spec §13.1, ticket V4-223) — l'index du journal par identifiant,
 * construit une fois par l'appelant, hors du pas annuel.
 */
export function indexDuJournal(journal: readonly SimEvent[]): Map<string, SimEvent> {
  const index = new Map<string, SimEvent>();
  for (const event of journal) index.set(idOf(event), event);
  return index;
}

/** Un maillon de la chaîne des causes : l'événement, et sa distance à celui d'où l'on part (0). */
export interface Maillon {
  id: string;
  kind: SimEvent["kind"];
  year: number;
  profondeur: number;
}

/**
 * V4-223 — la chaîne des causes d'un événement : il remonte `cause.because`
 * d'événement en événement, jusqu'à `profondeur` causes au-dessus de lui
 * (« la ville est désertée ← la famine ← la sécheresse »). L'arbre est rendu
 * à plat, l'événement de départ d'abord, chaque cause juste après celle
 * qu'elle explique. Un identifiant absent de l'index (un événement tombé au
 * tamis, un fait d'avant le journal) arrête sa branche sans erreur ; une
 * cause déjà vue n'est pas répétée. Pure.
 */
export function chaineDesCauses(index: ReadonlyMap<string, SimEvent>, id: string, profondeur = 3): Maillon[] {
  const out: Maillon[] = [];
  const vus = new Set<string>();
  const visiter = (courant: string, niveau: number): void => {
    const event = index.get(courant);
    if (event === undefined || vus.has(courant)) return;
    vus.add(courant);
    out.push({ id: courant, kind: event.kind, year: event.year, profondeur: niveau });
    if (niveau >= profondeur || event.cause === undefined || !("because" in event.cause)) return;
    for (const parent of event.cause.because) visiter(parent, niveau + 1);
  };
  visiter(id, 0);
  return out;
}

/** Ce que `relierLesCauses` doit savoir du monde : la région et l'État de la carte de chaque ville. */
export interface CartePourLesCauses {
  regionDe(siteId: string): string | undefined;
  etatDe(siteId: string): string | null;
  /** Les villes d'une région. */
  villesDe(regionId: string): readonly string[];
}

/** Les fléaux d'une ville que `reason` peut nommer, du genre du journal. */
const GENRES_DE_CATASTROPHE = new Set<string>(["flood", "earthquake", "fire", "locusts", "storm", "eruption"]);

/**
 * V4-223 — relie après coup les ruines et les exodes au fléau dont le moteur
 * a noté le genre (`reason`) : la famine, l'épidémie ou la catastrophe qui a
 * touché la ville (ou la région de l'exode), la guerre de son État. Une ville
 * vidée dans la fenêtre de convergence (`exode`) a pour cause le plan
 * (`limite`), sans cause au-dessus. Le moteur ne change pas : seul le journal
 * gagne la cause qui lui manquait. Une seule passe, après la simulation, hors
 * du pas annuel ; les événements touchés sont remplacés dans le tableau.
 */
export function relierLesCauses(journal: SimEvent[], carte: CartePourLesCauses): void {
  const parVille = new Map<string, SimEvent[]>();
  const parRegion = new Map<string, SimEvent[]>();
  const parEtat = new Map<string, SimEvent[]>();
  const paixParEtat = new Map<string, SimEvent[]>();
  const ajouter = (m: Map<string, SimEvent[]>, cle: string, e: SimEvent) => {
    const liste = m.get(cle);
    if (liste === undefined) m.set(cle, [e]);
    else liste.push(e);
  };
  for (const e of journal) {
    if (e.kind === "famine") {
      ajouter(parRegion, e.regionId, e);
      for (const id of e.siteIds) ajouter(parVille, id, e);
    } else if (e.kind === "epidemic") {
      for (const id of new Set([e.originSiteId, ...e.siteIds])) {
        ajouter(parVille, id, e);
        const r = carte.regionDe(id);
        if (r !== undefined) ajouter(parRegion, r, e);
      }
    } else if (e.kind === "war") {
      for (const s of [...e.attackers, ...e.defenders]) ajouter(parEtat, s, e);
    } else if (e.kind === "war_end") {
      for (const s of [...e.attackers, ...e.defenders]) ajouter(paixParEtat, s, e);
    } else if (GENRES_DE_CATASTROPHE.has(e.kind)) {
      for (const id of sujetsDe(e).villes) ajouter(parVille, id, e);
    }
  }
  // Le dernier fléau du genre voulu commencé au plus tard l'année dite ; s'il dure encore cette année, il l'emporte.
  const dernier = (liste: readonly SimEvent[] | undefined, annee: number, genre: (e: SimEvent) => boolean): string[] => {
    let pris: SimEvent | undefined;
    for (const e of liste ?? []) {
      if (!genre(e) || e.year > annee) continue;
      const enCours = !("endYear" in e) || e.endYear === null || e.endYear === undefined || e.endYear >= annee;
      const prisEnCours = pris !== undefined && (!("endYear" in pris) || pris.endYear === null || pris.endYear === undefined || pris.endYear >= annee);
      if (pris === undefined || (enCours && !prisEnCours) || (enCours === prisEnCours && e.year >= pris.year)) pris = e;
    }
    return pris === undefined ? [] : [idOf(pris)];
  };
  const estFamine = (e: SimEvent) => e.kind === "famine";
  const estEpidemie = (e: SimEvent) => e.kind === "epidemic";
  const estGuerre = (e: SimEvent) => e.kind === "war";
  const causeDe = (reason: string, annee: number, ville: string | null, region: string): Cause => {
    const etats = ville !== null ? [carte.etatDe(ville)] : carte.villesDe(region).map((v) => carte.etatDe(v));
    switch (reason) {
      case "famine":
        return { kind: "famine", because: dernier(ville !== null ? parVille.get(ville) : parRegion.get(region), annee, estFamine) };
      case "epidemie":
      case "epidemic":
        return { kind: "epidemie", because: dernier(ville !== null ? parVille.get(ville) : parRegion.get(region), annee, estEpidemie) };
      case "guerre": {
        const guerres = [...new Set(etats.filter((s): s is string => s !== null))].flatMap((s) => parEtat.get(s) ?? []);
        return { kind: "guerre", because: dernier(guerres, annee, estGuerre) };
      }
      case "exode":
        return { kind: "limite", because: [] };
      case "oppression":
      case "surpeuplement":
        return { kind: reason, because: [] };
      default:
        if (ville !== null && GENRES_DE_CATASTROPHE.has(reason)) return { kind: "catastrophe", because: dernier(parVille.get(ville), annee, (e) => e.kind === reason) };
        return { kind: "declin", because: [] };
    }
  };
  for (let k = 0; k < journal.length; k++) {
    const e = journal[k];
    // V4-214 — un chemin perdu ou gagné entre deux États : la dernière de leurs guerres.
    if ((e.kind === "road_built" || e.kind === "road_lost") && (e.cause?.kind === "guerre" || e.cause?.kind === "paix") && e.stateIds.length === 2) {
      const [x, y] = e.stateIds;
      const entre = (parEtat.get(x) ?? []).filter((g) => g.kind === "war" && ((g.attackers.includes(x) && g.defenders.includes(y)) || (g.attackers.includes(y) && g.defenders.includes(x))));
      journal[k] = { ...e, cause: { ...e.cause, because: dernier(entre, e.year, estGuerre) } };
      continue;
    }
    // V4-215 — une foire que la guerre a fait taire : la dernière de son État.
    if (e.kind === "fair_lost" && e.cause?.kind === "guerre") {
      journal[k] = { ...e, cause: causeDe("guerre", e.year, e.siteId, "") };
      continue;
    }
    // V4-216 — une bande née de la faim ou de la paix : la famine de sa ville, la dernière paix de son État.
    if (e.kind === "band" && (e.cause?.kind === "famine" || e.cause?.kind === "licenciement") && e.cause.because.length === 0) {
      const because = e.cause.kind === "famine" ? dernier(parVille.get(e.siteId), e.year, estFamine) : dernier(e.stateId === null ? [] : paixParEtat.get(e.stateId), e.year, () => true);
      journal[k] = { ...e, cause: { ...e.cause, because } };
      continue;
    }
    if (e.cause !== undefined) continue;
    if (e.kind === "ruin") journal[k] = { ...e, cause: causeDe(e.reason, e.year, e.siteId, carte.regionDe(e.siteId) ?? "") };
    else if (e.kind === "exodus") journal[k] = { ...e, cause: causeDe(e.reason, e.year, null, e.regionId) };
  }
}
