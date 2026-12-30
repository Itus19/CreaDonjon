import type { DeedKind } from "@/src/core/reputation/natures";

/**
 * V4-23 — Les surnoms qu'une ville donne au personnage, par nature de l'acte
 * dont elle parle. Tous s'emploient sans article ni accord : le personnage
 * peut être de tout genre. Tirés par `surnomDeLaVille`.
 */
export const SURNOMS_FR: Record<DeedKind, readonly string[]> = {
  meurtre: ["Mains-Rouges", "Lame-Froide", "Sans-Merci", "Cœur-de-Pierre", "Fauche-Vie"],
  agression: ["Poing-Levé", "Cogne-Dur", "Tête-Brûlée", "Cherche-Noise"],
  vol: ["Doigts-Légers", "Vide-Poches", "Mains-Lestes", "Coupe-Bourse"],
  escroquerie: ["Langue-Dorée", "Dés-Pipés", "Double-Parole", "Belles-Promesses"],
  menace: ["Œil-Noir", "Parle-Bas", "Gronde-Orage", "Sourire-de-Loup"],
  trahison: ["Double-Face", "Parole-de-Vent", "Couteau-dans-le-Dos", "Tourne-Cape"],
  profanation: ["Brise-Autel", "Sans-Dieux", "Crache-Prières", "Main-Impie"],
  sauvetage: ["Main-Tendue", "Porte-Chance", "Cœur-Vaillant", "Bouclier-des-Autres"],
  guerison: ["Mains-Douces", "Panse-Plaies", "Bon-Remède", "Souffle-Clair"],
  charite: ["Bourse-Ouverte", "Cœur-d'Or", "Pain-Partagé", "Main-Généreuse"],
  protection: ["Bouclier-Levé", "Rempart", "Garde-Fidèle", "Dos-au-Mur"],
  service_rendu: ["Parole-Tenue", "Bras-Solide", "Bon-Secours", "Toujours-là"],
  complot_dejoue: ["Œil-Ouvert", "Démêle-Ruse", "Lève-Masque", "Fine-Oreille"],
  clemence: ["Lame-Basse", "Grand-Cœur", "Main-Retenue", "Épargne-Sang"],
  liberation: ["Brise-Chaînes", "Ouvre-Cages", "Clef-des-Champs", "Vent-Libre"],
  monstre_vaincu: ["Croque-Monstre", "Abat-Bêtes", "Tranche-Gueule", "Crocs-Brisés"],
  victoire: ["Lame-Sûre", "Tient-Bon", "Bras-de-Fer", "Jamais-à-Terre"],
  prodige: ["Doigts-d'Étincelles", "Souffle-Étrange", "Main-de-Foudre", "Œil-d'Ailleurs"],
  humiliation: ["Langue-de-Vipère", "Rire-Amer", "Bouche-Cruelle", "Rabat-Orgueil"],
};

const QUI_HONORENT: readonly DeedKind[] = ["sauvetage", "guerison", "charite", "protection", "service_rendu", "complot_dejoue", "clemence", "liberation", "monstre_vaincu", "victoire"];
const SURNOMS_QUI_HONORENT: ReadonlySet<string> = new Set(QUI_HONORENT.flatMap((k) => SURNOMS_FR[k]));
/** V4-318 — ce surnom dit-il du bien de qui le porte ? Un surnom qui n'est pas de la table n'en dit rien. */
export const surnomQuiHonore = (surnom: string): boolean => SURNOMS_QUI_HONORENT.has(surnom);
