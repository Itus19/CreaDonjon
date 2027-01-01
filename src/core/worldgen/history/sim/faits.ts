import { z } from "zod";
import type { HistoryEvent } from "../simulate";
import type { WorldSimState } from "./etat";
import type { Cause } from "./journal";
import { EMEUTE } from "../../contestation";
import type { ContestationSim } from "./contestations";
import type { MondeSim } from "./monde";
import { vaincreLaPuissance } from "./puissances";
import { apresLesPertes, EFFECTIF_MIN, evenementDeBande } from "./territoires";

/**
 * V4-220 (ADR 0182 points 3 et 4, specs/histoire-du-monde.md §13.8) — les
 * faits qui pèsent : ce qui s'est passé en jeu et que l'histoire doit savoir.
 * Une liste fermée ; un fait naît d'un résultat du moteur (une mort, un
 * incendie résolu, une vente conclue), jamais d'une phrase du récit (règle 9).
 *
 * Un fait porte l'année où il est arrivé : le pas de cette année-là
 * l'applique, avant le climat, et aucun autre. L'instantané connaît sa
 * dernière année simulée : rien ne s'applique donc deux fois, même si la liste
 * de la partie s'écrit ailleurs. Le rattrapage d'une ville applique plus tôt
 * ses faits locaux et note dans l'instantané la part déjà comptée
 * (`rattrapage.faits`) ; le pas annuel ne fait que le reste.
 *
 * Module PUR et déterministe : les faits passent triés par identifiant.
 */

export const GENRES_DE_FAIT = ["mort_de_notable", "reserves_detruites", "richesse_deplacee", "bande_touchee", "captifs_liberes", "choc_de_regime", "fleau_porte", "haut_fait", "contest_helped", "contest_broken", "fonction_prise", "fonction_perdue", "decision_publique", "fondation", "vie_de_cour", "puissance_vaincue", "catastrophe"] as const;
export type GenreDeFait = (typeof GENRES_DE_FAIT)[number];

export const RANGS_DE_NOTABLE = ["souverain", "heritier", "poste"] as const;
export type RangDeNotable = (typeof RANGS_DE_NOTABLE)[number];

/** Les deux agrégats du régime d'une ville qui remontent à l'histoire ; les autres restent à la vie du monde. */
export const AGREGATS_QUI_REMONTENT = ["prosperity", "stability"] as const;
export type AgregatQuiRemonte = (typeof AGREGATS_QUI_REMONTENT)[number];

export const zFaitQuiPese = z.object({
  /** `genre:année:sujet`, stable : deux faits de même identifiant n'en font qu'un (`cumuler`). */
  id: z.string().min(1).max(200),
  genre: z.enum(GENRES_DE_FAIT),
  annee: z.number().int(),
  /** 0 printemps à 3 hiver. */
  saison: z.number().int().min(0).max(3),
  /** L'identifiant de la ville, de l'État ou de la bande sur la carte. */
  ville: z.string().min(1).max(120).optional(),
  etat: z.string().min(1).max(120).optional(),
  bande: z.string().min(1).max(120).optional(),
  /** V4-360 — `puissance_vaincue` : la venue de la puissance (`power_rise:…`) ; `ville` est celle qui vivait de son donjon. */
  puissance: z.string().min(1).max(200).optional(),
  /**
   * Selon le genre : la stabilité perdue (0 à 1), la part des réserves
   * détruite (0 à 1), des pièces d'or (positif : elles entrent en ville), des
   * morts, des personnes, des points d'agrégat, la virulence (0 à 1), les
   * témoins d'un haut fait, les degrés d'une contestation (0 à 2), la portée
   * d'une fonction (0 la rue, 1 la ville, 2 un fief, 3 un État), les villes
   * qu'une fondation touche, ou la part des gens tués d'un coup (0 à 1).
   */
  force: z.number().finite(),
  source: z.enum(["personnage", "vie_du_monde"]),
  rang: z.enum(RANGS_DE_NOTABLE).optional(),
  agregat: z.enum(AGREGATS_QUI_REMONTENT).optional(),
  /** V4-216 — `bande_touchee` : les chefs que le personnage a tués, en plus des morts que compte `force`. */
  chefs: z.number().int().min(1).max(10).optional(),
  /** Ce que la frise en dira, écrit par le moteur. */
  titre: z.string().min(1).max(300).optional(),
});
export type FaitQuiPese = z.infer<typeof zFaitQuiPese>;

export const FAITS_MAX = 200;
export const zFaitsQuiPesent = z.array(zFaitQuiPese).max(FAITS_MAX);

export { idDeFait } from "./idDeFait";

/** La stabilité que perd l'État quand un notable meurt, selon son rang. */
export const PERTE_PAR_RANG: Readonly<Record<RangDeNotable, number>> = { souverain: 0.15, heritier: 0.1, poste: 0.05 };
/** Ce que vaut une tête par an, en pièces d'or : la richesse annuelle d'une ville est sa population fois ce montant. */
export const PO_PAR_TETE = 50;
/** L'argent d'une année ne change jamais la richesse d'une ville de plus d'un cinquième. */
export const RICHESSE_DEPLACEE_MAX = 0.2;

/** Les seuils du §13.8 : en dessous, le monde ne s'en aperçoit pas. */
export const SEUILS = { richesse: 0.01, reserves: 0.05, regime: 10, contestation: 0.5 } as const;
/** V4-293 (`specs/societes.md` §12.13) — une fondation compte à partir de trois villes touchées, une fonction à partir d'une charge de ville. */
export const VILLES_D_UNE_FONDATION = 3;
const PORTEE_D_UNE_VILLE = 1;
/** Ces genres se retiennent sans rien changer d'autre : ce qu'on y décide passe par ses propres règles. */
const DE_FONCTION: ReadonlySet<GenreDeFait> = new Set<GenreDeFait>(["fonction_prise", "fonction_perdue", "decision_publique", "fondation"]);
/** V4-277 — en un an, une seule personne ne pousse ni ne freine une contestation de plus de deux degrés. */
export const DEGRES_PAR_AN = 2;

/** Ces genres ne regardent qu'une ville : son rattrapage peut les appliquer. */
const LOCAUX: ReadonlySet<GenreDeFait> = new Set<GenreDeFait>(["reserves_detruites", "richesse_deplacee", "captifs_liberes", "fleau_porte", "catastrophe"]);
/** Des parts d'un même tout : elles se composent, elles ne s'ajoutent pas. */
const DES_PARTS: ReadonlySet<GenreDeFait> = new Set<GenreDeFait>(["reserves_detruites", "catastrophe"]);
/** V5-41 — ce qu'une ville perd de sa richesse quand elle perd tous ses gens. */
const RICHESSE_SOUS_LES_RUINES = 0.5;

const part = (x: number) => Math.min(1, Math.max(0, x));

/** Deux forces du même fait : des parts d'un même grenier se composent, le pire d'une mort ou d'un fléau reste, le reste s'ajoute. */
function reunir(genre: GenreDeFait, a: number, b: number): number {
  if (DES_PARTS.has(genre)) return 1 - (1 - part(a)) * (1 - part(b));
  if (genre === "mort_de_notable" || genre === "fleau_porte" || genre === "haut_fait" || genre === "puissance_vaincue" || DE_FONCTION.has(genre)) return Math.max(a, b);
  if (genre === "contest_helped" || genre === "contest_broken") return Math.min(DEGRES_PAR_AN, a + b);
  return a + b;
}

/** Ce que pèse un fait, de 0 à 1, pour laisser tomber les plus légers quand la liste déborde. */
function poids(f: FaitQuiPese): number {
  switch (f.genre) {
    case "mort_de_notable":
      return 0.8 + f.force;
    case "reserves_detruites":
    case "fleau_porte":
      return 0.5 + f.force / 2;
    case "richesse_deplacee":
      return Math.min(1, Math.abs(f.force) / 50_000);
    case "bande_touchee":
    case "captifs_liberes":
      return Math.min(1, Math.abs(f.force) / 100);
    case "choc_de_regime":
      return Math.min(1, Math.abs(f.force) / 100);
    case "haut_fait":
      return Math.min(0.7, 0.3 + f.force / 100);
    case "contest_helped":
    case "contest_broken":
      return 0.3 + f.force / 4;
    case "fonction_prise":
    case "fonction_perdue":
    case "fondation":
      return Math.min(0.7, 0.2 + f.force / 6);
    case "decision_publique":
      return 0.6;
    case "puissance_vaincue":
    case "catastrophe":
      return 1;
    case "vie_de_cour":
      return 0.1;
  }
}

/** Ajoute un fait à la liste : même identifiant, un seul fait. Au-delà de `FAITS_MAX`, les plus légers tombent. */
export function cumuler(liste: readonly FaitQuiPese[], fait: FaitQuiPese): FaitQuiPese[] {
  const deja = liste.find((f) => f.id === fait.id);
  const suite = deja ? liste.map((f) => (f === deja ? { ...f, ...fait, force: reunir(f.genre, f.force, fait.force), ...(f.chefs || fait.chefs ? { chefs: Math.min(10, (f.chefs ?? 0) + (fait.chefs ?? 0)) } : {}) } : f)) : [...liste, fait];
  if (suite.length <= FAITS_MAX) return suite;
  const gardes = new Set([...suite].sort((a, b) => poids(b) - poids(a) || a.id.localeCompare(b.id)).slice(0, FAITS_MAX));
  return suite.filter((f) => gardes.has(f));
}

/** Les faits que le monde n'a pas encore vécus : ceux des années déjà simulées sont passés (ou perdus) et se jettent. */
export function faitsEnAttente(liste: readonly FaitQuiPese[], derniereAnnee: number): FaitQuiPese[] {
  return liste.filter((f) => f.annee > derniereAnnee);
}

type Emit = (event: HistoryEvent, cause?: Cause) => void;

/** Ce que les couches de l'année doivent savoir des faits qui viennent de s'appliquer. */
export interface EffetsDesFaits {
  /** Les souverains morts : indice de l'État → le fait. La couche des règnes finit leur règne, et elle seule. */
  souverains: Map<number, Cause>;
  /** Les fléaux portés : indice de la ville → virulence et fait. La couche des catastrophes les fait naître. */
  fleaux: Map<number, { virulence: number; fait: string }>;
  /** Les greniers détruits, par ville : la cause d'une famine de l'année. */
  greniers: Map<number, string>;
  /** V5-41 — la part des gens tués d'un coup, par ville : la couche des catastrophes la compte avec les autres morts de l'année. */
  desastres: Map<number, number>;
}

export const sansEffet = (): EffetsDesFaits => ({ souverains: new Map(), fleaux: new Map(), greniers: new Map(), desastres: new Map() });

/** Le fait passe-t-il son seuil dans cette ville ? Une vente ou un petit feu isolé ne change pas l'histoire. */
export function pese(f: FaitQuiPese, population: number): boolean {
  if (f.genre === "richesse_deplacee") return Math.abs(f.force) >= SEUILS.richesse * population * PO_PAR_TETE;
  if (f.genre === "reserves_detruites") return f.force >= SEUILS.reserves;
  if (f.genre === "choc_de_regime") return Math.abs(f.force) >= SEUILS.regime;
  if (f.genre === "contest_helped" || f.genre === "contest_broken") return f.force >= SEUILS.contestation;
  if (f.genre === "fonction_prise" || f.genre === "fonction_perdue") return f.force >= PORTEE_D_UNE_VILLE;
  if (f.genre === "fondation") return f.force >= VILLES_D_UNE_FONDATION;
  return true;
}

/** Ce qu'il reste à appliquer d'un fait dont le rattrapage a déjà compté `fait`. `null` : plus rien. */
function resteDe(f: FaitQuiPese, deja: number | undefined): number | null {
  if (deja === undefined) return f.force;
  if (f.genre === "fleau_porte") return null;
  const reste = DES_PARTS.has(f.genre) ? (deja >= 1 ? 0 : 1 - (1 - part(f.force)) / (1 - part(deja))) : f.force - deja;
  // L'instantané garde trois chiffres utiles : un reste sous l'arrondi n'en est pas un.
  return Math.abs(reste) <= Math.max(0.002, Math.abs(f.force) * 0.005) ? null : reste;
}

const arrondi = (x: number) => Math.round(x * 1000) / 1000;

/**
 * Applique les faits de l'année `year` à l'état, triés par identifiant, et
 * écrit chacun au journal avec sa cause. `ville` : le rattrapage d'une seule
 * ville (indice), qui n'applique que ses faits locaux et note leur part.
 * Un fait sur une ville ruinée ou un État disparu se jette. Rend ce que les
 * couches suivantes doivent savoir. Sans fait, l'état ne bouge pas.
 */
export function appliquerLesFaits(state: WorldSimState, year: number, faits: readonly FaitQuiPese[], monde: MondeSim, emit: Emit, ville?: number): EffetsDesFaits {
  const effets = sansEffet();
  const dejaComptes = state.rattrapage?.faits;
  const siens = faits.filter((f) => f.annee === year && (ville === undefined || (LOCAUX.has(f.genre) && f.ville === monde.siteIds[ville])));
  if (siens.length > 0) {
    const comptes = new Map(dejaComptes ?? []);
    const richesse = new Map<number, number>();
    for (const f of [...siens].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
      const i = f.ville === undefined ? -1 : monde.siteIds.indexOf(f.ville);
      if (f.ville !== undefined && (i < 0 || !state.sites[i]!.founded)) continue;
      const pop = i < 0 ? 0 : state.population.pop[i]!;
      if (!pese(f, pop)) continue;
      const force = resteDe(f, comptes.get(f.id));
      if (force === null) continue;
      const cause: Cause = { kind: f.source, because: [] };
      const e = f.etat !== undefined ? state.states.findIndex((s) => s.id === f.etat && s.founded) : i < 0 ? -1 : state.politique.maitre[i]!;
      const etat = e < 0 ? undefined : state.states[e];

      switch (f.genre) {
        case "mort_de_notable": {
          if (!etat) continue;
          etat.stabilite = part(etat.stabilite - Math.min(PERTE_PAR_RANG.souverain, Math.abs(force)));
          if (f.rang === "souverain") effets.souverains.set(e, { kind: f.source, because: [f.id] });
          break;
        }
        case "reserves_detruites": {
          if (i < 0) continue;
          state.recoltes.stock[i] = state.recoltes.stock[i]! * (1 - part(force));
          effets.greniers.set(i, f.id);
          break;
        }
        // V5-41 : les morts passent par la couche des catastrophes ; les biens brûlent tout de suite.
        case "catastrophe": {
          if (i < 0) continue;
          effets.desastres.set(i, reunir(f.genre, effets.desastres.get(i) ?? 0, force));
          state.economie.richesse[i] = state.economie.richesse[i]! * (1 - RICHESSE_SOUS_LES_RUINES * part(force));
          break;
        }
        case "richesse_deplacee": {
          if (i < 0 || pop <= 0) continue;
          // Bornée sur toute l'année, ce que le rattrapage a déjà compté compris.
          const borner = (po: number) => Math.min(RICHESSE_DEPLACEE_MAX, Math.max(-RICHESSE_DEPLACEE_MAX, po / (pop * PO_PAR_TETE)));
          richesse.set(i, (richesse.get(i) ?? 0) + borner(f.force) - borner(f.force - force));
          break;
        }
        case "choc_de_regime": {
          if (i < 0) continue;
          if (f.agregat === "prosperity") state.economie.richesse[i] = state.economie.richesse[i]! * (1 + Math.max(-100, Math.min(100, force)) / 1000);
          else if (etat) {
            const popDeLEtat = state.population.pop.reduce((n, p, k) => n + (state.sites[k]!.founded && state.politique.maitre[k] === e ? p : 0), 0);
            etat.stabilite = part(etat.stabilite + ((force / 100) * pop) / Math.max(1, popDeLEtat));
          } else continue;
          break;
        }
        case "fleau_porte": {
          const k = state.catastrophes;
          if (i < 0 || k.maladeJusqua[i] !== null || (k.immuniseJusqua[i] ?? -Infinity) >= year) continue;
          effets.fleaux.set(i, { virulence: Math.min(0.4, Math.max(0.1, force)), fait: f.id });
          break;
        }
        // Une frise et rien d'autre : ce que le personnage a fait se retient.
        case "haut_fait":
        case "fonction_prise":
        case "fonction_perdue":
        case "decision_publique":
        case "fondation":
        case "vie_de_cour":
          break;
        // V4-277 : la contestation la plus haute de la ville monte ou retombe ; sous le murmure, elle s'éteint. Sans contestation, le fait se jette.
        case "contest_helped":
        case "contest_broken": {
          const enCours = e < 0 ? undefined : state.regimes?.contestations[e];
          const c = enCours?.filter((x) => x[0] === i && x[3] >= 0).sort((a, b) => b[3] - a[3])[0];
          if (!enCours || !c) continue;
          const pas = Math.min(DEGRES_PAR_AN, Math.round(force)) * (f.genre === "contest_helped" ? 1 : -1);
          const degre = Math.min(EMEUTE, c[3] + pas);
          state.regimes!.contestations[e] = enCours.flatMap((x) => (x !== c ? [x] : degre < 0 ? [] : [[c[0], c[1], c[2], Math.max(degre, pas > 0 ? c[3] : 0), c[4], Math.max(c[5], degre)] as ContestationSim]));
          break;
        }
        // V4-219 : les gens délivrés rejoignent la population libre ; sans personne à délivrer, le fait se jette.
        case "captifs_liberes": {
          const tenus = i < 0 ? 0 : (state.servitude?.asservis[i] ?? 0);
          if (tenus <= 0 || pop <= 0 || force <= 0) continue;
          state.servitude!.asservis[i] = Math.max(0, tenus - force / pop);
          break;
        }
        case "puissance_vaincue":
          if (f.puissance === undefined || !vaincreLaPuissance(state, year, monde, f.puissance, f.id, emit)) continue;
          break;
        // V4-216 : ses morts, puis la moitié du reste qui la quitte quand son chef tombe ; un autre prend la suite, ou il n'y a plus de bande.
        case "bande_touchee": {
          const bande = state.bandes?.find((b) => b.id === f.bande);
          if (!bande) continue;
          bande.effectif = apresLesPertes(bande.effectif, force, f.chefs ?? 0);
          bande.chefs += f.chefs ?? 0;
          if (bande.effectif < EFFECTIF_MIN) {
            state.bandes = state.bandes!.filter((b) => b !== bande);
            emit(evenementDeBande(bande, monde, "personnage", year), { kind: bande.cause, because: [...bande.because] });
          }
          break;
        }
      }
      if (ville !== undefined) comptes.set(f.id, f.force);
      emit(
        { kind: "played_fact", year, factId: f.id, fact: f.genre, siteId: f.ville ?? null, stateId: etat?.id ?? null, force: arrondi(force), rank: f.rang ?? null, title: f.titre ?? null },
        cause,
      );
    }
    for (const [i, delta] of richesse) state.economie.richesse[i] = state.economie.richesse[i]! * (1 + delta);
    if (ville !== undefined && state.rattrapage && comptes.size > 0) state.rattrapage.faits = [...comptes].sort(([a], [b]) => (a < b ? -1 : 1));
  }
  // Le pas annuel a tout compté : l'année suivante repart sans mémoire.
  if (ville === undefined && dejaComptes) delete state.rattrapage!.faits;
  return effets;
}

/**
 * Après les récoltes : une famine de l'année qui touche une ville aux greniers
 * détruits porte ce fait parmi ses causes (« la disette ← les greniers brûlés »).
 */
export function relierLesGreniers(state: WorldSimState, greniers: ReadonlyMap<number, string>, monde: MondeSim): void {
  for (const [i, id] of greniers) {
    const r = monde.region[i]!;
    const because = state.recoltes.regionFamineBecause[r]!;
    if (state.recoltes.famineDebut[i] !== null && state.recoltes.regionFamineVilles[r]!.includes(i) && !because.includes(id)) because.push(id);
  }
}
