import * as Co from "./couches";
import * as Cl from "./climat";
import * as E from "./etat";
import type { WorldSimState } from "./etat";
import { eventId, type Cause } from "./journal";
import type { MondeSim } from "./monde";
import type { HistoryEvent } from "../simulate";
import { partagentLesEaux } from "./pactes";
import { effetDe } from "./reponses";
import { pille } from "./territoires";

/** V4-333 : ce qu'une razzia ôte à la récolte, faute de bêtes pour labourer. */
export const PERTE_DU_BETAIL = 0.05;
function villesRazziees(state: WorldSimState): Set<number> {
  const out = new Set<number>();
  for (const b of state.bandes ?? []) {
    if (!pille(b)) continue;
    out.add(b.origine);
    for (const l of b.liens) out.add(l);
  }
  return out;
}

/**
 * V3.2-187 (specs/histoire-du-monde.md §5.2, lignes directrices du ticket) —
 * La couche récoltes. Chaque ville fondée récolte selon **son** climat (celui
 * de la carte, sinon celui de son biome) et l'écart de l'année ; ses greniers
 * s'usent, elle mange son besoin ; une ville à court est secourue par ses
 * voisines reliées ; la famine vient quand ni les greniers ni les voisines ne
 * suffisent. Elle s'écrit une fois, à sa fin, par région, avec sa cause.
 *
 * Fonctions pures par ville (`recolteDe`, `consommer`, `secourir`) : le pas
 * annuel les appelle en boucle, le rattrapage à la saison (V3.2-201) les
 * appellera pour une seule ville (§12.7). La récolte est ponctuelle (à
 * l'automne), la consommation continue (`dt`).
 */

// Copies locales : un import est relu à chaque accès une fois transpilé (tsx, Vitest), et la boucle par ville en paie le prix.
const TERMES = E.TERMES;
const TERME_FROID = E.TERME_FROID;
const TERME_SECHERESSE = E.TERME_SECHERESSE;
const TERME_PLUIES = E.TERME_PLUIES;
const TERME_ERUPTION = E.TERME_ERUPTION;
const TERME_SAUTERELLES = E.TERME_SAUTERELLES;
const tirage = Co.tirage;
const precipitationOf = Cl.precipitationOf;

/** Les greniers gardent au plus deux ans de besoin (V4-232 : un an et demi laissait trop de famines durer) ; ils perdent 5 % par an. */
export const STOCK_MAX = 2;
const STOCK_USURE = 0.95;
/** Une voisine garde toujours tant d'années de son besoin, et donne au plus la moitié du reste. */
const VOISINE_GARDE = 0.2;
const VOISINE_PART = 0.5;
/** Les tournées de secours d'une année : ce qu'une voisine à court ne peut donner, les autres le donnent à la suivante. */
const TOURNEES = 4;
/** V4-279 (choix maison) — ce qu'il reste d'une sécheresse au bord d'un fleuve dont l'eau est partagée. */
const EAUX_PARTAGEES = 0.85;
/** Un manque plus petit, après secours, est une disette passagère, pas une famine (V4-232 : un quart du besoin). */
export const SEUIL_FAMINE = 0.25;
/** Une éruption proche ne laisse que cette part de la récolte, de un à trois ans. */
const RECOLTE_VOLCANIQUE = 0.4;
/** La mémoire des termes de perte : une famine se nourrit des mauvaises années d'avant. */
const PERTE_MEMOIRE = 0.5;
/** La part d'un terme dans la perte au-dessus de laquelle ses événements comptent parmi les causes. */
const PART_CAUSE = 0.25;

/**
 * Les termes de perte d'une récolte (formule des lignes directrices), écrits
 * dans `out` (`TERMES` cases : froid, sécheresse et chaleur, pluies ; le
 * terme d'éruption est ajouté par `recolteDe`). Rend leur somme.
 *
 * `T`, `P` : température moyenne (°C) et précipitations (0 à 100) de la
 * ville ; `dT`, `dP` : écarts de l'année (°C, fraction de la normale). Un
 * fleuve protège de la sécheresse, pas du froid.
 */
export function pertesDe(T: number, P: number, riviere: boolean, dT: number, dP: number, out: number[] | Float64Array): number {
  const froidure = Math.min(1, Math.max(0, (8 - T) / 10));
  const aridite = Math.min(1, Math.max(0, (40 - P) / 40));
  const humidite = Math.min(1, Math.max(0, (P - 70) / 30));
  out[TERME_FROID] = 0.1 * (1 + 2 * froidure) * Math.max(0, -dT);
  out[TERME_SECHERESSE] =
    0.04 * (1 + aridite) * Math.max(0, dT - 1) + 1.2 * (1 + 1.5 * aridite) * (riviere ? 0.5 : 1) * Math.max(0, -dP);
  out[TERME_PLUIES] = 0.5 * (1 + humidite) * Math.max(0, dP - 0.25);
  out[TERME_ERUPTION] = 0;
  out[TERME_SAUTERELLES] = 0;
  return out[TERME_FROID] + out[TERME_SECHERESSE] + out[TERME_PLUIES];
}

/** E[max(0, −X)] pour X normale d'écart type σ : σ / √(2π). */
const DEMI_NORMALE = 1 / Math.sqrt(2 * Math.PI);

/**
 * La perte d'une année ordinaire : ce que les petits écarts de tous les ans
 * (écart type `sigmaT` en °C, `sigmaP` en fraction de la pluie) coûtent en
 * moyenne à cette ville. La carte dit ce que la ville nourrit une année
 * ordinaire ; `recolteDe` retranche donc cette perte habituelle, sinon une
 * ville aride, que chaque petit écart frappe, serait affamée en permanence.
 * Les sécheresses, les âges et les éruptions restent des écarts.
 */
export function perteHabituelle(T: number, P: number, riviere: boolean, sigmaT: number, sigmaP: number): number {
  const froidure = Math.min(1, Math.max(0, (8 - T) / 10));
  const aridite = Math.min(1, Math.max(0, (40 - P) / 40));
  return DEMI_NORMALE * (0.1 * (1 + 2 * froidure) * sigmaT + 1.2 * (1 + 1.5 * aridite) * (riviere ? 0.5 : 1) * sigmaP);
}

/**
 * La récolte d'une ville, en **indice** (1 = année ordinaire), de 0,04 à 1,15.
 * `habituelle` : la perte d'une année ordinaire (`perteHabituelle`) ; `alea` :
 * un tirage de la ville dans [0, 1) ; `volcan` : une éruption proche pèse
 * encore. `out` reçoit les termes de perte, éruption comprise.
 */
export function recolteDe(
  T: number,
  P: number,
  riviere: boolean,
  dT: number,
  dP: number,
  habituelle: number,
  alea: number,
  volcan: boolean,
  out: number[] | Float64Array,
): number {
  const perte = pertesDe(T, P, riviere, dT, dP, out);
  const brut = Math.min(1.1, Math.max(0.1, 1 - perte + habituelle)) + 0.05 * (2 * alea - 1);
  if (!volcan) return brut;
  out[TERME_ERUPTION] = brut * (1 - RECOLTE_VOLCANIQUE);
  return brut * RECOLTE_VOLCANIQUE;
}

/** Ce qui reste des greniers après `dt` années : ils s'usent, on mange son besoin. Négatif : le manque. */
export function consommer(stock: number, besoin: number, dt: number): number {
  return stock * Math.pow(STOCK_USURE, dt) - besoin * dt;
}

/**
 * Le secours des voisines, qui tient lieu de commerce jusqu'à V3.2-190 (qui
 * remplacera cette seule fonction). La ville `i`, à court (`stock[i] < 0`),
 * reçoit de ses voisines fondées, par indice croissant, la moitié de ce
 * qu'elles ont au-delà de leur réserve. Change `stock` sur place.
 */
export function secourir(
  i: number,
  stock: number[],
  voisins: readonly number[],
  besoin: ArrayLike<number>,
  fondee: ArrayLike<number>,
): void {
  let manque = -stock[i];
  for (const j of voisins) {
    if (manque <= 0) break;
    if (!fondee[j]) continue;
    const surplus = stock[j] - VOISINE_GARDE * besoin[j];
    if (surplus <= 0) continue;
    const don = Math.min(manque, surplus * VOISINE_PART);
    stock[j] -= don;
    manque -= don;
  }
  stock[i] = -manque;
}

/**
 * Le bilan de l'année, sur place : la récolte entre aux greniers, la ville
 * mange, les villes à court sont secourues ; le manque qui reste (en part du
 * besoin) va dans `manque`, les greniers sont bornés. Pur, hors des tableaux
 * qu'on lui passe.
 */
export function bilanAlimentaire(
  stock: number[],
  recolte: ArrayLike<number>,
  besoin: ArrayLike<number>,
  voisins: readonly (readonly number[])[],
  fondee: ArrayLike<number>,
  manque: number[],
  commerce?: Commerce,
  rattrapees?: ArrayLike<number>,
): void {
  const n = stock.length;
  // V3.2-201 : une ville rattrapée jusqu'à l'automne a déjà récolté et mangé jusque-là ; il lui reste l'hiver (ou rien).
  const reste = (i: number) => (rattrapees === undefined || rattrapees[i] < 3 ? 1 : (4 - rattrapees[i]) / 4);
  for (let i = 0; i < n; i++) if (fondee[i]) stock[i] = rattrapees === undefined || rattrapees[i] < 3 ? consommer(stock[i] + recolte[i], besoin[i], 1) : consommer(stock[i], besoin[i], reste(i));
  for (let i = 0; i < n; i++) {
    if (!fondee[i] || stock[i] >= 0) continue;
    if (commerce) secourirParLeCommerce(i, stock, voisins[i], besoin, fondee, commerce);
    else secourir(i, stock, voisins[i], besoin, fondee);
  }
  for (let i = 0; i < n; i++) {
    if (!fondee[i]) continue;
    // Le manque d'une ville rattrapée est celui de son automne : l'hiver ne le refait pas.
    if (rattrapees === undefined || rattrapees[i] < 3) manque[i] = stock[i] < 0 ? Math.min(1, -stock[i] / besoin[i]) : 0;
    stock[i] = Math.min(STOCK_MAX * besoin[i], Math.max(0, stock[i]));
  }
}

/** V3.2-190 — le commerce de l'année, à plat (`economie.ts`) : les liens de la ville `i` vont de `debut[i]` à `debut[i + 1]`. */
export interface Commerce {
  debut: Int32Array;
  volume: Float64Array;
}

/**
 * V3.2-190 — remplace `secourir` quand l'économie tourne : le surplus des
 * villes reliées ne vient que par un lien ouvert, au prorata de son volume.
 * Une ville assiégée ou sous embargo n'est plus secourue.
 *
 * V4-232 — par tournées : quand une voisine n'a pas de quoi donner sa part, les
 * autres la prennent aux tournées suivantes, au prorata de ce qui leur reste. Sans cela, une ville avait faim à
 * côté d'une voisine aux greniers pleins, dont le lien portait peu.
 */
export function secourirParLeCommerce(i: number, stock: number[], voisins: readonly number[], besoin: ArrayLike<number>, fondee: ArrayLike<number>, commerce: Commerce): void {
  const d = commerce.debut[i];
  for (let tournee = 0; tournee < TOURNEES && stock[i] < 0; tournee++) {
    let total = 0;
    for (let v = 0; v < voisins.length; v++) {
      const j = voisins[v];
      const surplus = fondee[j] ? stock[j] - VOISINE_GARDE * besoin[j] : 0;
      if (surplus > 0 && commerce.volume[d + v] > 0) total += tournee === 0 ? commerce.volume[d + v] : surplus;
    }
    if (total <= 0) return;
    const manque = -stock[i];
    let recu = 0;
    for (let v = 0; v < voisins.length; v++) {
      const j = voisins[v];
      const volume = commerce.volume[d + v];
      if (!fondee[j] || volume <= 0) continue;
      const surplus = stock[j] - VOISINE_GARDE * besoin[j];
      if (surplus <= 0) continue;
      const don = Math.min(surplus * VOISINE_PART, (manque * (tournee === 0 ? volume : surplus)) / total);
      stock[j] -= don;
      recu += don;
    }
    stock[i] += recu;
  }
}

/** Ce que la couche garde entre deux appels sans le mettre dans l'état : des tableaux de travail, réutilisés. */
export interface TravailRecoltes {
  fondee: Uint8Array;
  recolte: Float64Array;
  termes: Float64Array;
  /** La perte d'une année ordinaire de chaque ville. */
  habituelle: Float64Array;
}

export function travailRecoltes(monde: MondeSim): TravailRecoltes {
  const n = monde.siteIds.length;
  const habituelle = new Float64Array(n);
  for (let i = 0; i < n; i++) habituelle[i] = perteHabituelle(monde.T[i], monde.P[i], monde.riviere[i] === 1, Cl.SIGMA_TEMP, Cl.SIGMA_PREC);
  return { fondee: new Uint8Array(n), recolte: new Float64Array(n), termes: new Float64Array(TERMES), habituelle };
}

/** V4-36 — ce que la ville a appris de ses crises : des canaux amortissent la sécheresse, de meilleures cultures donnent plus tous les ans. */
function recolteAmenagee(state: WorldSimState, i: number, indice: number, termes: Float64Array, riverain: boolean): number {
  // V4-279 : deux pays qui se partagent un fleuve en perdent moins, là où il coule.
  const sec = effetDe(state, i, "secheresse") * (riverain && partagentLesEaux(state, state.politique.maitre[i]) ? EAUX_PARTAGEES : 1);
  let sauve = 0;
  if (sec !== 1 && termes[TERME_SECHERESSE] > 0) {
    // Une perte forte ne se rattrape pas au-delà de l'année ordinaire.
    sauve = Math.min((1 - sec) * termes[TERME_SECHERESSE], Math.max(0, 1 - indice));
    termes[TERME_SECHERESSE] *= sec;
  }
  return (indice + sauve) * effetDe(state, i, "recolte");
}

type Emit = (event: HistoryEvent, cause?: Cause) => void;

export const CAUSES = ["froid", "secheresse", "pluies", "eruption", "sauterelles"] as const;
const TERME_DE_PREFIXE: Readonly<Record<string, number>> = { climate_era: TERME_FROID, drought: TERME_SECHERESSE, eruption: TERME_ERUPTION, locusts: TERME_SAUTERELLES };

function ajouterCause(liste: string[], id: string): void {
  if (!liste.includes(id)) liste.push(id);
}

/** Les événements d'où vient le manque de la ville `i` cette année (seulement quand elle a faim). */
export function causesDeLaVille(state: WorldSimState, monde: MondeSim, i: number, year: number, liste: string[]): void {
  const c = state.climat;
  const rec = state.recoltes;
  const r = monde.region[i];
  const perte = rec.perte;
  if (perte[i * TERMES + TERME_SECHERESSE] > 0 && !monde.regionSeule[r]) {
    const debut = c.secheresseDebut[r];
    const derniere = c.secheresseDerniere[r];
    const fin = c.secheresseDerniereFin[r];
    if (debut !== null) ajouterCause(liste, eventId("drought", debut, monde.regionIds[r]));
    else if (derniere !== null && fin !== null && year - fin <= 2) ajouterCause(liste, eventId("drought", derniere, monde.regionIds[r]));
  }
  const annee = rec.volcanAnnee[i];
  if (perte[i * TERMES + TERME_ERUPTION] > 0 && annee !== null && rec.volcanSource[i] >= 0) {
    ajouterCause(liste, eventId("eruption", annee, monde.volcans[rec.volcanSource[i]].id));
  }
  if (perte[i * TERMES + TERME_SAUTERELLES] > 0 && state.catastrophes.malusRecolte[i] < 1) {
    ajouterCause(liste, eventId("locusts", year, monde.regionIds[r]));
  }
  // V4-40 : la terre qui a cédé et ne s'est pas remise.
  const cedee = state.terres?.cedee[i] ?? null;
  if (cedee !== null) ajouterCause(liste, eventId("land_ruined", cedee, monde.siteIds[i]));
  // Un âge froid qui a déjà duré assez pour s'écrire : on peut le citer.
  if (perte[i * TERMES + TERME_FROID] > 0 && c.ereTon === "froid" && c.ereDebut !== null && year - c.ereDebut >= Cl.ERE_DUREE_MIN) {
    ajouterCause(liste, eventId("climate_era", c.ereDebut, "froid"));
  }
}

function ecrireFamine(state: WorldSimState, monde: MondeSim, r: number, fin: number | null, emit: Emit): void {
  const rec = state.recoltes;
  const debut = rec.regionFamineDebut[r];
  if (debut === null) return;
  let total = 0;
  let pire = 0;
  for (let k = 0; k < TERMES; k++) {
    total += rec.regionFamineCause[r * TERMES + k];
    if (rec.regionFamineCause[r * TERMES + k] > rec.regionFamineCause[r * TERMES + pire]) pire = k;
  }
  // V4-40 : ce que l'usure des terres a retiré aux récoltes se compte à part, à côté des termes de l'année.
  const terre = state.terres?.famine[r] ?? 0;
  const pireTerme = rec.regionFamineCause[r * TERMES + pire];
  total += terre;
  const part = (k: number) => (total > 0 ? rec.regionFamineCause[r * TERMES + k] / total : 0);
  const partDeTerre = total > 0 ? terre / total : 0;
  const because = rec.regionFamineBecause[r].filter((id) => id.startsWith("land_ruined:") ? partDeTerre >= PART_CAUSE : part(TERME_DE_PREFIXE[id.split(":")[0]] ?? pire) >= PART_CAUSE);
  emit(
    {
      kind: "famine",
      year: debut,
      endYear: fin,
      regionId: monde.regionIds[r],
      siteIds: rec.regionFamineVilles[r].map((i) => monde.siteIds[i]).sort(),
      severity: Math.round(rec.regionFamineForce[r] * 100) / 100,
    },
    terre > pireTerme ? { kind: "terre", part: Math.round(partDeTerre * 100) / 100, because } : { kind: CAUSES[pire], part: Math.round(part(pire) * 100) / 100, because },
  );
  if (state.terres) state.terres.famine[r] = 0;
  rec.regionFamineDebut[r] = null;
  rec.regionFamineAnnee[r] = null;
  rec.regionFamineForce[r] = 0;
  rec.regionFamineVilles[r] = [];
  rec.regionFamineBecause[r] = [];
  for (let k = 0; k < TERMES; k++) rec.regionFamineCause[r * TERMES + k] = 0;
}

export function stepRecoltes(state: WorldSimState, year: number, graine: number, monde: MondeSim, travail: TravailRecoltes, emit: Emit, commerce?: Commerce): void {
  const c = state.climat;
  const rec = state.recoltes;
  const { fondee, recolte, termes } = travail;
  const n = monde.siteIds.length;
  for (let i = 0; i < n; i++) fondee[i] = state.sites[i].founded ? 1 : 0;
  // V3.2-201 : les saisons déjà rattrapées de chaque ville (aucune tant que personne n'est arrivé nulle part).
  const rattrapees = state.rattrapage ? Array.from({ length: n }, (_, i) => E.saisonsFaites(state, i, year)) : undefined;
  const recoltee = (i: number) => rattrapees !== undefined && rattrapees[i] >= 3;

  // 1. Les éruptions de l'année pèsent sur les récoltes des villes proches, de un à trois ans.
  for (const v of c.eruptionsDeLAnnee) {
    for (const i of monde.volcans[v].villes) {
      if (!fondee[i] || recoltee(i)) continue;
      rec.volcan[i] = 1 + Math.floor(3 * tirage(graine, i, 1));
      rec.volcanAnnee[i] = year;
      rec.volcanSource[i] = v;
    }
  }

  // V4-333 : les villes dont une bande razzie les routes cette année (le réglage `travail` vivant seul).
  const razziees = monde.travail === "alive" ? villesRazziees(state) : undefined;

  // 2. La récolte de chaque ville, à l'automne.
  for (let i = 0; i < n; i++) {
    if (!fondee[i]) continue;
    if (recoltee(i)) {
      recolte[i] = 0;
      continue;
    }
    const r = monde.region[i];
    let indice = recolteDe(monde.T[i], monde.P[i], monde.riviere[i] === 1, c.global + c.regionTemp[r], precipitationOf(c, r), travail.habituelle[i], tirage(graine, i, 0), rec.volcan[i] > 0, termes);
    indice = recolteAmenagee(state, i, indice, termes, monde.riviere[i] === 1);
    // V3.2-188 — ce que les catastrophes de l'année (les sauterelles) laissent de la récolte.
    const malus = state.catastrophes.malusRecolte[i];
    if (malus < 1) {
      termes[TERME_SAUTERELLES] = indice * (1 - malus);
      indice *= malus;
    }
    // V4-333 (§5.9) : une ville dont une bande razzie les routes a perdu ses bêtes de trait, et laboure moins (choix maison).
    if (razziees?.has(i) === true) indice *= 1 - PERTE_DU_BETAIL;
    for (let k = 0; k < TERMES; k++) rec.perte[i * TERMES + k] = PERTE_MEMOIRE * rec.perte[i * TERMES + k] + termes[k];
    if (rec.volcan[i] > 0) rec.volcan[i] -= 1;
    rec.indice[i] = indice;
    recolte[i] = monde.capacite[i] * indice;
  }

  // 3. Manger, secourir, borner les greniers.
  bilanAlimentaire(rec.stock, recolte, state.population.pop, monde.voisins, fondee, rec.manque, commerce, rattrapees);

  // 4. Les famines : celle de chaque ville, et celle de sa région, qui s'écrira à sa fin.
  for (let i = 0; i < n; i++) {
    if (!fondee[i]) continue;
    // V3.2-201 : la famine d'une ville rattrapée s'est décidée à son automne ; sa région la compte encore.
    if (recoltee(i)) {
      if (rec.famineDebut[i] !== null) rec.regionFamineAnnee[monde.region[i]] = year;
      continue;
    }
    if (rec.manque[i] <= SEUIL_FAMINE) {
      rec.famineDebut[i] = null;
      rec.famineForce[i] = 0;
      continue;
    }
    if (rec.famineDebut[i] === null) rec.famineDebut[i] = year;
    rec.famineForce[i] = Math.max(rec.famineForce[i], rec.manque[i]);
    const r = monde.region[i];
    if (rec.regionFamineDebut[r] === null) rec.regionFamineDebut[r] = year;
    rec.regionFamineAnnee[r] = year;
    rec.regionFamineForce[r] = Math.max(rec.regionFamineForce[r], rec.manque[i]);
    if (!rec.regionFamineVilles[r].includes(i)) rec.regionFamineVilles[r].push(i);
    for (let k = 0; k < TERMES; k++) rec.regionFamineCause[r * TERMES + k] += rec.perte[i * TERMES + k];
    if (state.terres) state.terres.famine[r] += Math.max(0, 1 - monde.facteurTerre[i]);
    causesDeLaVille(state, monde, i, year, rec.regionFamineBecause[r]);
  }
  for (let r = 0; r < monde.regionIds.length; r++) {
    if (rec.regionFamineDebut[r] !== null && rec.regionFamineAnnee[r] !== year) ecrireFamine(state, monde, r, year - 1, emit);
  }
}

/** À la fin de la simulation : les famines encore en cours s'écrivent, sans fin. */
export function finishRecoltes(state: WorldSimState, monde: MondeSim, emit: Emit): void {
  for (let r = 0; r < monde.regionIds.length; r++) ecrireFamine(state, monde, r, null, emit);
}

/**
 * V3.2-201 (spec §12.7) — une saison de nourriture pour la seule ville `i`,
 * avec les tirages du pas annuel : à l'automne, la récolte (éruption de
 * l'année comprise), les trois saisons mangées depuis le printemps et la
 * famine qui commence ou dure (la région la compte) ; l'hiver, la dernière
 * saison mangée. Au printemps et en été, rien : la nourriture se compte à
 * l'automne. Sans secours des voisines : le rattrapage ne touche à aucune
 * autre ville. Rend vrai si une famine commence.
 */
export function recolteDeLaSaison(state: WorldSimState, year: number, saison: number, i: number, graine: number, monde: MondeSim, travail: TravailRecoltes): boolean {
  const c = state.climat;
  const rec = state.recoltes;
  const besoin = state.population.pop[i];
  if (saison === 3) {
    rec.stock[i] = Math.min(STOCK_MAX * besoin, Math.max(0, consommer(rec.stock[i], besoin, 0.25)));
    return false;
  }
  if (saison !== 2) return false;
  for (const v of c.eruptionsDeLAnnee) {
    if (!monde.volcans[v].villes.includes(i)) continue;
    rec.volcan[i] = 1 + Math.floor(3 * tirage(graine, i, 1));
    rec.volcanAnnee[i] = year;
    rec.volcanSource[i] = v;
  }
  const r = monde.region[i];
  const termes = travail.termes;
  let indice = recolteDe(monde.T[i], monde.P[i], monde.riviere[i] === 1, c.global + c.regionTemp[r], precipitationOf(c, r), travail.habituelle[i], tirage(graine, i, 0), rec.volcan[i] > 0, termes);
  indice = recolteAmenagee(state, i, indice, termes, monde.riviere[i] === 1);
  const malus = state.catastrophes.malusRecolte[i];
  if (malus < 1) {
    termes[TERME_SAUTERELLES] = indice * (1 - malus);
    indice *= malus;
  }
  for (let k = 0; k < TERMES; k++) rec.perte[i * TERMES + k] = PERTE_MEMOIRE * rec.perte[i * TERMES + k] + termes[k];
  if (rec.volcan[i] > 0) rec.volcan[i] -= 1;
  rec.indice[i] = indice;
  const stock = consommer(rec.stock[i] + monde.capacite[i] * indice, besoin, 0.75);
  rec.manque[i] = stock < 0 ? Math.min(1, -stock / besoin) : 0;
  rec.stock[i] = Math.min(STOCK_MAX * besoin, Math.max(0, stock));
  if (rec.manque[i] <= SEUIL_FAMINE) {
    rec.famineDebut[i] = null;
    rec.famineForce[i] = 0;
    return false;
  }
  const commence = rec.famineDebut[i] === null;
  if (commence) rec.famineDebut[i] = year;
  rec.famineForce[i] = Math.max(rec.famineForce[i], rec.manque[i]);
  if (rec.regionFamineDebut[r] === null) rec.regionFamineDebut[r] = year;
  rec.regionFamineAnnee[r] = year;
  rec.regionFamineForce[r] = Math.max(rec.regionFamineForce[r], rec.manque[i]);
  if (!rec.regionFamineVilles[r].includes(i)) rec.regionFamineVilles[r].push(i);
  for (let k = 0; k < TERMES; k++) rec.regionFamineCause[r * TERMES + k] += rec.perte[i * TERMES + k];
  causesDeLaVille(state, monde, i, year, rec.regionFamineBecause[r]);
  return commence;
}
