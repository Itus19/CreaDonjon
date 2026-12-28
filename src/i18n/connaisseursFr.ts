import type { Estimation, RaisonDeLOffre } from "@/src/core/economie/connaisseurs";
import type { Gout, MetierDeConnaisseur } from "@/src/core/economie/memoire";
import { formatCpFr } from "@/src/i18n/fr";

/** V4-102 — les mots du marché des connaisseurs, tous écrits ici : l'IA ne fait que les raconter. */

const METIER_FR: Record<MetierDeConnaisseur, string> = {
  collector: "une personne qui collectionne",
  sage: "une personne savante",
  antiquary: "une ou un antiquaire",
  cleric: "une ou un prêtre",
  mage: "une ou un mage",
};
const METIER_COURT_FR: Record<MetierDeConnaisseur, string> = { collector: "collection privée", sage: "cabinet de savoir", antiquary: "antiquités", cleric: "trésor d'un temple", mage: "cabinet de mage" };
const GOUT_FR: Record<Gout, string> = { arms: "les armes et les armures", relics: "les reliques", fossils: "les fossiles et les restes de bêtes", curiosities: "les curiosités" };

export const portraitFr = (c: { metier: MetierDeConnaisseur; gout: Gout }): string => `${METIER_COURT_FR[c.metier]}, cherche surtout ${GOUT_FR[c.gout]}`;

/** Le texte de sa page du wiki, à sa découverte : rien de sa bourse ni de ses prix. */
export const descriptionFr = (c: { metier: MetierDeConnaisseur; gout: Gout }, ville: string | null): string =>
  `${majuscule(METIER_FR[c.metier])}${ville ? `, à ${ville}` : ""}. Achète, vend et fait chercher des objets rares ; son goût va surtout vers ${GOUT_FR[c.gout]}.`;

const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const valeurFr = (e: Estimation): string => (e === "inestimable" ? "personne ne saurait en fixer le prix" : `environ ${formatCpFr(e)}`);

export function raisonDeLOffreFr(nom: string, raison: RaisonDeLOffre): string {
  if (raison === "rivalite") return `${nom} sait que d'autres le veulent dans la ville, et monte son offre`;
  if (raison === "gout") return `${nom} connaît la valeur de cet objet`;
  if (raison === "bourse") return `C'est tout ce que contient la bourse de ${nom} en ce moment`;
  return `Ce n'est pas ce que ${nom} collectionne`;
}
export const refusFr = (nom: string, refus: "interdit" | "bourse_vide"): string => (refus === "interdit" ? `${nom} n'achète rien de magique au grand jour : la loi l'interdit ici` : `La bourse de ${nom} est vide pour l'instant`);
export const MARCHAND_AVEUGLE_FR = "Personne ici n'y voit plus qu'un objet ordinaire";
export const MARCHAND_ORDINAIRE_FR = "Personne ici ne connaît la valeur d'un tel objet";
export const PERSONNE_ICI_FR = "Personne ici pour l'acheter";

export const faitDEstimationFr = (objet: string, e: Estimation | null, sait: boolean): string => {
  if (!sait || e === null) return `Impossible de dire ce que vaut « ${objet} » : il faudrait l'avis de quelqu'un qui s'y connaît.`;
  return e === "inestimable" ? `« ${objet} » est une pièce unique : ${valeurFr(e)}.` : `« ${objet} » vaut ${valeurFr(e)}.`;
};

export const FAITS_FR = {
  nuit: "À cette heure, aucune porte de ce genre ne s'ouvre : il faudra revenir en journée.",
  personneAQuiDemander: "Il n'y a personne ici à qui demander où trouver quelqu'un qui achète des objets rares.",
  aucun: "Personne ici n'a entendu parler de quelqu'un qui achèterait des objets rares dans la région.",
  porteFermee: (nom: string) => `${nom} connaît la réputation du personnage et lui refuse sa porte.`,
  rencontre: (c: { nom: string; metier: MetierDeConnaisseur; gout: Gout }) => `On indique la porte de ${c.nom} (${portraitFr(c)}), qui reçoit le personnage et regarde ce qu'il a dans son sac.`,
  retour: (nom: string) => `${nom} reçoit de nouveau le personnage.`,
  dejaLa: (nom: string) => `${nom} est là, et s'y connaît.`,
  rumeur: (ville: string, c: { metier: MetierDeConnaisseur; gout: Gout }) => `On raconte qu'à ${ville}, ${METIER_FR[c.metier]} achète des objets rares, surtout ${GOUT_FR[c.gout]}.`,
  aVendre: (nom: string, piece: string, prix: number) => `${nom} accepterait de se défaire de « ${piece} » pour ${formatCpFr(prix)}.`,
  commandePrete: (nom: string, piece: string, prix: number) => `${nom} a trouvé la pièce commandée, « ${piece} » : elle attend, pour ${formatCpFr(prix)}.`,
  commandeRatee: (nom: string, piece: string) => `${nom} n'a pas trouvé « ${piece} ».`,
  commandeEnCours: (nom: string, piece: string, jours: number) => `${nom} cherche toujours « ${piece} » : encore ${jours} jour${jours > 1 ? "s" : ""}.`,
  commandePassee: (nom: string, piece: string, jours: number, prix: number) => `${nom} va chercher « ${piece} » : réponse dans ${jours} jour${jours > 1 ? "s" : ""}, sans promesse. Le prix, si la pièce est trouvée : ${formatCpFr(prix)}.`,
  commandeRefusee: (nom: string, piece: string) => `${nom} ne promet pas « ${piece} » : ce genre de pièce ne se commande pas.`,
  commandeInconnue: (nom: string) => `${nom} demande quelle pièce chercher : il faut la nommer.`,
};

export const phraseEstimerFr = (objet: string): string => `J'estime la valeur de : ${objet}`;
export const phraseVendreFr = (objet: string): string => `Je vends ${objet}`;
export const phraseAcheterFr = (piece: string): string => `J'achète ${piece}`;
export const phraseCommanderFr = (nom: string): string => `Je passe commande à ${nom} : `;
export const phraseRevoirFr = (nom: string): string => `Je retourne chez ${nom}`;
export const PHRASE_CHERCHER_FR = "Je cherche quelqu'un qui achète des objets magiques";
