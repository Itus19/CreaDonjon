import { CONTACT_METRES, distance, type Point } from "./geometry";
import { placeDuRetour } from "./clignotement";

/**
 * V4-247 (Portail arcanique) — deux portails liés, deux objets du même sort sur le plan. Qui se tient au contact de
 * l'un (1,5 m) et le franchit sort par l'autre, dans l'espace libre le plus proche de lui (le portail lui-même compte
 * comme pris : on en sort). Le face ouverte n'est pas tenue : on entre par où l'on veut.
 */
export type PassageDuPortail = { ok: true; vers: Point; depuis: string; par: string } | { ok: false; raison: "deux_portails" | "trop_loin" | "pas_de_place" };

export function passageDuPortail(p: { ici: Point; portails: readonly { id: string; pos: Point }[]; autres: readonly Point[] }): PassageDuPortail {
  if (p.portails.length !== 2) return { ok: false, raison: "deux_portails" };
  const [a, b] = p.portails as [{ id: string; pos: Point }, { id: string; pos: Point }];
  const da = distance(p.ici, a.pos);
  const db = distance(p.ici, b.pos);
  const entree = da <= db ? a : b;
  const sortie = entree === a ? b : a;
  if (Math.min(da, db) > CONTACT_METRES + 0.01) return { ok: false, raison: "trop_loin" };
  const vers = placeDuRetour(sortie.pos, [...p.autres, sortie.pos]);
  return vers ? { ok: true, vers, depuis: entree.id, par: sortie.id } : { ok: false, raison: "pas_de_place" };
}
