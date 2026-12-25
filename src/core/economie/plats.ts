import type { PriceListGroup } from "../schemas/blocks/priceList";
import { FAMILLES_DE_DENREES, type FamilleDeDenree } from "./familles";

const sansAccents = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/œ/gi, "oe").toLowerCase();

/** Les mots qui disent la famille d'un plat (le lexique français est passé par l'appelant). */
export type LexiqueDesPlats = Partial<Record<FamilleDeDenree, readonly string[]>>;

/**
 * La famille d'une offre du Menu : une boisson est une boisson ; un plat prend
 * la famille du premier ingrédient que son nom cite (« Ragoût de mouton aux
 * navets » : la viande), au singulier ou au pluriel ; à défaut, le grain
 * (docs/economie/denrees.md §4). La nuit et « le reste » n'en ont pas.
 */
export function familleDuPlat(label: string, group: PriceListGroup, lexique: LexiqueDesPlats): FamilleDeDenree | null {
  if (group === "drinks") return "drink";
  if (group !== "starters" && group !== "mains" && group !== "desserts") return null;
  const texte = ` ${sansAccents(label).replace(/[^a-z0-9]+/g, " ")} `;
  let trouvee: FamilleDeDenree = "grain";
  let premier = Infinity;
  for (const f of FAMILLES_DE_DENREES) {
    for (const mot of lexique[f] ?? []) {
      const m = sansAccents(mot);
      for (const forme of [m, `${m}s`, `${m}x`]) {
        const ou = texte.indexOf(` ${forme} `);
        if (ou >= 0 && ou < premier) {
          premier = ou;
          trouvee = f;
        }
      }
    }
  }
  return trouvee;
}
