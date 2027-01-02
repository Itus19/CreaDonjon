import type { SettlementWealth } from "../../../schemas/blocks/settlement";
import { posteEteint } from "./coffres";
import { guerresDUneAnnee, type WorldSimState } from "./etat";
import { REVENU_DE_FOIRE } from "./foires";
import { eventId, type Cause } from "./journal";
import type { MondeSim } from "./monde";
import { routesOuvertes } from "./pactes";
import { presserLesLiens } from "./territoires";
import { facteurDuVice } from "./vice";
import type { HistoryEvent } from "../simulate";
import { facteurDeServitude } from "./servitude";
import { blocusDesLigues } from "./maisons";
import { effetDesInstitutions } from "./societe";
import { effetDe } from "./reponses";
import { REVENU_D_UN_GRAND_DONJON, vitDUnGrandDonjon } from "./grandsDonjons";
import { commerceTenu } from "./puissances";

/**
 * V3.2-190 (specs/histoire-du-monde.md §5.5, lignes directrices du ticket) —
 * L'économie : le commerce par les liens (modèle gravitaire, coupé par la
 * guerre), la richesse des villes, le trésor des États, les âges d'or et les
 * crises. Le commerce ne crée personne : il porte la nourriture (les récoltes
 * le lisent pour secourir une ville) et relève le plafond de la population.
 */

/** Le volume d'un lien baisse de moitié à 80 km. */
const DISTANCE_COMMERCE = 80;
/** V4-214 (spec §13.2) — une route porte mieux qu'un sentier : le volume du lien, multiplié d'autant. */
export const BONUS_D_UNE_ROUTE = 1.15;
/** V4-279 (choix maison) — un traité de commerce, ou un seul péage pour tous, fait monter le trafic d'autant. */
export const BONUS_D_UN_TRAITE = 1.1;
/** V5-18 — un chemin que personne ne prend n'est regardé qu'une année sur dix, chacun la sienne. */
export const ESSAI_D_UN_CHEMIN = 10;
/** V5-18 (§35.7) — dix ans que l'État d'un des deux bouts ne paie plus ses routes : elles ne valent plus mieux qu'un sentier. */
export const routeDelaissee = (state: WorldSimState, monde: MondeSim, i: number, j: number): boolean =>
  monde.routesLibres === true && state.finances !== undefined && [state.politique.maitre[i], state.politique.maitre[j]].some((e) => e >= 0 && posteEteint(state, e, "roads"));
/** La part du commerce dans le revenu par tête. */
const PART_DU_COMMERCE = 0.3;
/** La richesse suit le revenu, lissée sur une dizaine d'années. */
const LISSAGE_RICHESSE = 0.1;
/**
 * Le trésor : une année de recette par an, moins l'armée (0,6 en paix, 1,15
 * en guerre), moins 0,2 par crise ; borné à [−2, 10]. V4-232 : à
 * 1,3, une guerre enfin vue par l'économie ruinait tous les royaumes par la dette.
 */
export const ARMEE_PAIX = 0.6;
export const ARMEE_GUERRE = 1.15;
const COUT_CRISE = 0.2;
const TRESOR_MIN = -2;
const TRESOR_MAX = 10;
/** Une crise : la famine, ou l'épidémie, dans plus d'un quart des villes de l'État. */
const PART_DE_CRISE = 0.25;
/** La moyenne de la richesse d'un État glisse sur un siècle ; un âge d'or au-dessus de 1,25 fois, une crise sous 0,75, dix ans de suite. */
const MOYENNE_SUR = 100;
const SEUIL_AGE_D_OR = 1.12;
const SEUIL_CRISE = 0.88;
const ERE_ANNEES = 10;
/** Le présent : une ville plus riche que 1,25 fois la médiane monte d'un rang, sous 0,8 fois elle en descend un. */
const PRESENT_HAUT = 1.25;
const PRESENT_BAS = 0.8;
const RANGS: readonly SettlementWealth[] = ["modeste", "correcte", "reputee"];

type Emit = (event: HistoryEvent, cause?: Cause) => void;

/** Le rang de richesse que dit la seule taille d'une ville : le repli d'un monde sans histoire. */
export function richesseDeLaTaille(population: number): SettlementWealth {
  if (population >= 20_000) return "reputee";
  if (population >= 2_000) return "correcte";
  return "modeste";
}

/**
 * Le rang de richesse d'une ville au présent : celui de sa taille, relevé ou
 * abaissé d'un cran selon sa richesse rapportée à la médiane du monde au
 * présent. Les lignes directrices parlaient de cinq rangs : le bloc `settlement`
 * n'en a que trois.
 */
export function richesseDuPresent(population: number, richesse: number, mediane: number): SettlementWealth {
  const base = RANGS.indexOf(richesseDeLaTaille(population));
  const rapport = mediane > 0 ? richesse / mediane : 1;
  const rang = rapport > PRESENT_HAUT ? base + 1 : rapport < PRESENT_BAS ? base - 1 : base;
  return RANGS[Math.min(RANGS.length - 1, Math.max(0, rang))];
}

/**
 * V4-289 (spec §7) — sous cette relation, deux États ne commercent plus : pas une
 * marchandise ne passe de l'un à l'autre, même sans guerre. La paix remet la
 * relation à −0,5 un an après la dernière bataille (`politique.ts`) : la
 * première année de paix, les portes restent donc fermées.
 */
const EMBARGO = -0.5;
export function sousEmbargo(state: Pick<WorldSimState, "politique">, ea: number, eb: number): boolean {
  return ea >= 0 && eb >= 0 && ea !== eb && (state.politique.relation[ea]?.[eb] ?? 0) < EMBARGO;
}

/** L'ouverture d'un lien : 0 entre deux États en guerre l'un contre l'autre ou sous embargo, divisée par deux par une guerre ailleurs ou un port abîmé. */
export function ouvertureDuLien(guerreEntre: boolean, guerreAilleurs: boolean, portAbime: boolean, hostile: boolean): number {
  if (guerreEntre || hostile) return 0;
  return (guerreAilleurs ? 0.5 : 1) * (portAbime ? 0.5 : 1);
}

/** Le volume d'un lien (modèle gravitaire) : `√(pop_i × pop_j) / (1 + distance / 80 km) × ouverture`. */
/**
 * V4-343 (§8.2) — ce que l'art des navires fait aux liens de mer, et l'art des
 * routes aux liens de terre : le savoir du bout qui le tient porte le lien. Lu
 * au seul réglage `savoirs` vivant.
 */
export function savoirDuLien(state: WorldSimState, i: number, j: number, mer: boolean): number {
  const f = mer ? "mer" : "chemins";
  return Math.max(effetDe(state, i, f), effetDe(state, j, f));
}

export function volumeDuLien(popA: number, popB: number, km: number, ouverture: number): number {
  return (Math.sqrt(popA * popB) / (1 + km / DISTANCE_COMMERCE)) * ouverture;
}

/** Le trésor d'un État après un an (pur). Sous zéro, il pèse sur la stabilité (`politique.ts`, V3.2-191). */
export function evoluerTresor(tresor: number, enGuerre: boolean, crises: number): number {
  return Math.min(TRESOR_MAX, Math.max(TRESOR_MIN, tresor + 1 - (enGuerre ? ARMEE_GUERRE : ARMEE_PAIX) - COUT_CRISE * crises));
}

/** Ce que la couche garde entre deux années sans le mettre dans l'état : des index et des tableaux de travail. */
export interface TravailEconomie {
  /** L'État de chaque ville (indice dans `states`), −1 : aucun. */
  etat: Int32Array;
  /** Les liens à plat : ceux de la ville `i` vont de `debut[i]` à `debut[i + 1]`, dans l'ordre de `monde.voisins[i]`. */
  debut: Int32Array;
  volume: Float64Array;
  ouvertureLien: Float64Array;
  /** V5-18 — par lien de terre sans chemin, ce qui y passerait : compté une année sur dix. */
  essai: Float64Array;
  /** Les États en guerre cette année : par paire (`a × S + b`), et chacun. */
  guerre: Uint8Array;
  enGuerre: Uint8Array;
  paires: Map<string, [number, number]>;
  /** Par État : population, richesse × population, villes, villes en famine, villes malades. */
  pop: Float64Array;
  riche: Float64Array;
  villes: Int32Array;
  affamees: Int32Array;
  malades: Int32Array;
  revenus: Float64Array;
  /** V4-215 — la richesse moyenne des villes vivantes, cette année : une ville de foire se compare à elle. */
  richesseMoyenne: number;
}

export function travailEconomie(state: WorldSimState, monde: MondeSim): TravailEconomie {
  const n = monde.siteIds.length;
  const S = state.states.length;
  const indiceEtat = new Map(state.states.map((s, e) => [s.id, e]));
  const debut = monde.debutLiens;
  const paires = new Map<string, [number, number]>();
  for (const key of state.busy.keys()) {
    const [a, b] = key.split("|");
    paires.set(key, [indiceEtat.get(a) ?? -1, indiceEtat.get(b) ?? -1]);
  }
  for (let a = 0; a < S; a++) {
    for (let b = a + 1; b < S; b++) {
      const x = state.states[a].id;
      const y = state.states[b].id;
      paires.set(x < y ? `${x}|${y}` : `${y}|${x}`, [a, b]);
    }
  }
  return {
    etat: Int32Array.from(state.sites, (s) => (s.stateId === null ? -1 : (indiceEtat.get(s.stateId) ?? -1))),
    debut,
    volume: new Float64Array(debut[n]),
    ouvertureLien: new Float64Array(debut[n]),
    essai: new Float64Array(monde.routesLibres ? monde.liens.a.length : 0),
    guerre: new Uint8Array(S * S),
    enGuerre: new Uint8Array(S),
    paires,
    pop: new Float64Array(S),
    riche: new Float64Array(S),
    villes: new Int32Array(S),
    affamees: new Int32Array(S),
    malades: new Int32Array(S),
    revenus: new Float64Array(n),
    richesseMoyenne: 1,
  };
}

/** V3.2-191 (troisième partie) — met les tableaux par État à la taille des États, qui grandissent (sécessions). */
function assurerTaille(state: WorldSimState, t: TravailEconomie): void {
  const S = state.states.length;
  const avant = t.pop.length;
  if (avant === S) return;
  for (let e = avant; e < S; e++) {
    for (let a = 0; a < e; a++) {
      const x = state.states[a].id;
      const y = state.states[e].id;
      t.paires.set(x < y ? `${x}|${y}` : `${y}|${x}`, [a, e]);
    }
  }
  t.guerre = new Uint8Array(S * S);
  t.enGuerre = new Uint8Array(S);
  t.pop = new Float64Array(S);
  t.riche = new Float64Array(S);
  t.villes = new Int32Array(S);
  t.affamees = new Int32Array(S);
  t.malades = new Int32Array(S);
}

/** Les guerres de l'année, par paire d'États et par État. */
function guerresDeLAnnee(state: WorldSimState, year: number, t: TravailEconomie): void {
  const S = state.states.length;
  t.guerre.fill(0);
  t.enGuerre.fill(0);
  for (const key of guerresDUneAnnee(state, year).enCours) {
    const paire = t.paires.get(key);
    if (paire === undefined || paire[0] < 0 || paire[1] < 0) continue;
    t.guerre[paire[0] * S + paire[1]] = 1;
    t.guerre[paire[1] * S + paire[0]] = 1;
    t.enGuerre[paire[0]] = 1;
    t.enGuerre[paire[1]] = 1;
  }
}

/**
 * Le commerce de l'année : l'ouverture et le volume de chaque lien, sur les
 * populations du moment. Les récoltes l'appellent avant de secourir les
 * villes à court, la couche économie après la population.
 */
export function calculerCommerce(state: WorldSimState, year: number, monde: MondeSim, t: TravailEconomie): void {
  assurerTaille(state, t);
  guerresDeLAnnee(state, year, t);
  const S = state.states.length;
  const n = monde.siteIds.length;
  const pop = state.population.pop;
  const port = state.catastrophes.portAbimeJusqua;
  const sites = state.sites;
  // V3.2-191 : l'État d'une ville est son maître du moment.
  const maitre = state.politique.maitre;
  const genre = state.routes?.genre;
  // V4-279 : un traité garde la route ouverte malgré les guerres des autres, et y fait monter le trafic.
  const ouvertes = routesOuvertes(state);
  // V4-279 : à qui une ligue marchande ferme les routes de ses villes.
  const blocus = blocusDesLigues(state);
  const libres = monde.routesLibres === true && genre !== undefined;
  const negligent = libres && state.finances ? Uint8Array.from({ length: S }, (_, e) => (posteEteint(state, e, "roads") ? 1 : 0)) : null;
  for (let i = 0; i < n; i++) t.etat[i] = maitre[i];
  for (let i = 0; i < n; i++) {
    const voisins = monde.voisins[i];
    const d = t.debut[i];
    const vivante = sites[i].founded;
    const ea = t.etat[i];
    for (let v = 0; v < voisins.length; v++) {
      const j = voisins[v];
      if (!vivante || !sites[j].founded) {
        t.volume[d + v] = 0;
        t.ouvertureLien[d + v] = 0;
        continue;
      }
      const l = monde.duDemi[d + v];
      const sansChemin = libres && l >= 0 && genre![l] === 0;
      // V5-18 : sans chemin, rien ne passe ; une année sur dix, on compte ce qui passerait (`routes.ts`).
      if (sansChemin && (year + l) % ESSAI_D_UN_CHEMIN !== 0) {
        t.volume[d + v] = 0;
        t.ouvertureLien[d + v] = 0;
        continue;
      }
      const eb = t.etat[j];
      const entre = ea >= 0 && eb >= 0 && t.guerre[ea * S + eb] === 1;
      const traite = ouvertes !== null && ea >= 0 && eb >= 0 ? ouvertes[ea * S + eb] : 0;
      const ailleurs = traite === 0 && ((ea >= 0 && t.enGuerre[ea] === 1) || (eb >= 0 && t.enGuerre[eb] === 1));
      const pi = port[i];
      const pj = port[j];
      const abime = monde.voisinsMer[i][v] === 1 && ((pi !== null && pi >= year) || (pj !== null && pj >= year));
      // V4-42 : une puissance sur l'un des deux bouts prélève sa part, ou fait peur aux marchands.
      const bloque = blocus !== null && ((eb >= 0 && blocus[i * S + eb] === 1) || (ea >= 0 && blocus[j * S + ea] === 1));
      const o = ouvertureDuLien(entre || bloque, ailleurs, abime, sousEmbargo(state, ea, eb)) * Math.min(commerceTenu(state, i), commerceTenu(state, j));
      t.ouvertureLien[d + v] = o;
      t.volume[d + v] = volumeDuLien(pop[i], pop[j], monde.voisinsEffort[i][v], o) * (genre !== undefined && l >= 0 && genre[l] === 2 && !(negligent !== null && ((ea >= 0 && negligent[ea] === 1) || (eb >= 0 && negligent[eb] === 1))) ? BONUS_D_UNE_ROUTE : 1) * (traite === 2 ? BONUS_D_UN_TRAITE : 1);
      if (monde.savoirs === "alive") t.volume[d + v] *= savoirDuLien(state, i, j, monde.voisinsMer[i][v] === 1);
      if (sansChemin) {
        if (i < j) t.essai[l] = t.volume[d + v];
        t.volume[d + v] = 0;
        t.ouvertureLien[d + v] = 0;
      }
    }
  }
  // V4-216 : ce que les bandes détournent, d'après leur effectif de l'année d'avant.
  presserLesLiens(state, monde, t.volume, t.ouvertureLien);
}

/**
 * `commerceCalcule` : les récoltes ont déjà calculé le commerce de l'année
 * (sur les populations du début d'année) ; la couche le reprend tel quel
 * plutôt que de le refaire après les naissances et les morts. `compter`
 * (V4-341) : là où les finances vivent, c'est `finances.ts` qui tient les comptes.
 */
export function stepEconomie(state: WorldSimState, year: number, monde: MondeSim, t: TravailEconomie, emit: Emit, commerceCalcule = false, compter?: (e: number, m: { guerre: boolean; crises: number; epidemie: boolean }) => number): void {
  if (!commerceCalcule) calculerCommerce(state, year, monde, t);
  assurerTaille(state, t);
  const eco = state.economie;
  const p = state.population;
  const n = monde.siteIds.length;
  const S = state.states.length;
  const indice = state.recoltes.indice;
  const perte = state.catastrophes.perteRichesse;

  const foires = state.routes?.foireDepuis;
  const libres = monde.routesLibres === true && state.routes !== undefined;

  // 1. Le revenu par tête de chaque ville, et son ouverture au commerce.
  for (let i = 0; i < n; i++) {
    if (!state.sites[i].founded) continue;
    let somme = 0;
    let ouvert = 0;
    let possible = 0;
    const voisins = monde.voisins[i];
    const d = t.debut[i];
    for (let v = 0; v < voisins.length; v++) {
      if (!state.sites[voisins[v]].founded) continue;
      // V5-18 : un chemin que personne n'a tracé n'est pas un chemin fermé.
      if (libres && monde.duDemi[d + v] >= 0 && state.routes!.genre[monde.duDemi[d + v]] === 0) continue;
      somme += t.volume[d + v];
      ouvert += t.ouvertureLien[d + v];
      possible += 1;
    }
    // V4-40 : une terre usée rapporte moins.
    t.revenus[i] = monde.productivite[i] * monde.facteurTerre[i] * indice[i] + (PART_DU_COMMERCE * somme) / Math.max(1, p.pop[i]);
    // V4-215 : la foire rapporte.
    if (foires !== undefined && foires[i] !== null) t.revenus[i] *= REVENU_DE_FOIRE;
    // V4-360 : ce que les compagnies remontent du grand donjon se vend dans sa ville.
    if (vitDUnGrandDonjon(state, i)) t.revenus[i] *= REVENU_D_UN_GRAND_DONJON;
    // L'ouverture d'une ville : la part de ses liens vivants encore ouverts (1 sans lien : rien à couper).
    eco.ouverture[i] = possible > 0 ? ouvert / possible : 1;
  }

  // 2. La référence, figée la première année : le revenu médian des villes vivantes (seul tri de la couche).
  if (eco.reference === 0) {
    const vivants: number[] = [];
    for (let i = 0; i < n; i++) if (state.sites[i].founded) vivants.push(t.revenus[i]);
    vivants.sort((a, b) => a - b);
    eco.reference = vivants.length > 0 ? Math.max(1e-6, vivants[Math.floor(vivants.length / 2)]) : 1;
  }

  // 3. La richesse : lissée vers le revenu relatif, moins les pertes de l'année ; une ville (re)fondée repart de 1.
  t.pop.fill(0);
  t.riche.fill(0);
  t.villes.fill(0);
  t.affamees.fill(0);
  t.malades.fill(0);
  let somme = 0;
  let vivantes = 0;
  for (let i = 0; i < n; i++) {
    if (!state.sites[i].founded) continue;
    // V4-217 : une ville qui consomme trop travaille moins.
    const revenu = (t.revenus[i] / eco.reference) * effetDe(state, i, "richesse") * facteurDuVice(state, i) * facteurDeServitude(state, i) * effetDesInstitutions(state, i, "richesse", monde.travail === "alive");
    // Une ville (re)fondée part de son revenu (et non de 1, comme le disaient les lignes directrices) : sinon la
    // richesse de chaque État monte d'elle-même ses premières décennies, et tous connaissent un âge d'or au départ.
    if (eco.fondeeVue[i] !== p.fondeeEn[i]) {
      eco.fondeeVue[i] = p.fondeeEn[i];
      eco.richesse[i] = revenu;
    }
    const e = t.etat[i];
    // V4-232 : un État en guerre dépense ses surplus à son armée ; ses villes ne s'enrichissent pas tant qu'elle dure.
    const vise = e >= 0 && t.enGuerre[e] === 1 ? Math.min(revenu, eco.richesse[i]) : revenu;
    eco.richesse[i] = ((1 - LISSAGE_RICHESSE) * eco.richesse[i] + LISSAGE_RICHESSE * vise) * (1 - perte[i]);
    somme += eco.richesse[i];
    vivantes += 1;
    if (e < 0) continue;
    t.pop[e] += p.pop[i];
    t.riche[e] += eco.richesse[i] * p.pop[i];
    t.villes[e] += 1;
    if (state.recoltes.famineDebut[i] !== null) t.affamees[e] += 1;
    if (state.catastrophes.maladeJusqua[i] !== null) t.malades[e] += 1;
  }

  t.richesseMoyenne = vivantes > 0 ? somme / vivantes : 1;

  // 4. Le trésor, la stabilité, et les âges d'or et les crises de chaque État.
  for (let e = 0; e < S; e++) {
    const etat = state.states[e];
    if (!etat.founded || t.villes[e] === 0) continue;
    const guerre = t.enGuerre[e] === 1;
    const disette = t.affamees[e] > PART_DE_CRISE * t.villes[e];
    const epidemie = t.malades[e] > PART_DE_CRISE * t.villes[e];
    const crises = (disette ? 1 : 0) + (epidemie ? 1 : 0);
    eco.tresor[e] = compter ? compter(e, { guerre, crises, epidemie }) : evoluerTresor(eco.tresor[e], guerre, crises);

    const richesse = t.riche[e] / Math.max(1, t.pop[e]);
    eco.richesseEtat[e] = richesse;
    const moyenne = eco.richesseMoyenne[e];
    if (moyenne === null) {
      eco.richesseMoyenne[e] = richesse;
      continue;
    }
    const rapport = richesse / moyenne;
    eco.richesseMoyenne[e] = moyenne + (richesse - moyenne) / MOYENNE_SUR;
    ere(state, e, year, rapport, guerre, crises > 0, emit);
  }
}

/** L'âge d'or ou la crise d'un État : dix ans de suite au-delà du seuil pour commencer, la fin quand il repasse le seuil. */
function ere(state: WorldSimState, e: number, year: number, rapport: number, guerre: boolean, disette: boolean, emit: Emit): void {
  const eco = state.economie;
  const ton = eco.ereTon[e];
  if (ton !== null) {
    eco.ereGuerre[e] += guerre ? 1 : 0;
    eco.ereDisette[e] += disette ? 1 : 0;
    const finie = ton === "age_d_or" ? rapport < SEUIL_AGE_D_OR : rapport > SEUIL_CRISE;
    if (finie) ecrireEre(state, e, year - 1, emit);
    return;
  }
  const signe = rapport > SEUIL_AGE_D_OR ? 1 : rapport < SEUIL_CRISE ? -1 : 0;
  const serie = eco.ereSerie[e];
  if (signe === 0 || Math.sign(serie) !== signe) {
    eco.ereSerie[e] = signe;
    eco.ereGuerre[e] = signe !== 0 && guerre ? 1 : 0;
    eco.ereDisette[e] = signe !== 0 && disette ? 1 : 0;
  } else {
    eco.ereSerie[e] = serie + signe;
    eco.ereGuerre[e] += guerre ? 1 : 0;
    eco.ereDisette[e] += disette ? 1 : 0;
  }
  if (Math.abs(eco.ereSerie[e]) >= ERE_ANNEES) {
    eco.ereTon[e] = signe > 0 ? "age_d_or" : "crise";
    eco.ereDebut[e] = year - ERE_ANNEES + 1;
  }
}

/** Écrit l'ère en cours de l'État `e` (une fois, à sa fin), avec sa cause, et la referme. */
function ecrireEre(state: WorldSimState, e: number, fin: number | null, emit: Emit): void {
  const eco = state.economie;
  const ton = eco.ereTon[e];
  const debut = eco.ereDebut[e];
  if (ton === null || debut === null) return;
  const guerre = eco.ereGuerre[e];
  const disette = eco.ereDisette[e];
  // V4-48 : sans guerre ni fléau, une crise pendant que l'État rogne ses pièces vient de sa monnaie.
  const alteree = state.monnaie?.altereeEn[e] ?? null;
  const monnaie = alteree !== null && (state.monnaie?.prix[e] ?? 1) > 1 && (fin === null || alteree <= fin) ? eventId("debasement", alteree, state.states[e].id) : null;
  let cause: Cause;
  if (ton === "crise") cause = guerre >= disette && guerre > 0 ? { kind: "guerre", because: [] } : disette > 0 ? { kind: "famine", because: [] } : monnaie !== null ? { kind: "alteration", because: [monnaie] } : { kind: "commerce", because: [] };
  else cause = guerre === 0 ? { kind: "paix", because: [] } : { kind: "commerce", because: [] };
  emit({ kind: "economic_era", year: debut, endYear: fin, stateId: state.states[e].id, tone: ton }, cause);
  eco.ereTon[e] = null;
  eco.ereDebut[e] = null;
  eco.ereSerie[e] = 0;
  eco.ereGuerre[e] = 0;
  eco.ereDisette[e] = 0;
}

/** À la clôture : les ères encore en cours s'écrivent sans fin. */
export function finishEconomie(state: WorldSimState, emit: Emit): void {
  for (let e = 0; e < state.states.length; e++) ecrireEre(state, e, null, emit);
}

/** La richesse du présent de chaque ville de la carte vivante, par sa population : celle de la carte (le présent tenu, V3.2-192), ou celle de l'histoire (V4-266). */
export function richessesDuPresent(state: WorldSimState, monde: MondeSim, pop: ArrayLike<number> = monde.popCarte): Record<string, SettlementWealth> {
  const vivantes: number[] = [];
  for (let i = 0; i < monde.siteIds.length; i++) if (state.sites[i].founded && !monde.horsCarte[i]) vivantes.push(state.economie.richesse[i]);
  vivantes.sort((a, b) => a - b);
  const mediane = vivantes[Math.floor(vivantes.length / 2)] ?? 1;
  const out: Record<string, SettlementWealth> = {};
  for (let i = 0; i < monde.siteIds.length; i++) {
    if (!state.sites[i].founded || monde.horsCarte[i]) continue;
    out[monde.siteIds[i]] = richesseDuPresent(pop[i], state.economie.richesse[i], mediane);
  }
  return out;
}
