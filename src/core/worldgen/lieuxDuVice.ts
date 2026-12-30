import { SeededRng } from "../dice/rng";
import { normalizeForMatching } from "../linker/normalize";
import type { InfoboxBlockData } from "../schemas/blocks/infobox";
import type { SettlementBlockData, SettlementZone } from "../schemas/blocks/settlement";
import type { DegreDeLOmbre, Envers } from "./envers";
import { aUnLieu, enversDUn, seCacheIci } from "./enversEnVille";
import type { OccupantPlaceType } from "./occupants";
import { deriveSeed } from "./seed";
import { COMMERCES_DE_L_OMBRE, ENCADRE, INTERDIT, LIBRE, TAXE, TENU } from "./vice";

/**
 * V4-217 (specs/histoire-du-monde.md §13.5) — les lieux du vice d'une ville au
 * présent : fumeries, tripots, maisons closes et fosses de combat. Leur nombre
 * suit la part de la ville, leur loi celle de l'État ; tout se retire de la
 * graine de la ville, rien n'est gardé. La page d'un lieu ne naît que lorsque
 * le personnage en trouve le chemin (`lieuxDuVice.ts`, côté serveur). Une ville
 * sans histoire simulée n'en a aucun, sauf ceux que le wiki écrit.
 *
 * Module PUR.
 */

/** Le type de lieu de chaque commerce, dans l'ordre de `COMMERCES_DE_L_OMBRE`. */
export const LIEU_DU_COMMERCE = ["smoking_den", "gambling_house", "brothel", "fighting_pit"] as const satisfies readonly OccupantPlaceType[];
export type TypeDeLieuDuVice = (typeof LIEU_DU_COMMERCE)[number];

export interface LieuDuVice {
  /** Rang du commerce dans `COMMERCES_DE_L_OMBRE`. */
  commerce: number;
  type: TypeDeLieuDuVice;
  name: string;
  /** Rang dans `STATUTS_LEGAUX`. */
  statut: number;
}

const MAX_PAR_ZONE: Record<SettlementZone, number> = { bourg: 1, ville: 3, capitale: 5 };
/** Combien d'habitués un lieu fait vivre, et ce que chaque commerce prend de la part du vice (la drogue a sa propre part). */
const HABITUES_PAR_LIEU = 120;
const PART_DU_COMMERCE: readonly number[] = [0.7, 0.4, 0.4, 0.2];
/** Un interdit ferme une partie des maisons. */
const RESTE_SOUS_INTERDIT = 0.7;

const NOMS: Record<TypeDeLieuDuVice, readonly string[]> = {
  smoking_den: ["La Dernière Bouffée", "Le Rideau gris", "La Lampe basse", "Le Sommeil des justes", "Les Nattes rouges", "La Pipe d'argile", "Le Demi-jour"],
  gambling_house: ["Le Dé pipé", "La Bonne Fortune", "Les Trois Osselets", "La Main heureuse", "Le Dernier Sou", "La Roue borgne", "Le Valet noir"],
  brothel: ["La Lanterne rose", "Le Jardin d'hiver", "La Chandelle double", "Les Velours", "La Maison aux persiennes", "Le Miroir terni", "La Porte bleue"],
  fighting_pit: ["Le Cercle de sable", "La Citerne sèche", "Les Poings nus", "La Sciure rouge", "Le Trou aux chiens", "La Corde raide", "Le Fond du puits"],
};

/** Ce qu'en dit la page, à l'entrée « Type » de l'infobox : `placeTypeOf` le relit. */
const TYPE_FR: Record<TypeDeLieuDuVice, string> = { smoking_den: "Fumerie", gambling_house: "Tripot", brothel: "Maison close", fighting_pit: "Fosse de combat" };
const PLURIEL_FR: Record<TypeDeLieuDuVice, string> = { smoking_den: "fumeries", gambling_house: "tripots", brothel: "maisons closes", fighting_pit: "fosses de combat" };
export const typeDuLieuFr = (type: TypeDeLieuDuVice): string => TYPE_FR[type].toLowerCase();

const LOI_FR: Record<number, string> = {
  [LIBRE]: "Ouverte à qui veut",
  [TAXE]: "Ouverte, et taxée",
  [ENCADRE]: "Ouverte sous permis, et contrôlée",
  [TENU]: "Tenue par l'État",
  [INTERDIT]: "Interdite : on y entre par connaissance",
};

const vuePar = (type: OccupantPlaceType | null): number => (LIEU_DU_COMMERCE as readonly (OccupantPlaceType | null)[]).indexOf(type);

/** La loi de la ville sur ce type de lieu ; `null` : ce n'est pas un lieu du vice, ou la ville n'a pas d'histoire. */
export function loiDuLieu(settlement: SettlementBlockData, type: OccupantPlaceType | null): number | null {
  const commerce = vuePar(type);
  return commerce < 0 ? null : (settlement.history_present?.vice?.laws[commerce] ?? null);
}

/** V4-337 — ce qui reste d'un commerce que la ville interdit ; `null` au réglage « simple », ou s'il n'est pas interdit. */
export function enversDuCommerce(settlement: SettlementBlockData, commerce: number): Envers | null {
  const cle = COMMERCES_DE_L_OMBRE[commerce];
  return cle === undefined ? null : enversDUn(settlement, cle === "drugs" ? "substance" : "vice", cle);
}

/** Un lieu interdit n'a pas d'enseigne : on ne le remarque pas en passant. Là où la garde ferme les yeux (V4-337), il en a une. */
export function estCache(settlement: SettlementBlockData, type: OccupantPlaceType | null): boolean {
  if (loiDuLieu(settlement, type) !== INTERDIT) return false;
  const envers = enversDuCommerce(settlement, vuePar(type));
  return envers === null || seCacheIci(envers.degre);
}

/** La part des maisons qui restent ouvertes sous un interdit ; aucune quand il n'en reste que des personnes (degrés 4 et 5). */
function resteDesMaisons(settlement: SettlementBlockData, commerce: number): number {
  const e = enversDuCommerce(settlement, commerce);
  if (!e) return RESTE_SOUS_INTERDIT;
  return aUnLieu(e.degre) && e.demande > 0 ? e.reste / e.demande : 0;
}

/** Les lieux du vice de la ville, commerce par commerce. */
export function lieuxDuVice(settlement: SettlementBlockData): LieuDuVice[] {
  const vice = settlement.history_present?.vice;
  if (!vice || settlement.population === 0) return [];
  return COMMERCES_DE_L_OMBRE.flatMap((cle, commerce) => {
    const type = LIEU_DU_COMMERCE[commerce]!;
    const statut = vice.laws[commerce] ?? LIBRE;
    const part = cle === "drugs" ? vice.users : vice.weight;
    const attendus = ((settlement.population * part * PART_DU_COMMERCE[commerce]!) / HABITUES_PAR_LIEU) * (statut === INTERDIT ? resteDesMaisons(settlement, commerce) : 1);
    const rng = new SeededRng(deriveSeed(settlement.seed, "lieux-du-vice", cle));
    const tire = rng.nextInt(1000) / 1000;
    const nombre = attendus === 0 ? 0 : Math.min(MAX_PAR_ZONE[settlement.zone], Math.floor(attendus + tire));
    const premier = rng.nextInt(NOMS[type].length);
    return Array.from({ length: nombre }, (_, i) => ({ commerce, type, name: NOMS[type][(premier + i) % NOMS[type].length]!, statut }));
  });
}

/** L'infobox de la page d'un lieu du vice, lisible par la personne qui joue : elle vient d'en apprendre le chemin. */
export function infoboxDuLieuDuVice(lieu: LieuDuVice, ville: string): InfoboxBlockData {
  return { __v: 1, entries: [{ label: "Type", value: TYPE_FR[lieu.type] }, { label: "Ville", value: ville }, { label: "Porte", value: LOI_FR[lieu.statut] ?? LOI_FR[LIBRE]! }] };
}

// ——— Demander son chemin ———

const MOTS: readonly RegExp[] = [
  /\b(fumeries?|opium|drogues?|revendeu(?:r|se)s?|de quoi (?:fumer|planer))\b/,
  /\b(tripots?|(?:maisons?|salles?|cercles?) de jeux?|(?:ou|envie de) (?:jouer|parier)|jouer (?:de l'argent|aux des|aux cartes)|parier)\b/,
  /\b(maisons? (?:closes?|de passe)|bordels?|lupanars?)\b/,
  /\b(fosses? (?:de|a|aux) combats?|combats? (?:clandestins?|de rue|a mains nues|a paris?)|lutteu(?:r|se)s?)\b/,
];
const DEMANDER = /\b(cherch\w*|trouv\w*|ou (?:est|sont|se|puis|peut|pourrais|aller|jouer|parier|acheter)|y a[- ]t[- ]il|existe\w*|connais\w*|sais|savez|sait|indiqu\w*|condui\w*|emmen\w*|amen\w*|mene\w*|je vais|j'aimerais|je veux|je voudrais|envie)\b/;
/** Acheter ou vendre ici même n'est pas demander son chemin. */
const COMMERCER = /\b(j'achete|je (?:lui |leur )?(?:vends?|achete|propose|cede))\b/;

/** La phrase demande où se trouve quelque chose, sans rien acheter ni vendre. */
export function demandeOuCEst(phrase: string): boolean {
  const t = normalizeForMatching(phrase).replace(/[’`]/g, "'");
  return DEMANDER.test(t) && !COMMERCER.test(t);
}

/** « Où trouver un tripot ? » : le rang du commerce que la phrase cherche, `null` sinon. */
export function commerceCherche(phrase: string): number | null {
  const t = normalizeForMatching(phrase).replace(/[’`]/g, "'");
  if (!demandeOuCEst(phrase)) return null;
  const rang = MOTS.findIndex((re) => re.test(t));
  return rang < 0 ? null : rang;
}

/** Qui sait où se trouve un lieu interdit : les gens de l'ombre, ceux qui jouent pour les tables et les fosses, ceux qui consomment pour les fumeries. */
export function saitOuCEst(commerce: number, qui: { archetype: string; consomme?: true }): boolean {
  if (qui.archetype === "revendeur" || qui.archetype === "malfrat") return true;
  const cle = COMMERCES_DE_L_OMBRE[commerce];
  if (cle === "drugs") return qui.consomme === true;
  return qui.archetype === "joueur" || (cle !== "gambling" && qui.archetype === "pilier_de_bar");
}

/** Le fait établi, pour le récit. `degre` (V4-337) : où vit un commerce interdit ; absent, la réponse d'avant. */
export function reponseSurLeVice(p: { commerce: number; lieu: { name: string; statut: number | null } | null; interdit: boolean; dit: boolean; degre?: DegreDeLOmbre }): string {
  const type = LIEU_DU_COMMERCE[p.commerce]!;
  if (p.interdit && !p.dit) return `La loi interdit les ${PLURIEL_FR[type]} ici : personne de présent ne dira s'il y en a. Il faudrait demander à quelqu'un du milieu.`;
  if (!p.lieu && p.degre === "network") return `Il n'y a pas de ${typeDuLieuFr(type)} dans cette ville : sous cet interdit, cela se fait chez des gens, jamais deux fois à la même adresse. On n'y va que si quelqu'un y mène.`;
  if (p.lieu && p.degre === "open_secret") return `On lui indique « ${p.lieu.name} », ${typeDuLieuFr(type)} de la ville. La loi l'interdit, et la garde ferme les yeux. Le personnage en connaît maintenant le chemin, sans y être encore.`;
  if (!p.lieu) return `Il n'y a pas de ${typeDuLieuFr(type)} dans cette ville.`;
  return `${p.interdit ? "À voix basse, on lui indique" : "On lui indique"} « ${p.lieu.name} », ${typeDuLieuFr(type)} de la ville${p.interdit ? ", que la loi interdit" : p.lieu.statut === TENU ? ", que tient l'État" : ""}. Le personnage en connaît maintenant le chemin, sans y être encore.`;
}
