import { phraseDeLaNouvelle } from "../core/worldgen/nouvelles";
import type { Biais, Effet, VersionParLaVoix, Voix } from "../core/worldgen/voix";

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
