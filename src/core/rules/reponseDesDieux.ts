/** V5-34 — le réglage « les dieux » (`specs/regles-sans-classes.md` §8) : ils répondent, seulement en terre sacrée ou dans un lieu de culte, ou jamais. À part pour rester léger : les réglages de table l'importent. Module PUR. */
export const REPONSES_DES_DIEUX = ["answer", "distant", "silent"] as const;
export type ReponseDesDieux = (typeof REPONSES_DES_DIEUX)[number];
