import { porteeDuSaut } from "@/src/core/rules/deplacement";

/**
 * V4-182 (esquisse A, choisie par l'auteur le 13 décembre 2026) — comment le
 * jeton d'un PJ bouge à la table : Marcher, Grimper, Nager ou Voler, choisi
 * dans la capsule du tour avant de glisser le jeton, et « Sauter… » pour le
 * prochain glissé seulement. Le choix vit en mémoire sur l'appareil (rien ne
 * part au réseau avant le pas) et revient à « Marcher » au tour suivant : il
 * est daté du tour (`cleDuTour`). Le serveur revérifie tout (vitesse de vol,
 * portée du saut).
 */

export type AllureChoisie = "marche" | "escalade" | "nage" | "vol";
export type GenreDeSaut = "longueur" | "hauteur";

export interface ChoixDAllure {
  allure: AllureChoisie;
  /** « Sauter… » ouvert : le prochain glissé est un saut. */
  saut: { genre: GenreDeSaut; elan: boolean } | null;
  /** V4-132 (règles 2014) : « Prudemment », à la moitié de sa Vitesse (coût double) : pas de jet dans les chausse-trappes ou les billes. */
  prudent: boolean;
}

export const CHOIX_PAR_DEFAUT: ChoixDAllure = { allure: "marche", saut: null, prudent: false };

export const cleDuTour = (combat: { round: number; turnIndex: number }) => `${combat.round}:${combat.turnIndex}`;

const choix = new Map<string, { cle: string; valeur: ChoixDAllure }>();
const abonnes = new Set<() => void>();

/** Le choix d'un participant pour ce tour ; un choix d'un autre tour est oublié (« Marcher »). */
export function allureDe(participantId: string, cle: string): ChoixDAllure {
  const lu = choix.get(participantId);
  return lu && lu.cle === cle ? lu.valeur : CHOIX_PAR_DEFAUT;
}

export function choisirAllure(participantId: string, cle: string, patch: Partial<ChoixDAllure>): void {
  choix.set(participantId, { cle, valeur: { ...allureDe(participantId, cle), ...patch } });
  for (const rappel of abonnes) rappel();
}

export function abonnerAllure(rappel: () => void): () => void {
  abonnes.add(rappel);
  return () => abonnes.delete(rappel);
}

/** Ce que le pas envoie à la route (`allure`, `saut`, `prudent`) ; rien à pied. Un saut n'est jamais prudent. */
export function maniereDuPas(participantId: string, cle: string): { allure?: Exclude<AllureChoisie, "marche">; saut?: { genre: GenreDeSaut; elan: boolean }; prudent?: true } {
  const c = allureDe(participantId, cle);
  return { ...(c.allure !== "marche" ? { allure: c.allure } : {}), ...(c.saut ? { saut: c.saut } : {}), ...(c.prudent && !c.saut ? { prudent: true as const } : {}) };
}

/** Après un saut posé, « Sauter… » se referme : un clic, un saut. */
export function apresLePas(participantId: string, cle: string): void {
  if (allureDe(participantId, cle).saut) choisirAllure(participantId, cle, { saut: null });
}

/** La portée affichée (« 4,5 m avec élan ») d'après le saut de la fiche, en pieds. */
export function porteeAffichee(saut: { long: number; high: number }, genre: GenreDeSaut, elan: boolean): number {
  return porteeDuSaut({ saut, genre, elan });
}

/** L'élan est coché d'office quand 3 m ont déjà été courus ce tour. */
export const ELAN_MIN_METRES = 3;
export const elanParDefaut = (dejaParcouru: number) => dejaParcouru >= ELAN_MIN_METRES - 1e-9;
