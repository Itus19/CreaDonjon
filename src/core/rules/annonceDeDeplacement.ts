/**
 * V4-147 (esquisse A choisie par l'auteur, 11 décembre) — ce que la table
 * annonce quand une créature bouge par un effet : poussée, traction ou
 * téléportation. À la table, rien ne bouge d'office (on y joue souvent sans
 * carte) : le moteur dit qui bouge, de combien et dans quel sens ; avec un
 * plan, un jeton signé permet de poser la place calculée (« Placer les
 * jetons ») ou d'ouvrir la pose de téléportation (« Choisir sur le plan »).
 */
export type SensDAnnonce = "eloigner" | "attirer" | "teleporter";

export interface AnnonceDeDeplacement {
  /** Ce qui fait bouger : le sort ou l'aptitude (« Vague tonnante »). */
  cause: string;
  /** Qui bouge (son nom à la table). */
  cible: string;
  /** Les mètres : la distance subie, ou la portée d'une téléportation. */
  metres: number;
  sens: SensDAnnonce;
  /** Loin de qui, ou vers qui (poussée, traction). */
  source?: string;
  /** Une phrase de plus (« un obstacle l'arrête », « emmène une créature »). */
  note?: string;
  /** La place calculée sur le plan, signée par le serveur : le bouton « Placer les jetons » la pose. */
  placement?: string;
  /** Une téléportation à choisir sur le plan : la portée signée par le serveur, et le jeton de qui se téléporte. */
  pose?: { jeton: string; participantId: string; porteeM: number };
}

/** « 1,5 m », avec la virgule française. */
export const metresEnFrancais = (m: number) => `${String(m).replace(".", ",")} m`;

/** « de Lin », « d'Aria », « du gobelin », « de l'ogre ». */
function de(nom: string): string {
  if (/^le /i.test(nom)) return `du ${nom.slice(3)}`;
  if (/^les /i.test(nom)) return `des ${nom.slice(4)}`;
  return /^[aeiouyhàâéèêëîïôöûü]/i.test(nom) ? `d'${nom}` : `de ${nom}`;
}

/** La phrase d'une annonce, épicène (« recule », « X attire Y »). */
export function phraseDAnnonce(a: AnnonceDeDeplacement): string {
  const m = metresEnFrancais(a.metres);
  if (a.sens !== "teleporter" && a.metres <= 0) return `${a.cible} bute contre un obstacle et ne bouge pas.`;
  const base =
    a.sens === "teleporter"
      ? `${a.cible} se téléporte jusqu'à ${m}, vers un espace libre et visible`
      : a.sens === "eloigner"
        ? `${a.cible} recule de ${m}${a.source ? `, à l'opposé ${de(a.source)}` : ""}`
        : a.source
          ? `${a.source} attire ${a.cible} de ${m}`
          : `${a.cible} se rapproche de ${m}`;
  return `${base}${a.note ? ` (${a.note})` : ""}.`;
}
