import type { FamilleDeDenree } from "@/src/core/economie/familles";
import type { LexiqueDesPlats } from "@/src/core/economie/plats";
import type { RaisonDePrix } from "@/src/core/economie/prix";

/** V4-85 — les mots des denrées : les ingrédients qui disent la famille d'un plat, et la raison d'un prix. */

/** Au singulier ; le pluriel en « s » ou « x » est reconnu. Les autres plats sont tenus pour du grain (pain, bouillie, tourte). */
export const LEXIQUE_DES_PLATS_FR: LexiqueDesPlats = {
  grain: ["pain", "tartine", "galette", "crêpe", "bouillie", "gruau", "porridge", "orge", "avoine", "blé", "seigle", "riz", "millet", "pâtes", "nouille", "gâteau", "biscuit", "brioche"],
  meat: [
    "viande", "bœuf", "veau", "porc", "cochon", "porcelet", "lard", "jambon", "saucisse", "saucisson", "boudin", "andouille", "andouillette", "mouton", "agneau", "chèvre", "chevreau", "volaille",
    "poulet", "poularde", "poule", "chapon", "coq", "canard", "oie", "dinde", "caille", "faisan", "perdrix", "pigeon", "gibier", "cerf", "chevreuil", "biche", "sanglier", "marcassin", "lapin",
    "lièvre", "côtelette", "rôti", "gigot", "jarret", "tripe", "rognon", "foie", "langue", "pâté", "rillettes", "terrine", "charcuterie", "abats", "moelle", "os", "œuf", "omelette", "fromage", "lait", "crème", "flan",
  ],
  fish: [
    "poisson", "truite", "saumon", "carpe", "brochet", "perche", "anguille", "morue", "cabillaud", "hareng", "maquereau", "sardine", "anchois", "thon", "sole", "bar", "lotte", "esturgeon", "friture",
    "moule", "huître", "palourde", "coquillage", "coquille", "crabe", "homard", "langouste", "écrevisse", "crevette", "calmar", "poulpe", "seiche", "fruits de mer",
  ],
  produce: [
    "légume", "navet", "carotte", "chou", "poireau", "oignon", "ail", "pomme de terre", "pommes de terre", "panais", "betterave", "radis", "céleri", "courge", "potiron", "citrouille", "épinard", "ortie",
    "salade", "laitue", "concombre", "pois", "petits pois", "fève", "lentille", "haricot", "champignon", "cèpe", "girolle", "truffe", "asperge", "artichaut", "olive", "tomate",
    "fruit", "pomme", "poire", "prune", "pruneau", "cerise", "fraise", "framboise", "mûre", "myrtille", "baie", "pêche", "abricot", "raisin", "figue", "datte", "coing", "noix", "noisette", "amande", "châtaigne", "marron", "miel", "confiture", "compote",
  ],
};

/** « de » + la famille, pour finir une phrase : « manque de sel », « regorge d'épices » ; puis avec l'article : « l'essentiel du sel ». */
const DE_LA_FAMILLE: Record<FamilleDeDenree, readonly [string, string]> = {
  grain: ["de grain", "du grain"],
  meat: ["de viande", "de la viande"],
  fish: ["de poisson", "du poisson"],
  produce: ["de fruits et de légumes", "des fruits et légumes"],
  salt: ["de sel", "du sel"],
  spices: ["d'épices", "des épices"],
  drink: ["de boissons", "des boissons"],
  timber: ["de bois", "du bois"],
  stone: ["de pierre", "de la pierre"],
  iron: ["de fer", "du fer"],
  precious: ["de métaux précieux", "des métaux précieux"],
  cloth: ["d'étoffes et de cuir", "des étoffes et du cuir"],
  craft: ["d'ouvrages fins", "des ouvrages fins"],
  luxury: ["de produits de luxe", "des produits de luxe"],
  livestock: ["de bêtes", "des bêtes"],
  remedies: ["de remèdes", "des remèdes"],
  drugs: ["de drogues", "des drogues"],
};

/** La raison d'un écart de prix, en une phrase que le récit peut reprendre, sans nommer un lieu que le personnage ne connaît pas (règle 5). */
export function raisonDePrixFr(famille: FamilleDeDenree, raison: RaisonDePrix): string {
  const [de, avecArticle] = DE_LA_FAMILLE[famille];
  switch (raison) {
    case "famine":
      return `la famine fait monter le prix ${avecArticle}`;
    case "guerre":
      return `la guerre gêne l'arrivée ${avecArticle}`;
    case "loin":
      return `l'essentiel ${avecArticle} vient de loin`;
    case "manque":
      return `la région manque ${de}`;
    case "abonde":
      return `la région regorge ${de}`;
  }
}

/** Le fait établi d'un achat dont le prix s'écarte nettement : « C'est cher ici : l'essentiel du fer vient de loin. » */
export function faitDuPrixFr(famille: FamilleDeDenree, raison: RaisonDePrix): string {
  return `${raison === "abonde" ? "C'est bon marché ici" : "C'est cher ici"} : ${raisonDePrixFr(famille, raison)}.`;
}

/** Une ligne de la carte du lieu pour le récit : pourquoi c'est cher, bon marché, ou absent. */
export function ligneDuMarcheFr(e: { famille: FamilleDeDenree; raison: RaisonDePrix; absente: boolean }): string {
  if (!e.absente) return faitDuPrixFr(e.famille, e.raison);
  return `Il n'y a plus rien à vendre ici du côté ${DE_LA_FAMILLE[e.famille][1]} : ${raisonDePrixFr(e.famille, e.raison)}.`;
}
