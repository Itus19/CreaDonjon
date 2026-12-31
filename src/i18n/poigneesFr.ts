/** V5-41 — ce que disent les sorts du temps, de la matière et de la catastrophe. */

const milliers = (n: number) => n.toLocaleString("fr-FR").replace(/[\u202f\u00a0]/g, " ");
export const gensMorts = (n: number): string => (n <= 0 ? "aucun mort" : n === 1 ? "un mort" : `${milliers(n)} morts`);

const CE_QUI_TOMBE: Readonly<Record<string, string>> = { fire: "Le feu", cold: "Le gel", lightning: "La foudre", thunder: "Le tonnerre", acid: "Une pluie d'acide", poison: "Un souffle empoisonné", necrotic: "Une vague de mort", psychic: "Une folie", radiant: "Une lumière brûlante", force: "Une force sans nom" };
export const titreDeLaCatastrophe = (type: string, ville: string, nombre: number): string => `${CE_QUI_TOMBE[type] ?? "Un sort"} s'abat sur ${ville} : ${gensMorts(nombre)}`.slice(0, 300);
