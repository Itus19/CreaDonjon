import { TRACES } from "@/src/core/worldgen/reponses";
import type { Keeper, LangueDeLEcrit, Lettres, PerteDeSavoir, Porteur, Savoir } from "@/src/core/worldgen/savoirs";

/**
 * V4-343 (`specs/societes.md` §8.3) — qui tient un savoir, qui lit, et dans
 * quelle langue, en français. Un savoir gardé se dit **sans se livrer** : la
 * phrase dit qu'il y a un secret et qui le garde, jamais ce qu'il contient ni
 * comment il se fait.
 */

export const KEEPER_FR: Readonly<Record<Keeper, string>> = {
  state: "c'est un savoir d'État, que le pouvoir garde et ne donne qu'à qui il choisit",
  guild_secret: "la guilde en garde le secret, et on ne l'apprend qu'en y étant reçu·e",
  clergy: "le clergé le tient, et il passe de temple en temple",
  people: "un peuple venu d'ailleurs le tient, et le garde entre les siens",
  trade: "le métier qui en vit l'apprend à ses apprentis",
  everyone: "tout le monde ou presque en sait quelque chose",
};

/** « Beau métal : la guilde en garde le secret… » */
export function phraseDuSavoir(s: Savoir, k: Keeper): string {
  return `${TRACES[s].nom} : ${KEEPER_FR[k]}.`;
}

export const LETTRES_FR: Readonly<Record<Lettres, string>> = {
  none: "Personne n'y lit ni n'y écrit.",
  few: "Seuls le clergé ou les scribes y lisent.",
  trades: "Qui commerce et qui a un métier y lit ses comptes et ses contrats.",
  many: "Beaucoup y lisent : l'école y apprend les lettres.",
};

export const LANGUE_DE_L_ECRIT_FR: Readonly<Record<LangueDeLEcrit, string>> = {
  people: "On y écrit dans la langue de tous les jours.",
  state: "On y écrit dans la langue savante de l'État, que le peuple ne parle pas.",
  faith: "On y écrit dans la langue de la foi, que seuls les clercs savent.",
};

/** V4-344 — par qui un savoir est arrivé. */
export const PORTEUR_FR: Readonly<Record<Porteur, string>> = {
  exile: "des gens chassés de chez eux l'ont apporté",
  captives: "des captifs de guerre l'ont apporté",
  marriage: "il est venu avec une union entre deux maisons",
  pact: "il a été donné par un pacte",
  school: "on est venu l'apprendre à l'école",
  conquest: "les vainqueurs l'ont apporté",
  temple: "il est venu de temple en temple",
};

/** V4-344 — pourquoi un savoir s'est effacé. */
export const PERTE_FR: Readonly<Record<PerteDeSavoir, string>> = {
  unused: "Il ne servait plus : ce qu'il demande manquait depuis vingt ans.",
  holders_left: "Ceux qui le tenaient sont partis, et il est parti avec eux.",
};
