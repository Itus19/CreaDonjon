import { DEGRES } from "../../contestation";
import type { MoresAxis } from "../../moeurs";
import type { HistoryEvent } from "../simulate";
import type { Entree } from "./servitude";
import type { FinDInstitution, OrigineDInstitution } from "../../societe";
import type { GenreDeFait } from "./faits";
import type { Decideur } from "../../sieges";

/**
 * V3.2-186 — Le journal de la simulation : chaque événement daté, avec son
 * importance (ce qui résiste au plafond, puis au tamis de V3.2-193) et, quand
 * le moteur la connaît, sa cause structurée. La cause est un fait, jamais une
 * phrase : l'explication rédigée viendra après coup (spec §3, principe 2).
 */
export type Cause = CauseDuFait & {
  /** V4-268 — qui l'a décidé, au réglage `personnes` « décident ». Une raison vraie : réservée au MJ (règle 5). */
  par?: Decideur;
};

type CauseDuFait =
  | { kind: "voisinage" }
  /**
   * V3.2-187 (spec §12.5) — ce qui a affamé une région : le terme de perte le
   * plus lourd (`part` : sa part de la perte, 0 à 1) et les événements dont la
   * famine découle (`because`, leurs identifiants `eventId`).
   */
  | { kind: "secheresse" | "eruption" | "froid" | "pluies" | "sauterelles" | "terre"; part: number; because: string[] }
  /** V4-79 — un hiver des loups : les deux indices au pire de la région, et le gibier décimé qu'il suit. */
  | { kind: "loups"; gibier: number; predateurs: number; because: string[] }
  /** V3.2-188 — une crue (la pluie de l'année), un incendie (la sécheresse en cours), une épidémie (ce qui pesait à sa naissance). */
  | { kind: "pluie" | "densite" | "famine" | "guerre"; because: string[] }
  /** V3.2-189 — une fondation : la pression d'une ville mère, ou la date limite du plan ; `because` : la fondation de la ville mère. */
  | { kind: "pression" | "limite" | "depart"; because: string[] }
  /** V3.2-190 — un âge d'or (la paix, le commerce) ou une crise (la guerre, la famine, le commerce perdu). */
  | { kind: "paix" | "commerce"; because: string[] }
  /** V3.2-191 — une guerre déclarée : le facteur le plus lourd ; pour une rancune, les paix qui l'ont fait naître. */
  | { kind: "rapport_de_force" | "rancune" | "disette" | "hostilite" | "expansion" | "ressource" | "foi"; because: string[] }
  /** V4-270 — une guerre née d'un scandale : les pratiques de l'autre que l'attaquant ne pardonne pas (§1.5). */
  | { kind: "scandale"; pratiques: string[]; because: string[] }
  /** V4-103 — une guerre pour la ville qui produit une denrée altérée par la magie. */
  | { kind: "convoitise"; siteId: string; because: string[] }
  /** V3.2-192 — un fait du règlement final ; `because` : la rancune ou la guerre qui le rend plausible. */
  | { kind: "reglement"; because: string[] }
  /** V4-37 — une ville renommée : sa prise, ou les usages du vainqueur qu'elle a pris. */
  | { kind: "conquete"; because: string[] }
  /** V4-36 — une réponse : la crise du journal qu'elle suit. */
  | { kind: "crise"; because: string[] }
  /** V4-52 — un courant né d'une cour qui ne vit plus comme les autres de sa foi (l'axe où elle s'en éloigne le plus), ou des gens d'un exode arrivés en ville. */
  | { kind: "ecart_de_moeurs"; axe: MoresAxis; because: string[] }
  | { kind: "exode"; because: string[] }
  /** V4-40 — une terre trop exploitée cède ; `because` : la sécheresse en cours. */
  | { kind: "usure"; because: string[] }
  /** V4-50 — un massacre (le malheur dont on cherche les coupables), une purge (ce qui a fait trembler le pouvoir) ; un sac a pour cause sa guerre. */
  | { kind: "peur" | "pouvoir"; because: string[] }
  /**
   * V4-219 — une révolte servile : d'où viennent les gens que la ville tient (la dernière entrée et son année) ; `because` : la prise qui les a emmenés.
   */
  | { kind: "servitude"; entree: Entree; depuis: number | null; because: string[] }
  /** V4-39 — une institution née sans crise (la richesse, les mœurs), ou la raison de sa fin ; `because` : la prise ou la ruine de sa ville. */
  | { kind: "institution"; facteur: FinDInstitution | Exclude<OrigineDInstitution, "crisis">; because: string[] }
  /** V4-219 — une abolition que la cour a voulue : ses mœurs, et l'idée venue d'une autre ville quand elle y a pris. */
  | { kind: "moeurs"; idee: boolean; because: string[] }
  /** V4-42 — le fait qui attire une puissance ; celui de sa venue, à sa fin et pour une ville qu'elle vide ; la crise contre laquelle un sortilège a été tenté. */
  | { kind: "attrait" | "puissance" | "sortilege"; because: string[] }
  /** V4-44 — ce qui a mis un trône en jeu ; `because` : la fin du règne, le mariage ou le partage d'où cela vient. */
  | { kind: "sans_heritier" | "heritier_enfant" | "heritiers_rivaux" | "vote_conteste" | "choix_conteste" | "partage" | "mariage" | "avenement"; because: string[] }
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
  /** V5-18 — les pas des colons ont tracé ce chemin (`because` : la fondation) ; un État qui ne paie plus ses routes a perdu celle-ci. */
  | { kind: "fondation" | "entretien"; because: string[] }
  /** V4-216 — ce qui jette des gens sur les routes : la paix qui licencie, une route riche et mal gardée ; et la bande qui fonde un État. */
  | { kind: "licenciement" | "route_mal_gardee" | "bande" | "mode_de_vie" | "fuite"; because: string[] }
  /**
   * V4-231 — un État qui vacille (une sécession, un soulèvement, un
   * effondrement) : le terme qui pesait le plus sur sa stabilité et, s'il était
   * au plus bas, depuis quelle année. `because` est relié après coup
   * (`relierLesCauses`) : la défaite, la famine, la crise ou la conquête d'où
   * vient ce facteur.
   */
  | { kind: "instabilite"; facteur: FacteurDInstabilite; depuis: number | null; because: string[] }
  /** V4-231 — un vieux vassal absorbé par son suzerain ; `because` : la paix qui en a fait un vassal, reliée après coup. */
  | { kind: "annexion"; suzerainId: string; depuis: number; because: string[] }
  /**
   * V4-231 — les autres faits politiques : la guerre perdue qui prend la
   * dernière ville (`conquete` : la paix), la capitale prise ou désertée
   * (`capitale_perdue` : la prise ou la ruine), la chute d'un État d'où naît un
   * autre État ou un schisme (`chute`), la religion d'une nouvelle capitale
   * (`cour_deplacee`), une foi venue des villes voisines et des arrivants
   * (`conversion` ; `because` : le schisme dont elle est née).
   */
  /**
   * V4-48 — la monnaie : un trésor vidé par un tribut (`tribut` : la paix qui l'impose,
   * reliée après coup), une altération, un défaut ou une créancière au pouvoir nés
   * d'une dette (`dette` : l'emprunt), une crise ou une révolte nées de pièces
   * rognées (`alteration` : l'année où l'État a commencé).
   */
  | { kind: "tribut" | "dette" | "alteration"; because: string[] }
  /** V4-87 — un édit levé ; `because` : l'édit. Un édit pris a pour cause sa famine, sa guerre ou sa dette. */
  | { kind: "edit"; because: string[] }
  /** V4-328 — un axe de la parenté a basculé : la condition est dans l'événement ; `because` : le fait du journal qui l'a portée, quand il y en a un. */
  | { kind: "parente"; because: string[] }
  | { kind: "travail"; because: string[] }
  /** V4-380 — une ville change de langue : ce qui a pesé est dans l'événement. */
  | { kind: "langue"; because: string[] }
  /** V4-344 — un savoir qui passe, se perd ou revient ; `because` : le fait du journal qui l'a porté, quand il y en a un. */
  | { kind: "savoir"; because: string[] }
  /** V4-277 — une loi contestée : la contestation qui a fait lever ou adoucir un édit, ou l'édit que visait la contestation. */
  | { kind: "contestation"; because: string[] }
  /** V4-279 — un pacte : ce que l'ennemi commun a fait à qui signe ; à sa fin, sa signature et ce qui l'a défait. */
  | { kind: "pacte"; because: string[] }
  /** V4-279 — un corps : ce dont il est né (une institution, un édit, deux Églises) ; à sa fin, sa fondation et ce qui l'a défait. */
  | { kind: "corps"; because: string[] }
  /** V4-338 — l'envers d'une loi : ce qui l'a fait tomber, quand un fait de l'année le dit. */
  | { kind: "interdit"; because: string[] }
  /** V4-341 — les coffres d'un État : sa dette, quand il en a une. */
  | { kind: "faute_d_argent"; because: string[] }
  /** V4-277 — un régime déplacé par un fait de l'année ; une loi qu'un groupe a obtenue ; ce que vise une demande. */
  | { kind: "regime" | "demande"; because: string[] }
  /**
   * V4-217 — une crise de la drogue (la misère, une route qui en porte ; la
   * famine et la guerre ont déjà leur genre), ou la politique qu'elle appelle.
   */
  | { kind: "misere" | "trafic" | "crise_de_la_drogue"; because: string[] }
  | { kind: "conquete" | "capitale_perdue" | "chute" | "cour_deplacee" | "conversion"; because: string[] };

/** V4-231 — les termes négatifs de la stabilité (`cibleDeStabilite`, spec §5.6). */
export type FacteurDInstabilite = "pauvrete" | "famine" | "epidemie" | "defaite" | "dette" | "peuples" | "eloignement" | "usurpation" | "succession" | "moeurs";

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
    case "town_renamed":
    case "rallying":
    case "independence":
      return eventId(event.kind, event.year, event.siteId);
    case "treaty":
    case "uprising":
      return eventId(event.kind, event.year, `${event.fromStateId}>${event.toStateId}:${event.siteIds[0] ?? ""}`);
    case "capital_moved":
      // V4-48 : la même année, une guerre peut encore déplacer une capitale que la créancière vient de prendre.
      return eventId(event.kind, event.year, event.byLender ? `${event.stateId}:${event.toSiteId}` : event.stateId);
    case "state_fall":
      return eventId(event.kind, event.year, event.stateId);
    case "ruler_death":
    case "ruler_raised":
      return eventId(event.kind, event.year, `${event.stateId}:${event.rulerOrdinal}`);
    case "eruption":
      return eventId(event.kind, event.year, event.volcanoId);
    case "drought":
    case "famine":
    case "game_collapse":
    case "wolf_winter":
    case "flood":
    case "earthquake":
    case "locusts":
    case "storm":
      return eventId(event.kind, event.year, event.regionId);
    case "fire":
    case "land_ruined":
      return eventId(event.kind, event.year, event.siteId);
    case "epidemic":
      return eventId(event.kind, event.year, event.originSiteId);
    case "economic_era":
    case "state_birth":
      return eventId(event.kind, event.year, event.stateId);
    case "succession":
      return eventId(event.kind, event.year, `${event.stateId}:${event.outcome}`);
    case "climate_era":
      return eventId(event.kind, event.year, event.tone);
    case "state_religion":
      return eventId(event.kind, event.year, event.stateId);
    case "schism":
      return eventId(event.kind, event.year, event.religionId);
    case "faith":
      // V5-80 : deux États peuvent proscrire la même foi la même année.
      return eventId(event.kind, event.year, event.form === "outlawed" ? `${event.religionId}:${event.stateId}` : event.religionId);
    case "played_fact":
      return event.factId;
    case "road_built":
    case "road_lost":
      return eventId(event.kind, event.year, event.siteIds.join("|"));
    case "response":
      return eventId(event.kind, event.year, `${event.siteIds[0] ?? ""}:${event.trace}`);
    case "violence":
      return eventId(event.kind, event.year, `${event.siteId}:${event.form}`);
    case "power_rise":
    case "power_end":
      return eventId(event.kind, event.year, `${event.siteId}:${event.power}`);
    case "fair_founded":
    case "fair_lost":
    case "band":
    case "magic_disaster":
      return eventId(event.kind, event.year, event.siteId);
    case "debt":
    case "debasement":
    case "bankruptcy":
    case "tax_revolt":
    case "mutiny":
    case "abolition":
    case "servitude_restored":
    case "drug_crisis":
    case "vice_policy":
      return eventId(event.kind, event.year, event.stateId);
    case "usage_lost":
      return eventId(event.kind, event.year, `${event.stateId}:${event.trace}`);
    case "servile_revolt":
      return eventId(event.kind, event.year, event.siteId);
    case "institution_founded":
    case "institution_ended":
      return eventId(event.kind, event.year, `${event.siteId}:${event.institution}`);
    case "body_founded":
    case "body_ended":
      return eventId(event.kind, event.year, `${event.body}:${event.siteId}`);
    case "kinship_shift":
      return eventId(event.kind, event.year, event.siteId);
    case "language_law":
      return eventId(event.kind, event.year, event.stateId);
    case "language_revived":
      return eventId(event.kind, event.year, `${event.siteId}:${event.language.key}`);
    case "language_shift":
      return eventId(event.kind, event.year, event.siteId);
    case "language_born":
    case "language_died":
      return eventId(event.kind, event.year, event.language.key);
    case "labour_shift":
      return eventId(event.kind, event.year, `${event.siteId}:${event.sector}`);
    case "knowledge_passed":
    case "knowledge_lost":
    case "knowledge_recovered":
      return eventId(event.kind, event.year, `${event.siteId}:${event.knowledge}`);
    case "crackdown":
    case "coming_to_light":
    case "shadow_feud":
      return eventId(event.kind, event.year, `${event.siteId}:${event.ban}`);
    case "contest":
      return eventId(event.kind, event.year, `${event.siteId}:${event.group}:${event.law}`);
    case "law_demand":
      return eventId(event.kind, event.year, `${event.stateId}:${event.demand}`);
    case "pact_signed":
    case "pact_broken":
      return eventId(event.kind, event.year, `${event.pact}:${event.stateIds.join("+")}${event.family ? `:${event.family}` : ""}`);
    case "regime_change":
      return eventId(event.kind, event.year, `${event.stateId}:${event.axis}`);
    case "edict":
      return eventId(event.kind, event.year, `${event.stateId}:${event.policy}:${event.family}:${event.outcome}`);
  }
}

/**
 * V3.2-187 (spec §12.10) — la famille d'un événement. Le tamis de V3.2-193
 * (`tamis.ts`) n'en laisse aucune dépasser 30 % de la frise.
 */
export type Famille = "climat" | "catastrophes" | "population" | "economie" | "politique" | "fondations" | "regnes" | "societe";

const FAMILLE_D_UN_FAIT: Readonly<Record<GenreDeFait, Famille>> = {
  mort_de_notable: "regnes",
  reserves_detruites: "catastrophes",
  richesse_deplacee: "economie",
  bande_touchee: "politique",
  captifs_liberes: "population",
  choc_de_regime: "economie",
  fleau_porte: "catastrophes",
  haut_fait: "politique",
  contest_helped: "politique",
  contest_broken: "politique",
  fonction_prise: "politique",
  fonction_perdue: "politique",
  decision_publique: "politique",
  vie_de_cour: "politique",
  fondation: "fondations",
  puissance_vaincue: "catastrophes",
  catastrophe: "catastrophes",
};
/** V4-293 — ce qu'on prend, perd, décide ou fonde se raconte, comme un haut fait. */
const SE_RACONTENT: ReadonlySet<GenreDeFait> = new Set<GenreDeFait>(["haut_fait", "fonction_prise", "fonction_perdue", "decision_publique", "fondation", "vie_de_cour", "puissance_vaincue", "catastrophe"]);

export function familleOf(event: HistoryEvent): Famille {
  switch (event.kind) {
    case "climate_era":
    case "drought":
    case "famine":
    case "game_collapse":
    case "wolf_winter":
      return "climat";
    case "eruption":
    case "flood":
    case "earthquake":
    case "locusts":
    case "storm":
    case "fire":
    case "land_ruined":
    case "epidemic":
    case "magic_disaster":
      return "catastrophes";
    // V4-42 : une puissance pèse sur une région comme un pouvoir.
    case "power_rise":
    case "power_end":
      return "politique";
    case "war":
      return "politique";
    case "economic_era":
    case "road_built":
    case "road_lost":
    case "fair_founded":
    case "fair_lost":
    case "debt":
    case "debasement":
    case "bankruptcy":
    case "tax_revolt":
    case "edict":
    case "drug_crisis":
    case "vice_policy":
    case "usage_lost":
      return "economie";
    case "mutiny":
      return "politique";
    case "pact_signed":
    case "pact_broken":
      return event.pact === "supply" ? "economie" : "politique";
    case "state_birth":
    case "war_end":
    case "town_taken":
    case "capital_moved":
    case "state_fall":
    case "treaty":
    case "rallying":
    case "independence":
    case "uprising":
    // V4-219 : qui l'on peut tenir et vendre est affaire de loi.
    case "servile_revolt":
    case "abolition":
    case "servitude_restored":
    case "band":
      return "politique";
    case "founding":
    case "refounding":
      return "fondations";
    case "ruin":
    case "exodus":
      return "population";
    case "ruler_death":
    case "ruler_raised":
      return "regnes";
    // V4-44 : un trône disputé, divisé ou uni est affaire de politique ; une régence et un mariage, affaire de règne.
    case "succession":
      return event.outcome === "regency" || event.outcome === "marriage" ? "regnes" : "politique";
    // V3.2-199 — les religions comptent avec la politique (le tamis n'a pas de famille à elles).
    case "state_religion":
    case "schism":
    case "faith":
      return "politique";
    case "played_fact":
      return FAMILLE_D_UN_FAIT[event.fact];
    // V4-50 : un sac compte avec sa guerre, une purge avec le pouvoir ; un massacre est affaire de société.
    case "violence":
      return event.form === "massacre" ? "societe" : "politique";
    case "response":
    case "town_renamed":
    case "institution_founded":
    case "institution_ended":
    case "body_founded":
    case "body_ended":
    case "contest":
    case "law_demand":
    case "regime_change":
    case "kinship_shift":
    case "labour_shift":
    case "language_shift":
    case "language_born":
    case "language_law":
    case "language_revived":
    case "language_died":
    case "knowledge_passed":
    case "knowledge_lost":
    case "knowledge_recovered":
    case "crackdown":
    case "coming_to_light":
    case "shadow_feud":
      return "societe";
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
    case "town_renamed":
      return { etats: [event.stateId], villes: [event.siteId] };
    case "power_rise":
    case "magic_disaster":
      return { etats: [], villes: event.kind === "power_rise" ? [event.siteId, ...event.siteIds.filter((id) => id !== event.siteId)] : [event.siteId] };
    case "servile_revolt":
    case "power_end":
    case "violence":
      return { etats: event.stateId === null ? [] : [event.stateId], villes: [event.siteId] };
    case "institution_founded":
    case "institution_ended":
    case "kinship_shift":
    case "labour_shift":
    case "language_shift":
    case "language_born":
    case "language_died":
    case "language_revived":
    case "knowledge_lost":
    case "knowledge_recovered":
      return { etats: [], villes: [event.siteId] };
    case "knowledge_passed":
      return { etats: [], villes: [event.siteId, event.fromSiteId] };
    case "ruler_raised":
      return { etats: [event.stateId], villes: [event.siteId] };
    case "body_founded":
      return { etats: event.stateIds ?? (event.stateId === null ? [] : [event.stateId]), villes: [event.siteId, ...event.siteIds.filter((id) => id !== event.siteId)] };
    case "body_ended":
      return { etats: [], villes: [event.siteId] };
    case "crackdown":
    case "coming_to_light":
    case "shadow_feud":
      return { etats: [event.stateId], villes: [event.siteId] };
    case "contest":
    case "law_demand":
      return { etats: [event.stateId], villes: [event.siteId] };
    case "pact_signed":
    case "pact_broken":
      return { etats: event.againstId ? [...event.stateIds, event.againstId] : event.stateIds, villes: event.kind === "pact_broken" ? (event.siteIds ?? []) : [] };
    case "regime_change":
    case "language_law":
      return { etats: [event.stateId], villes: [] };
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
    case "debasement":
    case "abolition":
    case "servitude_restored":
    case "edict":
    case "vice_policy":
      return { etats: [event.stateId], villes: [] };
    case "debt":
    case "bankruptcy":
      return { etats: [event.stateId], villes: event.lenderSiteId === null ? [] : [event.lenderSiteId] };
    case "drug_crisis":
      return { etats: [event.stateId], villes: event.siteIds };
    case "tax_revolt":
    case "mutiny":
      return { etats: [event.stateId], villes: [event.siteId] };
    case "usage_lost":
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
    case "land_ruined":
      return { etats: [], villes: [event.siteId] };
    case "epidemic":
      return { etats: [], villes: [event.originSiteId, ...event.siteIds.filter((id) => id !== event.originSiteId)] };
    case "exodus":
      return { etats: [], villes: event.toSiteIds };
    case "eruption":
    case "drought":
    case "famine":
    case "game_collapse":
    case "wolf_winter":
    case "flood":
    case "earthquake":
    case "locusts":
    case "storm":
      return { etats: [], villes: event.siteIds };
    case "climate_era":
      return { etats: [], villes: [] };
    case "state_religion":
      return { etats: [event.stateId], villes: [] };
    case "succession":
      return { etats: event.otherStateId === null ? [event.stateId] : [event.stateId, event.otherStateId], villes: event.siteIds };
    case "schism":
      return { etats: event.stateId === null ? [] : [event.stateId], villes: event.siteIds };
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
    case "faith":
      return { etats: event.form === "outlawed" ? [event.stateId] : [], villes: [] };
    case "response":
      return { etats: event.stateId === null ? [] : [event.stateId], villes: event.siteIds };
  }
}

/** Les morts qu'un événement compte, quand il les connaît : l'épidémie les écrit, une catastrophe donne sa part de morts. */
function mortsDe(event: HistoryEvent, ctx: ContexteImportance | undefined): number {
  if (event.kind === "epidemic" || event.kind === "violence" || event.kind === "servile_revolt" || event.kind === "magic_disaster") return event.deaths;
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
  if (event.kind === "epidemic" || event.kind === "response") return event.siteCount;
  return sujetsDe(event).villes.length;
}

/** La durée en années ; ce qui dure encore au présent compte jusqu'au présent. */
function dureeDe(event: HistoryEvent, presentYear: number | undefined): number {
  // V4-44 : un partage, une union et un mariage ne durent pas, ils ont lieu.
  if (event.kind === "succession" && event.outcome !== "regency" && event.outcome !== "crisis") return 0;
  if (event.kind === "war_end") return event.year - event.warYear;
  if (event.kind === "power_end") return event.year - event.sinceYear;
  // V4-79 : un pays sans gibier ne se remarque pas à sa durée, mais à l'hiver des loups qu'il amène.
  if (event.kind === "game_collapse") return 0;
  if ("endYear" in event) return (event.endYear ?? presentYear ?? event.year) - event.year;
  return 0;
}

/** Ce qui change la carte : une ville change de maître, un État naît ou meurt, une ville se vide ou renaît. */
function rompt(event: HistoryEvent): boolean {
  switch (event.kind) {
    case "town_taken":
    case "town_renamed":
    case "state_birth":
    case "state_fall":
    case "ruin":
    case "refounding":
    case "capital_moved":
    case "rallying":
    case "independence":
    case "abolition":
    case "servitude_restored":
    // V4-42 : une puissance change la vie d'une région en arrivant, et en partant.
    case "power_rise":
    case "power_end":
      return true;
    case "treaty":
    case "uprising":
    case "war_end":
      return event.siteIds.length > 0;
    // V4-36 : la première fois qu'une loi, une coutume ou un savoir paraît au monde.
    case "response":
      return event.first;
    // V4-44 : un royaume divisé, ou deux couronnes en une.
    case "succession":
      return event.outcome === "partition" || event.outcome === "union" || event.outcome === "crisis";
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
  if (event.kind === "played_fact") return event.fact === "haut_fait" || event.fact === "catastrophe" ? 6 : Math.round((2 + 4 * Math.min(1, Math.abs(event.force))) * 100) / 100;
  // V4-214 — un chemin compte par ses deux bouts, jamais plus : une route de plus ne vaut pas une ville prise.
  if (event.kind === "road_built" || event.kind === "road_lost") {
    const deux = event.siteIds.every((id) => ctx?.estCapitale(id));
    return deux ? 2 : event.siteIds.some((id) => ctx?.estCapitale(id)) ? 1 : 0.5;
  }
  // V4-215 — une foire est l'affaire de sa ville : un peu plus dans une cité.
  if (event.kind === "fair_founded" || event.kind === "fair_lost") return ctx?.estCapitale(event.siteId) ? 2 : ctx?.estCite(event.siteId) ? 1.5 : 1;
  // V4-216 — une bande compte par son plus grand effectif et par sa fin : un repris de justice de plus ne vaut pas une guerre, un seigneur né de la route, si.
  if (event.kind === "band") return Math.round(((event.end === "seigneur" ? 3 : 0) + Math.min(3, event.size / 60) + (ctx?.estCapitale(event.siteId) ? 1 : 0)) * 100) / 100;
  // V4-328 — un usage des maisons qui change est l'affaire de sa ville : la frise garde ceux des grandes, s'il reste de la place.
  if (event.kind === "kinship_shift" || event.kind === "labour_shift" || event.kind === "language_shift" || event.kind === "language_revived" || event.kind === "knowledge_passed" || event.kind === "knowledge_lost" || event.kind === "knowledge_recovered") return ctx?.estCapitale(event.siteId) ? 1 : ctx?.estCite(event.siteId) ? 0.6 : 0.2;
  // V4-381 — une langue née ou morte est l'affaire du monde : il n'y en a pas deux par siècle.
  // V4-425 — ce qu'un État fait des langues de ses gens : une loi parmi d'autres, plus lourde quand elle interdit.
  if (event.kind === "language_law") return event.policy === "forbidden" ? 1.5 : 0.8;
  if (event.kind === "language_born" || event.kind === "language_died") return 1.5;
  // V4-338 : ce que la loi cachait est l'affaire de sa ville ; ce qui sort au jour après des générations se retient mieux.
  if (event.kind === "crackdown" || event.kind === "shadow_feud") return ctx?.estCapitale(event.siteId) ? 1 : ctx?.estCite(event.siteId) ? 0.6 : 0.3;
  if (event.kind === "coming_to_light") return Math.round(((ctx?.estCapitale(event.siteId) ? 1.5 : ctx?.estCite(event.siteId) ? 1 : 0.5) + Math.min(1.5, (event.year - event.since) / 40)) * 100) / 100;
  // V4-341 : un usage qu'on ne paie plus s'éteint sans bruit.
  if (event.kind === "usage_lost") return 0.5;
  const { etats, villes } = sujetsDe(event);
  const morts = Math.log10(1 + Math.max(0, mortsDe(event, ctx)));
  const touchees = Math.min(2, villesTouchees(event) / 5);
  const capitaleOuCarte =
    (event.kind === "founding" && event.isStateFounding) ||
    (ctx !== undefined && (etats.some((id) => ctx.etatDeLaCarte(id)) || villes.some((id) => ctx.estCapitale(id))));
  const rang = capitaleOuCarte ? 2 : ctx !== undefined && villes.some((id) => ctx.estCite(id)) ? 1 : 0;
  const duree = Math.min(2, dureeDe(event, ctx?.presentYear) / 5);
  const rupture = rompt(event) ? 2 : 0;
  // V4-44 : même loin de la carte, une couronne est en jeu.
  const couronne = event.kind === "succession" && rang === 0 ? 1 : 0;
  // V4-79 : on ne compte pas les morts d'un hiver des loups, mais un pays en garde la mémoire.
  // V4-87 : un édit touche tout un État ; sa levée ne se retient guère.
  if (event.kind === "edict" && event.outcome === "lifted") return 0.1;
  // V4-277 : une supplique est l'affaire d'une ville ; une grève, une émeute ou une charte, celle du pays.
  if (event.kind === "contest") return Math.round((0.5 * DEGRES.indexOf(event.degree) + (rang > 0 ? 0.5 : 0) + (event.outcome === "charter" ? 2 : 0)) * 100) / 100;
  // V4-277 : un nouveau maître de la loi est une date du pays ; une main de plus ou un mot de plus, une note.
  if (event.kind === "regime_change") return event.axis === "lawmaker" ? 4 : event.axis === "voice" ? 2.5 : 1;
  // V4-279 : un corps qui naît ou finit est l'affaire de plusieurs pays ; un vieux corps qui tombe, davantage.
  if (event.kind === "body_founded") return 2.5;
  if (event.kind === "body_ended") return Math.round((1 + Math.min(3, (event.year - event.since) / 60)) * 100) / 100;
  // V4-279 : un convoi qui arrive ne se retient guère ; celui qui n'arrive plus, un peu mieux.
  if ((event.kind === "pact_signed" || event.kind === "pact_broken") && event.pact === "supply") return event.kind === "pact_signed" ? 0.8 : 1;
  // V4-279 : une parole trahie marque plus qu'une signature, et un pacte qui s'éteint, moins.
  // Ce qui se fait le jour de la paix, ou le temps d'une guerre, est une note au bas de celle-ci.
  if (event.kind === "pact_signed") return event.pact === "ransom" || event.pact === "passage" ? 0.5 : event.pact !== "defence" || event.joinedId !== null ? 1.5 : 2.5;
  // La fin d'un long pacte est une date du pays : la frise n'en a pas d'autre pour dire qu'il a existé.
  if (event.kind === "pact_broken") {
    if (event.reason === "term" || event.reason === "war_over") return 0.3;
    const trahi = event.reason === "absent" || event.reason === "war" || event.reason === "perjury";
    return Math.round(((trahi ? 3 : 1.5) + Math.min(3, (event.year - event.since) / 40)) * 100) / 100;
  }
  if (event.kind === "law_demand") return event.answer === "refused" ? 0.4 : 0.8;
  const memoire = event.kind === "wolf_winter" ? 2 : event.kind === "edict" ? 0.5 : 0;
  return Math.min(IMPORTANCE_MAX, Math.round((morts + touchees + rang + couronne + duree + rupture + memoire) * 100) / 100);
}

/**
 * V4-220 — les faits de la partie qui ont leur entrée de frise : des greniers
 * détruits, la mort d'un notable, un haut fait, une fonction, une décision ou
 * une fondation (V4-293). Un souverain mort a déjà
 * l'avènement qui le suit, un fléau porté a son épidémie ; l'argent et les
 * chocs de régime restent au journal.
 */
export function seRaconte(event: HistoryEvent): boolean {
  if (event.kind !== "played_fact") return false;
  return event.fact === "reserves_detruites" || (event.title !== null && (SE_RACONTENT.has(event.fact) || (event.fact === "mort_de_notable" && event.rank !== "souverain")));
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
  /** V4-231 — l'État tenait-il cette ville cette année-là ? */
  tenait(stateId: string, siteId: string, annee: number): boolean;
}

/** Les fléaux d'une ville que `reason` peut nommer, du genre du journal. */
const GENRES_DE_CATASTROPHE = new Set<string>(["flood", "earthquake", "fire", "locusts", "storm", "eruption", "land_ruined", "power_rise", "magic_disaster"]);

/**
 * V4-223 — relie après coup les ruines et les exodes au fléau dont le moteur
 * a noté le genre (`reason`) : la famine, l'épidémie ou la catastrophe qui a
 * touché la ville (ou la région de l'exode), la guerre de son État. Une ville
 * vidée dans la fenêtre de convergence (`exode`) a pour cause le plan
 * (`limite`), sans cause au-dessus. Le moteur ne change pas : seul le journal
 * gagne la cause qui lui manquait. Une seule passe, après la simulation, hors
 * du pas annuel ; les événements touchés sont remplacés dans le tableau.
 *
 * V4-231 — relie de même les faits politiques dont la cause est connue à
 * l'écriture mais dont la source s'écrit plus tard (une famine, une guerre
 * s'écrivent à leur fin) : `instabilite`, `annexion`, et la guerre d'un schisme.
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
      // V4-42 : la ville s'est vidée sous une puissance, ou d'un sortilège qui a mal tourné.
      case "puissance":
        return { kind: "puissance", because: dernier(ville !== null ? parVille.get(ville) : parRegion.get(region), annee, (e) => e.kind === "power_rise") };
      case "sortilege":
        return { kind: "sortilege", because: dernier(ville !== null ? parVille.get(ville) : parRegion.get(region), annee, (e) => e.kind === "magic_disaster") };
      case "oppression":
      case "surpeuplement":
        return { kind: reason, because: [] };
      default:
        if (ville !== null && GENRES_DE_CATASTROPHE.has(reason)) return { kind: "catastrophe", because: dernier(parVille.get(ville), annee, (e) => e.kind === reason) };
        return { kind: "declin", because: [] };
    }
  };
  // V4-50 : un sac s'écrit pendant sa guerre, dont l'identifiant se fixe à la paix, quand un allié a pu tomber entre-temps.
  const guerres = journal.filter((e) => e.kind === "war");
  const connues = new Set(guerres.map(idOf));
  const laVraie = (id: string): string => {
    if (!id.startsWith("war:") || connues.has(id)) return id;
    const [, annee, camps] = /^war:(-?\d+):(.+)$/.exec(id) ?? [];
    const etats = (camps ?? "").split("+");
    const vraie = guerres.find((g) => g.year === Number(annee) && g.attackers[0] === etats[0] && [...g.attackers, ...g.defenders].every((s) => etats.includes(s)));
    return vraie === undefined ? id : idOf(vraie);
  };
  for (let k = 0; k < journal.length; k++) {
    const e = journal[k];
    // V4-214 — un chemin perdu ou gagné entre deux États : la dernière de leurs guerres.
    if ((e.kind === "road_built" || e.kind === "road_lost") && (e.cause?.kind === "guerre" || e.cause?.kind === "paix") && e.stateIds.length === 2) {
      const [x, y] = e.stateIds;
      const entre = (parEtat.get(x) ?? []).filter((g) => g.kind === "war" && ((g.attackers.includes(x) && g.defenders.includes(y)) || (g.attackers.includes(y) && g.defenders.includes(x))));
      journal[k] = { ...e, cause: { ...e.cause, because: dernier(entre, e.year, estGuerre) } };
    }
    if (e.kind === "violence" && e.cause !== undefined && "because" in e.cause && e.cause.because.some((id) => laVraie(id) !== id)) {
      journal[k] = { ...e, cause: { ...e.cause, because: e.cause.because.map(laVraie) } };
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
  relierLaPolitique(journal, carte, (etat, annee) => dernier(parEtat.get(etat), annee, estGuerre));
}

/** Le perdant de cette paix est-il dans le camp de l'État ? */
function aPerdu(e: SimEvent, etat: string): boolean {
  return e.kind === "war_end" && e.winner !== null && (e.winner === "attackers" ? e.defenders : e.attackers).includes(etat);
}

/** V4-231 — les sources des causes politiques (voir `relierLesCauses`). */
function relierLaPolitique(journal: SimEvent[], carte: CartePourLesCauses, guerreDe: (etat: string, annee: number) => string[]): void {
  // Le dernier événement écrit avant le rang `k` : une chute ne s'explique jamais par la paix qu'elle entraîne la même année.
  const avant = (k: number, voulu: (e: SimEvent) => boolean): string[] => {
    for (let j = k - 1; j >= 0; j--) if (voulu(journal[j])) return [idOf(journal[j])];
    return [];
  };
  // Le dernier fléau commencé au plus tard cette année dans une ville que l'État tenait (il s'écrit à sa fin, donc peut-être plus loin).
  const fleau = (genre: "famine" | "epidemic", etat: string, annee: number): string[] => {
    let pris: SimEvent | undefined;
    for (const e of journal) {
      if (e.kind !== genre || e.year > annee || (pris !== undefined && e.year < pris.year)) continue;
      if (sujetsDe(e).villes.some((v) => carte.tenait(etat, v, e.year))) pris = e;
    }
    return pris === undefined ? [] : [idOf(pris)];
  };
  const premier = (...pistes: Array<() => string[]>): string[] => {
    for (const piste of pistes) {
      const ids = piste();
      if (ids.length > 0) return ids;
    }
    return [];
  };
  const sourceDe = (facteur: FacteurDInstabilite, etat: string, annee: number, k: number): string[] => {
    const defaite = () => avant(k, (e) => aPerdu(e, etat));
    switch (facteur) {
      case "famine":
        return fleau("famine", etat, annee);
      case "epidemie":
        return fleau("epidemic", etat, annee);
      case "defaite":
        return defaite();
      case "pauvrete":
      case "dette":
        // La dette elle-même (V4-48), une crise, sinon le tribut d'une guerre perdue, sinon une famine.
        return premier(
          () => (facteur === "dette" ? avant(k, (e) => e.kind === "debt" && e.stateId === etat) : []),
          () => avant(k, (e) => e.kind === "economic_era" && e.tone === "crise" && e.stateId === etat),
          defaite,
          () => fleau("famine", etat, annee),
        );
      case "peuples":
      case "eloignement":
      case "moeurs":
        // Les villes lointaines ou d'un autre peuple viennent d'une conquête, sinon de la naissance de l'État.
        return premier(
          () => avant(k, (e) => e.kind === "town_taken" && e.toStateId === etat),
          () => avant(k, (e) => e.kind === "state_birth" && e.stateId === etat),
        );
      case "succession":
        return avant(k, (e) => e.kind === "succession" && e.stateId === etat && (e.outcome === "crisis" || e.outcome === "regency"));
      case "usurpation":
        return [];
    }
  };
  for (let k = 0; k < journal.length; k++) {
    const e = journal[k];
    const cause = e.cause;
    if (cause === undefined || !("because" in cause) || cause.because.length > 0) continue;
    if (cause.kind === "instabilite") {
      const etat = e.kind === "state_birth" || e.kind === "uprising" ? e.fromStateId : e.kind === "state_fall" ? e.stateId : null;
      if (etat !== null) journal[k] = { ...e, cause: { ...cause, because: sourceDe(cause.facteur, etat, e.year, k) } };
    } else if (cause.kind === "annexion" && e.kind === "state_fall") {
      const paix = avant(k, (p) => p.kind === "war_end" && p.year === cause.depuis && p.vassal && (p.winner === "attackers" ? p.attackers : p.defenders)[0] === cause.suzerainId);
      journal[k] = { ...e, cause: { ...cause, because: paix } };
    } else if (e.kind === "debt" || e.kind === "drug_crisis" || (e.kind === "debasement" && cause.kind !== "dette") || (e.kind === "edict" && cause.kind === "guerre")) {
      // V4-48 : ce qui a vidé le trésor. Un tribut vient de la dernière guerre perdue.
      const because =
        cause.kind === "tribut"
          ? avant(k, (p) => aPerdu(p, e.stateId))
          : cause.kind === "guerre"
            ? guerreDe(e.stateId, e.year)
            : cause.kind === "famine"
              ? fleau("famine", e.stateId, e.year)
              : cause.kind === "epidemie"
                ? fleau("epidemic", e.stateId, e.year)
                : [];
      journal[k] = { ...e, cause: { ...cause, because } };
    } else if (cause.kind === "capitale_perdue" && cause.because.length === 0 && e.kind === "state_fall") {
      journal[k] = { ...e, cause: { ...cause, because: avant(k, (p) => p.kind === "uprising" && p.fromStateId === e.stateId) } };
    } else if (cause.kind === "guerre" && e.kind === "schism") {
      journal[k] = { ...e, cause: { ...cause, because: e.stateId === null ? [] : guerreDe(e.stateId, e.year) } };
    }
  }
}
