import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { formeDeSociete, villeDuPresent } from "./groupes";
import { usagesDeLIntime } from "./intime";
import { VIE_DE_REFERENCE } from "./longevite";
import { parenteDeLaVille, type Parente, type VilleDeParente } from "./parente";

/**
 * V4-328 (`specs/societes.md` §4.12) — la parenté lue sur la page d'une ville.
 * Elle passe par les mêmes tables que l'histoire (`history/sim/parente.ts`) ;
 * la page n'en garde que ce qu'elle ne saurait pas retrouver.
 *
 * Module PUR.
 */
type Page = Pick<SettlementBlockData, "population" | "wealth" | "trades" | "peoples" | "history_present" | "kinship">;

/** La page lue comme une ville à maisons ; `null` : la parenté de ce monde est restée simple. `emprise` : l'agrégat `grip` du jour. */
export function villeDeParenteDeLaPage(s: Page, emprise = 0): VilleDeParente | null {
  const h = s.history_present;
  const usages = usagesDeLIntime(h);
  if (!h?.kinship || !usages) return null;
  const v = villeDuPresent(s, emprise);
  const a = (cle: string) => v.institutions.some((x) => x.cle === cle);
  const premier = v.peuples[0]?.cle;
  return {
    couple: usages.couple,
    valeurs: v.valeurs,
    forme: formeDeSociete(v),
    population: s.population,
    pauvre: s.wealth === "modeste",
    classes: v.classes,
    terre: h.kinship.land ?? "enough",
    hommesAuLoin: h.kinship.away === true,
    affamee: h.kinship.hungry === true,
    armeeDeMetier: v.traces.has("standing_army"),
    ecole: a("school"),
    guildes: a("craft_guilds") || a("merchant_guild"),
    temple: a("temple_order"),
    ...(h.kinship.laws ? { lois: h.kinship.laws } : {}),
    ...(h.kinship.owners !== undefined ? { possedants: h.kinship.owners / 100 } : {}),
    vie: h.species?.find((e) => e.people === premier)?.lifespan ?? VIE_DE_REFERENCE,
  };
}

/** La parenté de la ville au présent du jeu, les axes écrits par le MJ l'emportant ; `null` : ce monde n'en a pas, tout y reste comme avant. */
export function parenteDeLaPage(s: Page, emprise = 0): Parente | null {
  const v = villeDeParenteDeLaPage(s, emprise);
  return v && parenteDeLaVille(v, s.kinship);
}
