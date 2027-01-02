import type { AbstractWorld } from "../../world";
import type { HistoryEvent } from "../simulate";
import { familleOf, idOf, sujetsDe, type Famille, type SimEvent } from "./journal";
import type { Pratique } from "../../coutumes";
import { CE_QU_ON_DIT_D_EUX } from "./scandales";

/**
 * V3.2-193 — le tamis : ce que la frise raconte, siècle par siècle.
 *
 * Une fonction pure du journal (lignes directrices de Fable, spec §7.1) :
 * elle ne tire aucun dé et ne lit pas l'état, seulement le journal et ce que
 * la carte dit du présent. À journal égal, frise égale. Quatre passes,
 * chacune dans l'ordre importance décroissante, puis identifiant :
 *
 * 1. les incontournables : naissance et mort de chaque État, guerres de la
 *    carte, fondation des capitales, faits du règlement final (V3.2-192) ;
 * 2. la couverture par siècle : `plafond / (2 × siècles)` places chacun,
 *    partagées d'abord entre ses familles, et au moins son meilleur événement ;
 * 3. la couverture par sujet : trois entrées par État, présent ou disparu ;
 *    une par cité de la carte au-delà de sa fondation ; chaque désertion ;
 * 4. le reste du plafond par importance.
 *
 * Hors incontournables et meilleur événement d'un siècle, aucune famille
 * (§12.10) ne dépasse 30 % du plafond.
 */

/** Ce que le tamis sait de la carte : les bornes de l'histoire, les États et les cités du présent. */
export interface MondeDuTamis {
  startYear: number;
  presentYear: number;
  etatsDeLaCarte: readonly string[];
  /** Les villes de la carte qui ne sont pas des bourgs (zone `ville` ou `capitale`). */
  citesDeLaCarte: readonly string[];
  /** V5-81 — les berceaux des peuples : leur naissance est toujours dans la frise. */
  berceaux?: readonly string[];
}

export function mondeDuTamis(world: AbstractWorld, startYear: number): MondeDuTamis {
  return {
    startYear,
    presentYear: world.presentYear,
    etatsDeLaCarte: world.states.map((s) => s.id),
    citesDeLaCarte: world.sites.filter((s) => s.settlement.zone !== "bourg").map((s) => s.id),
    berceaux: world.cultures.flatMap((c) => c.cradleSiteId ?? []),
  };
}

/** La part d'une famille (§12.10) dans la frise, au plus. */
export const PART_MAX_FAMILLE = 0.3;

/**
 * Le plafond par défaut. La cible était 1 500 entrées ; mesurée sur Anteau,
 * la frise pesait alors 435 Ko, au-dessus des 400 Ko permis, d'où 1 300
 * (environ 380 Ko, docs/QUOTAS.md).
 */
export const PLAFOND_PAR_DEFAUT = 1_300;

/** Le nombre d'entrées que la couverture par sujet garantit à chaque État. */
const ENTREES_PAR_ETAT = 3;

function incontournable(event: SimEvent, berceaux: readonly string[] = []): boolean {
  if (event.cause?.kind === "reglement") return true;
  switch (event.kind) {
    case "state_birth":
    case "state_fall":
      return true;
    case "war":
      return event.imposed;
    case "founding":
      return event.isStateFounding || berceaux.includes(event.siteId);
    default:
      return false;
  }
}

/**
 * Les indices du journal que la frise garde, dans l'ordre du journal. Les
 * incontournables passent même au-delà du plafond ; les autres passes s'y
 * arrêtent.
 */
export function sift(journal: readonly SimEvent[], monde: MondeDuTamis, plafond: number): number[] {
  const max = Math.max(0, Math.floor(plafond));
  const ids = journal.map(idOf);
  const ordre = journal.map((_, i) => i).sort((a, b) => journal[b].importance - journal[a].importance || (ids[a] < ids[b] ? -1 : ids[a] > ids[b] ? 1 : a - b));
  const garde = new Uint8Array(journal.length);
  const parFamille = new Map<Famille, number>();
  let total = 0;
  const prendre = (i: number) => {
    garde[i] = 1;
    total += 1;
    const f = familleOf(journal[i]);
    parFamille.set(f, (parFamille.get(f) ?? 0) + 1);
  };

  // 1. Les incontournables.
  for (const i of ordre) if (incontournable(journal[i], monde.berceaux)) prendre(i);

  // 2. La couverture par siècle. Écart aux lignes directrices : les places d'un siècle se partagent d'abord à parts
  // égales entre les familles qu'il contient (la règle de §12.10, siècle par siècle), puis le reste va aux plus
  // importants. Sans ce partage, les fins de règne et les fondations, qui pèsent peu, disparaissaient de la frise
  // d'un monde ancien (2 fins de règne sur 1 094 à 2 000 ans sur Anteau), ce que le ticket veut justement corriger.
  const partMax = Math.floor(PART_MAX_FAMILLE * max);
  const sousLaPart = (i: number) => (parFamille.get(familleOf(journal[i])) ?? 0) < partMax;
  const siecles = Math.max(1, Math.ceil((monde.presentYear - monde.startYear) / 100));
  const siecleDe = (i: number) => Math.min(siecles - 1, Math.max(0, Math.floor((journal[i].year - monde.startYear) / 100)));
  const parSiecle = Math.floor(max / (2 * siecles));
  const duSiecle: number[][] = Array.from({ length: siecles }, () => []);
  for (const i of ordre) duSiecle[siecleDe(i)].push(i);
  for (const liste of duSiecle) {
    let compte = liste.reduce((n, i) => n + garde[i], 0);
    // Un siècle sans rien d'important garde quand même son meilleur événement.
    if (compte === 0 && liste.length > 0) {
      prendre(liste[0]);
      compte = 1;
    }
    const familles = new Map<Famille, number>();
    for (const i of liste) familles.set(familleOf(journal[i]), (familles.get(familleOf(journal[i])) ?? 0) + garde[i]);
    const part = Math.floor(parSiecle / Math.max(1, familles.size));
    for (const i of liste) {
      if (compte >= parSiecle || total >= max) break;
      const f = familleOf(journal[i]);
      if (garde[i] || (familles.get(f) ?? 0) >= part || !sousLaPart(i)) continue;
      prendre(i);
      familles.set(f, (familles.get(f) ?? 0) + 1);
      compte += 1;
    }
    for (const i of liste) {
      if (compte >= parSiecle || total >= max) break;
      if (garde[i] || !sousLaPart(i)) continue;
      prendre(i);
      compte += 1;
    }
  }

  // 3. La couverture par sujet.
  const etatsVus = new Set(monde.etatsDeLaCarte);
  const parEtat = new Map<string, number[]>();
  const parVille = new Map<string, number[]>();
  for (const i of ordre) {
    const { etats, villes } = sujetsDe(journal[i]);
    for (const e of new Set(etats)) {
      etatsVus.add(e);
      const l = parEtat.get(e);
      if (l) l.push(i);
      else parEtat.set(e, [i]);
    }
    // La fondation d'une cité ne la couvre pas : il lui faut une entrée de plus.
    if (journal[i].kind === "founding") continue;
    for (const v of new Set(villes)) {
      const l = parVille.get(v);
      if (l) l.push(i);
      else parVille.set(v, [i]);
    }
  }
  const couvrir = (liste: readonly number[] | undefined, voulu: number) => {
    if (liste === undefined) return;
    let deja = liste.reduce((n, i) => n + garde[i], 0);
    for (const i of liste) {
      if (deja >= voulu || total >= max) return;
      if (garde[i] || !sousLaPart(i)) continue;
      prendre(i);
      deja += 1;
    }
  };
  for (const e of [...etatsVus].sort()) couvrir(parEtat.get(e), ENTREES_PAR_ETAT);
  for (const v of monde.citesDeLaCarte) couvrir(parVille.get(v), 1);
  for (const i of ordre) {
    if (total >= max) break;
    if (!garde[i] && journal[i].kind === "ruin" && sousLaPart(i)) prendre(i);
  }

  // 4. Le reste, par importance, aucune famille au-delà de 30 % du plafond.
  for (const i of ordre) {
    if (total >= max) break;
    if (garde[i] || !sousLaPart(i)) continue;
    prendre(i);
  }

  const out: number[] = [];
  garde.forEach((g, i) => {
    if (g) out.push(i);
  });
  return out;
}

const NOMBRES = ["", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix"];

/** « trois ans », « 14 ans ». */
function ans(n: number): string {
  return `${n <= 10 ? NOMBRES[n] : String(n)} an${n > 1 ? "s" : ""}`;
}

/** La durée d'un événement, en années comptées (une sécheresse de 120 à 122 dure trois ans). */
function annees(event: HistoryEvent, presentYear: number): number {
  return "endYear" in event ? Math.max(1, (event.endYear ?? presentYear) - event.year + 1) : 1;
}

/** Une cause écartée, résumée en quelques mots : « après trois ans de sécheresse ». */
function resumeDeCause(event: SimEvent, cause: SimEvent, presentYear: number): string {
  const n = annees(cause, presentYear);
  switch (cause.kind) {
    case "drought":
      return n > 1 ? `après ${ans(n)} de sécheresse` : "après une sécheresse";
    case "famine":
      return n > 1 ? `après ${ans(n)} de famine` : "après une famine";
    case "game_collapse":
      return "après l'effondrement du gibier";
    case "wolf_winter":
      return "après un hiver des loups";
    case "epidemic":
      return "après une épidémie";
    case "eruption":
      return "après une éruption";
    case "flood":
      return "après une crue";
    case "storm":
      return "après une tempête";
    case "land_ruined":
      return "quand la terre a cédé";
    case "earthquake":
      return "après un séisme";
    case "locusts":
      return "après une nuée de sauterelles";
    case "climate_era":
      return cause.tone === "froid" ? "au cœur d'un âge froid" : "au cœur d'un âge doux";
    case "war":
      return n > 1 ? `pendant une guerre de ${ans(n)}` : "pendant une guerre";
    case "war_end":
      // V4-231 : une guerre ou un soulèvement naît d'une rancune ; une chute ou une sécession suit la défaite elle-même.
      if (event.cause?.kind !== "rancune") return `après la guerre perdue de ${cause.year}`;
      return `en souvenir de la paix de ${cause.year}`;
    case "town_taken":
      if (event.cause?.kind === "instabilite") return `après les conquêtes de ${cause.year}`;
      return `depuis la perte d'une ville en ${cause.year}`;
    case "ruin":
      return `après l'abandon d'une ville en ${cause.year}`;
    case "state_birth":
      return `depuis la naissance d'un royaume en ${cause.year}`;
    case "state_fall":
      return `après la chute d'un royaume en ${cause.year}`;
    case "schism":
      return event.kind === "faith" ? `né en ${cause.year}` : `depuis le schisme de ${cause.year}`;
    case "founding":
    case "refounding":
      return "essaimée d'une ville plus ancienne";
    case "economic_era":
      return cause.tone === "crise" ? "après une crise" : "au sortir d'un âge d'or";
    case "played_fact":
      return cause.fact === "reserves_detruites" ? "après la destruction de greniers" : `à la suite des événements de ${cause.year}`;
    case "schism":
      return "après un schisme";
    case "faith":
      return `après avoir été mis hors la loi en ${cause.year}`;
    case "succession":
      return { regency: "sous une régence", crisis: "pendant une crise de succession", partition: `après le partage du royaume en ${cause.year}`, union: `après l'union des couronnes en ${cause.year}`, marriage: `par un mariage de ${cause.year}` }[cause.outcome];
    case "ruler_death":
      return "à la fin d'un règne";
    case "ruler_raised":
      return `depuis que la magie a rappelé un souverain, en ${cause.year}`;
    case "power_rise":
      return `sous ${cause.name}, venu en ${cause.year}`;
    case "power_end":
      return `après la fin de ${cause.name}, en ${cause.year}`;
    case "magic_disaster":
      return `après un sortilège qui a mal tourné en ${cause.year}`;
    case "violence":
      return { sack: `après le sac d'une ville en ${cause.year}`, massacre: `après le massacre de ${cause.year}`, purge: `après la purge de ${cause.year}` }[cause.form];
    case "state_birth":
      return `après la sécession de ${cause.year}`;
    case "uprising":
      return `après le soulèvement de ${cause.year}`;
    case "debt":
      return `après la dette de ${cause.year}`;
    case "debasement":
      return `depuis que l'État rogne ses pièces, en ${cause.year}`;
    case "drug_crisis":
      return n > 1 ? `pendant une crise de la drogue de ${ans(n)}` : "pendant une crise de la drogue";
    case "edict":
    case "vice_policy":
      return `après l'édit de ${cause.year}`;
    case "bankruptcy":
      return `après la banqueroute de ${cause.year}`;
    case "tax_revolt":
      return `après la révolte fiscale de ${cause.year}`;
    case "mutiny":
      return `après la mutinerie de ${cause.year}`;
    case "usage_lost":
      return `depuis que le pouvoir ne paie plus, en ${cause.year}`;
    case "servile_revolt":
      return `après la révolte d'esclaves de ${cause.year}`;
    case "abolition":
      return `après l'abolition de ${cause.year}`;
    case "servitude_restored":
      return `après le retour de l'esclavage en ${cause.year}`;
    case "institution_founded":
      return `depuis la fondation d'une institution en ${cause.year}`;
    case "kinship_shift":
      return `depuis que les maisons ont changé d'usage, en ${cause.year}`;
    case "language_shift":
      return `depuis qu'on y a changé de langue, en ${cause.year}`;
    case "language_born":
      return `depuis qu'une langue y est née, en ${cause.year}`;
    case "language_law":
      return `depuis la loi de ${cause.year} sur les langues`;
    case "language_revived":
      return `depuis qu'une langue interdite s'y reparle, en ${cause.year}`;
    case "language_died":
      return `depuis qu'une langue s'est éteinte, en ${cause.year}`;
    case "labour_shift":
      return `depuis qu'on y travaille autrement, en ${cause.year}`;
    case "knowledge_passed":
      return `depuis qu'un savoir y est arrivé, en ${cause.year}`;
    case "knowledge_lost":
      return `depuis qu'un savoir s'y est perdu, en ${cause.year}`;
    case "knowledge_recovered":
      return `depuis qu'un savoir y a été retrouvé, en ${cause.year}`;
    case "body_founded":
      return `depuis la fondation d'un corps en ${cause.year}`;
    case "body_ended":
      return `après la fin d'un corps en ${cause.year}`;
    case "crackdown":
      return `après une rafle en ${cause.year}`;
    case "coming_to_light":
      return `depuis que tout est sorti au jour, en ${cause.year}`;
    case "shadow_feud":
      return `après des règlements de comptes en ${cause.year}`;
    case "pact_signed":
      return `depuis le pacte de ${cause.year}`;
    case "pact_broken":
      return `après le pacte rompu de ${cause.year}`;
    case "contest":
      return `après la contestation de ${cause.year}`;
    case "law_demand":
      return `après la demande de ${cause.year}`;
    case "regime_change":
      return `depuis que le pouvoir a changé, en ${cause.year}`;
    case "institution_ended":
      return `après la fin d'une institution en ${cause.year}`;
    default:
      return `à la suite des événements de ${cause.year}`;
  }
}

/**
 * Les causes suivent : quand un événement gardé a une cause directe
 * (`because`) que la frise n'a pas gardée, la cause est résumée en quelques
 * mots pour le texte de l'entrée, plutôt qu'ajoutée. Clé : l'identifiant de
 * l'événement (`idOf`).
 */
export function notesDeCause(journal: readonly SimEvent[], gardes: readonly number[], presentYear: number): Record<string, string> {
  const garde = new Set(gardes);
  const indiceDe = new Map<string, number>();
  journal.forEach((e, i) => {
    const id = idOf(e);
    if (!indiceDe.has(id)) indiceDe.set(id, i);
  });
  const notes: Record<string, string> = {};
  for (const i of gardes) {
    const cause = journal[i].cause;
    if (cause === undefined || !("because" in cause)) continue;
    // V4-52 : une guerre de religion n'a pas d'événement pour cause ; elle le dit quand même.
    if (cause.kind === "foi" && journal[i].kind !== "faith") notes[idOf(journal[i])] = "au nom de la foi";
    // V5-18 : ce qui a tracé un chemin, ou laissé une route à l'abandon.
    if (cause.kind === "fondation") notes[idOf(journal[i])] = "tracé par les pas des colons";
    if (cause.kind === "entretien") notes[idOf(journal[i])] = "plus personne n'est payé pour la tenir";
    // V4-270 : une guerre née d'un scandale dit ce qui scandalise.
    if (cause.kind === "scandale" && cause.pratiques[0]) notes[idOf(journal[i])] = `« ${CE_QU_ON_DIT_D_EUX[cause.pratiques[0] as Pratique] ?? "ils ne vivent pas comme nous"} »`;
    const ecartee = cause.because.map((id) => indiceDe.get(id)).find((k): k is number => k !== undefined && !garde.has(k));
    if (ecartee === undefined) continue;
    notes[idOf(journal[i])] = resumeDeCause(journal[i], journal[ecartee], presentYear);
  }
  return notes;
}
