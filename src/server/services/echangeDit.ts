import type { TradeMissing } from "@/src/core/rules/trade";
import { fait, type FaitNarrable, type Ref } from "@/src/core/plume/fait";
import { formatCpFr } from "@/src/i18n/fr";

/**
 * V4-315 — Un échange en faits typés. Le prix exact, ce qui manque et l'ardoise
 * restent dans la ligne ; la plume raconte le geste (V4-319), le marchandage et
 * ce qui explique le prix. PUR : rien n'est lu ni écrit ici.
 */
export function echangeDit(e: {
  acteur: Ref;
  /** « à Maelis », avec son espace devant, ou vide. */
  aQui: string;
  direction: "buy" | "sell" | "give" | "settle";
  label: string;
  qty: number;
  priceCp: number | null;
  status: "settled" | "short" | "tab";
  missing: readonly TradeMissing[];
  bourseCp: number;
  raisonDuPrix: string | null;
}): { facts: string[]; types: FaitNarrable[] } {
  const { acteur: { nom: who }, aQui: to, label, status } = e;
  const price = e.priceCp === null || e.priceCp === 0 ? "" : formatCpFr(e.priceCp);
  const lignes: string[] = [];
  if (status === "short") {
    for (const line of e.missing) {
      if (line.kind === "coins") {
        const cost = price ? ` (${price})` : "";
        lignes.push(
          e.bourseCp > 0
            ? `${who} tend ${formatCpFr(e.bourseCp)}${to} ; il manque ${formatCpFr(line.missingCp)} pour ${label}${cost}. Rien n'est payé.`
            : `${who} n'a aucune pièce pour payer ${label}${cost}${to}. Rien n'est payé.`
        );
      } else {
        lignes.push(e.qty > 1 ? `${who} n'a pas ${label} sur soi. Rien n'est échangé.` : `${who} n'a plus ${label} sur soi. Rien n'est échangé.`);
      }
    }
  } else if (status === "tab") {
    lignes.push(`${who} prend ${label}${to}, sur l'ardoise${price ? ` (${price})` : ""}. Rien n'est payé pour l'instant.`);
  } else {
    const forPrice = price ? ` pour ${price}` : "";
    if (e.direction === "settle") lignes.push(`${who} règle l'ardoise${to} : ${price}. C'est payé, plus rien n'est dû ici.`);
    else if (e.direction === "buy") lignes.push(`${who} achète ${label}${to}${forPrice}. C'est payé.`);
    else if (e.direction === "sell") lignes.push(`${who} vend ${label}${to}${forPrice}. C'est payé.`);
    else lignes.push(`${who} donne ${label}${to}.`);
  }
  const types: FaitNarrable[] = [];
  const facts = [
    ...lignes.map((texte) => fait(types, { sorte: "echange", acteur: e.acteur, moyen: { cle: e.direction, nom: label }, issue: status === "short" ? "echec" : "reussite", ...(e.priceCp === null ? {} : { mesures: { pc: e.priceCp } }), texte })),
    ...(e.raisonDuPrix ? [fait(types, { sorte: "prix_explique", texte: e.raisonDuPrix })] : []),
  ];
  return { facts, types };
}
