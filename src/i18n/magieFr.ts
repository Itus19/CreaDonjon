import type { RefusDeComposer } from "@/src/core/rules/composer";
import type { Besoin } from "@/src/core/rules/pouvoirsMagiques";

/** V5-31 — la magie composée, dite en mots : ce qui manque, ce qui ne se peut pas, et pourquoi. */

const MANQUE: Readonly<Record<Besoin, string>> = {
  tranches: "la force du sort",
  type: "le type de dégâts",
  etat: "l'état visé",
  metres: "la distance",
  niveau: "la force de la magie à défaire",
  ordre: "l'ordre à donner",
  annees: "le nombre d'années",
  matiere: "la matière de départ et celle d'arrivée",
  livres: "le poids de matière à changer",
  ciel: "le temps à appeler",
};

export function refusDeComposerFr(r: RefusDeComposer): string {
  switch (r.raison) {
    case "intention_inconnue":
      return "Ce n'est pas une intention de ces règles.";
    case "element_inconnu":
      return "Ce n'est pas un élément de ces règles.";
    case "hors_de_l_intention":
      return "Cette intention ne fait pas cela.";
    case "hors_de_l_element":
      return "Cet élément ne se plie pas à cet usage.";
    case "ne_se_melent_pas":
      return "Ces deux éléments ne se mêlent pas.";
    case "brique_absente":
      return "Aucun sort ne sait encore agir là-dessus dans ce monde.";
    case "il_manque":
      return `Il manque à ce sort : ${MANQUE[r.quoi]}.`;
    case "type_etranger":
      return "Cet élément ne blesse pas de cette façon.";
    case "etat_etranger":
      return "Cet élément n'agit pas sur cet état.";
    case "sans_degats":
      return "Cet élément n'a pas de quoi blesser, ni de quoi en protéger.";
    case "trop_loin":
      return "Le temps ne se remonte que d'un round : plus loin, ce monde ne sait pas encore revenir.";
    case "matiere_interdite":
      return "Cette matière ne se laisse pas changer.";
    case "sans_duree":
      return "Cet effet se tient dans le temps : il lui faut une durée.";
    case "duree_inutile":
      return "Cet effet a lieu d'un coup : une durée n'y change rien.";
    case "zone_impossible":
      return "Une zone prend toutes les créatures qui s'y trouvent : elle ne se combine pas avec un nombre de cibles.";
    case "cible_impossible":
      return "Ce sort ne peut pas viser cela.";
    case "jet_impossible":
      return "On n'échappe pas à ce sort de cette façon.";
  }
}

/** Au-dessus du plafond : de combien, et ce que cela demande. */
export const EFFORT_FR = {
  forcer: (de: number, dd: number) => `Ce sort dépasse de ${de} ${de > 1 ? "points" : "point"} ce que le personnage maîtrise : le forcer demande un jet de Volonté contre ${dd}.`,
  refus: (de: number) => `Ce sort dépasse de ${de} points ce que le personnage maîtrise : même en forçant, c'est trop.`,
};
