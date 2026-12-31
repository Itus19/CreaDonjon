/**
 * V4-212 : la phrase que l'onglet Atelier envoie au fil du solo pour travailler à un ouvrage en cours. Le lexique
 * fermé de la fabrication (`lireFabrication`, ADR 0145) la lit : « continue le travail sur l'ouvrage … pendant N
 * jours » ou « … jusqu'au bout ». Le moteur retrouve l'ouvrage par son nom.
 */
export function phraseDeTravail(nomDeLOuvrage: string, jours: number): string {
  const duree = Number.isFinite(jours) ? `pendant ${jours} jour${jours > 1 ? "s" : ""}` : "jusqu'au bout";
  return `Je continue le travail sur l'ouvrage ${nomDeLOuvrage} ${duree}.`;
}

/** V4-408 : « Je fabrique Épée longue en acier, acérée, pendant 1 jour. » : la matière et les traits choisis à l'écran. */
export const phraseDeFabrication = (base: string, matiere: string, traits: readonly string[]): string => `Je fabrique ${[`${base} ${matiere}`, ...traits].join(", ")}, pendant 1 jour.`;

/** V4-408 : la commande à un atelier de la ville, et son retrait. */
export const phraseDeCommande = (base: string, matiere: string, traits: readonly string[]): string => `Je commande à l'atelier ${[`${base} ${matiere}`, ...traits].join(", ")}.`;
export const PHRASE_DE_RETRAIT = "Je vais chercher ma commande.";
