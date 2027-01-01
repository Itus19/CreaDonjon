/** V5-41 — ce que disent les sorts du temps, de la matière et de la catastrophe. */

const milliers = (n: number) => n.toLocaleString("fr-FR").replace(/[\u202f\u00a0]/g, " ");
export const gensMorts = (n: number): string => (n <= 0 ? "aucun mort" : n === 1 ? "un mort" : `${milliers(n)} morts`);

const CE_QUI_TOMBE: Readonly<Record<string, string>> = { fire: "Le feu", cold: "Le gel", lightning: "La foudre", thunder: "Le tonnerre", acid: "Une pluie d'acide", poison: "Un souffle empoisonné", necrotic: "Une vague de mort", psychic: "Une folie", radiant: "Une lumière brûlante", force: "Une force sans nom" };
export const titreDeLaCatastrophe = (type: string, ville: string, nombre: number): string => `${CE_QUI_TOMBE[type] ?? "Un sort"} s'abat sur ${ville} : ${gensMorts(nombre)}`.slice(0, 300);

/** Un lieu de la ville ravagé, une personne morte dans la catastrophe : la phrase que garde sa page. */
export const lieuRavage = (type: string, ville: string): string => `${CE_QUI_TOMBE[type] ?? "Un sort"} s'est abattu sur ${ville} : il ne reste ici que des ruines.`;
export const mortDansLaCatastrophe = (type: string, ville: string): string => `Meurt à ${ville} le jour où ${(CE_QUI_TOMBE[type] ?? "Un sort").replace(/^./, (c) => c.toLowerCase())} s'y est abattu${/^(La|Une)/.test(CE_QUI_TOMBE[type] ?? "") ? "e" : ""}.`;

/** Sur la page de qui un sort a fait vieillir jusqu'au bout. */
export const MORT_DE_VIEILLESSE = "Meurt de vieillesse en un instant, sous l'effet d'un sort.";
