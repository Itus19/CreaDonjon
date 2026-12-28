import { SeededRng } from "../dice/rng";
import { normalizeForMatching } from "../linker/normalize";
import { FABRICATION_SRD, type Rarete } from "../rules/fabricationSrd";
import { lireCategorieMagique, lireRarete } from "../rules/fabrication";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { givenName } from "../worldgen/history/lineages";
import { deriveSeed } from "../worldgen/seed";
import { GOUTS, METIERS_DE_CONNAISSEUR, type ConnaisseurConnu, type EstimationTentee, type Gout, type MetierDeConnaisseur, type PieceRare } from "./memoire";

/**
 * V4-102 (specs/economie-des-denrees.md §6.1) — le marché des connaisseurs.
 *
 * Un objet magique n'a pas de prix affiché : il a une **estimation**, tirée de
 * sa rareté (table du SRD), que seuls savent donner un jet réussi ou une
 * personne qui s'y connaît. Quelques personnes par monde achètent près de
 * cette estimation ; ailleurs, on n'en tire qu'une misère.
 *
 * Pur : aucun prix n'est stocké (règle 16), aucun ne vient de l'IA (règle 8).
 */

// ——— L'estimation ———

/** Ce que vaut un objet : un montant, ou « inestimable » (un artefact, dit le SRD). */
export type Estimation = number | "inestimable";

export interface ObjetAEstimer {
  rarete: string | null;
  categorie: string | null;
  /** Une potion, ou un objet que son usage consume : la moitié (SRD). */
  consommable: boolean;
  /** Le prix de l'arme ou de l'armure sous la magie : il s'ajoute (SRD). */
  prixDeBaseCp?: number;
  /** V4-100 : ce qu'une bête laisse. Pas de rareté : sa valeur vient de sa fiche. */
  reste?: { valeurCp: number; dd: number };
  /** Un parchemin de sort : le double de ce qu'il coûte à écrire (SRD). */
  niveauDuSort?: number;
}

/** L'estimation des règles ; `null` : la fiche ne dit pas de rareté lisible, personne n'en sait rien. */
export function estimationDe(o: ObjetAEstimer): Estimation | null {
  if (o.reste) return o.reste.valeurCp;
  if (o.niveauDuSort !== undefined) {
    const ligne = FABRICATION_SRD.parchemin.parNiveau[o.niveauDuSort];
    return ligne ? ligne.cp * 2 : null;
  }
  const rarete = lireRarete(o.rarete);
  if (rarete === "artifact") return "inestimable";
  if (rarete === null || rarete === "variable") return null;
  const valeur = FABRICATION_SRD.magique.parRarete[rarete].valeurCp;
  return (o.consommable ? valeur / FABRICATION_SRD.magique.diviseurConsommable : valeur) + (o.prixDeBaseCp ?? 0);
}

/** Choix maison : plus l'objet est rare, moins on en a vu passer. */
const DD_D_ESTIMATION: Record<Rarete | "artifact", number> = { common: 10, uncommon: 13, rare: 16, very_rare: 19, legendary: 22, artifact: 25 };

/** Le DD d'Arcanes ou d'Histoire pour estimer soi-même ; `null` sans rareté lisible. */
export function ddDeLEstimation(o: Pick<ObjetAEstimer, "rarete" | "niveauDuSort" | "reste">): number | null {
  if (o.reste) return o.reste.dd;
  if (o.niveauDuSort !== undefined) return 10 + o.niveauDuSort;
  const rarete = lireRarete(o.rarete);
  return rarete === null || rarete === "variable" ? null : DD_D_ESTIMATION[rarete];
}

/** Le personnage a-t-il déjà cherché ce que vaut cet objet ? Un seul essai : ensuite, il faut quelqu'un qui s'y connaît. */
export function dejaEstime(estimations: readonly EstimationTentee[] | undefined, objet: string): "sait" | "ignore" | null {
  const e = estimations?.find((x) => x.objet === objet);
  return e ? (e.sait ? "sait" : "ignore") : null;
}

// ——— Les goûts ———

/** À quels goûts parle un objet. Une pièce légendaire a une histoire : elle vaut une relique. */
export function goutsDeLObjet(o: Pick<ObjetAEstimer, "rarete" | "categorie" | "reste">): Gout[] {
  if (o.reste) return ["fossils"];
  const categorie = lireCategorieMagique(o.categorie);
  const rarete = lireRarete(o.rarete);
  const gouts: Gout[] = [categorie === "weapon" || categorie === "armor" ? "arms" : "curiosities"];
  if (categorie === "staff" || categorie === "rod" || rarete === "legendary" || rarete === "artifact") gouts.push("relics");
  return gouts;
}

/** Les goûts qui se touchent : on y met encore un bon prix. */
const VOISINS: Record<Gout, readonly Gout[]> = { arms: ["relics"], relics: ["arms", "curiosities"], fossils: ["curiosities"], curiosities: ["fossils", "relics"] };

export type Interet = "vif" | "certain" | "faible";
export function interetPour(gout: Gout, gouts: readonly Gout[]): Interet {
  if (gouts.includes(gout)) return "vif";
  return gouts.some((g) => VOISINS[gout].includes(g)) ? "certain" : "faible";
}

// ——— Qui, et où ———

export interface VilleDesConnaisseurs {
  id: string;
  settlement: Pick<SettlementBlockData, "population" | "wealth">;
  /** La population de la carte, gardée quand les années ont passé : les connaisseurs ne déménagent pas à chaque récolte. */
  mapPopulation?: number;
}

export interface Connaisseur {
  /** Stable : `<ville>:<rang>`. */
  cle: string;
  siteId: string;
  nom: string;
  metier: MetierDeConnaisseur;
  gout: Gout;
  bourseCp: number;
  graine: number;
}

/** Une ville en dessous n'a pas de quoi nourrir un tel marché. */
const POPULATION_MINIMALE = 5_000;
const POIDS_DE_LA_RICHESSE: Record<SettlementBlockData["wealth"], number> = { modeste: 1, correcte: 2, reputee: 4 };
/** La bourse type, en po, selon la richesse de la ville. Choix maison : de quoi payer un objet rare dans une ville riche. */
const BOURSE_PO: Record<SettlementBlockData["wealth"], number> = { modeste: 800, correcte: 4_000, reputee: 12_000 };
const CONNAISSEURS_PAR_MONDE = { min: 2, max: 8, villesParPersonne: 10 };
const PAR_VILLE_MAX = 3;

/** Le goût que porte plutôt chaque métier ; une fois sur trois, un autre. */
const GOUT_DU_METIER: Record<MetierDeConnaisseur, Gout> = { collector: "arms", sage: "fossils", antiquary: "curiosities", cleric: "relics", mage: "curiosities" };

const populationDe = (v: VilleDesConnaisseurs) => v.mapPopulation ?? v.settlement.population;

function tirerUnConnaisseur(ville: VilleDesConnaisseurs, rang: number, graineDuMonde: number): Connaisseur {
  const graine = deriveSeed(graineDuMonde, "connaisseur", ville.id, rang);
  const rng = new SeededRng(graine);
  const metier = METIERS_DE_CONNAISSEUR[rng.nextInt(METIERS_DE_CONNAISSEUR.length)]!;
  const gout = rng.nextInt(3) === 0 ? GOUTS[rng.nextInt(GOUTS.length)]! : GOUT_DU_METIER[metier];
  const grandeVille = populationDe(ville) >= 20_000 ? 2 : 1;
  const bourseCp = Math.round((BOURSE_PO[ville.settlement.wealth] * grandeVille * (50 + rng.nextInt(101))) / 100) * 100;
  const prenom = givenName(rng);
  return { cle: `${ville.id}:${rang}`, siteId: ville.id, nom: prenom.charAt(0).toUpperCase() + prenom.slice(1), metier, gout, bourseCp, graine };
}

/**
 * Les connaisseurs du monde, à graine fixe : dans les villes grandes et riches,
 * trois au plus par ville. Un monde sans grande ville en garde deux, dans ses
 * plus grosses ; une ville seule (sans carte du monde) n'en a que si elle est grande.
 */
export function connaisseursDuMonde(villes: readonly VilleDesConnaisseurs[], graine: number): Connaisseur[] {
  const grandes = villes.filter((v) => populationDe(v) >= POPULATION_MINIMALE);
  const seule = villes.length <= 1;
  const candidates = grandes.length > 0 || seule ? grandes : [...villes].sort((a, b) => populationDe(b) - populationDe(a) || a.id.localeCompare(b.id)).slice(0, 2);
  if (candidates.length === 0) return [];
  const { min, max, villesParPersonne } = CONNAISSEURS_PAR_MONDE;
  const combien = Math.min(candidates.length * PAR_VILLE_MAX, max, Math.max(min, Math.round(villes.length / villesParPersonne)));
  const rng = new SeededRng(deriveSeed(graine, "connaisseurs"));
  const places = new Map<string, number>();
  const nes: Connaisseur[] = [];
  while (nes.length < combien) {
    // Chaque personne déjà là rend la ville suivante un peu plus probable ailleurs.
    const poids = candidates.map((v) => {
      const deja = places.get(v.id) ?? 0;
      return deja >= PAR_VILLE_MAX ? 0 : Math.max(1, Math.round((Math.sqrt(populationDe(v)) * POIDS_DE_LA_RICHESSE[v.settlement.wealth]) / (1 + deja)));
    });
    let reste = rng.nextInt(poids.reduce((a, b) => a + b, 0));
    const ville = candidates[poids.findIndex((p) => (reste -= p) < 0)]!;
    const rang = places.get(ville.id) ?? 0;
    places.set(ville.id, rang + 1);
    nes.push(tirerUnConnaisseur(ville, rang, graine));
  }
  return nes;
}

// ——— Ce qu'on en tire ———

/** La part de l'estimation qu'une personne qui s'y connaît met dans un objet, selon son goût. */
export const PART_DU_CONNAISSEUR: Record<Interet, number> = { vif: 0.9, certain: 0.75, faible: 0.5 };
/** Ce qu'ajoute chaque autre connaisseur de la ville que l'objet intéresse ; deux au plus se le disputent. */
export const SURENCHERE = 0.1;
const RIVAUX_MAX = 2;
/** Une bourse vidée se refait en un mois. */
export const JOURS_POUR_REFAIRE_SA_BOURSE = 30;

export function bourseDuJour(c: Pick<ConnaisseurConnu, "bourseCp" | "depenseCp" | "jour">, jour: number): number {
  const regagne = Math.floor((c.bourseCp * Math.max(0, jour - c.jour)) / JOURS_POUR_REFAIRE_SA_BOURSE);
  return Math.max(0, c.bourseCp - Math.max(0, c.depenseCp - regagne));
}

/** Après un achat (ou une vente, montant négatif) : ce qui manque à sa bourse, compté d'aujourd'hui. */
export function depenser<C extends Pick<ConnaisseurConnu, "bourseCp" | "depenseCp" | "jour">>(c: C, montantCp: number, jour: number): C {
  return { ...c, depenseCp: Math.max(0, c.bourseCp - bourseDuJour(c, jour) + montantCp), jour };
}

export type RaisonDeLOffre = "gout" | "rivalite" | "bourse" | "tiede";
export type OffreDeConnaisseur = { offreCp: number; raison: RaisonDeLOffre } | { refus: "interdit" | "bourse_vide" };

/**
 * Ce qu'offre une personne qui s'y connaît. `rivaux` : les goûts des autres
 * connaisseurs de la ville que le personnage a rencontrés. `magieInterdite` :
 * la loi du lieu bannit la magie (V4-87) ; personne n'achète au grand jour.
 */
export function offreDuConnaisseur(p: {
  estimation: Estimation;
  gouts: readonly Gout[];
  gout: Gout;
  bourseCp: number;
  rivaux: readonly Gout[];
  facteur?: number;
  magieInterdite?: boolean;
}): OffreDeConnaisseur {
  if (p.magieInterdite) return { refus: "interdit" };
  if (p.bourseCp < 100) return { refus: "bourse_vide" };
  const interet = interetPour(p.gout, p.gouts);
  const disputes = interet === "faible" ? 0 : Math.min(RIVAUX_MAX, p.rivaux.filter((g) => interetPour(g, p.gouts) !== "faible").length);
  if (p.estimation === "inestimable") return { offreCp: arrondi(p.bourseCp), raison: "bourse" };
  // Jamais au-dessus de l'estimation : racheter à l'un pour revendre à l'autre ne rapporte rien.
  const voulu = arrondi(p.estimation * Math.min(1, (PART_DU_CONNAISSEUR[interet] + SURENCHERE * disputes) * (p.facteur ?? 1)));
  if (voulu > p.bourseCp) return { offreCp: arrondi(p.bourseCp), raison: "bourse" };
  return { offreCp: voulu, raison: disputes > 0 ? "rivalite" : interet === "faible" ? "tiede" : "gout" };
}

/** À la pièce d'or près au-dessus de dix, à la pièce d'argent en dessous : personne ne compte un objet magique en cuivre. */
function arrondi(cp: number): number {
  const pas = cp >= 1_000 ? 100 : 10;
  return Math.max(pas, Math.floor(cp / pas + 1e-9) * pas);
}

/**
 * Ce qu'un marchand ordinaire donne d'un objet magique. Il n'y voit souvent
 * qu'une arme ordinaire (`null` : l'appelant garde le prix de la base) ; sinon
 * il en offre une misère, entre 5 et 15 % de l'estimation. La part est tirée
 * par objet et par lieu : elle ne laisse pas retrouver l'estimation.
 */
export function miseDUnMarchand(p: { estimation: Estimation; aUneBase: boolean; graine: number; objet: string; lieu: string }): number | null {
  const rng = new SeededRng(deriveSeed(p.graine, "marchand-ordinaire", p.objet, p.lieu));
  const aveugle = rng.nextInt(100) < 40;
  const pourMille = 50 + rng.nextInt(101);
  if (p.aUneBase && aveugle) return null;
  // Un artefact, pour qui ne sait pas : une belle vieillerie.
  return arrondi(((p.estimation === "inestimable" ? 1_000_00 : p.estimation) * pourMille) / 1_000);
}

// ——— Ce qu'il a, ce qu'il cherche ———

/** Le mois du tirage de ce qu'il a à vendre. */
export const moisDuJour = (jour: number): number => Math.floor((jour - 1) / 30);
const CHANCE_DE_VENDRE = 35;

/** A-t-il quelque chose à vendre ce mois-ci ? Rarement (un connaisseur garde). */
export function vendCeMois(graine: number, mois: number): boolean {
  return new SeededRng(deriveSeed(graine, "a-vendre", mois)).nextInt(100) < CHANCE_DE_VENDRE;
}

/** Personne ne cède une pièce légendaire, ni n'en promet une. */
const CESSIBLES: ReadonlySet<string> = new Set<Rarete>(["common", "uncommon", "rare", "very_rare"]);
export function estCessible(piece: Pick<PieceRare, "rarete">): boolean {
  return CESSIBLES.has(lireRarete(piece.rarete) ?? "");
}

/** Il vend au-dessus de l'estimation ; une pièce cherchée exprès coûte plus encore. */
export const PART_A_LA_VENTE = { reserve: 1.2, commande: 1.5 } as const;
export function prixDUnePiece(piece: PieceRare, provenance: keyof typeof PART_A_LA_VENTE, facteur = 1): number | null {
  const estimation = estimationDe(piece);
  return typeof estimation === "number" ? arrondi(estimation * PART_A_LA_VENTE[provenance] * facteur) : null;
}

const RECHERCHE: Record<"common" | "uncommon" | "rare" | "very_rare", { jours: number; chance: number }> = {
  common: { jours: 7, chance: 95 },
  uncommon: { jours: 14, chance: 80 },
  rare: { jours: 30, chance: 55 },
  very_rare: { jours: 60, chance: 30 },
};

/** Commander une pièce : le délai, et si elle sera trouvée (tiré tout de suite, dit au jour venu). `null` : personne n'en promet une. */
export function passerCommande(p: { piece: PieceRare; graine: number; jour: number }): { piece: PieceRare; jour: number; pretLe: number; trouvee: boolean } | null {
  const rarete = lireRarete(p.piece.rarete);
  if (rarete === null || !(rarete in RECHERCHE)) return null;
  const { jours, chance } = RECHERCHE[rarete as keyof typeof RECHERCHE];
  const rng = new SeededRng(deriveSeed(p.graine, "commande", p.piece.cle, p.jour));
  const delai = Math.max(1, Math.round((jours * (75 + rng.nextInt(51))) / 100));
  return { piece: p.piece, jour: p.jour, pretLe: p.jour + delai, trouvee: rng.nextInt(100) < chance };
}

// ——— La porte ———

/** Une ville qui le connaît et le méprise, ou qui le craint, lui ferme cette porte (specs/reputation.md §5). */
export function porteOuverte(reputation: { bande: string; humeur: string } | null): boolean {
  if (!reputation || reputation.bande === "on_en_parle") return true;
  return reputation.humeur !== "meprise" && reputation.humeur !== "craint";
}

// ——— La phrase ———

const texteDe = (phrase: string) => normalizeForMatching(phrase).replace(/[’`]/g, "'");
const QUI = "(?:collectionneu(?:r|se)s?|connaisseu(?:r|se)s?|antiquaires?|marchand(?:e|s|es)? d'art|(?:quelqu'un|une personne|des gens|qui) (?:qui )?(?:s'y connai\\w+|achete\\w*|estime\\w*|collectionne\\w*)[^.?!]*\\b(?:magiques?|reliques?|curiosites?|raret\\w+|fossiles?)|expert(?:e|s|es)? en (?:objets? magiques?|reliques?|curiosites?|antiquites?|fossiles?))";
const CHERCHER = new RegExp(`\\b(?:cherch\\w*|trouv\\w*|demand\\w*|renseign\\w*|connai\\w*|ou (?:est|vit|habite|trouver)|y a-t-il|rencontrer|voir)\\b[^.?!]*\\b${QUI}`);
/** « Je cherche un collectionneur », « qui achète des objets magiques ici ? » */
export function chercheUnConnaisseur(phrase: string): boolean {
  const t = texteDe(phrase);
  return CHERCHER.test(t) || new RegExp(`^(?:qui|ou)\\b[^.?!]*\\b(?:achete\\w*|estime\\w*|vend\\w*)\\b[^.?!]*\\bobjets? magiques?`).test(t);
}

const RETOURNER = /\b(retourne\w*|reviens|revenir|vais (?:voir|chez)|rends? visite|passe (?:voir|chez)|chez|frappe (?:chez|a la porte))\b/;
/** « Je retourne chez Maelis » : lequel des connaisseurs connus de la ville. */
export function retourneChez<C extends { nom: string }>(phrase: string, connus: readonly C[]): C | null {
  const t = texteDe(phrase);
  if (!RETOURNER.test(t)) return null;
  return connus.find((c) => new RegExp(`\\b${texteDe(c.nom).replace(/[^a-z0-9 '-]/g, "")}\\b`).test(t)) ?? null;
}

const ESTIMER = /(?<!l')\b(estime[rsz]?|estimons|evalue[rsz]?|evaluons|expertise[rsz]?)\b|\b(que|combien|ce que) (?:peut )?(?:bien )?(?:vaut|valoir|vaudrait)\b|\bcombien vaut\b|\bla valeur (?:de|du|d')/;
/** « J'estime la valeur de la cape », « combien vaut cette baguette ? » */
export function demandeUneEstimation(phrase: string): boolean {
  return ESTIMER.test(texteDe(phrase));
}

const COMMANDER = /\b(?:passe commande|commande(?:r|s)?|trouve[rz]?[- ](?:moi|nous)|me (?:trouver|procurer|chercher|denicher)|cherche[rz]?[- ]moi|procure[rz]?[- ]moi)\b/;
/** « Je commande une cape de protection » : `true` si la phrase passe commande. */
export function passeUneCommande(phrase: string): boolean {
  return COMMANDER.test(texteDe(phrase));
}

// ——— Ce que l'écran en montre ———

/** Mots et nombres déjà faits par le serveur. L'estimation n'y est que si le personnage la sait (règle 5). */
export interface ObjetsRaresVue {
  objets: {
    id: string;
    label: string;
    qty: number;
    /** `a_chercher` : il peut essayer ; `ignoree` : il a essayé, en vain. */
    estimation: Estimation | "a_chercher" | "ignoree";
    /** Ce qu'on en donne ici, pour un seul ; `null` : personne n'en veut. */
    offreCp: number | null;
    raison: string | null;
    phraseEstimer: string | null;
    phraseVendre: string | null;
  }[];
  connaisseurs: {
    cle: string;
    nom: string;
    /** « antiquaire, le goût des armes ». */
    portrait: string;
    piece: { label: string; prixCp: number; phrase: string } | null;
    commande: { label: string; etat: "attente" | "prete" | "introuvable"; prixCp: number | null; phrase: string | null } | null;
    /** Le début d'une phrase de commande, à finir ; `null` tant qu'il cherche déjà une pièce. */
    phraseCommander: string | null;
  }[];
  /** Ceux de la ville déjà rencontrés, qui ne sont pas là. */
  aRevoir: { nom: string; phrase: string }[];
  /** Demander où trouver quelqu'un qui s'y connaît ; `null` : il y en a un ici, ou personne à qui demander. */
  phraseChercher: string | null;
}
