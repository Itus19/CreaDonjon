import * as Co from "./couches";
import { retenirFleau, saisonsFaites, type PopulationSim, type WorldSimState } from "./etat";
import { eventId, type Cause } from "./journal";
import { CAPACITE_PAR_HABITANT, type MondeSim } from "./monde";
import type { AbstractWorld } from "../../world";
import { facteurDesNaissances } from "../../intime";
import { CAPACITE_D_UNE_VILLE } from "../../milieu";
import { naissancesDesFoyers } from "./foyers";
import { facteurDesPolitiques } from "./politiquesDesNaissances";
import type { HistoryEvent } from "../simulate";
import { migrer, type TravailMigrations } from "./migrations";
import { cheminDesColons } from "./chemins";
import { fonderLignees, melangerLignees } from "./lignees";
import { AXE_CHOIX, AXE_PLAISIR, intimeDe, melangerMoeurs } from "./moeurs";
import { coloniserReligion, melangerReligions } from "./religions";
import { effetDe, heriterDesTraces } from "./reponses";
import { plafondMarque, terreInterdite } from "./puissances";
import { naissancesDeLaVille, partagerLesNaissances } from "./longevite";

/**
 * V3.2-189 (specs/histoire-du-monde.md §5.4, lignes directrices du ticket) —
 * La couche population : croissance et morts, puis migrations
 * (`migrations.ts`), puis fondations et ruines. C'est la seule couche qui
 * retire des gens : elle applique les morts des catastrophes (V3.2-188) et
 * de la famine (V3.2-187).
 *
 * Les villes naissent par des colons venus d'une ville reliée assez peuplée
 * (la ville mère), sinon à leur date limite ; une ville met au moins
 * `ln(pop / 150) / 0,03` ans à atteindre la taille que la carte lui donne.
 */

const tirage = Co.tirage;

/** Une ville croît au plus de 3 % par an (l'arrivée de colons) et au moins de 0,5 % (une ville mûre). */
const CROISSANCE_MIN = 0.005;
const CROISSANCE_COLONIE = 0.025;
/** Une ville met au moins `ln(pop / COLONS) / CROISSANCE_MAX` ans à atteindre sa taille. */
const CROISSANCE_MAX = CROISSANCE_MIN + CROISSANCE_COLONIE;
/** Une colonie naît avec 150 colons. */
export const COLONS = 150;
/**
 * Une ville mère dépasse 60 % de sa capacité, comptée au plus à 600 âmes :
 * toute ville de plus de 360 âmes envoie des colons. Écart aux lignes
 * directrices (60 % de la capacité seule) : une colonie mettait cent ans à
 * devenir mère à son tour, et le front de colonisation n'avançait pas (sur
 * Anteau à 2 000 ans, 570 villes fondées à leur date limite le dernier siècle).
 */
const PRESSION = 0.6;
const PRESSION_CAPACITE_MAX = 600;
/**
 * Les colons viennent des villes à moins de 200 km par la route (et toujours
 * d'une voisine directe), pas seulement des voisines : ils traversent les
 * emplacements encore vides. Ajout aux lignes directrices, pour la même raison.
 */
export const PORTEE_COLONS = 200;
/** Une mère du peuple de la ville compte triple : les colons vont d'abord là où vit leur peuple. */
const MEME_PEUPLE = 3;
/**
 * La date d'ouverture : `début + u⁶ × (limite − début)`, tôt le plus souvent.
 * Tirée uniformément, une ville encore fermée au milieu d'une chaîne bloquait
 * toutes celles d'après jusqu'à sa date limite.
 */
const OUVERTURE_EXPOSANT = 6;
/** Sous cent âmes, la ville est désertée ; on peut la refonder vingt ans après. */
export const SEUIL_DE_RUINE = 100;
const DELAI_DE_REFONDATION = 20;
/**
 * Un emplacement libre sert avec une chance de `âge / 2 000 ans` : un monde
 * court a vu peu de villes naître et mourir (cible §12.8 : 3 à 8 % de ruines
 * à 300 ans, 20 à 40 % à 2 000).
 */
const AGE_DES_RUINES = 2000;
/** Dans la fenêtre de convergence, une ville hors carte perd au moins 5 % par an. */
const DECLIN_MIN = 0.05;
/**
 * Une ville existe au départ quand son délai de croissance dépasse 45 % de
 * l'âge du monde. Écart aux lignes directrices (qui disaient « dépasse l'âge
 * du monde ») : avec la formule du délai, un monde de 300 ans commencerait
 * vide, alors qu'elles veulent ses villes de plus de 10 000 âmes au départ
 * (10 000 âmes demandent 140 ans). À 45 %, ce sont les villes de plus de
 * 8 600 âmes à 300 ans, et aucune à 2 000 ans.
 */
const EXISTE_AU_DEPART = 0.45;
/**
 * V5-17 — là où la terre décide, les villes n'ont plus les tailles qu'une carte
 * dessine : ce sont les terres bonnes pour ce monde qui sont habitées au départ,
 * comme si sa ville médiane avait cette taille.
 */
const MEDIANE_D_UNE_CARTE = 9_000;
const medianeDe = (valeurs: number[]): number => valeurs.sort((a, b) => a - b)[valeurs.length >> 1] ?? 1;
/**
 * V5-81 (§36.4) — avant la chronique, chaque peuple s'est étendu autour de son
 * berceau : jusqu'à cet effort, une ville existe au départ, pleine aux quatre
 * cinquièmes au berceau et au cinquième à la marche.
 */
const RAYON_DU_PEUPLEMENT = 400;
const PLEIN_A_LA_MARCHE = 0.2;
const PLEIN_EN_PLUS_AU_BERCEAU = 0.6;
/** Les terres les plus maigres d'un monde à berceaux : tant pour cent de ses emplacements restent sauvages. */
const PART_SAUVAGE = 0.08;
/** La date d'ouverture d'un monde à berceaux : `début + u² × durée`, son front avance pendant toute la chronique. */
const OUVERTURE_DES_BERCEAUX = 2;
/** Une ville qui existe au départ a 30 à 80 % de sa capacité. */
const DEPART_MIN = 0.3;
const DEPART_ETENDUE = 0.5;
/** Le lissage de la récolte qui règle le plafond de croissance. */
const LISSAGE = 0.2;
/**
 * La part des gens du pays dans une colonie. Écart aux lignes directrices
 * (la colonie prenait les seules parts de sa mère) : une ville de la carte
 * fondée par une mère d'un autre peuple n'aurait plus trace du sien.
 * V4-232 : un cinquième (un dixième laissait trois villes sur quatre à
 * plusieurs peuples).
 */
const PART_DU_PAYS = 0.2;
/**
 * V3.2-190 — le poids de l'ouverture au commerce dans le plafond : une ville
 * coupée de tous ses liens perd un quart de son plafond. Écart aux lignes
 * directrices (`plafond × ouverture`) : une ville dont le seul lien est fermé
 * par la guerre aurait un plafond nul.
 */
const POIDS_DU_COMMERCE = 0.25;
/** Morts de famine : 2 % la première année, jusqu'à 15 % la quatrième. */
const FAMINE_MORTS_MIN = 0.02;
const FAMINE_MORTS_MAX = 0.15;

type Emit = (event: HistoryEvent, cause?: Cause) => void;

/** La fenêtre de convergence (spec §6) : les 15 derniers pour cent de la durée, au moins 30 ans. */
export function debutDeLaConvergence(
  presentYear: number,
  years: number,
): number {
  return presentYear - Math.max(30, Math.ceil(0.15 * years));
}

/** Le temps qu'il faut au moins à une ville pour atteindre `population` âmes ; `rythme` : celui des naissances de son peuple (V4-41). */
export function delaiDeCroissance(population: number, rythme = 1): number {
  return population > COLONS
    ? Math.log(population / COLONS) / (CROISSANCE_MAX * rythme)
    : 0;
}

/**
 * Le plafond de la croissance : ce que la ville nourrit une année ordinaire,
 * moins la marge des greniers. Écart aux lignes directrices (qui donnaient
 * `capacité × récolte lissée`) : une ville collée à sa capacité n'a plus de
 * surplus et connaît la famine à la moindre mauvaise année (3 famines par
 * ville et par siècle sur Anteau) ; une ville de la carte tend ainsi vers sa
 * population de la carte, et la convergence (V3.2-192) n'a presque rien à
 * forcer.
 */
export function plafondDe(capacite: number, recolteLissee: number): number {
  return (capacite / CAPACITE_PAR_HABITANT) * recolteLissee;
}

/** Le plafond de la ville `i` (V3.2-190 : l'ouverture au commerce, 1 sans l'économie, l'abaisse d'un quart au plus). */
export function plafondDeLaVille(state: WorldSimState, monde: MondeSim, i: number): number {
  return plafondDe(monde.capacite[i], state.population.recolteLissee[i]) * (1 - POIDS_DU_COMMERCE * (1 - state.economie.ouverture[i])) * plafondMarque(state, i);
}

/**
 * V3.2-201 (spec §12.7) — une saison de vie pour la seule ville `i` : elle
 * croît d'un quart d'année, perd les morts de ses fléaux de la saison
 * (`morts`) et un quart des morts de sa famine en cours. Le lissage de la
 * récolte, les migrations, les fondations et les ruines restent au pas annuel.
 */
export function vivreUneSaison(state: WorldSimState, year: number, i: number, monde: MondeSim, morts: number): void {
  const p = state.population;
  const rec = state.recoltes;
  const rythme = naissancesDeLaVille(state, monde, i);
  let pop = croitre(p.pop[i], plafondDeLaVille(state, monde, i), 0.25 * rythme * effetDe(state, i, "croissance") * facteurDesNaissances(intimeDe(state, i, AXE_CHOIX), intimeDe(state, i, AXE_PLAISIR)) * naissancesDesFoyers(state, i) * facteurDesPolitiques(state, i, year));
  partagerLesNaissances(state, monde, i, p.pop[i], pop, rythme);
  const debut = rec.famineDebut[i];
  const faim = debut === null ? 0 : 1 - Math.pow(1 - mortsDeFamine(year - debut + 1, rec.famineForce[i]) * effetDe(state, i, "faim"), 0.25);
  pop *= (1 - morts) * (1 - faim);
  if (faim > 0.0125 || morts > 0) p.dernierFleau[i] = faim >= morts ? "famine" : (state.fleaux[i][0]?.[1] ?? "catastrophe");
  p.pop[i] = pop;
}

/** La croissance d'une ville en `dt` année, vers son plafond (pure). */
export function croitre(pop: number, plafond: number, dt: number): number {
  if (pop >= plafond || plafond <= 0) return pop;
  const reste = 1 - pop / plafond;
  return pop + pop * (CROISSANCE_MIN + CROISSANCE_COLONIE * reste * reste) * dt;
}

/** La part qui meurt de faim cette année, selon la durée de la famine (années, 1 la première) et sa force (0 à 1). */
export function mortsDeFamine(duree: number, force: number): number {
  const part =
    FAMINE_MORTS_MIN +
    (FAMINE_MORTS_MAX - FAMINE_MORTS_MIN) *
      Math.min(1, Math.max(0, duree - 1) / 3);
  return part * Math.min(1, 0.5 + force);
}

/**
 * Le plan des fondations et l'état de départ de la population. Les villes
 * qui mettent plus que l'âge du monde à grandir existent au départ, ainsi
 * qu'une graine par groupe de villes reliées (la plus peuplée) : sans ville
 * mère, rien ne naîtrait. Les autres ont une date limite, telle que chacune
 * ait une voisine reliée fondée avant elle, et une date d'ouverture tirée
 * avant. Les emplacements hors carte s'ouvrent avant la convergence et n'ont
 * pas de date limite.
 */
export function planPopulation(
  world: AbstractWorld,
  monde: MondeSim,
  years: number,
): PopulationSim {
  const n = monde.siteIds.length;
  const present = world.presentYear;
  const start = present - years;
  const convergence = debutDeLaConvergence(present, years);
  const graine = Co.graineDeLAnnee(world.seed, "population", start - 1);
  const indice = new Map(monde.siteIds.map((id, i) => [id, i]));

  // La date limite que demande la croissance, et celle que demande une guerre imposée (l'État doit exister avant).
  const voulue = new Array<number>(n).fill(Infinity);
  for (let i = 0; i < n; i++)
    if (!monde.horsCarte[i])
      voulue[i] = present - 1 - Math.ceil(delaiDeCroissance(monde.popCarte[i], monde.naissances[monde.peuple[i]]));
  for (const war of world.anchors) {
    if (war.startYear < start) continue;
    for (const s of world.states) {
      if (!war.attackers.includes(s.id) && !war.defenders.includes(s.id))
        continue;
      const c = indice.get(s.capitalSiteId);
      if (c !== undefined) voulue[c] = Math.min(voulue[c], war.startYear - 1);
    }
  }
  // V5-81 : un monde à berceaux est déjà peuplé autour d'eux ; le reste attend des colons, sans date limite, et ses terres les plus maigres restent sauvages.
  const aDesBerceaux = world.cultures.some((c) => c.cradleSiteId !== undefined);
  const plancher = aDesBerceaux ? Math.max(CAPACITE_D_UNE_VILLE, [...monde.capaciteCarte].sort((a, b) => a - b)[Math.floor(PART_SAUVAGE * n)] ?? 0) : CAPACITE_D_UNE_VILLE;
  /** V5-17 : là où la terre décide, un emplacement trop pauvre ne porte jamais de ville. */
  const tropPauvre = (i: number) => monde.terreLibre === true && monde.capaciteCarte[i] < plancher;
  const echelle = monde.terreLibre ? MEDIANE_D_UNE_CARTE / medianeDe(Array.from(monde.popCarte).filter((p) => p > 0)) : 1;
  const effortDe = new Map(world.sites.map((s) => [s.id, s.cradleEffortKm ?? Infinity]));
  const efforts = monde.siteIds.map((id) => effortDe.get(id) ?? Infinity);
  const graines = new Uint8Array(n);
  for (let i = 0; i < n; i++)
    if (aDesBerceaux) graines[i] = efforts[i]! <= RAYON_DU_PEUPLEMENT && !tropPauvre(i) ? 1 : 0;
    else if (
      !monde.horsCarte[i] && !tropPauvre(i) &&
      (voulue[i] < start ||
        delaiDeCroissance(monde.popCarte[i] * echelle, monde.naissances[monde.peuple[i]]) > EXISTE_AU_DEPART * years)
    )
      graines[i] = 1;

  // Une graine par groupe de villes reliées qui n'en a pas : sa ville la plus peuplée.
  const groupe = new Int32Array(n).fill(-1);
  let groupes = 0;
  for (let i = 0; i < n && !aDesBerceaux; i++) {
    if (groupe[i] >= 0 || monde.horsCarte[i]) continue;
    const file = [i];
    groupe[i] = groupes;
    let aGraine = false;
    let plusGrande = i;
    for (let k = 0; k < file.length; k++) {
      const a = file[k];
      if (graines[a]) aGraine = true;
      if (!monde.horsCarte[a] && monde.popCarte[a] > monde.popCarte[plusGrande])
        plusGrande = a;
      for (const b of monde.voisins[a]) {
        if (groupe[b] >= 0 || monde.horsCarte[b]) continue;
        groupe[b] = groupes;
        file.push(b);
      }
    }
    if (!aGraine && !tropPauvre(plusGrande)) graines[plusGrande] = 1;
    groupes += 1;
  }

  // Les dates limites effectives : chaque ville a une voisine fondée avant elle, en partant des graines.
  const limite = new Array<number | null>(n).fill(null);
  while (!aDesBerceaux) {
    const effective = new Array<number>(n).fill(Infinity);
    const faite = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      if (!graines[i]) continue;
      effective[i] = start - 1;
      faite[i] = 1;
    }
    for (;;) {
      let choisie = -1;
      let parent = Infinity;
      for (let i = 0; i < n; i++) {
        if (faite[i] || monde.horsCarte[i]) continue;
        let p = Infinity;
        for (const b of monde.voisins[i])
          if (faite[b]) p = Math.min(p, effective[b]);
        if (p === Infinity) continue;
        if (
          choisie < 0 ||
          voulue[i] < voulue[choisie] ||
          (voulue[i] === voulue[choisie] && i < choisie)
        ) {
          choisie = i;
          parent = p;
        }
      }
      if (choisie < 0) break;
      effective[choisie] = Math.min(
        present - 1,
        Math.max(voulue[choisie], parent + 1),
      );
      faite[choisie] = 1;
    }
    // Une capitale qui doit précéder une guerre imposée et que la chaîne des colonies fait naître trop tard devient une graine.
    let changee = false;
    for (let i = 0; i < n; i++) {
      if (
        graines[i] ||
        monde.horsCarte[i] ||
        effective[i] <= voulue[i] ||
        voulue[i] >=
          present - 1 - Math.ceil(delaiDeCroissance(monde.popCarte[i], monde.naissances[monde.peuple[i]]))
      )
        continue;
      graines[i] = 1;
      changee = true;
    }
    if (!changee) {
      for (let i = 0; i < n; i++)
        limite[i] =
          graines[i] || monde.horsCarte[i] || effective[i] === Infinity
            ? null
            : effective[i];
      break;
    }
  }

  const nbParts = monde.peupleIds.length + 1;
  const pop = new Array<number>(n).fill(0);
  const parts = new Array<number>(n * nbParts).fill(0);
  const fondeeEn = new Array<number | null>(n).fill(null);
  const ouverture = new Array<number | null>(n).fill(null);
  for (let i = 0; i < n; i++) {
    parts[i * nbParts + monde.peuple[i]] = 1;
    if (graines[i]) {
      const part = aDesBerceaux ? PLEIN_A_LA_MARCHE + PLEIN_EN_PLUS_AU_BERCEAU * (1 - efforts[i]! / RAYON_DU_PEUPLEMENT) : DEPART_MIN + DEPART_ETENDUE * tirage(graine, i, 0);
      pop[i] = part * monde.capacite[i];
      fondeeEn[i] = start;
      continue;
    }
    if (tropPauvre(i)) {
      limite[i] = null;
      continue;
    }
    if (monde.horsCarte[i]) {
      // Un emplacement libre ne sert qu'avec une chance qui croît avec l'âge du monde, ouvert au hasard avant la convergence.
      const sert = tirage(graine, i, 2) < Math.min(1, years / AGE_DES_RUINES);
      ouverture[i] =
        sert && convergence > start
          ? start + Math.floor(tirage(graine, i, 1) * (convergence - start))
          : null;
      continue;
    }
    const fin = aDesBerceaux ? present : (limite[i] ?? start);
    ouverture[i] =
      fin <= start
        ? start
        : start +
          Math.floor(
            Math.pow(tirage(graine, i, 1), aDesBerceaux ? OUVERTURE_DES_BERCEAUX : OUVERTURE_EXPOSANT) * (fin - start),
          );
  }
  return {
    pop,
    nbParts,
    parts,
    lignees: [...parts],
    fondeeEn,
    refondee: new Array<boolean>(n).fill(false),
    ruinee: new Array<number | null>(n).fill(null),
    causeDeRuine: new Array<string | null>(n).fill(null),
    dernierFleau: new Array<string | null>(n).fill(null),
    popMax: [...pop],
    popMaxAnnee: fondeeEn.map((y) => y),
    ouverture,
    limite,
    recolteLissee: new Array<number>(n).fill(1),
  };
}

/** Ce que la couche garde entre deux années sans le mettre dans l'état. */
export interface TravailPopulation {
  migrations: TravailMigrations;
  convergence: number;
  /**
   * V3.2-192 — quand la couche convergence est active : le début de la phase
   * stricte (aucune ville de la carte n'est plus désertée) et du règlement
   * final (les villes hors carte encore vivantes se vident d'un coup) ;
   * `Infinity` sinon. `refonder` : les villes de la carte manquantes sont
   * (re)fondées dès le début de la fenêtre.
   */
  stricte: number;
  reglement: number;
  refonder: boolean;
  /** La capitale de chaque État de la carte (indice de ville → indices d'États dont elle est la capitale). */
  capitaleDe: Map<number, number[]>;
  /** Les villes d'où peuvent venir les colons de chaque ville : à moins de `PORTEE_COLONS` km par la route. */
  proches: readonly Int32Array[];
}

/**
 * Les villes à moins de `portee` km de chaque ville par les liens (Dijkstra
 * borné, une fois au départ). Un lien de mer compte 300 km.
 */
export function prochesDe(monde: MondeSim, portee: number): Int32Array[] {
  const n = monde.siteIds.length;
  const dist = new Float64Array(n).fill(Infinity);
  const out: Int32Array[] = [];
  for (let s = 0; s < n; s++) {
    const vus: number[] = [s];
    dist[s] = 0;
    const file: number[] = [s];
    while (file.length > 0) {
      let k = 0;
      for (let q = 1; q < file.length; q++)
        if (dist[file[q]] < dist[file[k]]) k = q;
      const a = file[k];
      file[k] = file[file.length - 1];
      file.pop();
      const voisins = monde.voisins[a];
      for (let v = 0; v < voisins.length; v++) {
        const b = voisins[v];
        const lien = monde.voisinsMer[a][v] ? 300 : monde.voisinsKm[a][v];
        // Une voisine directe est toujours à portée, même au bout d'un long lien.
        const d = a === s ? Math.min(lien, portee) : dist[a] + lien;
        if (d > portee || d >= dist[b]) continue;
        if (dist[b] === Infinity) vus.push(b);
        dist[b] = d;
        file.push(b);
      }
    }
    const proches = vus
      .filter((j) => j !== s && dist[j] <= portee)
      .sort((x, y) => dist[x] - dist[y] || x - y);
    out.push(Int32Array.from(proches));
    for (const j of vus) dist[j] = Infinity;
  }
  return out;
}

/**
 * Fonde (ou refonde) la ville `i` avec des colons de sa mère (−1 : sans
 * mère). La fondation d'une capitale dont l'État n'existe pas encore est la
 * naissance de cet État.
 */
function fonder(
  state: WorldSimState,
  year: number,
  monde: MondeSim,
  i: number,
  mere: number,
  cause: "pression" | "limite",
  capitaleDe: ReadonlyMap<number, number[]>,
  emit: Emit,
): void {
  const p = state.population;
  const K = p.nbParts;
  // Toujours 150 colons ; une petite mère n'en donne que ce qu'elle peut sans se vider, le reste vient de plus loin.
  const colons = COLONS;
  if (mere >= 0) {
    p.pop[mere] -= Math.min(
      COLONS,
      Math.max(0, p.pop[mere] - 2 * SEUIL_DE_RUINE),
    );
    // Les colons portent les peuples de leur mère et s'établissent parmi les gens du pays (le peuple de la cellule).
    for (let k = 0; k < K; k++)
      p.parts[i * K + k] =
        (1 - PART_DU_PAYS) * p.parts[mere * K + k] +
        (k === monde.peuple[i] ? PART_DU_PAYS : 0);
    coloniserReligion(state, i, mere, PART_DU_PAYS);
    melangerMoeurs(state, i, mere, PART_DU_PAYS, 1 - PART_DU_PAYS);
  } else {
    for (let k = 0; k < K; k++)
      p.parts[i * K + k] = k === monde.peuple[i] ? 1 : 0;
  }
  fonderLignees(p, monde, i, mere, PART_DU_PAYS);
  const refondation = p.ruinee[i] !== null;
  p.pop[i] = colons;
  // V4-343 : après les colons comptés, pour que la nouvelle ville sache ce qu'elle peut tenir.
  heriterDesTraces(state, i, mere, year, monde);
  p.fondeeEn[i] = year;
  if (p.refondee) p.refondee[i] = refondation;
  p.ruinee[i] = null;
  p.causeDeRuine[i] = null;
  p.recolteLissee[i] = 1;
  state.recoltes.stock[i] = 0.5 * colons;
  state.recoltes.famineDebut[i] = null;
  state.recoltes.famineForce[i] = 0;
  state.sites[i].founded = true;
  const site = state.sites[i];
  const meres =
    mere >= 0 && state.population.fondeeEn[mere] !== null
      ? [
          eventId(
            state.population.refondee?.[mere] ? "refounding" : "founding",
            state.population.fondeeEn[mere] ?? year,
            monde.siteIds[mere],
          ),
        ]
      : [];
  if (refondation) {
    emit(
      { kind: "refounding", year, siteId: site.id, stateId: site.stateId },
      { kind: cause, because: meres },
    );
    cheminDesColons(state, year, monde, i, mere, eventId("refounding", year, site.id), emit);
    return;
  }
  let naissance = false;
  for (const e of capitaleDe.get(i) ?? []) {
    // V3.2-191 : un État tombé ne renaît pas de la refondation de sa capitale.
    if (state.states[e].founded || state.states[e].mort !== null) continue;
    state.states[e].founded = true;
    naissance = true;
  }
  emit(
    {
      kind: "founding",
      year,
      siteId: site.id,
      stateId: site.stateId,
      isStateFounding: naissance,
    },
    { kind: cause, because: meres },
  );
  cheminDesColons(state, year, monde, i, mere, eventId("founding", year, site.id), emit);
}

export function travailPopulation(
  world: AbstractWorld,
  state: WorldSimState,
  monde: MondeSim,
  migrations: TravailMigrations,
): TravailPopulation {
  const indice = new Map(monde.siteIds.map((id, i) => [id, i]));
  const capitaleDe = new Map<number, number[]>();
  state.states.forEach((s, e) => {
    const c = indice.get(s.capitalSiteId);
    if (c === undefined) return;
    capitaleDe.set(c, [...(capitaleDe.get(c) ?? []), e]);
  });
  const proches = prochesDe(monde, PORTEE_COLONS);
  return {
    migrations,
    convergence: debutDeLaConvergence(
      world.presentYear,
      world.presentYear - state.startYear,
    ),
    capitaleDe,
    proches,
    stricte: Infinity,
    reglement: Infinity,
    refonder: false,
  };
}

/** La mère d'une colonie : la ville fondée à portée la plus pressée (au-delà de `PRESSION`), son peuple d'abord, sinon −1. */
function mereSousPression(
  state: WorldSimState,
  monde: MondeSim,
  proches: readonly Int32Array[],
  i: number,
): number {
  let mere = -1;
  let meilleure = 0;
  const peuple = monde.peuple[i];
  const liste = proches[i];
  for (let q = 0; q < liste.length; q++) {
    const j = liste[q];
    if (!state.sites[j].founded) continue;
    const pression =
      state.population.pop[j] /
      Math.min(PRESSION_CAPACITE_MAX, monde.capacite[j]);
    if (pression <= PRESSION) continue;
    // Les colons vont d'abord là où vit leur peuple.
    const score =
      monde.peuple[j] === peuple ? pression * MEME_PEUPLE : pression;
    if (score > meilleure) {
      meilleure = score;
      mere = j;
    }
  }
  return mere;
}

/** La voisine reliée fondée la plus proche, sinon −1. */
function voisinePlusProche(
  state: WorldSimState,
  monde: MondeSim,
  i: number,
): number {
  let proche = -1;
  let km = Infinity;
  const voisins = monde.voisins[i];
  for (let v = 0; v < voisins.length; v++) {
    const j = voisins[v];
    if (!state.sites[j].founded || monde.voisinsKm[i][v] >= km) continue;
    km = monde.voisinsKm[i][v];
    proche = j;
  }
  return proche;
}

/** Une ville dont plus personne n'habite les murs : son événement, sa date, sa cause. */
export function tomberEnRuine(
  state: WorldSimState,
  i: number,
  year: number,
  cause: NonNullable<WorldSimState["population"]["dernierFleau"][number]>,
  emit: (event: HistoryEvent) => void,
): void {
  const p = state.population;
  const site = state.sites[i];
  emit({
    kind: "ruin",
    year,
    siteId: site.id,
    stateId: site.stateId,
    reason: cause,
    foundedYear: p.fondeeEn[i],
  });
  p.pop[i] = 0;
  p.ruinee[i] = year;
  p.causeDeRuine[i] = cause;
  site.founded = false;
  retenirFleau(state.fleaux[i], [year, "ruin", 1]);
}

export function stepPopulation(
  state: WorldSimState,
  year: number,
  monde: MondeSim,
  travail: TravailPopulation,
  emit: Emit,
): void {
  const p = state.population;
  const rec = state.recoltes;
  const cat = state.catastrophes;
  const n = monde.siteIds.length;

  // 0. La première année : les villes qui existent au départ s'inscrivent, et les États dont elles sont la capitale.
  if (year === state.startYear) {
    for (let i = 0; i < n; i++) {
      if (p.fondeeEn[i] !== state.startYear) continue;
      const site = state.sites[i];
      // V3.2-191 : seul un État ancien (ou du passé) naît au départ ; le plan politique l'a déjà fait vivre.
      const naissance = (travail.capitaleDe.get(i) ?? []).some((e) => state.states[e].founded);
      emit({
        kind: "founding",
        year,
        siteId: site.id,
        stateId: site.stateId,
        isStateFounding: naissance,
      });
    }
  }

  // 1. Croître, puis mourir : des catastrophes de l'année et de la famine.
  for (let i = 0; i < n; i++) {
    if (!state.sites[i].founded) continue;
    p.recolteLissee[i] =
      (1 - LISSAGE) * p.recolteLissee[i] + LISSAGE * rec.indice[i];
    const avant = p.pop[i];
    // V3.2-201 : une ville rattrapée de `k` saisons ne vit que le reste de l'année (ses morts d'avant sont déjà ôtées).
    const faites = state.rattrapage ? saisonsFaites(state, i, year) : 0;
    const dt = faites === 0 ? 1 : (4 - faites) / 4;
    // V4-41 : une espèce qui vit longtemps a peu d'enfants, et pèse moins vite dans une ville mêlée.
    const rythme = naissancesDeLaVille(state, monde, i);
    let pop = croitre(
      avant,
      plafondDeLaVille(state, monde, i),
      dt * rythme * effetDe(state, i, "croissance") * naissancesDesFoyers(state, i) * facteurDesPolitiques(state, i, year),
    );
    partagerLesNaissances(state, monde, i, avant, pop, rythme);
    const debutFamine = rec.famineDebut[i];
    const faimDeLAnnee =
      debutFamine === null
        ? 0
        : mortsDeFamine(year - debutFamine + 1, rec.famineForce[i]) * effetDe(state, i, "faim");
    const faim = faites === 0 ? faimDeLAnnee : 1 - Math.pow(1 - faimDeLAnnee, dt);
    const catastrophe = cat.mortsDeLAnnee[i];
    pop *= (1 - catastrophe) * (1 - faim);
    if (faim > 0 || catastrophe > 0) {
      const fleaux = state.fleaux[i];
      let genre = "catastrophe";
      for (let f = 0; f < fleaux.length; f++)
        if (fleaux[f][0] === year) genre = fleaux[f][1];
      p.dernierFleau[i] = faim >= catastrophe ? "famine" : genre;
      if (faim > 0.05) retenirFleau(state.fleaux[i], [year, "famine", faim]);
    }
    p.pop[i] = pop;
  }

  // 2. Partir et arriver (deux passes : l'ordre des villes ne compte pas).
  migrer(state, year, monde, travail.migrations, emit);

  // 2 bis. Dans la fenêtre de convergence, les villes hors carte se vident vers leur voisine la plus proche
  // (cause : l'exode) ; au présent, toutes sont des ruines (V3.2-192).
  if (year >= travail.convergence) {
    const reste = state.presentYear - year;
    for (let i = 0; i < n; i++) {
      if (!monde.horsCarte[i] || !state.sites[i].founded) continue;
      const vers = voisinePlusProche(state, monde, i);
      const part = Math.min(
        1,
        Math.max(
          DECLIN_MIN,
          Math.log(p.pop[i] / (0.9 * SEUIL_DE_RUINE)) / reste,
        ),
      );
      // V3.2-192 : à l'entrée du règlement final, les derniers partent tous.
      const partis = (year >= travail.reglement ? 1 : part) * p.pop[i];
      p.pop[i] -= partis;
      p.dernierFleau[i] = "exode";
      if (vers < 0) continue;
      const K = p.nbParts;
      const total = p.pop[vers] + partis;
      melangerReligions(state, vers, i, p.pop[vers], partis);
      melangerMoeurs(state, vers, i, p.pop[vers], partis);
      melangerLignees(p, vers, i, p.pop[vers], partis);
      for (let k = 0; k < K; k++)
        p.parts[vers * K + k] =
          (p.parts[vers * K + k] * p.pop[vers] + p.parts[i * K + k] * partis) /
          total;
      p.pop[vers] = total;
    }
  }

  // 3. Fonder : la pression d'une ville mère après la date d'ouverture, ou la date limite.
  for (let i = 0; i < n; i++) {
    if (state.sites[i].founded) continue;
    const ruinee = p.ruinee[i];
    let mere = -1;
    let cause: "pression" | "limite" = "pression";
    if (ruinee !== null) {
      // Une ville de la carte désertée peut être refondée vingt ans après ; une ville hors carte, jamais.
      // V3.2-192 : dans la fenêtre de convergence, une ville de la carte désertée est refondée sans attendre.
      if (monde.horsCarte[i]) continue;
      const forcee = travail.refonder && year >= travail.convergence;
      // V4-42 : on ne rebâtit pas sur une terre maudite, tant que la marque est vive.
      if (!forcee && (year - ruinee < DELAI_DE_REFONDATION || terreInterdite(state, i))) continue;
      mere = mereSousPression(state, monde, travail.proches, i);
      if (mere < 0 && forcee) {
        mere = voisinePlusProche(state, monde, i);
        cause = "limite";
      } else if (mere < 0) continue;
    } else {
      const ouverture = p.ouverture[i];
      const limite = p.limite[i];
      const due = travail.refonder && !monde.horsCarte[i] && year >= travail.convergence;
      if (!due && (ouverture === null || year < ouverture)) continue;
      if (monde.horsCarte[i] && year >= travail.convergence) continue;
      mere = mereSousPression(state, monde, travail.proches, i);
      if (mere < 0) {
        // V3.2-192 : dans la fenêtre de convergence, une ville de la carte pas encore fondée l'est sans attendre.
        const forcee = travail.refonder && !monde.horsCarte[i] && year >= travail.convergence;
        if (!forcee && (limite === null || year < limite)) continue;
        mere = voisinePlusProche(state, monde, i);
        cause = "limite";
      }
    }
    fonder(state, year, monde, i, mere, cause, travail.capitaleDe, emit);
  }

  // 4. Déserter : sous cent âmes, les derniers rejoignent la voisine fondée la plus proche.
  for (let i = 0; i < n; i++) {
    if (!state.sites[i].founded || p.pop[i] >= SEUIL_DE_RUINE) continue;
    // V3.2-192 : en phase stricte, aucune ville de la carte n'est désertée (elle garde cent âmes).
    if (!monde.horsCarte[i] && year >= travail.stricte) {
      p.pop[i] = SEUIL_DE_RUINE;
      continue;
    }
    const vers = voisinePlusProche(state, monde, i);
    if (vers >= 0) {
      const K = p.nbParts;
      const total = p.pop[vers] + p.pop[i];
      melangerReligions(state, vers, i, p.pop[vers], p.pop[i]);
      melangerMoeurs(state, vers, i, p.pop[vers], p.pop[i]);
      melangerLignees(p, vers, i, p.pop[vers], p.pop[i]);
      for (let k = 0; k < K; k++)
        p.parts[vers * K + k] =
          (p.parts[vers * K + k] * p.pop[vers] +
            p.parts[i * K + k] * p.pop[i]) /
          Math.max(1, total);
      p.pop[vers] = total;
    }
    tomberEnRuine(state, i, year, p.dernierFleau[i] ?? "declin", emit);
  }

  // 5. La mémoire : la population la plus haute et son année.
  for (let i = 0; i < n; i++) {
    if (state.sites[i].founded && p.pop[i] > p.popMax[i]) {
      p.popMax[i] = p.pop[i];
      p.popMaxAnnee[i] = year;
    }
  }
}
