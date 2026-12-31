import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { conditionDe, graineDeLaCondition, type Aisance } from "../worldgen/condition";
import { jugementPropre, porteSesValeurs } from "../worldgen/coutumes";
import { portesDuSoin } from "../worldgen/finances";
import { villeQuiSoigneDeLaPage } from "../worldgen/financesEnVille";
import { usagesDeLIntime } from "../worldgen/intime";
import { magieCouranteDeLaVille } from "../worldgen/savoirs";
import { savoirsDeLaPage } from "../worldgen/savoirsEnVille";
import { rangDeValeur } from "../worldgen/valeurs";
import type { ParenteDuFoyer } from "./family";
import { partDesMortsJeunes, type NaissancesDeLaVille } from "./naissances";

/**
 * V4-387 — ce que la page d'une ville dit des naissances. Seulement là où la
 * parenté vit (`parenteDuFoyer`) : ailleurs, les foyers d'avant ne bougent pas.
 * Module PUR.
 */

/** Un temple rend-il des enfants par un rite ? Le réglage est copié sur la page avec les faits de la parenté. */
export function naissancesDeLaVille(ville: SettlementBlockData, parente: ParenteDuFoyer): NaissancesDeLaVille {
  const h = ville.history_present;
  const portes = portesDuSoin(villeQuiSoigneDeLaPage(ville)).filter((s) => s.porte !== "kin");
  const lit = savoirsDeLaPage(ville);
  // Le savoir haut (§8) ET le soin présent (§7) : la ville où l'on a moins d'enfants, et où on les garde.
  const instruite = lit !== null && (lit.lettres === "many" || (lit.lettres === "trades" && lit.ecole)) && portes.length > 0;
  const v = parente.valeurs;
  const facon = h?.species?.find((e) => e.people === (h.ancestry?.peoples ?? []).reduce<{ key: string; share: number } | null>((a, b) => (a && a.share >= b.share ? a : b), null)?.key)?.births;
  return {
    instruite,
    part: partDesMortsJeunes({ misere: ville.wealth === "modeste" || h?.kinship?.hungry === true, epidemie: h?.epidemic != null, soin: portes.some((s) => s.porte !== "magic"), magie: magieCouranteDeLaVille(ville) }),
    rites: h?.kinship?.rites ?? "none",
    temple: portes.some((s) => s.porte === "temple"),
    unions: parente.parente.unions,
    enfants: parente.enfants,
    accueil: usagesDeLIntime(h)!.acceptance,
    lignage: v?.[rangDeValeur("kinship")] ?? 0,
    commerce: v?.[rangDeValeur("commerce")] ?? 0,
    servitude: (h?.bondage?.share ?? 0) > 0,
    ...(facon ? { facon } : {}),
    ...(porteSesValeurs(ville) ? { remedes: jugementPropre("prevent_birth", ville), confier: jugementPropre("entrust_child", ville) } : {}),
  };
}

/** L'aisance de la personne dont c'est le foyer : la même que partout ailleurs (`conditionDe`). */
export const aisanceDuFoyer = (ville: SettlementBlockData, archetypes: ReadonlyMap<string, string | null>) => (cle: string): Aisance =>
  conditionDe({ seed: graineDeLaCondition(ville, cle), archetype: archetypes.get(cle) ?? null }, ville).aisance;
