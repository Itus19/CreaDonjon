import type { AnnonceProposee } from "../rules/soloQuests";

/**
 * V3.2-112 — Le contact entre le personnage et une intrigue : découvrir un
 * de ses indices ouvre une offre de quête liée (specs/intrigues.md §8).
 *
 * L'offre est une ANNONCE (V3.2-116) : pas de donneur, le personnage a trouvé
 * la piste lui-même. Elle ne nomme personne : les noms du casting restent
 * des secrets du MJ (règles 5 et 11) ; seul le libellé de l'indice, que le
 * personnage vient de découvrir, y figure.
 *
 * Module PUR.
 */

const MARK = /^intrigue-(\d+)-[a-z0-9_]+$/;

/** La graine de l'intrigue dont vient un paragraphe d'indice (`clueSegment`), ou `null`. */
export function intrigueSeedOfSegment(segmentId: string): number | null {
  const m = MARK.exec(segmentId);
  return m ? Number(m[1]) : null;
}

const MAX_TITLE = 80;

/** L'offre de quête née d'un indice découvert : enjeu sérieux, trois étapes que la narration coche. */
export function questFromClue(clueLabel: string, cityName: string): AnnonceProposee {
  const prefix = `Une piste à ${cityName} : `;
  const label = clueLabel.trim().replace(/[.!]+$/, "");
  const room = MAX_TITLE - prefix.length;
  const title = prefix + (label.length > room ? `${label.slice(0, room - 1).trimEnd()}…` : label);
  return {
    title,
    stakes: "serieux",
    objectives: [
      { text: "Remonter la piste jusqu'à qui se cache derrière" },
      { text: "Comprendre ce qui se trame" },
      { text: "Déjouer l'affaire avant qu'elle n'aboutisse" },
    ],
  };
}
