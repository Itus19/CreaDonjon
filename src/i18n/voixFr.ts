import { phraseDeLaNouvelle } from "../core/worldgen/nouvelles";
import type { Biais, Effet, SujetInterdit, VersionParLaVoix, Voix } from "../core/worldgen/voix";

/**
 * V4-346 (`specs/societes.md` §9.4) — la phrase d'un fait, dite par une voix :
 * la phrase de la nouvelle (`phraseDeLaNouvelle`, inchangée), avec qui la dit
 * et une tournure par biais.
 */

/** Qui la dit, en tête de phrase. */
export const BOUCHE_DE_LA_VOIX: Readonly<Record<Voix, string>> = {
  crier: "Le crieur annonce",
  sermon: "Au prêche, on dit",
  market: "Au marché, on raconte",
  pedlars: "Un colporteur raconte",
  letters: "Une lettre dit",
  placards: "Un placard, sur un mur, dit",
  stage: "Sur les tréteaux, on joue",
};

/** La tournure du biais, selon que le fait sert le pouvoir, le blesse, ou rien. */
const TOURNURE: Readonly<Record<Exclude<Biais, "plain" | "silent">, Readonly<Record<Effet, string>>>> = {
  official: { serves: ", grâce à ceux qui nous gouvernent", wounds: ", mais rien qui doive inquiéter : le pouvoir y veille", none: ", et le pouvoir y veille" },
  pious: { serves: " : les dieux l'ont voulu", wounds: " : c'est un châtiment des dieux", none: " : c'est un signe" },
  hostile: { serves: ", à ce qu'ils prétendent", wounds: ", et ceux qui gouvernent en sont coupables", none: ", et ceux qui gouvernent se gardent bien d'en parler" },
};

/** V4-347 — une phrase déjà entière (le présent de l'histoire, une cause contestée), mise dans la bouche d'une voix. */
export function phraseDansLaBouche(phrase: string, d: Pick<VersionParLaVoix, "voix" | "biais" | "interet">): string {
  const tournure = d.biais === "plain" || d.biais === "silent" ? "" : TOURNURE[d.biais][d.interet.pouvoir];
  return `${BOUCHE_DE_LA_VOIX[d.voix]} : « ${phrase.replace(/[.\s]+$/, "")}${tournure}. »`;
}

/** V4-347 — une ville prise : chaque camp la dit à sa façon ; loin, on la dit telle quelle. */
export function phraseDeLaDefaite(p: { ville: string; vainqueur: string; camp: "perdue" | "gagnee" | "ailleurs"; dite: VersionParLaVoix }): string {
  const { biais, voix, version } = p.dite;
  const tournure = biais === "plain" || biais === "official" || biais === "silent" ? "" : TOURNURE[biais][p.dite.interet.pouvoir];
  const dit =
    biais === "official" && p.camp === "perdue"
      ? `nos troupes se sont repliées en bon ordre de ${p.ville}`
      : biais === "official" && p.camp === "gagnee"
        ? `${p.ville} est à nous, et l'ennemi fuit sur toutes les routes`
        : version === "exageree"
          ? `${p.ville} est tombée, et l'armée qui la gardait est détruite : ${p.vainqueur} la tient`
          : version === "attenuee"
            ? `${p.ville} serait passée à ce pays : ${p.vainqueur}, sans grand combat`
            : `${p.ville} est tombée ; ce pays la tient désormais : ${p.vainqueur}`;
  return `${BOUCHE_DE_LA_VOIX[voix]} : « ${dit}${tournure}. »`;
}

/** V4-347 — ce que dit tout bas qui lui fait confiance, là où l'on ne parle pas ainsi en public. `tu` : le pouvoir l'interdit. */
export const phraseEnConfidence = (p: { ville: string; phrase: string; tu: boolean }): string => `Entre nous, voici ce qui s'est vraiment passé à ${p.ville} : ${p.phrase.replace(/[.\s]+$/, "")}.${p.tu ? " Ne le répète pas en public : ici, c'est puni." : ""}`;

/** V4-347 — ce que les groupes de la ville font dire (§9.7). */
export const PHRASE_DU_GROUPE: Readonly<Record<"placards" | "sermon" | "stage", (dit: string) => string>> = {
  placards: (dit) => `Dans la nuit, on a collé un placard sur un mur : « ${dit} »`,
  sermon: (dit) => `Au prêche, on s'en prend au pouvoir : « ${dit} »`,
  stage: (dit) => `Le pouvoir paie la fête du jour (${dit}) : sur les tréteaux, on joue sa gloire.`,
};

/** Les six sujets, tels que l'écran et le récit les nomment. */
export const SUJET_TU_FR: Readonly<Record<SujetInterdit, string>> = {
  ruler: "ce qui touche à qui gouverne",
  succession: "la succession",
  defeat: "les défaites",
  famine: "la disette",
  faith: "la foi",
  proscribed: "les proscrits",
};

/** La phrase entendue ; `null` quand la voix n'en dit rien. */
export function phraseParLaVoix(p: { ville: string; phrase: string; autreVille: string | null; dite: VersionParLaVoix }): string | null {
  const { biais, version, voix, interet } = p.dite;
  if (biais === "silent") return null;
  const rumeur = phraseDeLaNouvelle({ ville: p.ville, phrase: p.phrase, version, autreVille: p.autreVille });
  // « Une rumeur arrive de X : « … ». » devient « {bouche}, venu de X : « …{tournure}. » »
  const m = /^Une rumeur arrive de (.+?) : « (.+)\. »$/.exec(rumeur);
  const lieu = m?.[1] ?? p.ville;
  const dit = m?.[2] ?? p.phrase;
  const tournure = biais === "plain" ? "" : TOURNURE[biais][interet.pouvoir];
  return `${BOUCHE_DE_LA_VOIX[voix]}, de ${lieu} : « ${dit}${tournure}. »`;
}
