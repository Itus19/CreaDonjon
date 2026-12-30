import { COMBAT } from "./combatFr";
import { COMMERCE } from "./commerceFr";
import { CORPS } from "./corpsFr";
import { ETATS } from "./etatsFr";
import { JETS } from "./jetsFr";
import { MONDE } from "./mondeFr";
import { REPOS } from "./reposFr";
import { ROUTE } from "./routeFr";

/**
 * V4-303 — La phrase par défaut de chaque sorte de fait : celle que les
 * services écrivaient en dur, un fichier par famille. Elle porte TOUS les
 * chiffres, sans rien romancer, et l'écran sait en retirer le seuil et l'issue
 * d'un jet (`factSansIssue`).
 */
export const PHRASES_DES_FAITS = { ...JETS, ...CORPS, ...ETATS, ...MONDE, ...COMBAT, ...ROUTE, ...REPOS, ...COMMERCE };
