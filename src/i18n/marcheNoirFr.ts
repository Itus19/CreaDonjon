import type { MetierDuMilieu } from "@/src/core/economie/memoire";
import { formatCpFr } from "@/src/i18n/fr";

/** V4-88 — les mots du marché noir, tous écrits ici : l'IA ne fait que les raconter. */

const METIER_FR: Record<MetierDuMilieu, string> = {
  fence: "une personne qui recèle",
  smuggler: "une personne qui passe en contrebande",
  broker: "une personne qui met en affaires",
};

const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Le texte de sa page du wiki, à sa découverte : ce que le personnage vient d'apprendre, rien de plus. */
export const descriptionDuMilieuFr = (metier: MetierDuMilieu, ville: string | null): string =>
  `${majuscule(METIER_FR[metier])}${ville ? ` à ${ville}` : ""}. Vend et reprend, sous le manteau, ce que la loi du lieu interdit ou renchérit.`;

/** La même réponse que la recherche échoue ou qu'il n'y ait rien à trouver. */
const RIEN = "Le personnage pose ses questions, et ne trouve personne qui vende sous le manteau.";

export const NOIR_FR = {
  rien: RIEN,
  deja: "Le personnage a déjà posé assez de questions sur le marché noir pour aujourd'hui : insister attirerait l'attention.",
  rencontre: (nom: string, metier: MetierDuMilieu) => `On conduit discrètement le personnage à ${nom}, ${METIER_FR[metier]}.`,
  retour: (nom: string) => `Le personnage retrouve ${nom}, à l'écart des regards.`,
  dejaLa: (nom: string) => `${nom} est là, et vend sous le manteau.`,
  aVendre: (nom: string, offres: readonly { label: string; priceCp: number }[]) =>
    offres.length > 0 ? `${nom} propose : ${offres.map((o) => `${o.label.charAt(0).toLowerCase()}${o.label.slice(1)} ${formatCpFr(o.priceCp)}`).join(", ")}.` : `${nom} n'a rien à vendre en ce moment : le commerce est libre ici.`,
  vuEnAffaires: "Quelqu'un a vu l'échange, et la garde est prévenue.",
  vuSansSuite: "Quelqu'un a vu l'échange, mais ici la garde ferme les yeux.",
  saisie: (lots: readonly string[]) => `La garde saisit la marchandise interdite : ${lots.join(", ")}.`,
  // La porte d'une ville.
  cache: "Le personnage cache ce qu'il porte : à la prochaine porte, il ne déclarera rien.",
  porteLibre: "À la porte de la ville, la garde laisse passer le personnage sans fouiller ce qu'il porte, qui est interdit ici.",
  porteCachee: "À la porte de la ville, la garde fouille le personnage et ne trouve rien : la marchandise interdite passe.",
  portePrise: (lots: readonly string[]) => `À la porte de la ville, la garde trouve sur le personnage ce que la loi d'ici interdit : ${lots.join(", ")}.`,
  peageEvite: "À la porte de la ville, le personnage passe avec ses marchandises sans rien déclarer : personne ne lui réclame le péage.",
  peageTrahi: "À la porte de la ville, la garde découvre que le personnage passe des marchandises sans les déclarer.",
};

/** Ce qu'on retient du personnage, sans sujet : « Edran a été pris à… ». */
export const TRACE_FR = { trafic: "a été vu en train de trafiquer au marché noir", porte: "a été pris à passer de la contrebande à la porte de la ville" };

export const PHRASE_CHERCHER_LE_NOIR_FR = "Je cherche le marché noir";
export const phraseRevoirLeContactFr = (nom: string): string => `Je retourne voir ${nom}`;
