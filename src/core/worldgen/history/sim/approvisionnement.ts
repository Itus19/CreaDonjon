import { cransDuLien, CREDIT_MIN, DE_RESTE, FAMILLES_NEGOCIEES, MANQUE, offreDe, PART_QUI_COUPE, PORTEE_D_UN_ACCORD, prixDeLAccord, refuseDeVendre, SURENCHERE } from "../../approvisionnement";
import { PACTES_MAX, type FinDePacte } from "../../pactes";
import type { HistoryEvent } from "../simulate";
import { sousEmbargo } from "./economie";
import { etatsEnGuerre, type BandeSim, type WorldSimState } from "./etat";
import { forceDe } from "./guerres";
import { eventId, type Cause } from "./journal";
import type { MondeSim } from "./monde";
import { convoisArmes } from "./maisons";
import { gouteLaForce } from "./moeurs";
import { lies, rompre, signer, tientParole, type ConvoiSim, type PacteSim } from "./pactes";
import type { TravailPolitique } from "./politique";
import { resteDeLaBande } from "./mesures";
import { pille, enMer } from "./territoires";

/**
 * V4-279 (`specs/societes.md` §3.7) — l'accord d'approvisionnement, joué dans
 * le pas de la politique : une capitale qui manque de grain, de sel, de fer ou
 * de bois cherche tous les deux ans qui lui en livrera, par une route ouverte
 * de bout en bout ; l'accord se relit chaque année, et se rompt avec sa cause.
 * Aucun dé : la condition décide de tout, sauf pour qui a trahi sa parole.
 */

const PAS_DES_CONVOIS = 2;
/** La moitié des pactes du monde au plus : les convois ne prennent pas la place des alliances. */
const CONVOIS_MAX = PACTES_MAX / 2;
/** Ce que le convoi de grain apporte aux greniers de la capitale, en part de son besoin ; la ville qui livre garde de quoi vivre. */
const GRAIN_LIVRE = 0.15;
const GRENIER_GARDE = 0.2;
/** Une récolte sous cette part de l'ordinaire : le vendeur garde son grain. */
const MAUVAISE_RECOLTE = 0.7;
/** Ce que gagnent les deux villes au bout de la route, par an. */
const GAIN = 1.004;
const RECETTE_MAX = 0.1;
/** Deux ans sans payer, et plus rien ne part. */
const IMPAYES_MAX = 2;
/** Dix ans après, les gens ne parlent plus du convoi qui venait. */
const MEMOIRE_D_UNE_RUPTURE = 10;
/** Ce que pèse la rancune d'une parole trahie. */
const RANCUNE_D_UN_CONVOI = 0.5;
/** Il faut être deux fois plus fort pour qu'un affamé se soumette. */
const FORCE_D_UN_MAITRE = 2;
const GRAIN = FAMILLES_NEGOCIEES.indexOf("grain");
const BOIS = FAMILLES_NEGOCIEES.indexOf("timber");

type Emit = (event: HistoryEvent, cause?: Cause) => void;
type Coupure = { raison: FinDePacte; lien: [number, number]; bande?: BandeSim; because: string[] };

export function stepApprovisionnement(state: WorldSimState, year: number, graine: number, monde: MondeSim, tp: TravailPolitique, emit: Emit): void {
  const d = state.diplomatie;
  if (d === undefined) return;
  const S = state.states.length;
  const maitre = state.politique.maitre;
  const tresor = state.economie.tresor;
  const vit = (e: number) => state.states[e]!.founded && state.states[e]!.mort === null && tp.capitale[e]! >= 0;
  const affamee = (i: number) => state.recoltes.famineDebut[i] !== null;
  const force = (e: number) => forceDe(tp.pop[e]!, tresor[e]!, state.states[e]!.stabilite);

  // Ce que la ville a de reste cette année : sa terre, moins ce que la faim et les coupes lui ont pris.
  const solde = (f: number, i: number) => monde.soldes[f]![i]! - (f === GRAIN && affamee(i) ? 1 + state.recoltes.famineForce[i]! : 0) - (f === BOIS ? 2 * monde.boisPerdus[i]! : 0);

  // Ce que prend une bande se mesure au premier convoi qui croise sa route, une fois l'an.
  const pillardes = new Map<number, BandeSim[]>();
  for (const b of state.bandes ?? []) if (pille(b)) pillardes.set(b.origine, [...(pillardes.get(b.origine) ?? []), b]);
  const coupe = new Map<BandeSim, boolean>();
  let enCours: { annee: number; enGuerre: Set<string> } | null = null;
  const bandeSur = (i: number, j: number, mer: boolean): BandeSim | undefined => {
    for (const [ici, la] of [[i, j], [j, i]] as const) for (const b of pillardes.get(ici) ?? []) {
      if (enMer(b) !== mer || !b.liens.includes(la)) continue;
      let c = coupe.get(b);
      if (c === undefined) {
        if (!enCours) etatsEnGuerre(state, year, (enCours = { annee: year, enGuerre: new Set() }).enGuerre);
        coupe.set(b, (c = 1 - resteDeLaBande(state, monde, b, enCours) >= PART_QUI_COUPE));
      }
      if (c) return b;
    }
    return undefined;
  };
  /** Ce qui ferme un lien à un convoi, ou `null`. */
  const fermeture = (i: number, j: number, mer: boolean, arme: boolean): Coupure | null => {
    const lien: [number, number] = [i, j];
    if (!state.sites[i]!.founded || !state.sites[j]!.founded) return { raison: "road_lost", lien, because: [] };
    const [a, b] = [maitre[i]!, maitre[j]!];
    if (a >= 0 && b >= 0 && a !== b && tp.guerre[a * S + b] === 1) return { raison: "road_war", lien, because: [] };
    if (state.guerres.occupeePar[i]! >= 0 || state.guerres.occupeePar[j]! >= 0) return { raison: "siege", lien, because: [] };
    if (sousEmbargo(state, a, b)) return { raison: "embargo", lien, because: [] };
    const port = state.catastrophes.portAbimeJusqua;
    if (mer && ((port[i] ?? -1) >= year || (port[j] ?? -1) >= year)) return { raison: "port", lien, because: [] };
    // Les convois d'une compagnie à charte ont leur garde : une bande ne les arrête pas.
    const bande = arme ? undefined : bandeSur(i, j, mer);
    return bande ? { raison: "band", lien, bande, because: bande.because.slice(0, 1) } : null;
  };
  /** La route entière : un lien par mer et un par terre entre les deux mêmes villes se valent, il suffit d'un ouvert. */
  const coupureDe = (route: readonly number[], arme: boolean): Coupure | null => {
    for (let k = 0; k + 1 < route.length; k++) {
      const [i, j] = [route[k]!, route[k + 1]!];
      let coupure: Coupure | null = { raison: "road_lost", lien: [i, j], because: [] };
      for (let v = 0; v < monde.voisins[i]!.length && coupure; v++) if (monde.voisins[i]![v] === j) coupure = fermeture(i, j, monde.voisinsMer[i]![v] === 1, arme);
      if (coupure) return coupure;
    }
    return null;
  };

  const finir = (p: PacteSim, c: ConvoiSim, raison: FinDePacte, coupure?: Coupure): void => {
    const [e, s] = p.membres as [number, number];
    const chute = [e, s].flatMap((x) => (state.states[x]!.mort === null ? [] : [eventId("state_fall", state.states[x]!.mort!, state.states[x]!.id)]));
    const id = rompre(state, p, null, raison, year, [...chute, ...(coupure?.because ?? [])], emit, coupure?.lien.map((i) => monde.siteIds[i]!));
    if (raison === "unpaid") state.guerres.rancunes[s]!.push({ contre: e, ville: -1, poids: RANCUNE_D_UN_CONVOI, source: id });
    if (raison === "bad_harvest" || raison === "better_offer") state.guerres.rancunes[e]!.push({ contre: s, ville: -1, poids: RANCUNE_D_UN_CONVOI, source: id });
    if (raison !== "no_need" && vit(e)) d.ruptures.push({ famille: c.famille, acheteur: e, vendeur: s, raison, annee: year, route: c.route, lien: coupure ? c.route.indexOf(coupure.lien[0]) : -1, bande: coupure?.bande?.id ?? null });
  };

  // 1. Les accords d'hier : ce qui les coupe, sinon le convoi part et se paie.
  d.ruptures = d.ruptures.filter((r) => year - r.annee < MEMOIRE_D_UNE_RUPTURE && vit(r.acheteur));
  for (const p of [...d.pactes]) {
    const c = p.convoi;
    if (!c) continue;
    const [e, s] = p.membres as [number, number];
    const [ici, source] = [c.route[0]!, c.route[c.route.length - 1]!];
    if (!vit(e) || !vit(s)) finir(p, c, "member_gone");
    else if (maitre[source] !== s || tp.capitale[e] !== ici) finir(p, c, "source_lost");
    else {
      const coupure = coupureDe(c.route, convoisArmes(state, e) || convoisArmes(state, s));
      if (coupure) {
        finir(p, c, coupure.raison, coupure);
        continue;
      }
      if (c.famille === "grain" && (affamee(source) || state.recoltes.indice[source]! < MAUVAISE_RECOLTE)) {
        finir(p, c, "bad_harvest");
        continue;
      }
      if (c.paiement === "coin" || c.paiement === "credit") {
        c.impaye = tresor[e]! < (c.paiement === "coin" ? 0 : CREDIT_MIN) ? c.impaye + 1 : 0;
        if (c.impaye >= IMPAYES_MAX) {
          finir(p, c, "unpaid");
          continue;
        }
        tresor[e]! -= c.prix;
        tresor[s]! += Math.min(RECETTE_MAX, (c.prix * tp.pop[e]!) / Math.max(1, tp.pop[s]!));
      }
      state.economie.richesse[ici]! *= GAIN;
      state.economie.richesse[source]! *= GAIN;
      if (c.famille === "grain") {
        const stock = state.recoltes.stock;
        const pop = state.population.pop;
        const livre = Math.max(0, Math.min(GRAIN_LIVRE * pop[ici]!, (stock[source]! - GRENIER_GARDE * pop[source]!) / 2));
        stock[source]! -= livre;
        stock[ici]! += livre;
      }
    }
  }

  // 2. Qui manque cherche qui lui livrera.
  for (let e = 0; e < S; e++) {
    if ((year - state.startYear + e) % PAS_DES_CONVOIS !== 0 || !vit(e)) continue;
    const ici = tp.capitale[e]!;
    if (state.guerres.occupeePar[ici]! >= 0 || !tientParole(state, e, year, graine)) continue;
    const cherche = FAMILLES_NEGOCIEES.map((_, f) => f).filter((f) => solde(f, ici) < MANQUE && !d.pactes.some((p) => p.convoi?.famille === FAMILLES_NEGOCIEES[f] && p.membres[0] === e));
    if (cherche.length === 0) continue;
    const arme = convoisArmes(state, e);
    // Avant de suivre les routes : une voisine qui sert déjà, ou personne au monde pour vendre, et la recherche est inutile.
    const voisines = monde.voisins[ici]!;
    const servie = (f: number) => voisines.some((j, v) => solde(f, j) - cransDuLien(monde.voisinsKm[ici]![v]!, monde.voisinsMer[ici]![v] === 1) >= MANQUE && fermeture(ici, j, monde.voisinsMer[ici]![v] === 1, arme) === null);
    const vendable = (f: number, i: number) => maitre[i]! >= 0 && maitre[i] !== e && vit(maitre[i]!) && solde(f, i) >= DE_RESTE && tientParole(state, maitre[i]!, year, graine) && !(f === GRAIN && affamee(i));
    const aChercher = cherche.filter((f) => !servie(f) && aPortee(monde, ici).some((i) => vendable(f, i)));
    if (aChercher.length === 0) continue;
    const { atteintes, cout, avant } = aLaRonde(monde, ici, (i, j, mer) => fermeture(i, j, mer, arme));
    for (const f of aChercher) {
      const famille = FAMILLES_NEGOCIEES[f]!;
      // Ce que les marchands apportent d'eux-mêmes suffit parfois.
      if (atteintes.some((i) => solde(f, i) - cout[i]! >= MANQUE)) continue;
      const affame = f === GRAIN && affamee(ici);
      const relation = (s: number) => state.politique.relation[e]![s]!;
      const note = (i: number) => (lies(state, e, maitre[i]!) ? 1 : 0) + relation(maitre[i]!) - cout[i]! / PORTEE_D_UN_ACCORD;
      const sources = atteintes.filter((i) => vendable(f, i)).sort((a, b) => note(b) - note(a) || a - b);
      for (const source of sources) {
        const s = maitre[source]!;
        if (refuseDeVendre({ affame, gout: gouteLaForce(state, tp.capitale[s]!), forceVendeur: force(s), forceAcheteur: force(e) })) continue;
        const prix = prixDeLAccord({ relation: relation(s), affame });
        const g = state.guerres;
        const paiement = offreDe({
          prix,
          troc: FAMILLES_NEGOCIEES.some((_, x) => x !== f && solde(x, tp.capitale[s]!) < MANQUE && solde(x, ici) >= DE_RESTE),
          tresor: tresor[e]!,
          credit: state.monnaie !== undefined && year >= (state.monnaie.creditFermeJusqua[e] ?? year),
          seSoumettrait: affame && year < tp.convergence && tp.voisin[e * S + s] === 1 && g.suzerain[e]! < 0 && g.suzerain[s]! < 0 && !g.suzerain.includes(e) && force(s) >= FORCE_D_UN_MAITRE * force(e),
        });
        if (paiement === null) continue;
        // Une ville ne promet sa denrée qu'une fois ; qui paie nettement mieux prend la place.
        const autre = d.pactes.find((p) => p.convoi?.famille === famille && p.convoi.route[p.convoi.route.length - 1] === source);
        if (autre && (autre.depuis === year || prix < SURENCHERE * autre.convoi!.prix)) continue;
        if (!autre && (d.pactes.length >= PACTES_MAX || d.pactes.filter((p) => p.convoi).length >= CONVOIS_MAX)) break;
        if (autre) finir(autre, autre.convoi!, "better_offer");
        const route = [source];
        for (let i = source; i !== ici; i = avant[i]!) route.push(avant[i]!);
        const pacte = { genre: "supply" as const, membres: [e, s], contre: -1, convoi: { famille, route: route.reverse(), paiement, prix, impaye: 0 } };
        const id = signer(state, pacte, null, year, [], emit);
        d.pactes.push({ ...pacte, id, depuis: year });
        d.ruptures = d.ruptures.filter((r) => r.acheteur !== e || r.famille !== famille);
        if (paiement === "submission") [g.suzerain[e], g.vassalDepuis[e]] = [s, year];
        break;
      }
    }
  }
}

/** Les villes à portée de convoi de `depart`, toutes routes ouvertes : la carte ne bouge pas, on ne les cherche qu'une fois. */
const PORTEES = new WeakMap<MondeSim, Map<number, number[]>>();
function aPortee(monde: MondeSim, depart: number): number[] {
  let deja = PORTEES.get(monde);
  if (!deja) PORTEES.set(monde, (deja = new Map()));
  let villes = deja.get(depart);
  if (!villes) deja.set(depart, (villes = aLaRonde(monde, depart, () => null).atteintes));
  return villes;
}

/** Les tableaux d'une recherche, remis à neuf ville par ville : chaque recherche efface la précédente. */
const TABLES = new WeakMap<MondeSim, { cout: Float64Array; avant: Int32Array; fait: Uint8Array; vues: number[] }>();

/** Les villes que des convois peuvent atteindre depuis `depart`, par des liens ouverts, et ce que la route coûte en crans ; `cout` et `avant` ne valent que jusqu'à la recherche suivante. */
function aLaRonde(monde: MondeSim, depart: number, fermeture: (i: number, j: number, mer: boolean) => unknown): { atteintes: number[]; cout: Float64Array; avant: Int32Array } {
  const n = monde.siteIds.length;
  let t = TABLES.get(monde);
  if (!t) TABLES.set(monde, (t = { cout: new Float64Array(n).fill(Infinity), avant: new Int32Array(n).fill(-1), fait: new Uint8Array(n), vues: [] }));
  const { cout, avant, fait, vues } = t;
  for (const i of vues) [cout[i], avant[i], fait[i]] = [Infinity, -1, 0];
  vues.length = 0;
  const atteintes: number[] = [];
  const bord = [depart];
  cout[depart] = 0;
  vues.push(depart);
  while (bord.length > 0) {
    let k = 0;
    for (let x = 1; x < bord.length; x++) if (cout[bord[x]!]! < cout[bord[k]!]! || (cout[bord[x]!] === cout[bord[k]!] && bord[x]! < bord[k]!)) k = x;
    const i = bord[k]!;
    bord[k] = bord[bord.length - 1]!;
    bord.pop();
    if (fait[i] === 1) continue;
    fait[i] = 1;
    atteintes.push(i);
    const voisins = monde.voisins[i]!;
    for (let v = 0; v < voisins.length; v++) {
      const j = voisins[v]!;
      const mer = monde.voisinsMer[i]![v] === 1;
      const c = cout[i]! + cransDuLien(monde.voisinsKm[i]![v]!, mer);
      if (fait[j] === 1 || c >= cout[j]! || c > PORTEE_D_UN_ACCORD || fermeture(i, j, mer) !== null) continue;
      cout[j] = c;
      avant[j] = i;
      bord.push(j);
      vues.push(j);
    }
  }
  return { atteintes, cout, avant };
}
