import { ceQuElleTient, doctrineDe, type Offrande } from "../worldgen/doctrine";
import { DIEUX_MAX, DOMAINES, FORMES_DE_FOI, type Domaine, type FaitsDeFoi, type FormeDeFoi } from "../worldgen/doctrineFaits";
import type { Ecart } from "../worldgen/courants";
import type { Pratique } from "../worldgen/coutumes";
import type { DeedKind } from "../reputation/natures";
import { NB_VALEURS, rangDeValeur, type Valeur } from "../worldgen/valeurs";
import type { FoiGardee } from "../schemas/foi";
import type { ReponseDesDieux } from "./reponseDesDieux";
import type { CatalogueDeCompetences } from "./competences";
import { pointsAPayer } from "./magie";
import { COUT_DU_NIVEAU } from "./pouvoirsMagiques";
import type { PrixDUnSort } from "./recettes";
import type { DonsPortes } from "./dons";

/**
 * V5-34 (`specs/regles-sans-classes.md` §7.7) — la foi en jeu : des actes, ce
 * que chaque foi en pense, la Faveur qu'ils donnent ou retirent, et les prières
 * qu'elle paie. Aucune religion n'est écrite ici : chaque acte pèse sur des
 * valeurs, et c'est la doctrine de la foi (V4-384) qui dit s'il lui plaît.
 * Module PUR.
 *
 * Les poids et le barème sont des choix maison, à régler au jeu.
 */

// ——— Les actes ———————————————————————————————————————————————————————————————

interface ActeDef {
  /** Ce qu'une foi sans avis en pense, de −1 à 1. */
  base: number;
  poids?: Partial<Record<Valeur, number>>;
  domaines?: Partial<Record<Domaine, number>>;
  formes?: Partial<Record<FormeDeFoi, number>>;
  ecarts?: Partial<Record<Ecart, number>>;
  offrande?: Partial<Record<Offrande, number>>;
  /** L'usage que la doctrine condamne nommément : il devient une faute, quoi qu'en disent les poids. */
  usages?: readonly Pratique[];
  /** Condamné sans réserve, il vide la réserve. */
  grave?: true;
  /** Le jeu ne le constate pas de lui-même : la personne le déclare. */
  declare?: true;
}
const A = <K extends string>(t: Record<K, ActeDef>) => t;

/** La liste fermée. L'ordre est celui de l'écran. */
export const ACTES_DE_FOI = A({
  // — Ceux qu'on déclare —
  fast: { base: -0.05, poids: { piety: 0.4, merriment: -0.5, purity: 0.4 }, domaines: { feast: -0.5, harvest: -0.1 }, ecarts: { long_fasts: 0.6 }, declare: true },
  abstinence: { base: -0.1, poids: { pleasure: -0.6, purity: 0.4, modesty: -0.3 }, domaines: { love: -0.6, feast: -0.2 }, ecarts: { chaste_priests: 0.5, wed_priests: -0.2 }, declare: true },
  revel: { base: 0, poids: { merriment: 0.7, pleasure: 0.5, decorum: -0.2 }, domaines: { feast: 0.6, love: 0.3, harvest: 0.1 }, ecarts: { bare_rite: -0.2, long_fasts: -0.3 }, usages: ["drunkenness"], declare: true },
  vigil: { base: 0, poids: { knowledge: 0.7, piety: 0.1 }, domaines: { word: 0.4, stars: 0.4, magic: 0.3, fate: 0.2, secrets: 0.2 }, formes: { philosophy: 0.4 }, declare: true },
  chores: { base: 0, poids: { labour: 0.5, mutual_aid: 0.5 }, domaines: { hearth: 0.3, trade: 0.1 }, ecarts: { poverty: 0.3 }, declare: true },
  craftwork: { base: 0, poids: { craft: 0.7, labour: 0.2 }, domaines: { forge: 0.5, trade: 0.1 }, ecarts: { splendid_rite: 0.3, bare_rite: -0.3 }, declare: true },
  tend_land: { base: 0, poids: { nature: 0.8, labour: 0.1 }, domaines: { wild: 0.5, harvest: 0.5, river: 0.3, beasts: 0.3 }, formes: { nature: 0.4, animism: 0.2 }, declare: true },
  honour_dead: { base: 0, poids: { ancestors: 0.8, kinship: 0.2 }, domaines: { dead: 0.5, hearth: 0.2 }, formes: { ancestors: 0.6, shamanism: 0.2 }, declare: true },
  blood_gift: { base: -0.25, poids: { sacrifice: 0.3, warlike: 0.5, purity: -0.3 }, domaines: { war: 0.3, dead: 0.3, fate: 0.1 }, formes: { dark_cult: 0.7 }, offrande: { blood: 0.8 }, declare: true },
  // — Ceux que le jeu constate —
  alms: { base: 0.15, poids: { mutual_aid: 0.7, sacrifice: 0.2, rank: -0.2 }, domaines: { hearth: 0.2, harvest: 0.1 }, ecarts: { poverty: 0.3, blessed_wealth: -0.1 } },
  heal: { base: 0.2, poids: { mutual_aid: 0.4, sacrifice: 0.2 }, domaines: { healing: 0.5, love: 0.1 } },
  rescue: { base: 0.25, poids: { sacrifice: 0.5, mutual_aid: 0.3 }, domaines: { healing: 0.3, hearth: 0.1 } },
  protect: { base: 0.15, poids: { sacrifice: 0.5, kinship: 0.2, warlike: 0.1 }, domaines: { law: 0.2, hearth: 0.3 } },
  serve: { base: 0.05, poids: { mutual_aid: 0.5, labour: 0.3, oath: 0.1 }, domaines: { law: 0.1, hearth: 0.1 } },
  mercy: { base: 0.1, poids: { concord: 0.4, warlike: -0.6, rank: -0.1 }, domaines: { healing: 0.2, love: 0.2, war: -0.3 }, ecarts: { no_weapons: 0.2 } },
  free: { base: 0.05, poids: { freedom: 0.6, mutual_aid: 0.2, rank: -0.3 }, domaines: { storm: 0.1, roads: 0.2, law: -0.1 }, ecarts: { against_power: 0.2 } },
  strike: { base: -0.1, poids: { warlike: 0.6, concord: -0.5 }, domaines: { war: 0.4, storm: 0.1, healing: -0.3, love: -0.2 }, formes: { dark_cult: 0.1 }, ecarts: { holy_war: 0.2, no_weapons: -0.3 } },
  vanquish: { base: 0.05, poids: { warlike: 0.7, concord: -0.3, sacrifice: 0.1 }, domaines: { war: 0.5, storm: 0.1, healing: -0.2 }, ecarts: { holy_war: 0.3, no_weapons: -0.4 } },
  hunt: { base: 0, poids: { warlike: 0.3, sacrifice: 0.2, nature: -0.5 }, domaines: { war: 0.2, beasts: -0.5, wild: -0.1 }, formes: { nature: -0.2, animism: -0.3 }, usages: ["kill_beast"] },
  murder: { base: -0.45, poids: { warlike: 0.8, law: -0.3, concord: -0.4, openness: -0.2 }, domaines: { war: 0.4, dead: 0.2, healing: -0.4, love: -0.3, law: -0.2 }, formes: { dark_cult: 0.6 }, ecarts: { holy_war: 0.3, no_weapons: -0.3 }, usages: ["kill_stranger"], grave: true },
  steal: { base: -0.35, poids: { law: -0.4, oath: -0.2, commerce: -0.2 }, domaines: { secrets: 0.5, trade: -0.3, law: -0.3, moon: 0.1 } },
  swindle: { base: -0.3, poids: { candour: -0.5, oath: -0.3 }, domaines: { secrets: 0.4, law: -0.2, word: -0.1 } },
  threaten: { base: -0.1, poids: { warlike: 0.4, concord: -0.5, rank: 0.1 }, domaines: { war: 0.2, storm: 0.1, love: -0.2 }, ecarts: { no_weapons: -0.2 } },
  humiliate: { base: -0.1, poids: { rank: 0.4, concord: -0.4, decorum: -0.2 }, domaines: { love: -0.1 } },
  betray: { base: -0.6, poids: { oath: -0.5, kinship: -0.4, candour: -0.2 }, domaines: { secrets: 0.3, law: -0.3 }, formes: { dark_cult: 0.2 }, usages: ["betray"], grave: true },
  profane: { base: -0.8, poids: { piety: -0.2, ancestors: -0.2 }, grave: true },
  forswear: { base: -0.3, poids: { oath: -0.6, piety: -0.2, law: -0.1 }, domaines: { law: -0.3, word: -0.2, secrets: 0.2 }, usages: ["break_oath"] },
  disturb_dead: { base: -0.35, poids: { ancestors: -0.6, piety: -0.2, knowledge: 0.3 }, domaines: { dead: -0.5 }, formes: { ancestors: -0.5, dark_cult: 0.5 }, usages: ["disturb_dead"] },
  raise_undead: { base: -0.5, poids: { ancestors: -0.3, purity: -0.4, knowledge: 0.3 }, domaines: { dead: -0.2, magic: 0.1, healing: -0.2 }, formes: { dark_cult: 0.9 }, usages: ["animate_dead"] },
  /** Lancer un sort qui ne vient pas de la prière. */
  channel: { base: 0, poids: { knowledge: 0.2, novelty: 0.1 }, domaines: { magic: 0.4, stars: 0.1 }, ecarts: { sacred_magic: 0.4, forbidden_magic: -1 } },
});
export type ActeDeFoi = keyof typeof ACTES_DE_FOI;
export const CLES_D_ACTES = Object.keys(ACTES_DE_FOI) as ActeDeFoi[];
export const ACTES_DECLARES = CLES_D_ACTES.filter((a) => (ACTES_DE_FOI[a] as ActeDef).declare === true);

/** Le haut fait que le moteur vient de constater (ADR 0136), dit en acte de foi. */
export const ACTE_DU_HAUT_FAIT: Readonly<Record<DeedKind, ActeDeFoi | null>> = {
  meurtre: "murder", agression: "strike", vol: "steal", escroquerie: "swindle", menace: "threaten", trahison: "betray", profanation: "profane", sauvetage: "rescue", guerison: "heal", charite: "alms",
  protection: "protect", service_rendu: "serve", complot_dejoue: "serve", clemence: "mercy", liberation: "free", monstre_vaincu: "hunt", victoire: "vanquish", humiliation: "humiliate",
  // Un sort jeté en public se lit au lancer, qu'il soit vu ou non.
  prodige: null,
};
/** L'usage bafoué que le moteur lit dans la phrase ou dans le sort (V4-271). */
export const ACTE_DE_LA_PRATIQUE: Partial<Record<Pratique, ActeDeFoi>> = { disturb_dead: "disturb_dead", animate_dead: "raise_undead", break_oath: "forswear", drunkenness: "revel" };

// ——— Ce qu'une foi en pense ———————————————————————————————————————————————————

export interface FoiLue {
  faits: FaitsDeFoi;
  ways: readonly string[];
}

/** En deçà, la foi n'a pas d'avis. */
export const SEUIL_D_AVIS = 0.2;
/** Au-delà, une faute grave est impardonnable. */
const SEUIL_IMPARDONNABLE = 0.45;
/** Un acte qui compte donne ou retire de deux à cinq points. */
const deDeuxACinq = (force: number): number => Math.min(5, 2 + Math.max(0, Math.floor((Math.abs(force) - SEUIL_D_AVIS) / 0.2)));

export type AvisDeLaFoi = { avis: "indifferent" } | { avis: "valorise"; points: number } | { avis: "condamne"; points: number; grave?: true };

/** Une foi sans avis tranché a quand même de quoi être servie : ses préférences les plus nettes comptent, pour le moins. */
const VALORISES_AU_MOINS = 3;

/** Ce que chaque acte vaut dans cette foi. Tout s'en déduit, rien n'est gardé. */
export function avisDeLaFoi(foi: FoiLue): Record<ActeDeFoi, AvisDeLaFoi> {
  const tient = ceQuElleTient(foi.faits, foi.ways);
  const doctrine = doctrineDe(foi.faits, foi.ways);
  const ecarts = new Set<string>([...foi.ways, ...doctrine.herites]);
  const force = (acte: ActeDeFoi): number => {
    const d: ActeDef = ACTES_DE_FOI[acte];
    let f = d.base;
    for (const [v, p] of Object.entries(d.poids ?? {})) f += p * tient[rangDeValeur(v as Valeur)]!;
    // Le premier dieu pèse plein, les autres moitié.
    doctrine.dieux.forEach((dieu, i) => { f += (d.domaines?.[dieu.domaine] ?? 0) * (i === 0 ? 1 : 0.5); });
    f += d.formes?.[doctrine.forme] ?? 0;
    f += d.offrande?.[doctrine.offrande] ?? 0;
    for (const [e, p] of Object.entries(d.ecarts ?? {})) if (ecarts.has(e)) f += p;
    return d.usages?.some((u) => doctrine.condamne.includes(u)) ? Math.min(f, -SEUIL_D_AVIS) : f;
  };
  const forces = CLES_D_ACTES.map((acte) => ({ acte, f: force(acte) }));
  const preferes = new Set([...forces].sort((a, b) => b.f - a.f).slice(0, VALORISES_AU_MOINS).filter((x) => x.f > 0).map((x) => x.acte));
  return Object.fromEntries(forces.map(({ acte, f }): [ActeDeFoi, AvisDeLaFoi] => {
    if (f >= SEUIL_D_AVIS || preferes.has(acte)) return [acte, { avis: "valorise", points: deDeuxACinq(f) }];
    if (f > -SEUIL_D_AVIS) return [acte, { avis: "indifferent" }];
    return [acte, { avis: "condamne", points: deDeuxACinq(f), ...((ACTES_DE_FOI[acte] as ActeDef).grave && f <= -SEUIL_IMPARDONNABLE ? { grave: true as const } : {}) }];
  })) as Record<ActeDeFoi, AvisDeLaFoi>;
}

// ——— La Ferveur et la Faveur ——————————————————————————————————————————————————

export const FAVEUR_PAR_NIVEAU = 4;
export const reserveDeFaveur = (ferveur: number): number => FAVEUR_PAR_NIVEAU * ferveur;
/** Le rite du jour, et le même rendu dans un lieu de sa foi. */
export const POINTS_DU_RITE = { ordinaire: 1, auTemple: 2 } as const;
export const POINTS_DU_PELERINAGE = 10;
/** Changer de foi laisse la moitié de la Ferveur *(choix maison)*. */
export const PART_GARDEE_EN_SE_CONVERTISSANT = 0.5;

/** Une foi sans dieu, ou des dieux muets : rien ne se prête, et la Ferveur ne sert qu'à tenir bon. */
export const unDieuRepond = (domaines: readonly Domaine[], dieux: ReponseDesDieux): boolean => domaines.length > 0 && dieux !== "silent";

export type GesteDeFoi =
  /** Le rite du jour ; `auTemple` : dans un lieu de sa foi. */
  | { geste: "rite"; auTemple?: boolean }
  | { geste: "pelerinage"; lieu: string; annee: number }
  | { geste: "acte"; acte: ActeDeFoi };

/** Ce qu'un don change à sa foi (V5-25) : ses fautes comptent moitié, ou aucun dieu ne lui prête rien. */
export interface DonsDeFoi {
  pardonne?: boolean;
  honni?: boolean;
}

export interface SuiteDUnGeste {
  foi: FoiGardee;
  /** Les points vraiment gagnés ou perdus, réserve comprise. */
  points: number;
  /** Les heures que gagne la Ferveur. */
  heures: number;
  issue: "gagne" | "perd" | "vide" | "deja_fait" | "indifferent";
}

const PELERINAGES_MAX = 60;

/**
 * Un geste de foi, et ce qu'il laisse. Un acte ne rapporte qu'une fois par
 * jour, un pèlerinage une fois par lieu et par an. Une faute légère ne compte
 * aussi qu'une fois par jour ; une faute grave, à chaque fois. `niveau` : la
 * Ferveur. Aucun dieu ne répond : les heures comptent, jamais les points.
 */
export function gesteDeFoi(avant: FoiGardee, g: GesteDeFoi, p: { avis: Readonly<Record<ActeDeFoi, AvisDeLaFoi>>; jour: string; niveau: number; repond: boolean; dons?: DonsDeFoi }): SuiteDUnGeste {
  const rien = (issue: SuiteDUnGeste["issue"]): SuiteDUnGeste => ({ foi: avant, points: 0, heures: 0, issue });
  const cle = g.geste === "acte" ? g.acte : "rite";
  const prete = p.repond && p.dons?.honni !== true;
  const gagner = (points: number, foi: FoiGardee): SuiteDUnGeste => {
    const apres = prete ? Math.max(avant.points, Math.min(reserveDeFaveur(p.niveau), avant.points + points)) : avant.points;
    return { foi: { ...foi, points: apres }, points: apres - avant.points, heures: points, issue: "gagne" };
  };
  if (g.geste === "pelerinage") {
    if (avant.pilgrimages[g.lieu] === g.annee) return rien("deja_fait");
    const { [g.lieu]: _ancien, ...autres } = avant.pilgrimages;
    void _ancien;
    return gagner(POINTS_DU_PELERINAGE, { ...avant, pilgrimages: Object.fromEntries([...Object.entries(autres).slice(-(PELERINAGES_MAX - 1)), [g.lieu, g.annee]]) });
  }
  const date = { ...avant, acts: { ...avant.acts, [cle]: p.jour } };
  const dejaFait = avant.acts[cle] === p.jour;
  if (g.geste === "rite") return dejaFait ? rien("deja_fait") : gagner(g.auTemple ? POINTS_DU_RITE.auTemple : POINTS_DU_RITE.ordinaire, date);
  const avis = p.avis[g.acte];
  if (avis.avis === "indifferent") return rien("indifferent");
  if (avis.avis === "condamne" && avis.grave && !p.dons?.pardonne) return { foi: { ...date, points: 0 }, points: avant.points === 0 ? 0 : -avant.points, heures: 0, issue: "vide" };
  if (dejaFait && !(avis.avis === "condamne" && avis.grave)) return rien("deja_fait");
  if (avis.avis === "valorise") return gagner(avis.points, date);
  const perdus = Math.min(avant.points, avis.grave ? Math.ceil(avant.points / 2) : p.dons?.pardonne ? Math.ceil(avis.points / 2) : avis.points);
  return { foi: { ...date, points: avant.points - perdus }, points: perdus === 0 ? 0 : -perdus, heures: 0, issue: "perd" };
}

/** La foi que tient sa page : la même qu'hier, ou une autre, qui repart sans Faveur. */
export function foiSuivie(gardee: FoiGardee | undefined, lue: { nom: string } & FoiLue): { foi: FoiGardee; convertie: boolean } {
  const creed = { facts: lue.faits, ways: [...lue.ways] };
  if (gardee && gardee.of === lue.nom) return { foi: { ...gardee, creed }, convertie: false };
  return { foi: { of: lue.nom, creed, points: 0, acts: {}, pilgrimages: {} }, convertie: gardee !== undefined };
}
export const doctrineGardee = (foi: FoiGardee): FoiLue => ({ faits: foi.creed.facts, ways: foi.creed.ways });
export const domainesDe = (foi: FoiGardee): Domaine[] => foi.creed.facts.gods.map(([, d]) => DOMAINES[d]!);

/**
 * Une foi écrite à la main, que le monde généré ne connaît pas (« Tempus, la
 * guerre ») : ses dieux règnent sur les domaines que le texte nomme, et elle
 * n'a pas d'autre valeur que celles de ses dieux.
 */
export function foiEcriteALaMain(nom: string, domaines: readonly Domaine[]): FoiLue {
  const zero = Array.from({ length: NB_VALEURS }, () => 0);
  const dieu = (/^[^,(:]+/.exec(nom)?.[0] ?? nom).trim().slice(0, 80) || nom.slice(0, 80);
  const forme: FormeDeFoi = domaines.length === 0 ? "philosophy" : domaines.length === 1 ? "monotheism" : "polytheism";
  return { faits: { seed: 0, root: nom.slice(0, 200), form: FORMES_DE_FOI.indexOf(forme), gods: domaines.slice(0, DIEUX_MAX).map((d) => [dieu, DOMAINES.indexOf(d)]), people: null, born: null, inherited: [], values: zero, world: zero }, ways: [] };
}

// ——— Les prières ——————————————————————————————————————————————————————————————

/** La compétence que ce ruleset donne à la foi, et les sorts que prêtent ses dieux ; `null` : ce ruleset n'en a pas. */
export const competenceDeFoi = (catalogue: CatalogueDeCompetences): CatalogueDeCompetences[number] | null => catalogue.find((c) => c.roles?.includes("faith")) ?? null;

/** Les sorts que prête une foi qui prie ces dieux, sans doublon. */
export function prieresDe(catalogue: CatalogueDeCompetences, domaines: readonly Domaine[]): string[] {
  const m = competenceDeFoi(catalogue)?.magic;
  if (m?.kind !== "faith" || domaines.length === 0) return [];
  return [...new Set([...m.common, ...domaines.flatMap((d) => m.domains[d] ?? [])])];
}

/** Une prière coûte ce que coûte son sort, et ne se force pas : au-delà de la Ferveur, le dieu n'entend pas. */
export const coutDeLaPriere = (niveauDuSort: number): number => COUT_DU_NIVEAU[niveauDuSort] ?? COUT_DU_NIVEAU.at(-1)!;
export const nombresDeLaPriere = (ferveur: number): { saveDc: number; attackBonus: number } => ({ saveDc: 8 + ferveur, attackBonus: ferveur });

/** Ce que cette prière coûte à cette Ferveur. Les petites finissent par ne plus rien coûter, comme les petits sorts. */
export function prixDeLaPriere(cle: string, ferveur: number, niveauDuSort: number): PrixDUnSort {
  const cout = coutDeLaPriere(niveauDuSort);
  const de = cout - ferveur;
  return { cout, points: pointsAPayer(cout, [ferveur]), effort: de <= 0 ? { geste: "libre" } : { geste: "refus", de }, skills: [cle], priere: true };
}

/** Ce que ses dons changent à sa foi. */
export function foiSousDons(dons: DonsPortes): DonsDeFoi {
  const a = (x: "forgiven" | "forsaken") => dons.some(({ don }) => don.faith === x);
  return { ...(a("forgiven") ? { pardonne: true } : {}), ...(a("forsaken") ? { honni: true } : {}) };
}

/** Ce que la fiche garde sous la main de la foi d'une entité. */
export interface FoiEnJeu {
  /** La compétence, son nom et son niveau : la Ferveur. */
  cle: string;
  nom: string;
  niveau: number;
  /** La foi et ses points ; `null` : elle n'a encore rendu aucun rite. */
  foi: FoiGardee | null;
  max: number;
  dieux: ReponseDesDieux;
  dons: DonsDeFoi;
  repond: boolean;
  /** Les sorts que ses dieux lui prêtent, et qu'elle n'a pas appris elle-même. */
  prieres: ReadonlySet<string>;
  /** Dieux distants : entendus là où elle se trouve ? Absent : pas lu, ou sans objet. */
  entendu?: boolean;
}

/** `null` : ce ruleset n'a pas de compétence de foi. `appris` : les sorts qu'elle sait canaliser elle-même, qui restent à elle. */
export function foiEnJeu(catalogue: CatalogueDeCompetences, p: { propres: Readonly<Record<string, number>>; foi: FoiGardee | undefined; dieux: ReponseDesDieux; dons: DonsPortes; appris: readonly string[] }): FoiEnJeu | null {
  const c = competenceDeFoi(catalogue);
  if (!c) return null;
  const niveau = p.propres[c.key] ?? 0;
  const dons = foiSousDons(p.dons);
  const domaines = p.foi ? domainesDe(p.foi) : [];
  const repond = unDieuRepond(domaines, p.dieux) && !dons.honni;
  const appris = new Set(p.appris);
  return { cle: c.key, nom: c.name, niveau, foi: p.foi ?? null, max: reserveDeFaveur(niveau), dieux: p.dieux, dons, repond, prieres: new Set(repond && niveau > 0 ? prieresDe(catalogue, domaines).filter((k) => !appris.has(k)) : []) };
}

/** Un dieu a quitté la table, ou n'a jamais répondu : reste de quoi tenir bon contre la peur et les charmes, au niveau de la Ferveur quand elle passe la Volonté. */
export const fermeteDeLaFoi = (f: FoiEnJeu, volonte: number): number => (f.foi && !f.repond ? Math.max(0, f.niveau - volonte) : 0);
