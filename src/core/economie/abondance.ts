import type { HistorySummary } from "../schemas/blocks/historySummary";
import { villeDuResume } from "../schemas/blocks/historySummary";
import { ouvertureDuLien } from "../worldgen/history/sim/economie";
import { enMer, PRESSION_MAX } from "../worldgen/history/sim/territoires";
import { GENRES_DE_BANDE, type GenreDeBande } from "../worldgen/bandes";
import { APPORT, PART_QUI_COUPE, type FamilleNegociee } from "../worldgen/approvisionnement";
import { nomDuCorps } from "../worldgen/corps";
import { ROUTES_OUVERTES, type FinDePacte } from "../worldgen/pactes";
import { deriveSeed } from "../worldgen/seed";
import type { AbstractWorld, WorldSite } from "../worldgen/world";
import { NATURES_DE_RUINE, type NatureDeRuine } from "../worldgen/milieu";
import {
  DENREES_NOMMEES,
  FAMILLES_DE_DENREES,
  FAMILLES_NOURRICIERES,
  NIVEAUX_D_ABONDANCE,
  type DenreeNommee,
  type FamilleDeDenree,
  type NiveauDAbondance,
} from "./familles";
import { denreesAlterees } from "./alterees";
import { denreeAlteree } from "./denreesAlterees";
import { besoinDe, CRAN_KM, FACTEUR_MER, PORTEE_DES_DROGUES, lieuDe, productionDe, type Lieu } from "./production";

/**
 * V4-84 (specs/economie-des-denrees.md §4) — l'abondance de chaque famille de
 * denrées, et de chaque denrée nommée, dans chaque ville du monde de la
 * partie, au présent. Pur, et rien n'est stocké (règle 16) : tout part du
 * monde et de son présent, et se recalcule.
 *
 * Le calcul se fait en « crans », la même unité que les cinq niveaux :
 *
 * - la production locale (0 à 4, tables de V4-83) moins le besoin de la ville
 *   (2 d'ordinaire) donne un solde : 0 ordinaire, +1 abondant, −2 pénurie ;
 * - une ville peut aussi se fournir chez une autre : elle reçoit le solde de
 *   cette ville, moins un cran tous les cinq jours de route, et moins un cran
 *   chaque fois que l'ouverture d'un lien est divisée par deux (la même
 *   ouverture que le commerce de l'histoire, `ouvertureDuLien`) ; un lien
 *   fermé n'apporte rien ;
 * - une bande qui pille coûte aussi des crans sur les liens qu'elle tient
 *   (V4-289), d'après la part que l'histoire lui voit prendre (V4-216) ;
 * - la ville garde le meilleur des deux, puis l'arrondi donne le niveau.
 *
 * Le volume d'un lien de l'histoire baisse de moitié à 80 km ; ici la pente
 * est plus douce (un cran par cinq jours, ~193 km) parce qu'on ne mesure pas
 * la richesse qui passe, mais si une denrée arrive encore au marché.
 */

export { CRAN_KM };
/** Le sentier porte moins bien que la route. */
const FACTEUR_SENTIER = 1.5;
const PORTEE: Partial<Record<FamilleDeDenree, number>> = { drugs: PORTEE_DES_DROGUES };

/** Une famine en cours retire 1 cran plus sa force (0 à 1) à la nourriture ; finie, la moitié. */
const FAMINE_CRAN = 1;
/** Une denrée nommée : 3 dans sa zone, 4 là où elle a été tirée (sa réputation). */
const NOMMEE_ZONE = 3;
const NOMMEE_TIREE = 4;
/** V4-103 — abondante dans sa ville, ordinaire à cinq jours de route, rare à dix, introuvable plus loin. */
const BESOIN_D_UNE_ALTEREE = 3;

/**
 * Le présent de l'histoire qui pèse sur le commerce. Tout est facultatif : un
 * monde sans histoire est un monde en paix.
 */
export interface PresentDuCommerce {
  /** Les villes en famine (en cours, ou finie depuis peu). */
  famines?: ReadonlyMap<string, { force: number; finie: boolean }>;
  /** Les guerres en cours, par camps d'États : `[attaquants, défenseurs]`. */
  guerres?: ReadonlyArray<readonly [readonly string[], readonly string[]]>;
  /** Des États en guerre dont on ne connaît pas les camps (résumé d'avant V4-84) : leurs routes se resserrent sans se fermer. */
  enGuerre?: ReadonlySet<string>;
  /** Les villes assiégées ou prises cette année : plus rien n'y entre ni n'en sort. */
  assiegees?: ReadonlySet<string>;
  /** V4-289 — les bandes qui pillent : les routes qu'elles tiennent (deux villes, par mer ou par terre) et la part qu'elles y prennent, de 0 à `PRESSION_MAX`. */
  bandes?: readonly BandeQuiPille[];
  /** Les paires d'États sous embargo. */
  embargos?: ReadonlyArray<readonly [string, string]>;
  /** Les ports abîmés : leurs routes de mer se resserrent. */
  portsAbimes?: ReadonlySet<string>;
  /** Le maître de chaque ville au présent de l'histoire, quand il n'est plus celui de la carte. */
  maitres?: ReadonlyMap<string, string | null>;
  /** V4-327 — les villes dont la terre a cédé (`present.land`), et depuis quand. */
  terres?: ReadonlyMap<string, { nature: NatureDeRuine; depuis: number }>;
  /** V4-360 — les villes qui vivent d'un grand donjon : ce qu'on en remonte se vend chez elles. */
  donjons?: ReadonlySet<string>;
  /** V4-279 — les paires d'États dont un pacte garde les routes ouvertes malgré les guerres des autres ; celles d'un traité de commerce, dont les taxes ne frappent pas l'autre. */
  routesOuvertes?: ReadonlySet<string>;
  sansTaxe?: ReadonlySet<string>;
  /** V4-279 : les ligues marchandes, et leurs villes. */
  ligues?: readonly { nom: string; villes: readonly string[] }[];
  /** V4-279 — les accords d'approvisionnement : la capitale servie ne manque pas de cette denrée tant que chaque lien de la route est ouvert. */
  convois?: readonly Convoi[];
  /** V4-279 — ceux qui ont rompu depuis peu : ils n'apportent plus rien, et disent pourquoi. */
  convoisRompus?: readonly ConvoiRompu[];
  /** Pour comparer : chaque convoi arrive, quoi qu'il en soit de sa route. */
  convoisArrivent?: boolean;
}

export interface Convoi {
  famille: FamilleNegociee;
  acheteur: string;
  vendeur: string;
  /** De la capitale servie à la ville qui livre. */
  route: readonly string[];
}

export interface ConvoiRompu extends Convoi {
  raison: FinDePacte;
  annee: number;
  /** Le rang du lien coupé dans la route ; −1 : la route n'y est pour rien. */
  lien: number;
  bande: string | null;
}

/**
 * V4-327 — ce que la terre à bout retire à ce que la ville produit, en crans :
 * une forêt rasée n'a plus de bois à vendre, ni guère de gibier ; un champ
 * lessivé, raviné, salé ou parti en poussière donne moins de grain et de
 * légumes. Une ville à la terre à bout n'est jamais abondante de ce qu'elle a
 * perdu : ce qu'il y en a vient d'ailleurs.
 */
export const CE_QUE_RETIENT_LA_TERRE: Readonly<Record<NatureDeRuine, Partial<Record<FamilleDeDenree, number>>>> = {
  deforestation: { timber: 2, meat: 1 },
  exhaustion: { grain: 1.5, produce: 1 },
  erosion: { grain: 1, produce: 1, livestock: 1 },
  salt: { grain: 2, produce: 1.5 },
  dust: { grain: 2, produce: 1, livestock: 1 },
};

/** V4-360 — ce qui sort d'un grand donjon, en crans de production (choix maison) : du minerai, des pierres, et ce que donnent les bêtes. */
export const CE_QUI_SORT_D_UN_DONJON: Partial<Record<FamilleDeDenree, number>> = { iron: 1, precious: 2, remedies: 1 };

export interface BandeQuiPille {
  id: string;
  genre: GenreDeBande;
  chef: string;
  effectif: number;
  mer: boolean;
  origine: string;
  vers: readonly string[];
  part: number;
}

/**
 * V4-289 — ce qu'une bande coûte à l'étal : la moitié des charrettes n'osent
 * plus la route, un cran, comme pour un port abîmé ou un pays en guerre ; et
 * sur ce qui passe, elle prend la part que l'histoire lui compte.
 */
const CRANS_D_UNE_BANDE = 1;

export interface OptionsAbondance {
  /** La graine des tirages (lieux des denrées nommées) ; par défaut celle du monde. Une partie passe `seedForGame`. */
  graine?: number;
  present?: PresentDuCommerce;
}

export interface OrigineDUneDenree {
  /** La ville d'où la denrée arrive. */
  siteId: string;
  /** La route parcourue, en km. */
  km: number;
}

export interface AbondanceDuMonde {
  /** Le solde en crans (0 : ordinaire) ; 0 pour une ville inconnue. */
  valeur(siteId: string, famille: FamilleDeDenree): number;
  niveau(siteId: string, famille: FamilleDeDenree): NiveauDAbondance;
  /** D'où vient ce qu'on trouve au marché ; `null` : de la ville même (ou ville inconnue). */
  origine(siteId: string, famille: FamilleDeDenree): OrigineDUneDenree | null;
  valeurNommee(siteId: string, cle: string): number;
  niveauNommee(siteId: string, cle: string): NiveauDAbondance;
  origineNommee(siteId: string, cle: string): OrigineDUneDenree | null;
  /** V4-289 — les villes que la denrée traverse, de celle-ci à celle d'où elle vient ; une seule quand elle est d'ici. */
  chemin(siteId: string, famille: FamilleDeDenree): readonly string[];
  cheminNommee(siteId: string, cle: string): readonly string[];
  /** Les villes tirées pour une denrée nommée (triées), là où elle fait la réputation du lieu. */
  lieuxTires(cle: string): readonly string[];
}

/** Le niveau d'un solde en crans : l'arrondi, borné aux cinq niveaux. */
export function niveauDuSolde(valeur: number): NiveauDAbondance {
  const rang = Math.min(2, Math.max(-2, Math.round(valeur)));
  return NIVEAUX_D_ABONDANCE[rang + 2];
}

function famineDe(present: PresentDuCommerce | undefined, siteId: string): number {
  const f = present?.famines?.get(siteId);
  if (!f) return 0;
  const plein = FAMINE_CRAN + Math.min(1, Math.max(0, f.force));
  return f.finie ? plein / 2 : plein;
}

/** Un lien à plat : la voisine, ses km, et ce qu'il coûte en crans (`Infinity` : fermé). */
interface Arc {
  vers: number;
  km: number;
  crans: number;
  /** V4-279 — une bande y prend assez pour arrêter un convoi. */
  tenue: boolean;
}

const cleDeRoute = (a: string, b: string, mer: boolean): string => `${a}|${b}|${mer ? "mer" : "terre"}`;

function arcsDuMonde(world: AbstractWorld, lieux: readonly Lieu[], indice: ReadonlyMap<string, number>, present: PresentDuCommerce | undefined): Arc[][] {
  const arcs: Arc[][] = lieux.map(() => []);
  const etatDe = (i: number): string | null => {
    const id = lieux[i].site.id;
    const m = present?.maitres;
    return m?.has(id) ? (m.get(id) ?? null) : lieux[i].site.stateId;
  };
  const ennemis = new Set<string>();
  const enGuerre = new Set(present?.enGuerre ?? []);
  for (const [attaquants, defenseurs] of present?.guerres ?? []) {
    for (const a of attaquants) {
      enGuerre.add(a);
      for (const d of defenseurs) {
        ennemis.add(`${a}|${d}`);
        ennemis.add(`${d}|${a}`);
      }
    }
    for (const d of defenseurs) enGuerre.add(d);
  }
  const embargo = new Set((present?.embargos ?? []).flatMap(([a, b]) => [`${a}|${b}`, `${b}|${a}`]));
  const assiegees = present?.assiegees;
  const ports = present?.portsAbimes;
  const pillees = new Map<string, number>();
  const tenues = new Set<string>();
  for (const b of present?.bandes ?? []) {
    for (const j of b.vers) for (const cle of [cleDeRoute(b.origine, j, b.mer), cleDeRoute(j, b.origine, b.mer)]) pillees.set(cle, CRANS_D_UNE_BANDE - Math.log2(1 - Math.min(PRESSION_MAX, b.part)));
    if (b.part >= PART_QUI_COUPE) for (const j of b.vers) tenues.add(cleDeRoute(b.origine, j, b.mer)).add(cleDeRoute(j, b.origine, b.mer));
  }

  for (const link of world.links) {
    const a = indice.get(link.a);
    const b = indice.get(link.b);
    if (a === undefined || b === undefined || a === b) continue;
    const ea = etatDe(a);
    const eb = etatDe(b);
    const entre = ea !== null && eb !== null && ennemis.has(`${ea}|${eb}`);
    const ailleurs = !entre && !(ea !== null && eb !== null && present?.routesOuvertes?.has(`${ea}|${eb}`)) && ((ea !== null && enGuerre.has(ea)) || (eb !== null && enGuerre.has(eb)));
    const mer = link.kind === "sea";
    const abime = mer && ports !== undefined && (ports.has(link.a) || ports.has(link.b));
    const hostile = ea !== null && eb !== null && embargo.has(`${ea}|${eb}`);
    const siege = assiegees !== undefined && (assiegees.has(link.a) || assiegees.has(link.b));
    const ouverture = siege ? 0 : ouvertureDuLien(entre, ailleurs, abime, hostile);
    const route = (link.distanceKm * (mer ? FACTEUR_MER : link.kind === "trail" ? FACTEUR_SENTIER : 1)) / CRAN_KM;
    const crans = ouverture > 0 ? route - Math.log2(ouverture) + (pillees.get(cleDeRoute(link.a, link.b, mer)) ?? 0) : Infinity;
    const tenue = tenues.has(cleDeRoute(link.a, link.b, mer));
    arcs[a].push({ vers: b, km: link.distanceKm, crans, tenue });
    arcs[b].push({ vers: a, km: link.distanceKm, crans, tenue });
  }
  for (const liste of arcs) liste.sort((x, y) => x.vers - y.vers || x.km - y.km);
  return arcs;
}

/**
 * Chaque ville garde le meilleur de son solde et de ce que ses voisines lui
 * apportent, de proche en proche (un Dijkstra à sources multiples, où l'on
 * garde le plus grand : les coûts sont positifs, le premier tiré est le bon).
 * Écrit dans `valeur`, `origine` (−1 : la ville même), `km` et `avant` (la
 * ville d'où la denrée arrive en dernier, −1 : elle est d'ici).
 */
function repandre(solde: Float64Array, arcs: readonly Arc[][], portee: number, valeur: Float64Array, origine: Int32Array, km: Float64Array, avant: Int32Array): void {
  const n = solde.length;
  valeur.set(solde);
  origine.fill(-1);
  km.fill(0);
  avant.fill(-1);
  const fait = new Uint8Array(n);
  const tas = new TasMax();
  for (let i = 0; i < n; i++) tas.pousser(i, valeur[i]);
  while (tas.taille > 0) {
    const [i, v] = tas.tirer();
    if (fait[i] === 1 || v !== valeur[i]) continue;
    fait[i] = 1;
    for (const arc of arcs[i]) {
      const j = arc.vers;
      if (fait[j] === 1) continue;
      const candidat = v - arc.crans / portee;
      if (candidat > valeur[j] + 1e-9) {
        valeur[j] = candidat;
        origine[j] = origine[i] < 0 ? i : origine[i];
        km[j] = km[i] + arc.km;
        avant[j] = i;
        tas.pousser(j, candidat);
      }
    }
  }
}

/** Un tas binaire (plus grand d'abord, à égalité le plus petit indice) : déterministe. */
class TasMax {
  private ids: number[] = [];
  private cles: number[] = [];
  get taille(): number {
    return this.ids.length;
  }
  private avant(a: number, b: number): boolean {
    return this.cles[a] > this.cles[b] || (this.cles[a] === this.cles[b] && this.ids[a] < this.ids[b]);
  }
  private echanger(a: number, b: number): void {
    [this.ids[a], this.ids[b]] = [this.ids[b], this.ids[a]];
    [this.cles[a], this.cles[b]] = [this.cles[b], this.cles[a]];
  }
  pousser(id: number, cle: number): void {
    this.ids.push(id);
    this.cles.push(cle);
    let k = this.ids.length - 1;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (!this.avant(k, p)) break;
      this.echanger(k, p);
      k = p;
    }
  }
  tirer(): [number, number] {
    const sortie: [number, number] = [this.ids[0], this.cles[0]];
    const dernier = this.ids.length - 1;
    this.echanger(0, dernier);
    this.ids.pop();
    this.cles.pop();
    let k = 0;
    for (;;) {
      const g = 2 * k + 1;
      const d = g + 1;
      let m = k;
      if (g < this.ids.length && this.avant(g, m)) m = g;
      if (d < this.ids.length && this.avant(d, m)) m = d;
      if (m === k) break;
      this.echanger(k, m);
      k = m;
    }
    return sortie;
  }
}

function dansLaZone(d: DenreeNommee, l: Lieu): boolean {
  return d.biomes.includes(l.site.settlement.biome) || (d.cote === true && l.cotiere) || (d.reliefs?.includes(l.relief) ?? false);
}

/** Les villes tirées pour une denrée nommée : leur nombre et leur choix à graine fixe, parmi les candidates triées par identifiant. */
function tirerLesLieux(d: DenreeNommee, lieux: readonly Lieu[], graine: number): number[] {
  const t = d.tirage;
  if (!t) return [];
  const parmi = (avecRelief: boolean): number[] => {
    const out: number[] = [];
    lieux.forEach((l, i) => {
      const biomeOk = t.biomes.length === 0 || t.biomes.includes(l.site.settlement.biome);
      const reliefOk = !avecRelief || t.reliefs === undefined || t.reliefs.includes(l.relief);
      if (biomeOk && reliefOk) out.push(i);
    });
    return out;
  };
  let candidates = parmi(true);
  if (candidates.length === 0 && t.reliefs !== undefined && t.biomes.length > 0) candidates = parmi(false);
  if (candidates.length === 0) return [];
  const [min, max] = t.combien;
  const combien = Math.min(candidates.length, min + (deriveSeed(graine, "denree", d.cle, "combien") % (max - min + 1)));
  const rang = new Map(candidates.map((i) => [i, deriveSeed(graine, "denree", d.cle, lieux[i].site.id)]));
  return [...candidates].sort((a, b) => (rang.get(a) ?? 0) - (rang.get(b) ?? 0) || a - b).slice(0, combien);
}

export function calculerAbondance(world: AbstractWorld, options: OptionsAbondance = {}): AbondanceDuMonde {
  const { present } = options;
  const graine = options.graine ?? world.seed;
  const lieux = [...world.sites].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).map(lieuDe);
  const n = lieux.length;
  const indice = new Map(lieux.map((l, i) => [l.site.id, i]));
  const arcs = arcsDuMonde(world, lieux, indice, present);
  const famine = lieux.map((l) => famineDe(present, l.site.id));

  const solde = new Float64Array(n);
  const valeurs = new Map<string, Float64Array>();
  const origines = new Map<string, Int32Array>();
  const kms = new Map<string, Float64Array>();
  const avants = new Map<string, Int32Array>();
  const calculer = (cle: string, portee: number) => {
    const v = new Float64Array(n);
    const o = new Int32Array(n);
    const k = new Float64Array(n);
    const a = new Int32Array(n);
    repandre(solde, arcs, portee, v, o, k, a);
    avants.set(cle, a);
    valeurs.set(cle, v);
    origines.set(cle, o);
    kms.set(cle, k);
  };

  const productions = lieux.map((l) => {
    const p = productionDe(l, world.goodsByBiome);
    if (present?.donjons?.has(l.site.id)) for (const [f, crans] of Object.entries(CE_QUI_SORT_D_UN_DONJON) as [FamilleDeDenree, number][]) p[f] = Math.min(4, p[f] + crans);
    const terre = present?.terres?.get(l.site.id);
    if (!terre) return p;
    const retenu = CE_QUE_RETIENT_LA_TERRE[terre.nature];
    for (const [f, crans] of Object.entries(retenu) as [FamilleDeDenree, number][]) p[f] = Math.min(p[f] - crans, besoinDe(l.site, f));
    return p;
  });
  // V4-279 : les convois dont chaque lien est ouvert aujourd'hui, par denrée et capitale servie.
  const servies = new Map<string, readonly string[]>();
  for (const c of present?.convois ?? []) {
    const passe = present?.convoisArrivent === true || c.route.every((id, k) => k === 0 || arcs[indice.get(c.route[k - 1]!) ?? -1]?.some((x) => x.vers === indice.get(id) && Number.isFinite(x.crans) && !x.tenue) === true);
    if (passe && indice.has(c.route[0]!)) servies.set(`f:${c.famille}|${c.route[0]!}`, c.route);
  }
  for (const f of FAMILLES_DE_DENREES) {
    const nourriture = FAMILLES_NOURRICIERES.has(f);
    for (let i = 0; i < n; i++) solde[i] = productions[i][f] - besoinDe(lieux[i].site, f) - (nourriture ? famine[i] : 0);
    if (servies.size > 0) for (let i = 0; i < n; i++) if (servies.has(`f:${f}|${lieux[i].site.id}`)) solde[i] = Math.max(solde[i], APPORT);
    calculer(`f:${f}`, PORTEE[f] ?? 1);
  }

  const tires = new Map<string, readonly string[]>();
  for (const d of DENREES_NOMMEES) {
    const elus = tirerLesLieux(d, lieux, graine);
    tires.set(d.cle, elus.map((i) => lieux[i].site.id).sort());
    const regions = d.tirage?.region ? new Set(elus.map((i) => lieux[i].region)) : null;
    const elu = new Set(elus);
    const nourriture = FAMILLES_NOURRICIERES.has(d.famille);
    for (let i = 0; i < n; i++) {
      const tire = elu.has(i) || (regions?.has(lieux[i].region) ?? false);
      const zone = tire ? NOMMEE_TIREE : dansLaZone(d, lieux[i]) ? NOMMEE_ZONE : 0;
      const prod = d.suitLaFamille ? Math.max(zone, productions[i][d.famille]) : zone;
      solde[i] = prod - d.besoin - (nourriture ? famine[i] : 0);
    }
    calculer(`n:${d.cle}`, PORTEE[d.famille] ?? 1);
  }

  // V4-103 : une denrée altérée ne vient que de sa terre ; partout ailleurs, ce que les routes en apportent.
  const productrices = new Map<string, string[]>();
  for (const a of denreesAlterees(world)) productrices.set(a.cle, [...(productrices.get(a.cle) ?? []), a.siteId]);
  for (const [cle, siteIds] of productrices) {
    tires.set(cle, [...siteIds].sort());
    const nourriture = FAMILLES_NOURRICIERES.has(denreeAlteree(cle)!.famille);
    for (let i = 0; i < n; i++) solde[i] = (siteIds.includes(lieux[i].site.id) ? NOMMEE_TIREE : 0) - BESOIN_D_UNE_ALTEREE - (nourriture ? famine[i] : 0);
    calculer(`n:${cle}`, 1);
  }

  const lire = (cle: string, siteId: string): number => {
    const i = indice.get(siteId);
    const v = valeurs.get(cle);
    return i === undefined || v === undefined ? 0 : v[i];
  };
  const origineDe = (cle: string, siteId: string): OrigineDUneDenree | null => {
    const i = indice.get(siteId);
    const o = origines.get(cle);
    const k = kms.get(cle);
    if (i === undefined || o === undefined || k === undefined || o[i] < 0) return null;
    return { siteId: lieux[o[i]].site.id, km: k[i] };
  };

  const cheminDe = (cle: string, siteId: string): string[] => {
    const avant = avants.get(cle);
    const out = [siteId];
    for (let i = indice.get(siteId) ?? -1; avant !== undefined && i >= 0 && avant[i] >= 0; i = avant[i]) out.push(lieux[avant[i]].site.id);
    // Là où un convoi arrive, le chemin continue par sa route.
    const convoi = servies.get(`${cle}|${out[out.length - 1]!}`);
    return convoi ? [...out, ...convoi.slice(1)] : out;
  };

  return {
    chemin: (siteId, f) => cheminDe(`f:${f}`, siteId),
    cheminNommee: (siteId, cle) => cheminDe(`n:${cle}`, siteId),
    valeur: (siteId, f) => lire(`f:${f}`, siteId),
    niveau: (siteId, f) => niveauDuSolde(lire(`f:${f}`, siteId)),
    origine: (siteId, f) => origineDe(`f:${f}`, siteId),
    valeurNommee: (siteId, cle) => lire(`n:${cle}`, siteId),
    niveauNommee: (siteId, cle) => niveauDuSolde(lire(`n:${cle}`, siteId)),
    origineNommee: (siteId, cle) => origineDe(`n:${cle}`, siteId),
    lieuxTires: (cle) => tires.get(cle) ?? [],
  };
}

/**
 * Le présent du commerce, lu dans le résumé de l'histoire : les famines, les
 * guerres en cours et leurs camps, les villes prises cette année, le maître
 * de chaque ville. Un résumé d'avant V4-84 n'a pas les camps : chaque État
 * en guerre y resserre ses routes sans les fermer.
 */
export function presentDuCommerce(resume: HistorySummary | undefined): PresentDuCommerce {
  const p = resume?.present;
  if (!resume || !p) return {};
  const famines = new Map<string, { force: number; finie: boolean }>();
  for (const [siteId, famine] of p.towns) if (famine) famines.set(siteId, { force: famine[2], finie: famine[1] !== null });
  const maitres = new Map<string, string | null>();
  for (const brut of resume.towns) {
    const v = villeDuResume(brut);
    const dernier = v.masters[v.masters.length - 1];
    if (dernier) maitres.set(v.siteId, dernier[1]);
  }
  const out: PresentDuCommerce = { famines, maitres };
  const donjons = new Set((p.powers ?? []).flatMap((x) => x[6] ?? []));
  if (donjons.size > 0) out.donjons = donjons;
  // V4-327 : un résumé d'avant les terres n'en dit rien ; le commerce y garde son calcul d'avant.
  if (p.land && p.land.length > 0) out.terres = new Map(p.land.map(([siteId, nature, depuis]) => [siteId, { nature: NATURES_DE_RUINE[nature]!, depuis }]));
  // V4-289 : un résumé d'avant ne dit pas ce que les bandes prennent ; le commerce y garde son calcul d'avant.
  const parts = new Map(p.tolls ?? []);
  out.bandes = (p.bands ?? []).flatMap(([id, genre, effectif, origine, , chefs, vers]) => {
    const part = parts.get(id);
    return part === undefined ? [] : [{ id, genre: GENRES_DE_BANDE[genre], chef: chefs[0], effectif, mer: enMer({ genre: GENRES_DE_BANDE[genre] }), origine, vers: vers.map(([v]) => v), part: part / 100 }];
  });
  out.embargos = p.embargoes ?? [];
  const paires = (genres: ReadonlySet<string>) => new Set((p.pacts ?? []).flatMap(([genre, membres]) => (genres.has(genre) ? membres.flatMap((a) => membres.flatMap((b) => (a === b ? [] : [`${a}|${b}`]))) : [])));
  if (p.pacts) [out.routesOuvertes, out.sansTaxe] = [paires(ROUTES_OUVERTES), paires(new Set(["trade"]))];
  const ligues = (p.bodies ?? []).flatMap(([genre, , villes, , , , siege]) => (genre === "merchant_league" && siege !== undefined ? [{ nom: nomDuCorps(genre, siege), villes }] : []));
  if (ligues.length > 0) out.ligues = ligues;
  if (p.supplies) out.convois = p.supplies.map(([famille, acheteur, vendeur, route]) => ({ famille, acheteur, vendeur, route }));
  if (p.brokenSupplies) out.convoisRompus = p.brokenSupplies.map(([famille, acheteur, vendeur, route, annee, raison, lien, bande]) => ({ famille, acheteur, vendeur, route, annee, raison, lien, bande }));
  if (p.wars) {
    out.guerres = p.wars.map(([a, d]) => [a, d] as const);
    out.assiegees = new Set(p.wars.flatMap((w) => w[2]));
  } else {
    out.guerres = [];
    out.enGuerre = new Set(p.states.filter((s) => s[2] !== null).map((s) => s[0]));
  }
  return out;
}
