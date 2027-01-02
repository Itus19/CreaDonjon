import { NATURES_DE_RUINE } from "../../milieu";
import type { AbstractWorld } from "../../world";
import type { HistoryEvent } from "../simulate";
import { graineDeLAnnee, tirage } from "./couches";
import { retenirFleau, type WorldSimState } from "./etat";
import { eventId, type Cause } from "./journal";
import { CAPACITE_PAR_HABITANT, type MondeSim } from "./monde";
import { effetDe } from "./reponses";

/**
 * V4-40 (spec §17) — la couche des terres.
 *
 * - **La terre explique le passé.** La carte dit combien il y a de grandes et de
 *   petites villes ; la terre dit lesquelles : dans le passé, les plus grandes
 *   capacités vont aux terres fertiles et bien reliées. La capacité de chaque
 *   ville glisse ensuite vers celle de la carte, pour que le présent soit tenu.
 * - **La terre s'use.** Une ville qui vit aux limites de sa terre l'épuise, plus
 *   vite sur une pente, un sol sec ou irrigué. Une terre usée nourrit moins, et
 *   un jour elle cède d'un coup : des champs perdus, des bois rasés, le sel qui
 *   remonte. Elle ne se remet qu'en quelques siècles, quand on lui en demande moins.
 *
 * Elle écrit `capacite`, `facteurTerre` et `boisPerdus` dans le monde indexé,
 * que lisent les récoltes, la population, l'économie et les crues.
 */
export interface TerresSim {
  /** Par ville, l'usure de sa terre, de 0 à 10 000 (entiers : l'instantané les garde sans perte). */
  usure: number[];
  /** L'usure que la capacité de la carte compte déjà : au présent, la carte dit ce que la ville nourrit, terre usée comprise. */
  reference: number[];
  /** L'année où la terre a cédé, tant qu'elle ne s'est pas remise ; `null` sinon. */
  cedee: (number | null)[];
  /** Par région : le poids des terres usées dans la famine en cours, à comparer aux autres pertes. */
  famine: number[];
}

/** Le plan du passé : la capacité de la terre jusqu'à `debut`, celle de la carte dès `fin`. */
export interface TravailTerres {
  plan: { debut: number; fin: number; passe: Float64Array } | null;
}

export const USURE_MAX = 10_000;
/** La couche use et repose les terres tous les cinq ans, de cinq ans d'un coup. */
export const PAS_DES_TERRES = 5;
/**
 * Ce qu'une terre porte sans s'user, en part de ce qu'elle nourrit neuve :
 * `0,97 − 0,2 × fragilité`, soit 91 % pour les limons d'un fleuve et 67 % pour
 * une pente sèche. Au-delà, elle s'use, à pleine charge, de 0,4 % par an pour
 * une fragilité de 1.
 */
const CHARGE_LEGERE = 0.97;
const CHARGE_FRAGILE = 0.2;
const USURE_AN = 0.004;
/** Elle se repose de 0,5 % par an quand plus personne ne la travaille. */
const REPOS_AN = 0.005;
/** Une terre morte ne nourrit plus que 45 % de ce qu'elle nourrissait. */
const POIDS_DE_L_USURE = 0.55;
/** À partir de cette usure, elle peut céder : jusqu'à 0,8 % par an, deux fois plus pendant une sécheresse. */
const SEUIL_DE_RUPTURE = 0.4;
const RUPTURE_AN = 0.008;
/** En cédant, elle perd d'un coup entre un tiers et les deux tiers de ce qui lui restait. */
const RUPTURE_MIN = 0.35;
const RUPTURE_ECART = 0.3;
/** Sous cette usure, une terre qui avait cédé est remise. */
const REMISE = 0.35;
/** La carte commence à peser à la moitié de l'histoire ; l'écart de départ est tel qu'aucune ville ne change de plus de 1 % par an. */
const DEBUT_DU_GLISSEMENT = 0.5;
const GLISSEMENT_AN = 0.01;
/** La part du hasard dans la grandeur d'une ville : un site moyen peut l'emporter sur un bon. */
const HASARD = 0.35;
const RANG_DU_HASARD = 90;

type Emit = (event: HistoryEvent, cause?: Cause) => void;

export function terresInitiales(monde: MondeSim): TerresSim {
  const n = monde.siteIds.length;
  return { usure: new Array<number>(n).fill(0), reference: new Array<number>(n).fill(0), cedee: new Array<number | null>(n).fill(null), famine: new Array<number>(monde.regionIds.length).fill(0) };
}

/** Ce que vaut un site pour qu'une ville y grandisse : sa terre d'abord, puis ses routes et ses ressources. */
export function valeurDuSite(monde: MondeSim, i: number): number {
  let bits = 0;
  for (let b = monde.ressources[i]; b > 0; b >>= 1) bits += b & 1;
  return monde.fertilite[i] * (0.5 + monde.acces[i]) * (1 + 0.1 * bits);
}

/**
 * Le plan du passé : les villes de la carte rangées par la valeur de leur
 * site reçoivent, dans cet ordre, les capacités de la carte. Le monde a donc
 * autant de grandes villes et de bouches à nourrir qu'au présent, ailleurs.
 * Un emplacement hors carte suit sa terre.
 */
export function planDesTerres(world: AbstractWorld, monde: MondeSim, years: number, convergence: number): NonNullable<TravailTerres["plan"]> {
  const n = monde.siteIds.length;
  const graine = graineDeLAnnee(world.seed, "terres", world.presentYear - years - 1);
  const start = world.presentYear - years;
  const debut = Math.min(convergence, start + Math.floor(DEBUT_DU_GLISSEMENT * years));
  const passe = Float64Array.from(monde.capaciteCarte);
  // V5-17 : la terre a déjà dit ce que chaque ville nourrit, il n'y a pas de tailles de carte à distribuer.
  if (world.terreLibre) return { debut: Infinity, fin: Infinity, passe };
  const carte: number[] = [];
  for (let i = 0; i < n; i++) {
    if (monde.horsCarte[i]) passe[i] *= Math.min(1.5, Math.max(0.5, monde.fertilite[i]));
    else carte.push(i);
  }
  const score = carte.map((i) => valeurDuSite(monde, i) * (1 + HASARD * (2 * tirage(graine, i, RANG_DU_HASARD) - 1)));
  const ordre = carte.map((_, k) => k).sort((a, b) => score[b] - score[a] || a - b);
  const tailles = carte.map((i) => monde.capaciteCarte[i]).sort((a, b) => b - a);
  const borne = Math.exp(GLISSEMENT_AN * (convergence - debut));
  ordre.forEach((k, rang) => {
    const i = carte[k];
    passe[i] = Math.min(monde.capaciteCarte[i] * borne, Math.max(monde.capaciteCarte[i] / borne, tailles[rang]));
  });
  // V4-266 : au présent libre, la terre ne revient jamais aux tailles de la carte ; chaque ville garde ce que vaut son site.
  return world.presentLibre ? { debut: Infinity, fin: Infinity, passe } : { debut, fin: convergence, passe };
}

/** La part de la carte dans la capacité de l'année : 0 dans le passé, 1 dès la fenêtre de convergence et après le présent. */
function partDeLaCarte(t: TravailTerres, year: number): number {
  const p = t.plan;
  if (p === null || year >= p.fin) return 1;
  return year <= p.debut ? 0 : (year - p.debut) / (p.fin - p.debut);
}

/** Le chemin du passé à la carte, en ligne droite : ce que des villes perdent, d'autres le gagnent, et le monde ne se vide pas en route. */
const entreDeux = (passe: number, carte: number, g: number): number => passe + g * (carte - passe);

/** Relit de l'état ce que l'usure laisse aux terres : avant chaque année, et avant le rattrapage d'une ville. */
export function poserLesTerres(state: WorldSimState, monde: MondeSim, t: TravailTerres = { plan: null }, year = Infinity): void {
  const s = state.terres;
  if (s === undefined) return;
  const g = partDeLaCarte(t, year);
  const n = monde.siteIds.length;
  for (let i = 0; i < n; i++) {
    const usure = s.usure[i] / USURE_MAX;
    const facteur = Math.min(1.2, Math.max(0.3, 1 - POIDS_DE_L_USURE * (usure - s.reference[i] / USURE_MAX)));
    monde.facteurTerre[i] = facteur;
    monde.boisPerdus[i] = NATURES_DE_RUINE[monde.nature[i]] === "deforestation" ? usure : 0;
    const carte = monde.capaciteCarte[i];
    const base = g >= 1 || t.plan === null ? carte : g <= 0 ? t.plan.passe[i] : entreDeux(t.plan.passe[i], carte, g);
    monde.capacite[i] = base * facteur;
  }
  nourrirLesCapitales(state, monde);
}

/** V5-17 (§35.4) — une capitale vit aussi de ses villes : cette part de ce qu'elles nourrissent lui revient (un dixième, réglé par V5-68 sur nos emplacements), sans dépasser quatre fois sa propre terre. */
const PART_DES_VILLES = 0.1;
const CAPITALE_MAX = 4;

/**
 * Là où la terre décide, les villes se ressemblent : c'est l'État qui fait la
 * grande ville. La part vaut pour la table comme pour la place (`capacite` est
 * lue par les récoltes et par la croissance) : une capitale qui grandirait sans
 * être nourrie connaîtrait la famine chaque année.
 */
function nourrirLesCapitales(state: WorldSimState, monde: MondeSim): void {
  if (!monde.terreLibre) return;
  const { maitre } = state.politique;
  const parEtat = new Float64Array(state.states.length);
  for (let i = 0; i < maitre.length; i++) if (maitre[i]! >= 0 && state.sites[i]!.founded) parEtat[maitre[i]!]! += monde.capacite[i]!;
  for (let i = 0; i < maitre.length; i++) {
    const etat = state.states[maitre[i]!];
    if (etat === undefined || !etat.founded || etat.capitalSiteId !== monde.siteIds[i] || !state.sites[i]!.founded) continue;
    const sienne = monde.capacite[i]!;
    monde.capacite[i] = Math.min(CAPITALE_MAX * sienne, sienne + PART_DES_VILLES * (parEtat[maitre[i]!]! - sienne));
  }
}

export function stepTerres(state: WorldSimState, year: number, graine: number, monde: MondeSim, t: TravailTerres, emit: Emit): void {
  const s = state.terres;
  if (s === undefined) return;
  const n = monde.siteIds.length;
  const p = state.population;
  const g = partDeLaCarte(t, year);

  // 1. Le glissement vers la carte : les gens suivent, peu à peu, les terres que la carte favorise.
  if (t.plan !== null && g > 0) {
    const avant = partDeLaCarte(t, year - 1);
    for (let i = 0; i < n; i++) {
      if (g > avant && state.sites[i].founded) p.pop[i] *= entreDeux(t.plan.passe[i], monde.capaciteCarte[i], g) / entreDeux(t.plan.passe[i], monde.capaciteCarte[i], avant);
      s.reference[i] = Math.round(g * s.usure[i]);
    }
  }
  poserLesTerres(state, monde, t, year);

  // 2. L'usure et le repos, tous les cinq ans ; une terre à bout peut céder.
  if ((year - state.startYear) % PAS_DES_TERRES !== 0) return;
  let change = false;
  for (let i = 0; i < n; i++) {
    const vivante = state.sites[i].founded;
    // La charge se compte sur la terre neuve : une ville qui a grandi sur une terre intacte pèse de tout son poids quand elle s'use.
    const charge = vivante ? (p.pop[i] * CAPACITE_PAR_HABITANT * monde.facteurTerre[i]) / monde.capacite[i] : 0;
    const usure = s.usure[i] / USURE_MAX;
    const soins = effetDe(state, i, "terre");
    const legere = CHARGE_LEGERE - CHARGE_FRAGILE * monde.fragilite[i];
    // Plus la carte tient la ville, moins sa charge en dit sur sa terre : c'est la carte qui la peuple, et elle compte déjà l'usure.
    const use = ((year < state.presentYear ? 1 - g : 1) * USURE_AN * monde.fragilite[i] * soins * Math.max(0, charge - legere)) / (1 - legere);
    const repose = REPOS_AN * monde.repos[i] * Math.max(0.1, 1 - charge) * usure;
    let apres = Math.min(1, Math.max(0, usure + PAS_DES_TERRES * (use * (1 - usure) - repose)));
    if (vivante && s.cedee[i] === null && apres > SEUIL_DE_RUPTURE) {
      const r = monde.region[i];
      const secheresse = state.climat.secheresseDebut[r];
      const chance = RUPTURE_AN * PAS_DES_TERRES * ((apres - SEUIL_DE_RUPTURE) / (1 - SEUIL_DE_RUPTURE)) * soins * (secheresse !== null ? 2 : 1);
      if (tirage(graine, i, 0) < chance) {
        const perte = RUPTURE_MIN + RUPTURE_ECART * tirage(graine, i, 1);
        apres += perte * (1 - apres);
        s.cedee[i] = year;
        p.dernierFleau[i] = "land_ruined";
        retenirFleau(state.fleaux[i], [year, "land_ruined", perte]);
        emit(
          { kind: "land_ruined", year, siteId: monde.siteIds[i], nature: NATURES_DE_RUINE[monde.nature[i]], severity: Math.round(perte * 100) / 100 },
          { kind: "usure", because: secheresse !== null && !monde.regionSeule[r] ? [eventId("drought", secheresse, monde.regionIds[r])] : [] },
        );
      }
    } else if (s.cedee[i] !== null && apres < REMISE) s.cedee[i] = null;
    const arrondie = Math.round(apres * USURE_MAX);
    if (arrondie !== s.usure[i]) change = true;
    s.usure[i] = arrondie;
  }
  if (change) poserLesTerres(state, monde, t, year);
}
