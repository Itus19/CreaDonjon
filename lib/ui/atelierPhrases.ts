/**
 * V4-212 : la phrase que l'onglet Atelier envoie au fil du solo pour travailler à un ouvrage en cours. Le lexique
 * fermé de la fabrication (`lireFabrication`, ADR 0145) la lit : « continue le travail sur l'ouvrage … pendant N
 * jours » ou « … jusqu'au bout ». Le moteur retrouve l'ouvrage par son nom.
 */
export function phraseDeTravail(nomDeLOuvrage: string, jours: number): string {
  const duree = Number.isFinite(jours) ? `pendant ${jours} jour${jours > 1 ? "s" : ""}` : "jusqu'au bout";
  return `Je continue le travail sur l'ouvrage ${nomDeLOuvrage} ${duree}.`;
}
