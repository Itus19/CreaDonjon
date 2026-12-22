/**
 * V4-197 (Prêtre de guerre) — une activation qui offre une attaque (`offers_attack`) : payée (par l'action Bonus et
 * une utilisation), elle date le tour ; la prochaine attaque d'arme ou à mains nues de ce tour ne coûte rien, une
 * seule fois. Fonctions PURES.
 */
export const ONCE_ATTAQUE_OFFERTE = "attaque-offerte";

export function attaqueOfferte(once: Readonly<Record<string, string>>, stamp: string): boolean {
  return once[ONCE_ATTAQUE_OFFERTE] === stamp;
}

/** L'attaque offerte jouée : sa date change, une autre activation en rouvrira une. */
export function attaqueOfferteJouee(once: Readonly<Record<string, string>>, stamp: string): Record<string, string> {
  return attaqueOfferte(once, stamp) ? { ...once, [ONCE_ATTAQUE_OFFERTE]: `${stamp}|faite` } : { ...once };
}
