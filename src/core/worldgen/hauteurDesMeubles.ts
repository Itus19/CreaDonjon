/**
 * V4-182 — la hauteur des meubles d'un plan d'espace, en mètres, d'après leur
 * repère (`landmark` des gabarits de `spaceTemplates.ts`). Lue par le saut en
 * longueur (un obstacle bas se franchit sur un test, un haut ne se franchit
 * pas) ; un meuble absent d'ici n'a pas de hauteur connue, et le moteur ne
 * l'invente pas. Lue au repère plutôt que stockée dans le plan : les plans
 * déjà tirés la gagnent aussi.
 */
const HAUTEURS: Readonly<Record<string, number>> = {
  "un tonneau": 1,
  "une caisse": 0.6,
  "une charrette": 1.2,
  "un étal": 1,
  "un coffre": 0.6,
  "une étagère": 2,
  "une table": 0.8,
  "une chaise": 0.9,
  "un banc": 0.5,
  "le comptoir": 1.1,
  "une vitrine": 1.2,
  "une statue": 2,
  "une stalle": 1.3,
  "une pile de sacs": 0.8,
  "une estrade": 0.5,
  "une botte de foin": 1,
  "une bitte d'amarrage": 0.6,
  "une auge": 0.6,
  "une armoire": 2,
  "un garde-manger": 1.8,
  "un casier à bouteilles": 1.5,
  "un abreuvoir": 0.7,
  "le puits": 0.9,
  "le lit": 0.6,
  "le baquet": 0.6,
  "la table de travail": 0.9,
  "la fontaine": 1,
  "l'établi": 0.9,
  "l'enclume": 0.8,
  "l'autel": 1,
};

/** La hauteur d'un meuble, d'après son repère (« la table » comme « une table ») ; `null` si elle n'est pas connue. */
export function hauteurDuMeuble(landmark: string): number | null {
  const nom = landmark.trim().toLowerCase();
  if (HAUTEURS[nom] !== undefined) return HAUTEURS[nom];
  const sansArticle = nom.replace(/^(?:le |la |les |un |une |des |l'|l’)/, "");
  for (const [cle, h] of Object.entries(HAUTEURS)) {
    if (cle.replace(/^(?:le |la |un |une |l')/, "") === sansArticle) return h;
  }
  return null;
}
