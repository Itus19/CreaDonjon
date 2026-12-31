import type { FamilleDeDenree } from "../economie/familles";
import { facteurPourQuiVend, horsDesEtals, type DenreeAuMarche, type Marche } from "../economie/prix";
import { gageDuJour } from "../economie/services";
import { normaliser } from "../nature/lexique";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import type { VieSuivie } from "../worldgen/filDeVieEtat";
import { deriveSeed } from "../worldgen/seed";
import { DU_TALENT, arrondies, graineDeSaison, impotSur, risquesDeLaSaison, somme, type CompteDeSaison, type Talent } from "./comptes";
import { declinSansPersonne } from "./deleguer";
import { vivreUneEquipe, type SuiteDUneEquipe } from "./employer";
import {
  cranDe, JOURS_PAR_SAISON, METIERS_DE_COMMERCE, OUTILLAGE_MAX, PRIX_DE_COMMERCE,
  type Commerce, type Employe, type Fonction, type FonctionTenue, type MetierDeCommerce, type ObjetDe, type PrixDeCommerce, type Voisin,
} from "./fonction";
import { idDeFonction, regler, SAISONS_RATTRAPEES } from "./registre";
import { secteurDe, type VilleDesFonctions } from "./ville";

/**
 * V4-295 (`specs/societes.md` §12.2 `keeper`, §12.9) — tenir un commerce : ce
 * que des mains produisent en une saison, ce que la ville en achète, ce que le
 * commerce d'en face en prend, et ce qu'il décide. Une même règle vend pour le
 * personnage et pour un PNJ : seuls les mains, le prix et le marché comptent.
 * Les nombres sont des choix maison (§12.17). Module PUR.
 */

interface Metier {
  objet: ObjetDe<"keeper">;
  /** Ce qu'il lui faut, et ce qu'il vend. */
  matiere: FamilleDeDenree;
  vend: FamilleDeDenree;
  /** La part de la matière dans ce qu'on vend. */
  part: number;
  /** Les outils dont la maîtrise fait la main sûre (clés du SRD). */
  outils: readonly string[];
}
const FAIT = 1 / 3;
export const METIERS: Readonly<Record<MetierDeCommerce, Metier>> = {
  forge: { objet: "workshop", matiere: "iron", vend: "craft", part: FAIT, outils: ["smiths-tools", "tinkers-tools"] },
  carpentry: { objet: "workshop", matiere: "timber", vend: "craft", part: FAIT, outils: ["carpenters-tools", "woodcarvers-tools"] },
  weaving: { objet: "workshop", matiere: "livestock", vend: "cloth", part: FAIT, outils: ["weavers-tools", "leatherworkers-tools"] },
  brewery: { objet: "workshop", matiere: "grain", vend: "drink", part: FAIT, outils: ["brewers-supplies"] },
  bakery: { objet: "workshop", matiere: "grain", vend: "grain", part: 1 / 2, outils: ["cooks-utensils"] },
  jewelry: { objet: "workshop", matiere: "precious", vend: "luxury", part: 1 / 2, outils: ["jewelers-tools"] },
  apothecary: { objet: "workshop", matiere: "produce", vend: "remedies", part: FAIT, outils: ["herbalism-kit", "alchemists-supplies"] },
  grocery: { objet: "store", matiere: "spices", vend: "spices", part: 1 / 2, outils: [] },
  tavern: { objet: "inn", matiere: "drink", vend: "drink", part: 1 / 2, outils: ["cooks-utensils", "brewers-supplies"] },
};
/** Ce qui ne se garde pas d'une saison à l'autre. */
const seGate = (m: MetierDeCommerce): boolean => m === "bakery";

/** Ce qu'une main ajoute à la matière : quatre tiers de son gage, l'outil et le profit compris. */
const AJOUTE = 4 / 3;
/** Qui court l'aventure n'est à son établi que la moitié du temps. */
const MAIN_DE_QUI_TIENT = 0.5;
export const FACTEUR_DE_PRIX: Readonly<Record<PrixDeCommerce, number>> = { low: 0.85, usual: 1, high: 1.2 };
/** Un prix d'un dixième plus bas attire un tiers de monde en plus : la clientèle regarde beaucoup le prix. */
const ELASTICITE = 3;
/** Ce qui s'en passe quand tout est au prix d'usage : une personne sur huit environ. */
const S_EN_PASSE = 0.15;
/** Les mains que fait vivre une même sorte d'ouvrage : une pour quatre-vingts âmes au village, bien moins par tête dans une grande ville. */
const mainsQueFaitVivre = (population: number): number => Math.max(2, 2 * Math.sqrt(Math.max(0, population) / 160));
/** Ce que les autres commerces couvrent déjà, selon ce que la denrée abonde. */
const COUVERT = { penurie: 0.4, rare: 0.6, ordinaire: 0.8, abondant: 1, surabondant: 1.2 } as const;
const MAINS_DU_VOISIN = 2;
/** Ce qu'on produit, rapporté à ce qu'on espère vendre. */
const VISE: Readonly<Record<string, number>> = { lean: 0.85, usual: 1.1, full: 1.5 };
/** D'une saison à l'autre, la clientèle varie d'un septième. */
const CAPRICE = 0.15;
const PAR_OUTILLAGE = 0.1;
/** Deux journées de cotisation au corps de métier qui tient la profession. */
const JOURS_DE_COTISATION = 2;
/** S'installer : trente journées de métier ; de meilleurs outils : soixante. */
const JOURS_D_INSTALLATION = 30;
const JOURS_D_OUTILLAGE = 60;
/** Une année sans clientèle, et le voisin ferme ; une année d'échoppe vide, et quelqu'un la reprend. */
const SAISONS_CREUSES = 4;
const RYTHME: Readonly<Record<string, number>> = { hard: 1.1, usual: 1, kind: 0.95 };

const ORDINAIRE: DenreeAuMarche = { niveau: "ordinaire", facteur: 1, raison: null };
const cote = (m: Marche | null, f: FamilleDeDenree): DenreeAuMarche => m?.[f] ?? ORDINAIRE;

// ——— La clientèle ———————————————————————————————————————————————————————————————

export interface Vendeur {
  mains: number;
  prix: PrixDeCommerce;
}
const attire = (v: Vendeur): number => v.mains * FACTEUR_DE_PRIX[v.prix] ** -ELASTICITE;

/** La clientèle de chacun, en mains d'ouvrage à vendre : elle vient de la ville, et le moins cher en prend plus. */
export function partager(demande: number, vendeurs: readonly Vendeur[]): number[] {
  const poids = vendeurs.map(attire);
  const total = poids.reduce((n, x) => n + x, 0) + S_EN_PASSE * demande;
  return poids.map((p) => (total > 0 ? (demande * (1 + S_EN_PASSE) * p) / total : 0));
}

export interface Rue {
  demande: number;
  /** Les mains des commerces qu'on ne nomme pas, au prix d'usage. */
  autres: number;
}
/** Ce que la ville achète de cette denrée, et qui en vend déjà : sa taille, sa richesse, ce qui y abonde. */
export function rueDe(m: MetierDeCommerce, v: VilleDesFonctions, marche: Marche | null): Rue {
  const vivent = mainsQueFaitVivre(v.population);
  const richesse = Math.min(1.5, Math.max(0.6, v.services?.richesse ?? 1));
  const demande = vivent * richesse * (v.epidemie ? 0.8 : 1);
  return { demande, autres: Math.max(0, vivent * COUVERT[cote(marche, METIERS[m].vend).niveau] - MAINS_DU_VOISIN) };
}

/** Ce que vaut l'ouvrage d'une main en une saison, au prix d'usage. */
export const ouvrageDUneMain = (m: MetierDeCommerce, v: VilleDesFonctions): number => (AJOUTE * gageDuJour(v.services, true) * JOURS_PAR_SAISON) / (1 - METIERS[m].part);

/** Le corps qui tient la profession fixe les prix et prend sa cotisation (§5.7). */
export const corpsQuiTient = (m: MetierDeCommerce, v: VilleDesFonctions): boolean => {
  const s = secteurDe({ objet: METIERS[m].objet });
  return s !== null && v.secteurs[s]?.entry === "guild_closed";
};

export type Panne = "route" | "penurie" | "interdit";
/** Pourquoi la matière n'arrive pas ; `null` : elle arrive. Une route coupée suffit, si la ville n'en a pas à revendre. */
export function panneDeMatiere(m: MetierDeCommerce, marche: Marche | null): Panne | null {
  const d = cote(marche, METIERS[m].matiere);
  if (d.politique === "ban") return "interdit";
  if (d.raison === "bande" || d.raison === "embargo" || d.raison === "accord") return d.niveau === "penurie" || d.niveau === "rare" ? "route" : null;
  return horsDesEtals(d) ? "penurie" : null;
}

// ——— Une saison ———————————————————————————————————————————————————————————————————

export interface SaisonDeCommerce {
  compte: CompteDeSaison;
  /** Au prix d'usage : ce qui a été fait, vendu, ce qui reste en réserve, ce qui s'est gâté. */
  produitCp: number;
  venduCp: number;
  resteCp: number;
  gateCp: number;
  panne: Panne | null;
}

/** Une saison d'un commerce, qui que ce soit qui le tienne : produire, vendre, payer la matière, le corps et l'impôt. */
export function saisonDeCommerce(p: { f: Fonction; metier: MetierDeCommerce; mains: number; prix: PrixDeCommerce; reserveCp: number; clientele: number; v: VilleDesFonctions; marche: Marche | null; graine: number }): SaisonDeCommerce {
  const m = METIERS[p.metier];
  const main = ouvrageDUneMain(p.metier, p.v);
  const panne = panneDeMatiere(p.metier, p.marche);
  const risques = risquesDeLaSaison(p.f, p.v, p.graine);
  const caprice = p.v.calme ? 1 : 1 - CAPRICE + (2 * CAPRICE * (deriveSeed(p.graine, "clientele") % 10_000)) / 10_000;
  const espere = p.clientele * main;
  const produitCp = panne ? 0 : Math.round(Math.min(p.mains * main, Math.max(0, espere * (VISE[cranDe(p.f, "stock")] ?? 1) - p.reserveCp)));
  const venduCp = Math.round(Math.min(p.reserveCp + produitCp, espere * caprice * Math.max(0, 1 - risques.perdu)));
  const invendu = p.reserveCp + produitCp - venduCp;
  const resteCp = seGate(p.metier) ? 0 : invendu;
  // La clientèle ne suit la rareté qu'à moitié ; la matière, elle, se paie au prix du lieu.
  const recettes = arrondies([{ quoi: "sales", cp: venduCp * FACTEUR_DE_PRIX[p.prix] * Math.sqrt(facteurPourQuiVend(cote(p.marche, m.vend))) }]);
  const touche = somme(recettes);
  const couts = arrondies([
    { quoi: "supplies", cp: produitCp * m.part * cote(p.marche, m.matiere).facteur },
    { quoi: "due_above", cp: corpsQuiTient(p.metier, p.v) ? JOURS_DE_COTISATION * gageDuJour(p.v.services, true) : 0 },
    { quoi: "tax", cp: impotSur(p.v, ["sales", "trades"], touche) },
    { quoi: "loss", cp: (p.reserveCp + produitCp) * Math.min(1, risques.enPlus) },
  ]);
  return { compte: { recettes, couts, incidents: risques.incidents, manqueCp: Math.max(0, Math.round(espere) - venduCp), soldeCp: touche - somme(couts), caisse: "purse" }, produitCp, venduCp, resteCp, gateCp: invendu - resteCp, panne };
}

// ——— Le commerce d'en face (§12.9) ————————————————————————————————————————————————

/** Ce que gagnerait un commerce à ce prix, les autres ne bougeant pas. */
function gagnerait(prix: PrixDeCommerce, mains: number, rue: Rue, enFace: Vendeur, part: number): number {
  const [clientele] = partager(rue.demande, [{ mains, prix }, enFace, { mains: rue.autres, prix: "usual" }]);
  return Math.min(mains, clientele!) * (FACTEUR_DE_PRIX[prix] - part);
}

/** V4-301 — ce que laisse chaque prix à une affaire qu'un PNJ tient, rapporté à ce que vaut la saison au prix d'usage ; `enFace` : le commerce du personnage, s'il y en a un du même métier. */
export function attenduDesPrix(metier: MetierDeCommerce, v: VilleDesFonctions, marche: Marche | null, enFace: Vendeur | null): Record<PrixDeCommerce, number> {
  const rue = rueDe(metier, v, marche);
  const vaut = MAINS_DU_VOISIN * (1 - METIERS[metier].part);
  const de = (prix: PrixDeCommerce) => gagnerait(prix, MAINS_DU_VOISIN, rue, enFace ?? { mains: MAINS_DU_VOISIN, prix: "usual" }, METIERS[metier].part) / vaut;
  return { low: de("low"), usual: de("usual"), high: de("high") };
}

/**
 * Le voisin choisit son prix à la saison : celui qui lui rapporte le plus,
 * pesé par son caractère (il ne change que si cela en vaut la peine), jamais
 * tiré au hasard. Sous un corps de métier, il s'en tient au prix fixé.
 */
export function prixDuVoisin(n: Voisin, p: { rue: Rue; enFace: Vendeur; metier: MetierDeCommerce; corps: boolean }): PrixDeCommerce {
  if (p.corps) return "usual";
  const { part } = METIERS[p.metier];
  const ici = gagnerait(n.prix, MAINS_DU_VOISIN, p.rue, p.enFace, part);
  // De deux à huit centièmes : l'un baisse au premier client parti, l'autre attend de voir.
  const flegme = 1.02 + (deriveSeed(n.seed, "flegme") % 1_000) / 16_000;
  const [mieux] = PRIX_DE_COMMERCE.filter((x) => x !== n.prix).map((prix) => ({ prix, gain: gagnerait(prix, MAINS_DU_VOISIN, p.rue, p.enFace, part) })).sort((a, b) => b.gain - a.gain);
  return mieux && mieux.gain > ici * flegme ? mieux.prix : n.prix;
}

export type FaitDuVoisin = {
  quoi: "baisse" | "monte" | "revient" | "ferme" | "ouvre";
  nom: string;
  /** V4-301 — de qui c'est la vie, si la partie la suit. */
  id?: string;
  /** Sans le commerce du personnage, il aurait vécu : c'est lui qui l'a ruiné. */
  parToi?: true;
};

/** Ce que fait le voisin après cette saison. Un an presque sans clientèle, et il ferme ; un an plus tard, quelqu'un reprend. */
function voisinApres(n: Voisin, p: { rue: Rue; moi: Vendeur; metier: MetierDeCommerce; corps: boolean; clientele: number; graine: number; sansMoi: number; nom: (graine: number) => string }): { voisin: Voisin; fait: FaitDuVoisin | null } {
  if (n.ferme !== undefined) {
    if (n.ferme + 1 < SAISONS_CREUSES) return { voisin: { ...n, ferme: n.ferme + 1 }, fait: null };
    const neuf = voisinDe(deriveSeed(p.graine, "reprise"), p.nom);
    return { voisin: neuf, fait: { quoi: "ouvre", nom: neuf.nom } };
  }
  const creuses = p.clientele < MAINS_DU_VOISIN / 2 ? n.creuses + 1 : 0;
  if (creuses >= SAISONS_CREUSES) return { voisin: { ...n, creuses: 0, ferme: 0 }, fait: { quoi: "ferme", nom: n.nom, ...(n.id ? { id: n.id } : {}), ...(p.sansMoi >= MAINS_DU_VOISIN / 2 ? { parToi: true as const } : {}) } };
  const prix = prixDuVoisin(n, { rue: p.rue, enFace: p.moi, metier: p.metier, corps: p.corps });
  const pas = PRIX_DE_COMMERCE.indexOf(prix) - PRIX_DE_COMMERCE.indexOf(n.prix);
  return { voisin: { ...n, prix, creuses }, fait: pas === 0 ? null : { quoi: prix === "usual" ? "revient" : pas < 0 ? "baisse" : "monte", nom: n.nom, ...(n.id ? { id: n.id } : {}) } };
}
export const voisinDe = (seed: number, nom: (graine: number) => string): Voisin => ({ nom: nom(seed), seed, prix: "usual", creuses: 0 });

// ——— Ouvrir, régler, fermer ————————————————————————————————————————————————————————

/** Dans quels murs : une échoppe à soi, ici, que personne d'autre n'occupe. Un commerce par ville. */
export const commerceDIci = (tenues: readonly FonctionTenue[], cityId: string): FonctionTenue | undefined => tenues.find((t) => t.commerce && !t.usurpee && t.fonction.cityId === cityId);
export const coutDInstallation = (v: VilleDesFonctions): number => Math.round(JOURS_D_INSTALLATION * gageDuJour(v.services, true));
export const coutDOutillage = (v: VilleDesFonctions): number => Math.round(JOURS_D_OUTILLAGE * gageDuJour(v.services, true));
export const fonctionDeCommerce = (metier: MetierDeCommerce, murs: Pick<Fonction, "id" | "cityId" | "quartier">, nom: string): Fonction => ({ id: idDeFonction("keeper", murs.id), genre: "keeper", objet: METIERS[metier].objet, nom, cityId: murs.cityId, quartier: murs.quartier, gens: 0, decisions: {} });
export const ouvrir = (metier: MetierDeCommerce, outils: readonly string[], voisin: Voisin): Commerce => ({ metier, talent: METIERS[metier].outils.some((o) => outils.includes(o)) ? "high" : "low", outillage: 0, reserveCp: 0, voisin });

/** Ce qu'une saison bien vendue laisserait par main : de quoi choisir un métier ici. */
const marge = (m: MetierDeCommerce, marche: Marche | null): number => Math.sqrt(facteurPourQuiVend(cote(marche, METIERS[m].vend))) - METIERS[m].part * cote(marche, METIERS[m].matiere).facteur;
/** Les métiers qui ont un sens ici, les siens d'abord, puis les plus rentables. */
export function metiersPossibles(outils: readonly string[], marche: Marche | null): MetierDeCommerce[] {
  const sien = (m: MetierDeCommerce) => (METIERS[m].outils.some((o) => outils.includes(o)) ? 1 : 0);
  return METIERS_DE_COMMERCE.filter((m) => !panneDeMatiere(m, marche) && cote(marche, METIERS[m].vend).politique !== "ban").sort((a, b) => sien(b) - sien(a) || marge(b, marche) - marge(a, marche));
}

// ——— Les saisons passées ——————————————————————————————————————————————————————————

export interface SuiteDUnCommerce {
  /** `null` : plus de murs, le commerce ferme. */
  tenue: FonctionTenue | null;
  /** L'équipe qui y travaillait ; `null` : il n'y en a pas, ou plus. */
  equipe: FonctionTenue | null;
  saisons: SaisonDeCommerce[];
  gagesCp: number;
  bourseCp: number;
  gens: Pick<SuiteDUneEquipe, "partis" | "formes" | "arrets">;
  voisin: FaitDuVoisin[];
  /** Fermé faute de quelqu'un pour le tenir. */
  seul?: true;
}

const mainsDe = (c: Commerce, employes: readonly Employe[], rythme: string, absence: number, gere: Talent | undefined): number =>
  ((gere ? MAIN_DE_QUI_TIENT * DU_TALENT[gere] : absence === 0 ? MAIN_DE_QUI_TIENT * DU_TALENT[c.talent] : 0) + employes.reduce((n, e) => n + DU_TALENT[e.talent], 0) * (RYTHME[rythme] ?? 1)) * (1 + PAR_OUTILLAGE * c.outillage);

export interface PourTenir {
  saison: number;
  bourseCp: number;
  ville: VilleDesFonctions;
  page: SettlementBlockData;
  marche: Marche | null;
  graine: number;
  places: number;
  vies: ReadonlyMap<string, VieSuivie>;
  amities: ReadonlyMap<string, number>;
  /** Le nom de quelqu'un d'ici. */
  nom: (graine: number) => string;
  /** V4-297 : à qui il l'a confié, et ce que vaut sa main. */
  gere?: Talent;
}

/** Les saisons passées d'un commerce et de son équipe : on vend, on paie, puis le voisin répond. */
export function vivreUnCommerce(t: FonctionTenue, equipe: FonctionTenue | null, p: PourTenir): SuiteDUnCommerce {
  const out: SuiteDUnCommerce = { tenue: t, equipe, saisons: [], gagesCp: 0, bourseCp: 0, gens: { partis: [], formes: [], arrets: 0 }, voisin: [] };
  if (!t.commerce) return out;
  if (p.places === 0) return { ...out, tenue: null };
  const combien = Math.min(Math.max(0, p.saison - t.aCompter), SAISONS_RATTRAPEES);
  const rue = rueDe(t.commerce.metier, p.ville, p.marche);
  const corps = corpsQuiTient(t.commerce.metier, p.ville);
  let tenue = t;
  let gens = equipe;
  for (let k = 0; k < combien; k++) {
    const s = p.saison - combien + k;
    const c = tenue.commerce!;
    // §12.8 : une saison sans personne, ni lui, ni quelqu'un à sa place, ni une seule main, et il ferme.
    if (!p.gere && !gens && declinSansPersonne(tenue.fonction, k, p.ville.selection)) return { ...out, tenue: null, equipe: null, seul: true };
    const graine = deriveSeed(graineDeSaison(p.graine, tenue.fonction, s), "commerce");
    const prix = corps ? "usual" : (cranDe(tenue.fonction, "price") as PrixDeCommerce);
    const moi: Vendeur = { mains: mainsDe(c, gens?.employes ?? [], gens ? cranDe(gens.fonction, "conditions") : "usual", k, p.gere), prix };
    const enFace: Vendeur = { mains: c.voisin.ferme === undefined ? MAINS_DU_VOISIN : 0, prix: c.voisin.prix };
    const [mienne, sienne] = partager(rue.demande, [moi, enFace, { mains: rue.autres, prix: "usual" }]);
    const saison = saisonDeCommerce({ f: tenue.fonction, metier: c.metier, mains: moi.mains, prix, reserveCp: c.reserveCp, clientele: mienne!, v: p.ville, marche: p.marche, graine });
    out.saisons.push(saison);
    const regle = regler(tenue, { saison: s + 1, bourseCp: p.bourseCp + out.bourseCp, soldeCp: saison.compte.soldeCp });
    out.bourseCp += regle.bourseCp;
    if (gens) {
      const e = vivreUneEquipe({ ...gens, aCompter: s }, { ...p, saison: s + 1, bourseCp: p.bourseCp + out.bourseCp, gere: p.gere !== undefined, auCommerce: { absence: p.gere ? 0 : k, venduCp: somme(saison.compte.recettes) } });
      out.bourseCp += e.bourseCp;
      out.gagesCp += e.comptes.reduce((n, x) => n + somme(x.couts), 0);
      out.gens.partis.push(...e.partis);
      out.gens.formes.push(...e.formes);
      out.gens.arrets += e.arrets;
      gens = e.tenue;
    }
    const v = voisinApres(c.voisin, { rue, moi, metier: c.metier, corps, clientele: sienne!, sansMoi: partager(rue.demande, [enFace, { mains: rue.autres, prix: "usual" }])[0]!, graine, nom: p.nom });
    if (v.fait) out.voisin.push(v.fait);
    tenue = { ...regle.tenue, commerce: { ...c, reserveCp: saison.resteCp, voisin: v.voisin } };
  }
  return { ...out, tenue, equipe: gens };
}

// ——— Ce que dit le personnage ——————————————————————————————————————————————————————

const LIEU = String.raw`(?:commerce|atelier|echoppe|boutique|forge|menuiserie|tissage|brasserie|boulangerie|bijouterie|apothicairerie|epicerie|taverne)`;
const MOT_DU_METIER: Readonly<Record<MetierDeCommerce, RegExp>> = {
  forge: /\bforge\b/, carpentry: /\bmenuiserie\b/, weaving: /\b(?:tissage|tisserie|tannerie)\b/, brewery: /\bbrasserie\b/, bakery: /\bboulangerie\b/,
  jewelry: /\b(?:bijouterie|orfevrerie)\b/, apothecary: /\b(?:apothicairerie|herboristerie)\b/, grocery: /\bepicerie\b/, tavern: /\b(?:taverne|auberge)\b/,
};
const PRIX = String.raw`\bprix\b.{0,12}\b(?:de|dans) (?:mon|ma|notre) ${LIEU}\b`;
const DIT = {
  usuel: new RegExp(String.raw`\bprix d'usage\b.{0,12}\b(?:de|dans) (?:mon|ma|notre) ${LIEU}\b`),
  baisser: new RegExp(String.raw`\b(?:baiss|dimin|redui|cass)\w*\b.{0,10}${PRIX}`),
  monter: new RegExp(String.raw`\b(?:mont|augment|hauss)\w*\b.{0,10}${PRIX}`),
  stocker: new RegExp(String.raw`\b(?:plus|davantage|grandes?) (?:de |d')?reserves?\b.{0,12}\b${LIEU}\b`),
  alleger: new RegExp(String.raw`\b(?:moins|petites?) (?:de |d')?reserves?\b.{0,12}\b${LIEU}\b`),
  outiller: new RegExp(String.raw`\bmeilleurs? outils?\b.{0,20}\b${LIEU}\b`),
  fermer: new RegExp(String.raw`\b(?:ferme|cesse|arrete)\w* (?:definitivement )?(?:mon|ma|notre) ${LIEU}\b`),
} as const;
const OUVRIR = /\b(?:ouvr\w*|monte|installe|lance)\b.{0,12}\b(?:un|une|mon|ma)\b/;
export type GesteDeCommerce = keyof typeof DIT | "ouvrir";
export type ParoleDeCommerce = { geste: Exclude<GesteDeCommerce, "ouvrir">; metier: null } | { geste: "ouvrir"; metier: MetierDeCommerce };

export function paroleDeCommerce(texte: string): ParoleDeCommerce | null {
  const t = normaliser(texte);
  if (!/\b(?:je|j'|nous)/.test(t)) return null;
  const geste = (Object.keys(DIT) as (keyof typeof DIT)[]).find((g) => DIT[g].test(t));
  if (geste) return { geste, metier: null };
  // « J'ouvre la porte de la forge » ne lance pas un commerce : il faut dire où, dans ses murs.
  if (!OUVRIR.test(t) || !/\bdans (?:mon|ma|mes|notre) (?:\w+ )?(?:echoppe|boutique|atelier|murs|locaux)\b/.test(t)) return null;
  const metier = METIERS_DE_COMMERCE.find((m) => MOT_DU_METIER[m].test(t));
  return metier ? { geste: "ouvrir", metier } : null;
}

const CRANS = { price: PRIX_DE_COMMERCE, stock: ["lean", "usual", "full"] } as const;
/** Un réglage du commerce ; `null` : c'est déjà cela. Le corps de métier, lui, se dit à part. */
export function reglerLeCommerce(t: FonctionTenue, g: GesteDeCommerce): FonctionTenue | null {
  const vers = (levier: keyof typeof CRANS, cran: string | undefined) =>
    cran === undefined || cran === cranDe(t.fonction, levier) ? null : { ...t, fonction: { ...t.fonction, decisions: { ...t.fonction.decisions, [levier]: cran } } };
  const dUnPas = (levier: keyof typeof CRANS, pas: number) => vers(levier, CRANS[levier][(CRANS[levier] as readonly string[]).indexOf(cranDe(t.fonction, levier)) + pas]);
  switch (g) {
    case "baisser": return dUnPas("price", -1);
    case "monter": return dUnPas("price", 1);
    case "usuel": return vers("price", "usual");
    case "stocker": return dUnPas("stock", 1);
    case "alleger": return dUnPas("stock", -1);
    case "outiller": return t.commerce && t.commerce.outillage < OUTILLAGE_MAX ? { ...t, commerce: { ...t.commerce, outillage: t.commerce.outillage + 1 } } : null;
    default: return null;
  }
}
