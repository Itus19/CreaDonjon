import { distance, type Point } from "./geometry";

/** La ligne de Bourrasque : 18 m de long depuis le lanceur. */
export const PORTEE_DE_BOURRASQUE = 18;
/** Au contact, diagonale comprise (une case de 1,5 m en biais). */
const CONTACT_EN_BIAIS = 1.5 * Math.SQRT2 + 1e-9;

export type RaisonDeBourrasque = "flamme" | "gaz" | "contact";

/**
 * V4-187 — pourquoi, et vers où, un PNJ lance Bourrasque en solo ; `null` :
 * il ne la lance pas. Dans l'ordre : souffler la flamme nue que porte le
 * personnage ; chasser un gaz lancé par l'autre camp qui le couvre, lui ou
 * ses alliés (`couvreLesSiens`, `desSiens` : posé par son camp) ; repousser
 * le personnage collé à lui quand il ne frappe pas au corps à corps.
 */
export function viseeDeBourrasque(p: {
  lanceur: Point;
  pj: Point;
  flammePj: boolean;
  armeAuContact: boolean;
  gaz: readonly { centre: Point; couvreLesSiens: boolean; desSiens: boolean }[];
}): { vers: Point; raison: RaisonDeBourrasque } | null {
  const loinDuPj = distance(p.lanceur, p.pj);
  if (p.flammePj && loinDuPj <= PORTEE_DE_BOURRASQUE) return { vers: p.pj, raison: "flamme" };
  const gaz = p.gaz.find((g) => g.couvreLesSiens && !g.desSiens && distance(p.lanceur, g.centre) <= PORTEE_DE_BOURRASQUE);
  if (gaz) return { vers: gaz.centre, raison: "gaz" };
  if (!p.armeAuContact && loinDuPj <= CONTACT_EN_BIAIS) return { vers: p.pj, raison: "contact" };
  return null;
}
