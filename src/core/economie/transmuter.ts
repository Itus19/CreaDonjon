import { priceCp } from "../rules/priceList";
import { DENREES_EN_GROS, denreeEnGros, REPRISE_EN_GROS, type DenreeEnGros } from "./negoce";
import { DENREES_ALTEREES } from "./denreesAlterees";

/**
 * V5-41 (`specs/poignees-du-temps-et-de-la-matiere.md` §3) — changer une
 * denrée en une autre. La valeur de base ne monte jamais : un cinquième se
 * perd, et l'on n'obtient que des lots entiers. Aucun prix ne s'écrit ; vendre
 * passe par le comptoir ordinaire. Module PUR.
 */

const ALTEREES: ReadonlySet<string> = new Set(DENREES_ALTEREES.map((d) => d.cle));
const changeable = (cle: string): DenreeEnGros | null => {
  const d = denreeEnGros(cle);
  return d && d.famille !== "drugs" && !ALTEREES.has(cle) ? d : null;
};

/** Ces deux matières se laissent-elles changer l'une en l'autre ? Ni drogue, ni denrée altérée, ni la même. */
export const seTransmute = (m: { de: string; vers: string }): boolean => m.de !== m.vers && changeable(m.de) !== null && changeable(m.vers) !== null;

/** Les matières que l'atelier propose. */
export const MATIERES: readonly string[] = DENREES_EN_GROS.flatMap((d) => (changeable(d.cle) ? [d.cle] : []));

/** Ce que le sort prend du sac et y met ; `null` : pas de quoi faire un seul lot. `enSac` : les lots de départ qu'on porte. */
export function transmuter(p: { de: string; vers: string; livres: number; enSac: number }): { pris: number; faits: number } | null {
  const [de, vers] = [changeable(p.de), changeable(p.vers)];
  if (!de || !vers || p.de === p.vers) return null;
  const [valeur, prix] = [priceCp(de.prix), priceCp(vers.prix)];
  const auPlus = Math.min(p.enSac, Math.floor(p.livres / de.poidsLb));
  const faits = Math.floor((auPlus * valeur * REPRISE_EN_GROS) / prix + 1e-9);
  if (faits < 1) return null;
  // On ne prend que les lots qu'il faut : le reste du sac n'est pas gâché.
  return { pris: Math.ceil((faits * prix) / (valeur * REPRISE_EN_GROS) - 1e-9), faits };
}
