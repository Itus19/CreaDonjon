import { seVend } from "../economie/logement";
import type { Marche } from "../economie/prix";
import { deriveSeed } from "../worldgen/seed";
import { SeededRng } from "../dice/rng";
import type { PsycheDeCondition } from "../worldgen/condition";
import type { EtatDeVie, VieSuivie } from "../worldgen/filDeVieEtat";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { especesDuPays, LOT, saisonDeTroupeau, tetesDe } from "../economie/troupeau";
import { attenduDe, graineDeSaison } from "./comptes";
import { paysDuTroupeau, soinsDe } from "./elever";
import { cranDe, leviersDe, type Fonction, type GenreDeFonction, type Gestion, type MetierDeCommerce, type Objet, type PrixDeCommerce } from "./fonction";
import { attenduDesPrix, corpsQuiTient, type Vendeur } from "./tenir";
import type { VilleDesFonctions } from "./ville";

/**
 * V4-301 (`specs/societes.md` §12.9, ADR 0213) — les PNJ gèrent avec les mêmes
 * leviers que le personnage. À la saison, qui tient une affaire, un bien, un
 * temple ou une garde compare ses crans : ce que chacun rapporte (le même
 * compte que pour le personnage), ce qu'il fait aux autres, ce qu'il fait
 * craindre, pesés par son caractère. Le meilleur l'emporte s'il en vaut la
 * peine. Rien n'est tiré au hasard, aucun modèle n'est appelé, et la raison
 * qui a le plus pesé se garde avec la décision.
 *
 * Seulement pour qui a une vie suivie (`filDeVie.ts`, quarante par ville) ;
 * qui règne décide dans l'histoire (V4-268). Les nombres sont des choix
 * maison (§12.17). Module PUR.
 */

// ——— Ce qu'elle tient ————————————————————————————————————————————————————————————

const DU_CHEF: Readonly<Record<string, { genre: GenreDeFonction; objet: Objet }>> = {
  personnel_de_lieu: { genre: "keeper", objet: "inn" },
  artisan: { genre: "keeper", objet: "workshop" },
  marchand_etabli: { genre: "keeper", objet: "store" },
  pretre: { genre: "master", objet: "temple" },
  garde: { genre: "office", objet: "guard" },
};
/** Qui a les moyens de vivre de ses murs, sans tenir un lieu. */
const RENTIERS: ReadonlySet<string> = new Set(["noble", "marchand_etabli", "vieillard"]);
const AISEE = 3;
/** Qui vit de ses bras, ou n'en vit plus, et n'est pas dans le besoin : au village, cette personne a quelques bêtes. */
const ELEVE: ReadonlySet<string> = new Set(["journalier", "vieillard"]);
const MODESTE = 2;
/** Au-delà, l'herbe est trop loin : personne ne mène paître depuis le milieu d'une ville. */
const VILLAGE = 5_000;

/** Ce que tient cette personne, lu sur sa vie ; `null` : rien qui se gère. */
export function ceQuElleTient(v: Pick<VieSuivie, "chef" | "figee" | "depart">): { genre: GenreDeFonction; objet: Objet } | null {
  const { metier, absente, sante, bourse } = v.depart;
  if (v.figee || absente !== null || sante === "dead" || metier === null) return null;
  return (v.chef && DU_CHEF[metier]) || (RENTIERS.has(metier) && bourse >= AISEE ? { genre: "owner", objet: "house" } : null);
}
/** V4-364 — cette personne a-t-elle des bêtes, ici ? */
const elleEleve = (v: Pick<VieSuivie, "chef" | "figee" | "depart">, population: number): boolean =>
  !v.figee && v.depart.absente === null && v.depart.sante !== "dead" && population < VILLAGE && v.depart.metier !== null && ELEVE.has(v.depart.metier) && v.depart.bourse >= MODESTE;

/** Ce que vend une affaire, quand le lieu ne le dit pas. */
export const METIER_DE: Partial<Record<string, MetierDeCommerce>> = { inn: "tavern", store: "grocery", workshop: "forge" };

// ——— Qui elle est ————————————————————————————————————————————————————————————————

export interface Caractere {
  /** De −1 (elle s'en moque) à 1 : ce que ses décisions font aux autres. */
  bonte: number;
  /** De 0 à 1 : ce que pèse l'argent. */
  gain: number;
  /** De 0 à 1 : ce que pèse un risque. */
  prudence: number;
  /** Ce qu'elle ne ferait jamais (`PENTES`). */
  jamais: readonly string[];
}
const borner = (x: number, min: number, max: number): number => Math.min(max, Math.max(min, x));

export function caractereDe(psyche: PsycheDeCondition, jamais: readonly string[] = []): Caractere {
  const pole = (de: Readonly<Record<string, number | undefined>>, cle: string) => (de[cle] ?? 0) / 100;
  const honneur = pole(psyche.valeurs, "wealth_honor");
  return {
    bonte: borner(pole(psyche.poles, "altruism_selfishness") + 0.5 * pole(psyche.poles, "empathy_hardness") + 0.5 * pole(psyche.valeurs, "individual_collective"), -1, 1),
    gain: borner(0.5 - 0.7 * honneur, 0.1, 1),
    prudence: borner(0.5 - 0.5 * pole(psyche.poles, "impulse_prudence"), 0, 1),
    jamais,
  };
}

// ——— Choisir ——————————————————————————————————————————————————————————————————————

/** Pourquoi : le besoin, la clientèle, le gain, les autres, les temps durs, la crainte, la poigne. */
export const RAISONS_DE_GESTION = ["need", "custom", "gain", "care", "hard_times", "fear", "firm"] as const;
export type RaisonDeGestion = (typeof RAISONS_DE_GESTION)[number];

/** Ce qu'un cran fait aux autres, de −1 (il pèse sur eux) à 1 ; un levier absent ne se règle pas par un PNJ. */
const AUX_AUTRES: Partial<Record<GenreDeFonction, Readonly<Record<string, Readonly<Record<string, number>>>>>> = {
  keeper: { price: { low: 0.4, high: -0.4 } },
  owner: { rent: { low: 1, high: -1 }, upkeep: { none: -0.6, good: 0.6 } },
  master: { dues: { low: 0.8, high: -0.8 }, admission: { open: 0.6, closed: -0.6 } },
  office: { hand: { lenient: 0.8, harsh: -0.8 }, favours: { taken: -0.8 } },
};
/** Ce que vaut un tort ou un bienfait, en part de saison ; le double quand la ville souffre. */
const POIDS_DES_AUTRES = 0.3;
/** Qui a l'âme dure ne va jusqu'à nuire qu'à moitié. */
const DURETE = 0.5;
/** L'usage retient tout le monde un peu : on vit parmi ceux à qui l'on demande trop. */
const REGARD_DES_AUTRES = 0.35;
/** Le besoin fait compter l'argent moitié plus. */
const BESOIN = 0.5;

export interface Situation {
  ville: VilleDesFonctions;
  marche: Marche | null;
  /** Le commerce du personnage, s'il est du même métier. */
  enFace: Vendeur | null;
  /** Sa bourse est sous son ordinaire, ou elle doit. */
  gene: boolean;
}
export const genee = (e: Pick<EtatDeVie, "bourse" | "dette">, ordinaire: { bourse: number }): boolean => e.bourse < ordinaire.bourse || e.dette > 0;

interface Pesee {
  argent: number;
  autres: number;
  crainte: number;
}
/** Une charge publique ne rapporte pas selon ce qu'on y décide : ce que touche qui se laisse acheter se compte à part. */
const FAVEURS = 0.3;
const souffre = (v: VilleDesFonctions): boolean => v.famine || v.epidemie || v.guerre;

const poidsDeLaBonte = (b: number): number => (b >= 0 ? Math.min(1, b) : DURETE * b);

function peser(f: Fonction, levier: string, cran: string, c: Caractere, s: Situation, prix: Record<PrixDeCommerce, number> | null): Pesee {
  const { solde, risque } = attenduDe({ ...f, decisions: { ...f.decisions, [levier]: cran } }, s.ville);
  const rapporte = prix && levier === "price" ? prix[cran as PrixDeCommerce] : f.genre === "office" ? (cran === "taken" ? FAVEURS : 0) : solde;
  const fait = AUX_AUTRES[f.genre]?.[levier]?.[cran] ?? 0;
  return {
    argent: rapporte * (0.5 + c.gain + (s.gene ? BESOIN : 0)),
    autres: fait * POIDS_DES_AUTRES * (souffre(s.ville) && fait > 0 && levier !== "upkeep" ? 2 : 1) * poidsDeLaBonte(fait < 0 ? c.bonte + REGARD_DES_AUTRES : c.bonte),
    crainte: -risque * c.prudence,
  };
}

export interface DecisionDUnPnj {
  levier: string;
  cran: string;
  raison: RaisonDeGestion;
}

/** Une ligne rouge ferme un cran, quoi qu'il rapporte. */
const permis = (levier: string, cran: string, c: Caractere): boolean => !(levier === "favours" && cran === "taken" && (c.bonte > 0 || c.jamais.includes("take_bribe")));

/**
 * Le levier qu'elle bouge cette saison, un seul ; `null` : tout lui va.
 * `graine` : la sienne. L'une bouge au premier avantage, l'autre attend de voir.
 */
export function deciderDUneSaison(f: Fonction, c: Caractere, s: Situation, graine: number): DecisionDUnPnj | null {
  const metier = f.genre === "keeper" ? METIER_DE[f.objet] : undefined;
  // Là où un corps tient le métier, il tient aussi les prix.
  const prix = metier && !corpsQuiTient(metier, s.ville) ? attenduDesPrix(metier, s.ville, s.marche, s.enFace) : null;
  const flegme = 0.03 + (deriveSeed(graine, "flegme") % 1_000) / 14_000;
  let mieux: { decision: DecisionDUnPnj; avance: number } | null = null;
  for (const levier of Object.keys(AUX_AUTRES[f.genre] ?? {})) {
    if (f.genre === "keeper" && !prix) continue;
    const ici = peser(f, levier, cranDe(f, levier), c, s, prix);
    for (const cran of Object.keys(leviersDe(f.genre)[levier]!)) {
      if (cran === cranDe(f, levier) || !permis(levier, cran, c)) continue;
      const la = peser(f, levier, cran, c, s, prix);
      const pour: Pesee = { argent: la.argent - ici.argent, autres: la.autres - ici.autres, crainte: la.crainte - ici.crainte };
      const avance = pour.argent + pour.autres + pour.crainte;
      if (avance > flegme && (!mieux || avance > mieux.avance)) mieux = { decision: { levier, cran, raison: raisonDe(pour, { levier, cran, c, s, clientele: prix !== null }) }, avance };
    }
  }
  return mieux?.decision ?? null;
}

/** Ce qui a le plus pesé. */
function raisonDe(pour: Pesee, p: { levier: string; cran: string; c: Caractere; s: Situation; clientele: boolean }): RaisonDeGestion {
  if (p.levier === "hand") return p.cran === "harsh" ? "firm" : "care";
  if (pour.autres >= pour.argent && pour.autres >= pour.crainte) return p.c.bonte < 0 ? "gain" : souffre(p.s.ville) ? "hard_times" : "care";
  if (pour.crainte > pour.argent) return "fear";
  return p.clientele ? "custom" : p.s.gene ? "need" : "gain";
}

// ——— Saison après saison ——————————————————————————————————————————————————————————

/** Un mur de plus : qui est riche et aime l'argent y pense une saison sur douze. */
const RACHETE_UNE_SUR = 12;
const MURS_MAX = 3;
const RICHE = 4;
const AIME_L_ARGENT = 0.4;
/** Au-delà, elle a eu le temps de tout régler : rien ne bouge plus sans que la ville change. */
const SAISONS_PESEES = 8;
/** Ce qu'elle offre pour des murs qu'elle veut : un cinquième de plus que ce qu'on en tirerait. */
export const PRIME_D_UNE_OFFRE = 1.2;

export interface FaitDeGestion {
  saison: number;
  /** « price:low », ou « buys_house », « offers », « herd_lost », « herd_gone ». */
  quoi: string;
  cause: RaisonDeGestion;
}
export interface GestionVecue {
  gestion: Gestion | null;
  faits: FaitDeGestion[];
  /** Le bien du personnage qu'elle veut, s'il y en a un. */
  veut: string | null;
  /** V4-364 : elle n'a plus de bêtes, et cela lui coûte un cran d'aisance. */
  ruinee?: true;
}

export const fonctionDe = (v: Pick<VieSuivie, "id" | "nom" | "ville">, g: Gestion): Fonction => ({ id: `${g.genre}:${v.id}`.slice(0, 160), genre: g.genre, objet: g.objet, nom: v.nom.slice(0, 120), cityId: v.ville, quartier: "market", gens: 1, decisions: g.decisions });

/**
 * Ce que cette personne décide de ce qu'elle tient, de sa dernière saison à
 * `jusqua`. La première fois, ses décisions d'avant la rencontre se posent
 * sans se raconter : on la trouve telle qu'elle est.
 */
export function gererJusqua(v: VieSuivie, p: { depuis: number; jusqua: number; psyche: PsycheDeCondition; ville: VilleDesFonctions; marche: Marche | null; commerce: { metier: MetierDeCommerce; vendeur: Vendeur } | null; convoites: readonly string[]; page?: SettlementBlockData }): GestionVecue {
  const tient = ceQuElleTient(v);
  if (!tient && p.page && (v.gestion?.troupeau || elleEleve(v, p.ville.population))) return elever(v, { ...p, page: p.page });
  // Là où les maisons sont à la commune, aux lignées ou au trône, personne n'en tire de loyer.
  const sansMurs = tient?.genre === "owner" && p.ville.landlord !== null && !seVend(p.ville.landlord);
  if (!tient || sansMurs) return { gestion: null, faits: [], veut: null };
  const deja = v.gestion?.genre === tient.genre && v.gestion.objet === tient.objet ? v.gestion : null;
  let gestion: Gestion = deja ?? { ...tient, decisions: {} };
  const c = caractereDe(p.psyche, v.psyche?.jamais);
  const decider = (s: Situation): DecisionDUnPnj | null => {
    const d = deciderDUneSaison(fonctionDe(v, gestion), c, s, v.seed);
    if (d) gestion = { ...gestion, decisions: { ...gestion.decisions, [d.levier]: d.cran } };
    return d;
  };
  const calme: VilleDesFonctions = { ...p.ville, famine: false, epidemie: false, guerre: false };
  if (!deja) for (let k = 0; k < 4 && decider({ ville: calme, marche: null, enFace: null, gene: false }); k++);

  const faits: FaitDeGestion[] = [];
  let veut: string | null = null;
  const s: Situation = { ville: p.ville, marche: p.marche, enFace: p.commerce && METIER_DE[gestion.objet] === p.commerce.metier ? p.commerce.vendeur : null, gene: genee(v.depart, v.ordinaire) };
  for (let saison = Math.max(p.depuis, p.jusqua - SAISONS_PESEES); saison < p.jusqua; saison++) {
    const d = decider(s);
    if (d) faits.push({ saison, quoi: `${d.levier}:${d.cran}`, cause: d.raison });
    const achete = (gestion.genre === "owner" || gestion.genre === "keeper") && v.depart.bourse >= RICHE && c.gain >= AIME_L_ARGENT && (gestion.murs ?? 0) < MURS_MAX && !souffre(p.ville) && p.ville.landlord !== null && seVend(p.ville.landlord);
    if (!achete || new SeededRng(deriveSeed(v.seed, "rachete", saison)).nextInt(RACHETE_UNE_SUR) !== 0) continue;
    if (p.convoites.length > 0) {
      veut = p.convoites[new SeededRng(deriveSeed(v.seed, "convoite", saison)).nextInt(p.convoites.length)]!;
      faits.push({ saison, quoi: "offers", cause: "gain" });
    } else {
      gestion = { ...gestion, murs: (gestion.murs ?? 0) + 1 };
      faits.push({ saison, quoi: "buys_house", cause: "gain" });
    }
  }
  return { gestion, faits, veut };
}

// ——— Quelques bêtes au village (V4-364) ————————————————————————————————————————————

/** Des prédateurs comme partout : la réserve de la contrée ne se lit que pour le troupeau du personnage. */
const PREDATEURS = 2;
/** La part du troupeau perdue d'une fois dont on parle au village. */
const SE_REMARQUE = 1 / 3;

/**
 * Le troupeau d'un PNJ vit par la règle de celui du personnage
 * (`saisonDeTroupeau`). Dans le besoin, on vend les petits ; à l'aise, on les
 * garde ; sinon, on garde ce que la pâture nourrit.
 */
function elever(v: VieSuivie, p: { depuis: number; jusqua: number; psyche: PsycheDeCondition; ville: VilleDesFonctions; page: SettlementBlockData }): GestionVecue {
  const especes = especesDuPays(p.page.biome);
  const espece = especes[new SeededRng(deriveSeed(v.seed, "troupeau")).nextInt(especes.length)] ?? "goat";
  let gestion: Gestion = v.gestion?.troupeau ? v.gestion : { genre: "owner", objet: "herd", decisions: {}, troupeau: { espece, adultes: LOT[espece], jeunes: [] } };
  const gene = genee(v.depart, v.ordinaire);
  const petits = gene ? "sell" : caractereDe(p.psyche).gain >= AIME_L_ARGENT && v.depart.bourse > MODESTE ? "keep" : "usual";
  const faits: FaitDeGestion[] = [];
  if (p.jusqua > p.depuis && petits === "sell" && gestion.decisions.young !== "sell") faits.push({ saison: p.depuis, quoi: "young:sell", cause: "need" });
  gestion = { ...gestion, decisions: { ...gestion.decisions, young: petits } };
  for (let saison = Math.max(p.depuis, p.jusqua - SAISONS_PESEES); saison < p.jusqua; saison++) {
    const avant = gestion.troupeau!;
    const f = fonctionDe(v, gestion);
    const pays = paysDuTroupeau({ fonction: f, depuis: saison, aCompter: saison, duCp: 0, coffreCp: 0, troupeau: avant }, [], { page: p.page, v: p.ville, predateurs: PREDATEURS });
    const r = saisonDeTroupeau(avant, pays, soinsDe(f), saison, deriveSeed(graineDeSaison(p.page.seed, f, saison), "troupeau"));
    if (tetesDe(r.troupeau) < MINIMUM_DE_BETES) return { gestion: null, faits: [...faits, { saison, quoi: "herd_gone", cause: "hard_times" }], veut: null, ruinee: true };
    const perdues = Object.entries(r.pertes).reduce((n, [cause, x]) => n + (cause === "age" ? 0 : (x ?? 0)), 0);
    if (perdues >= SE_REMARQUE * tetesDe(avant)) faits.push({ saison, quoi: "herd_lost", cause: "hard_times" });
    gestion = { ...gestion, troupeau: r.troupeau };
  }
  return { gestion, faits, veut: null };
}
/** Une bête seule n'est plus un troupeau. */
const MINIMUM_DE_BETES = 2;

// ——— Le commerce d'en face est à quelqu'un ————————————————————————————————————————

/** Parmi les vies suivies de cette ville, qui tient déjà une affaire du même genre, et dont on sait le nom. */
export const rivalPour = (gens: readonly VieSuivie[], cityId: string, objet: string): VieSuivie | null =>
  gens.find((v) => v.ville === cityId && !v.sansNom && v.gestion?.genre === "keeper" && v.gestion.objet === objet && ceQuElleTient(v) !== null) ?? null;
