import type { SettlementBlockData, SettlementHistoryPresent } from "../schemas/blocks/settlement";
import { applyRegimeEffect, initialRegime, regimeAt, type RegimeAggregate, type RegimeBlockData } from "./regime";
import type { RepereDeLAnnee } from "./passages";
import { direLePactePresent, pacteDontOnParle } from "./diplomatieEnVille";
import { affaireNotoire, direLaCause } from "./politiqueEnVille";
import { deriveSeed } from "./seed";
import { delaiConnu, etapesDesHeures, phraseDeLaCorrection, phraseDeLaNouvelle, versionDeLaNouvelle, type DelaisDeNouvelles } from "./nouvelles";
import { eventTypeOf, eventsOfWeek, villeDEvenements, type CityEvent, type EventCity } from "./events";

/**
 * V3.2-35 — Le rattrapage d'une ville et les nouvelles qui voyagent
 * (`specs/vie-du-monde.md` §8, décision 14, ADR 0115).
 *
 * Loin du personnage, le monde vit à la semaine. Rien ne tourne en continu :
 * à l'arrivée dans une ville (ou quand une semaine passe là où il se
 * trouve), on TIRE les semaines écoulées depuis la dernière tirée, à graine
 * fixe, et leurs événements déplacent le régime de la ville (un choc qui
 * fond ensuite vers l'équilibre, `applyRegimeEffect`). Au-delà d'un an
 * d'absence, on tire par mois ; au-delà de dix ans, plus rien : le régime a
 * de toute façon rejoint son équilibre depuis longtemps.
 *
 * Un événement d'une grande portée (une émeute, une disette) arrive ailleurs
 * comme rumeur. V4-46 (`nouvelles.ts`) : au bout de son délai de route quand
 * la carte le donne, sinon selon la distance dans l'arbre des lieux ; elle a
 * pu se déformer en chemin, et une suivante la corrige alors.
 *
 * Module PUR.
 */

/** Une première visite donne à la ville ses huit dernières semaines (comme les intrigues, `FIRST_VISIT_WEEKS`). */
const PREMIERE_VISITE = 8;
/** La dernière année se tire à la semaine. */
const UN_AN = 52;
/** Au-delà, par mois de quatre semaines. */
const UN_MOIS = 4;
/** Et rien au-delà de dix ans. */
const DIX_ANS = 520;
/** Les rumeurs d'au plus huit semaines d'un coup (un long voyage ne rapporte pas des années de nouvelles). */
const RUMEURS_MAX_SEMAINES = 8;

export interface Tranche {
  week: number;
  /** 1 : une semaine ; 4 : un mois d'un coup, à partir de `week`. */
  span: number;
}

/** Les tranches à tirer pour aller de `lastWeek` (déjà tirée) à `toWeek`, dans l'ordre. */
export function tranchesARattraper(lastWeek: number | null, toWeek: number): Tranche[] {
  const last = Math.max(lastWeek ?? toWeek - PREMIERE_VISITE, toWeek - DIX_ANS);
  if (last >= toWeek) return [];
  const debutSemaines = Math.max(last, toWeek - UN_AN);
  const out: Tranche[] = [];
  for (let w = last + 1; w <= debutSemaines; w += UN_MOIS) out.push({ week: w, span: Math.min(UN_MOIS, debutSemaines - w + 1) });
  for (let w = debutSemaines + 1; w <= toWeek; w++) out.push({ week: w, span: 1 });
  return out;
}

export interface RattrapageDeVille {
  /** Les événements de la semaine tirés, dans l'ordre. */
  events: CityEvent[];
  /** Le régime après leurs effets ; `null` si rien ne l'a touché et qu'il n'existait pas. */
  regime: RegimeBlockData | null;
  touched: boolean;
}

/**
 * Tire les semaines écoulées et applique leurs effets au régime, semaine
 * après semaine : une émeute rend la suivante plus probable. Même arrivée,
 * même résultat.
 */
export function rattraperLaVille(params: { city: EventCity; settlement: SettlementBlockData; regime: RegimeBlockData | null; lastWeek: number | null; toWeek: number }): RattrapageDeVille {
  let regime = params.regime;
  let touched = false;
  const events: CityEvent[] = [];
  for (const t of tranchesARattraper(params.lastWeek, params.toWeek)) {
    const base = regime ?? initialRegime(params.settlement);
    const drawn = eventsOfWeek(params.city, regimeAt(base, t.week), t.week, t.span);
    for (const ev of drawn) {
      events.push(ev);
      const effects = eventTypeOf(ev.key)?.effects;
      if (!effects) continue;
      for (const [agg, delta] of Object.entries(effects) as [RegimeAggregate, number][]) {
        regime = applyRegimeEffect(regime ?? initialRegime(params.settlement), t.week, agg, delta);
        touched = true;
      }
    }
  }
  return { events, regime, touched };
}

interface Arete {
  source_entity_id: string;
  target_entity_id: string;
}

/** Le nombre de sauts entre deux lieux dans l'arbre « fait partie de », `null` s'ils ne se rejoignent pas. */
export function distanceEnSauts(a: string, b: string, edges: readonly Arete[]): number | null {
  if (a === b) return 0;
  const voisins = new Map<string, string[]>();
  for (const e of edges) {
    voisins.set(e.source_entity_id, [...(voisins.get(e.source_entity_id) ?? []), e.target_entity_id]);
    voisins.set(e.target_entity_id, [...(voisins.get(e.target_entity_id) ?? []), e.source_entity_id]);
  }
  const vus = new Map<string, number>([[a, 0]]);
  const file = [a];
  while (file.length > 0) {
    const ici = file.shift()!;
    for (const v of voisins.get(ici) ?? []) {
      if (vus.has(v)) continue;
      const d = vus.get(ici)! + 1;
      if (v === b) return d;
      vus.set(v, d);
      file.push(v);
    }
  }
  return null;
}

/** Le délai d'une rumeur, en semaines : une de plus par sauts au-delà du voisinage, six au plus. */
export function delaiDeRumeur(sauts: number | null): number {
  if (sauts === null) return 6;
  return Math.min(6, Math.max(1, sauts - 1));
}

/** Une nouvelle de cette sorte va-t-elle aussi loin ? `region` : trois sauts au plus ; `loin` : partout. */
export function voyageJusqua(key: string, sauts: number | null): boolean {
  const reach = eventTypeOf(key)?.reach;
  if (reach === "loin") return true;
  return reach === "region" && sauts !== null && sauts <= 3;
}

export interface SourceDeRumeur {
  cityId: string;
  name: string;
  settlement: SettlementBlockData;
  regime: RegimeBlockData | null;
}

export interface Rumeur {
  id: string;
  cityId: string;
  /** La semaine où elle arrive ici. */
  week: number;
  phrase: string;
  /** V4-222 : la sorte d'événement et la distance, pour que le tamis du présent la pèse. */
  genre: string;
  sauts: number | null;
  /** V4-46 : l'événement de la semaine dont elle parle (sa sorte, son jour), pour le porter ailleurs ; absent d'une rumeur de l'histoire. */
  key?: string;
  day?: number;
  /** Le nom de la ville où c'est vraiment arrivé. */
  ville?: string;
  /** V3.2-195 : l'événement de l'histoire dont elle parle (son identifiant), pour une rumeur née du présent de l'histoire. */
  source?: string;
}

/** Le chemin d'une ville jusqu'ici : ses étapes (la portée des nouvelles) et son délai en semaines ; `null` : rien n'en vient. */
function cheminDesNouvelles(p: { hereId: string; edges: readonly Arete[]; delais?: DelaisDeNouvelles }, cityId: string): { sauts: number | null; delai: number } | null {
  const heures = delaiConnu(p.delais, p.hereId, cityId);
  if (heures === null) return null;
  if (heures !== undefined) return { sauts: etapesDesHeures(heures), delai: Math.max(1, Math.ceil(heures / (24 * 7))) };
  const sauts = distanceEnSauts(p.hereId, cityId, p.edges);
  return { sauts, delai: delaiDeRumeur(sauts) };
}

/** Au-delà de trois sauts, une guerre n'arrive que déformée ; au-delà de six, plus du tout (ADR 0104 §3 : la ville ne sait que ce qui lui parvient). */
const GUERRE_DEFORMEE_SAUTS = 6;

/** La phrase d'une rumeur du présent de l'histoire, ou `null` si elle ne vient pas jusqu'ici. */
function phraseDeLHistoire(genre: "famine" | "epidemie" | "guerre" | "trone" | "contestation" | "pacte", ville: string, sauts: number | null, h: SettlementHistoryPresent): string | null {
  const proche = sauts !== null && sauts <= 3;
  if (genre === "guerre") {
    if (proche) return `On dit que ${ville} est en guerre ; les routes de ce côté ne sont plus sûres.`;
    return sauts !== null && sauts <= GUERRE_DEFORMEE_SAUTS ? "Des voyageurs parlent d'une guerre lointaine, sans savoir dire où." : null;
  }
  if (!proche) return null;
  if (genre === "pacte") {
    const p = pacteDontOnParle(h.diplomacy);
    return p ? `On dit qu'à ${ville} un accord vient d'être scellé : ${direLePactePresent(p)[0]!.toLowerCase()}${direLePactePresent(p).slice(1)}.` : null;
  }
  if (genre === "contestation") {
    const c = affaireNotoire(h.politics);
    const cause = c && direLaCause(c);
    return cause ? `On dit que cela gronde à ${ville}. ${cause}` : null;
  }
  if (genre === "trone") return h.throne?.trouble?.kind === "regency" ? `À ${ville}, dit-on, c'est une régence qui gouverne : qui a hérité est encore enfant.` : `On dit que le trône dont dépend ${ville} est disputé ; chacun choisit son camp.`;
  if (genre === "famine") return h.famine?.end === null ? `On dit que la famine ronge ${ville} depuis l'an ${h.famine.since}.` : `On dit que ${ville} se relève à peine d'une famine.`;
  return h.epidemic?.end === null ? `Une fièvre frappe ${ville}, dit-on ; on évite d'y aller.` : `${ville} sort d'une épidémie, raconte-t-on.`;
}

/**
 * V3.2-195 (spec §7.5) — la famine, l'épidémie, la guerre et le trône disputé (V4-44) que l'histoire
 * laisse aux autres villes arrivent ici en rumeurs, une par événement de
 * l'histoire (la ville la plus proche le raconte), avec leur source. Elles
 * arrivent la semaine du délai de la distance, puis restent dans l'air : la
 * scène ne garde qu'une fois chaque nouvelle (identifiant stable). Une ville
 * sans présent d'histoire n'en fait naître aucune.
 */
export function rumeursDeLHistoire(params: { sources: readonly SourceDeRumeur[]; hereId: string; edges: readonly Arete[]; toWeek: number; delais?: DelaisDeNouvelles }): Rumeur[] {
  const meilleure = new Map<string, { sauts: number; rumeur: Rumeur }>();
  for (const src of params.sources) {
    const h = src.settlement.history_present;
    if (!h || src.cityId === params.hereId) continue;
    const chemin = cheminDesNouvelles(params, src.cityId);
    if (chemin === null) continue;
    const { sauts, delai } = chemin;
    if (params.toWeek < delai) continue;
    const affaire = affaireNotoire(h.politics);
    const pacte = pacteDontOnParle(h.diplomacy);
    const sujets: Array<["famine" | "epidemie" | "guerre" | "trone" | "contestation" | "pacte", string | null]> = [
      ["famine", h.famine?.source ?? null],
      ["epidemie", h.epidemic?.source ?? null],
      ["guerre", h.war],
      // V4-44 : la régence ou la crise d'un trône voisin.
      ["trone", h.throne?.trouble?.source ?? null],
      // V4-277 : du refus de l'impôt à la révolte, on en parle au loin.
      ["contestation", affaire ? `contest:${affaire.since}:${src.cityId}:${affaire.group}` : null],
      // V4-279 : ce que deux pays viennent de signer.
      ["pacte", pacte ? `pact_signed:${pacte.since}:${pacte.pact}:${pacte.states.map((s) => s.id).join("+")}` : null],
    ];
    for (const [genre, source] of sujets) {
      if (!source) continue;
      const phrase = phraseDeLHistoire(genre, src.name, sauts, h);
      if (!phrase) continue;
      const d = sauts ?? Number.MAX_SAFE_INTEGER;
      const deja = meilleure.get(source);
      if (deja && deja.sauts <= d) continue;
      meilleure.set(source, { sauts: d, rumeur: { id: `rumeur-${source}`, cityId: src.cityId, week: params.toWeek, phrase, genre, sauts, source } });
    }
  }
  return [...meilleure.values()].map((m) => m.rumeur);
}

/** Une nouvelle déformée se corrige en trois semaines au plus (`versionDeLaNouvelle`). */
const CORRECTION_MAX = 3;

/** La ville qu'on nomme par erreur : une autre que celle d'où vient la nouvelle. */
function autreVille(sources: readonly SourceDeRumeur[], src: SourceDeRumeur, evenement: string): string | null {
  const autres = sources.filter((s) => s.cityId !== src.cityId);
  return autres.length === 0 ? null : autres[deriveSeed(0, "autre-ville", evenement) % autres.length]!.name;
}

/**
 * Les rumeurs qui arrivent dans la ville `hereId` pendant les semaines
 * `]fromWeek, toWeek]` : les événements de la semaine des autres villes, tirés
 * comme leur rattrapage les tirerait à l'équilibre du moment (un ouï-dire peut
 * différer du détail qu'on apprendra sur place), assez portés pour venir
 * jusqu'ici, et pas cachés.
 */
export function rumeursDue(params: { sources: readonly SourceDeRumeur[]; hereId: string; edges: readonly Arete[]; fromWeek: number; toWeek: number; annee?: RepereDeLAnnee; delais?: DelaisDeNouvelles; /** V4-46 : les événements que le personnage a annoncés ici avant la route. */ annoncees?: ReadonlySet<string> }): Rumeur[] {
  const from = Math.max(params.fromWeek, params.toWeek - RUMEURS_MAX_SEMAINES);
  if (from >= params.toWeek) return [];
  const out: Rumeur[] = [];
  for (const src of params.sources) {
    if (src.cityId === params.hereId) continue;
    const chemin = cheminDesNouvelles(params, src.cityId);
    if (chemin === null) continue;
    const { sauts, delai } = chemin;
    const city: EventCity = villeDEvenements(src.settlement, params.annee);
    const base = src.regime ?? initialRegime(src.settlement);
    for (let arrivee = from + 1; arrivee <= params.toWeek; arrivee++) {
      // V4-46 : la nouvelle de cette semaine-là, et les corrections de celles des semaines d'avant.
      for (let retard = 0; retard <= CORRECTION_MAX; retard++) {
        const w = arrivee - delai - retard;
        if (w < 0) break;
        for (const ev of eventsOfWeek(city, regimeAt(base, w), w)) {
          if (ev.visibility === "hidden" || !voyageJusqua(ev.key, sauts)) continue;
          const phrase = eventTypeOf(ev.key)?.phrase ?? ev.key;
          const deLa = { cityId: src.cityId, week: arrivee, key: ev.key, day: ev.day, ville: src.name, genre: ev.key, sauts };
          if (params.annoncees?.has(ev.id)) {
            if (retard === 0) out.push({ ...deLa, id: `rumeur-${ev.id}`, phrase: `Des voyageurs venus de ${src.name} confirment ce que le personnage avait annoncé ici : « ${phrase} »` });
            continue;
          }
          const { version, corrigeeApres } = versionDeLaNouvelle(ev.id, params.hereId, sauts);
          if (corrigeeApres !== retard) {
            if (retard !== 0) continue;
          } else if (retard !== 0 && version !== "fidele") {
            out.push({ ...deLa, id: `correction-${ev.id}`, phrase: phraseDeLaCorrection({ ville: src.name, phrase, version, autreVille: autreVille(params.sources, src, ev.id) }) });
            continue;
          }
          // Déformée, elle ne se porte pas ailleurs : le personnage n'en sait la vérité qu'à la correction.
          out.push({ ...(version === "fidele" ? deLa : { cityId: src.cityId, week: arrivee, genre: ev.key, sauts }), id: `rumeur-${ev.id}`, phrase: phraseDeLaNouvelle({ ville: src.name, phrase, version, autreVille: autreVille(params.sources, src, ev.id) }) });
        }
      }
    }
  }
  return [...out, ...rumeursDeLHistoire({ sources: params.sources, hereId: params.hereId, edges: params.edges, toWeek: params.toWeek, ...(params.delais ? { delais: params.delais } : {}) })];
}
