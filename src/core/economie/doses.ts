import { SeededRng } from "../dice/rng";
import { cleDeLaDose } from "../nature/prise";
import { SUBSTANCES } from "../nature/substances";
import type { TradeOfferEntry } from "../rules/tradeIntent";
import { deriveSeed } from "../worldgen/seed";

/**
 * V4-218 — les doses que vend une fumerie, ou quelqu'un qui revend. Elles
 * suivent le cours local des drogues (loi, taxe, marché noir), et la marchandise
 * change d'une semaine à l'autre. Module PUR.
 */
export const PREFIXE_DE_DOSE = "dose:";
/** L'opium se trouve toujours ; le reste tourne. */
const TOUJOURS = "opium";
const AUTRES_PAR_SEMAINE = 4;

export interface DoseConnue {
  substance: string;
  nom: string;
  prixCp: number;
}

export function dosesAVendre(p: { connues: readonly DoseConnue[]; siteId: string; jour: number; /** Le cours local, marchandage compris. */ facteur: number }): TradeOfferEntry[] {
  const vendables = p.connues.filter((d) => SUBSTANCES.some((s) => s.key === d.substance && s.family === "drugs" && s.kind !== "magic"));
  const rng = new SeededRng(deriveSeed(Math.floor(p.jour / 7), "doses-de-la-semaine", p.siteId));
  const tirees = vendables
    .filter((d) => d.substance !== TOUJOURS)
    .map((d) => ({ d, n: rng.nextInt(1_000_000) }))
    .sort((a, b) => a.n - b.n)
    .slice(0, AUTRES_PAR_SEMAINE)
    .map((x) => x.d);
  return [...vendables.filter((d) => d.substance === TOUJOURS), ...tirees].map((d) => ({
    id: `${PREFIXE_DE_DOSE}${d.substance}`,
    label: `Une dose : ${d.nom.toLowerCase()}`,
    terms: [`dose de ${d.nom}`, `dose d'${d.nom}`, `doses de ${d.nom}`, `doses d'${d.nom}`, d.nom],
    priceCp: Math.max(1, Math.round(d.prixCp * p.facteur)),
    ruleKey: cleDeLaDose(d.substance),
  }));
}
