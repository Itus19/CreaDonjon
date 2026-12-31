/** V4-296 — « J'embauche Mira à la saison », « pour mon échoppe » : un emploi qui dure (`fonctions/employer.ts`), pas une journée à gages. Sur une phrase normalisée. */
export const EMPLOI_QUI_DURE = /\b(?:embauch\w*|engag\w*)\b.{0,60}\b(?:a la saison|a l'annee|(?:pour|dans|a) (?:mon|l') ?(?:echoppe|atelier|boutique))\b/;
