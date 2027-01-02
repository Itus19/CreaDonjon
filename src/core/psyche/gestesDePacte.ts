import { normalizeForMatching } from "@/src/core/linker/normalize";
import { GESTES_DE_PACTE_FR, type GesteDePacte } from "@/src/i18n/pacteFr";
import { lecteurDeGestes } from "./gestesDuTour";

/** V5-35 — signer, demander davantage ou rompre, par le même lecteur prudent que les autres gestes : « je ne signe pas de pacte » n'en est pas un. Module PUR. */
const lire = lecteurDeGestes(GESTES_DE_PACTE_FR);
const aPlat = (texte: string): string => normalizeForMatching(texte).replace(/[^a-z0-9]+/g, " ").trim();

/** Le premier geste de pacte de la phrase. */
export const gesteDePacteDansLaPhrase = (phrase: string): GesteDePacte | null => lire(phrase)[0]?.geste ?? null;

/** « un pacte avec Vorath », « avec la puissance d'ici », ou un pacte tout court ; un pacte avec quelqu'un d'autre n'en est pas un. */
export function signeAvecElle(phrase: string, puissance: string): boolean {
  const avec = / (?:pacte) avec (.+)/.exec(` ${aPlat(phrase)}`)?.[1];
  if (avec === undefined) return true;
  const mots = aPlat(puissance).split(" ").filter((m) => m.length > 2);
  return mots.some((m) => ` ${avec} `.includes(` ${m} `)) || /^(elle|lui|(la|cette) puissance|(le|ce) (dragon|fielon|mage|gardien|seigneur)|l archimage)\b/.test(avec);
}
