import { bandeDeRenommee, deformation, renommee, rumeursDuPorteur, type BandeDeRenommee, type HautFaitConnu } from "./rumeur";

/**
 * V3.2-169 (specs/reputation.md §7) — Ce que le personnage sait de sa propre
 * réputation dans une ville : seulement les rumeurs qu'il y a entendues
 * (facettes `rumour:<id>` de la ville), dans la version que la ville raconte,
 * et une renommée devinée d'après elles seules. Ni portée, ni véracité :
 * ce qui sort d'ici peut partir à l'écran (règle 5).
 */
export interface ReputationEntendue {
  bande: BandeDeRenommee;
  rumeurs: { deedId: string; version: string }[];
}

export function ceQueTuAsEntendu(
  faits: readonly HautFaitConnu[],
  p: { cityId: string; population: number; sautsDepuis: (cityId: string) => number | null; hour: number; seed: number; entendus: ReadonlySet<string> }
): ReputationEntendue {
  const entendus = faits.filter((f) => p.entendus.has(f.id));
  if (entendus.length === 0) return { bande: "inconnu", rumeurs: [] };
  // Encore vivantes : elles font la renommée devinée. Éteintes : le personnage s'en souvient quand même.
  const vivantes = rumeursDuPorteur(entendus, { holderId: p.cityId, population: p.population, sautsDepuis: p.sautsDepuis, factionId: null, hour: p.hour, seed: p.seed });
  const rumeurs = entendus.map((f) => {
    const vivante = vivantes.find((r) => r.deedId === f.id);
    const sauts = f.cityId === null || f.cityId === p.cityId ? 0 : (p.sautsDepuis(f.cityId) ?? 0);
    return { deedId: f.id, version: vivante?.version ?? deformation(f, p.cityId, sauts, p.seed).version };
  });
  return { bande: bandeDeRenommee(renommee(vivantes)), rumeurs };
}
