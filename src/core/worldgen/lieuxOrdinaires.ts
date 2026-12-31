import { SeededRng } from "../dice/rng";
import type { InfoboxBlockData } from "../schemas/blocks/infobox";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { direLaFoi, type FoiDeVille } from "./courants";
import { lireLaFoi } from "./lieuxDeCulte";
import { lieuxDesCoutumes, type LieuDeCoutume } from "./lieuxDesCoutumes";
import { lieuxDesPactes } from "./diplomatieEnVille";
import { formeDeLaMaison } from "./guilde";
import type { OccupantPlaceType } from "./occupants";
import { deriveSeed } from "./seed";

/**
 * V4-363 (ADR 0104) — les lieux où l'on entre dans une ville née de la carte :
 * auberges, tavernes, marché, temple, ateliers, casernes. Leur nombre suit la
 * population, la zone et les traits de la carte ; tout se retire de la graine
 * de la ville. Leurs pages naissent à l'arrivée du personnage
 * (`lieuxDeLaVille.ts`, côté serveur), et le wiki passe d'abord : un genre de
 * lieu qu'il porte déjà n'est jamais doublé.
 *
 * V4-326 : là où il y a un temple, chaque autre foi admise a sa chapelle. Une
 * foi pourchassée n'a qu'un lieu caché, qui ne naît pas ici (`lieuxDeCulte.ts`).
 *
 * V4-279 : une ambassade par pays lié à celui de la capitale, et la maison d'une
 * ligue, d'une compagnie, d'un ordre ou d'une confrérie (`diplomatieEnVille.ts`).
 *
 * V4-271 : là où les coutumes vivent, les lieux qui en naissent (`lieuxDesCoutumes.ts`).
 *
 * Module PUR.
 */

const GENRES = ["inn", "tavern", "market", "temple", "workshop", "barracks"] as const satisfies readonly OccupantPlaceType[];
export type GenreDeLieuOrdinaire = (typeof GENRES)[number];
/** Ceux qui se tirent du rang de la ville, et ceux que lui valent ses pactes. */
type GenreDeLieu = GenreDeLieuOrdinaire | "embassy" | LieuDeCoutume["type"];

export interface LieuOrdinaire {
  type: GenreDeLieu;
  name: string;
  /** La foi du temple ou de la chapelle, quand la ville en suit une au grand jour. */
  foi?: string;
  /** V4-279 : le mot de son infobox quand un pacte ou un corps le tient ; il se reconnaît alors à son nom, pas à son genre. */
  mot?: string;
  pays?: string;
}

/** Le mot en tête du nom et à l'entrée « Type » de l'infobox : `placeTypeOf` le relit, et « je vais à l'auberge » le trouve. */
const TYPE_FR: Record<GenreDeLieuOrdinaire, string> = { inn: "Auberge", tavern: "Taverne", market: "Marché", temple: "Temple", workshop: "Atelier", barracks: "Caserne" };

/** À partir de combien d'habitants un bourg entretient chaque lieu, sans que la carte le dise. */
const UNE_AUBERGE = 100;
const UN_TEMPLE = 500;
const UN_MARCHE = 500;
const UNE_TAVERNE = 500;

function combien(v: SettlementBlockData): Record<GenreDeLieuOrdinaire, number> {
  if (v.population === 0) return { inn: 0, tavern: 0, market: 0, temple: 0, workshop: 0, barracks: 0 };
  if (v.zone === "capitale") return { inn: 3, tavern: 3, market: 1, temple: 1, workshop: 4, barracks: 2 };
  if (v.zone === "ville") return { inn: 2, tavern: 2, market: 1, temple: 1, workshop: 2, barracks: 1 };
  const t = v.townFeatures;
  const si = (oui: boolean | undefined): number => (oui ? 1 : 0);
  return {
    inn: si(v.population >= UNE_AUBERGE),
    tavern: si(v.population >= UNE_TAVERNE),
    market: si(t?.plaza || v.population >= UN_MARCHE),
    temple: si(t?.temple || v.population >= UN_TEMPLE),
    workshop: 1,
    barracks: si(t?.walls || t?.citadel),
  };
}

/**
 * Les noms : un complément et une couleur. Ni le nom de la ville, ni « porte »,
 * « place », « rue » ou « pont » : une phrase qui les dit y ferait entrer.
 */
const NOMS: Record<GenreDeLieuOrdinaire, { m: readonly string[]; f: readonly string[] }> = {
  inn: { m: ["du Cerf", "du Cygne", "du Sanglier", "de l'Ours", "du Renard", "du Lièvre"], f: ["de la Licorne", "de l'Oie", "de la Biche", "de la Lanterne", "de la Couronne"] },
  tavern: { m: ["du Tonneau", "du Bouc", "du Corbeau", "du Merle", "du Brochet", "du Gobelet"], f: ["de la Pie", "de la Barrique", "de l'Anguille", "de la Cruche", "de la Truie"] },
  market: { m: ["du Puits", "du Tilleul", "du Pilori", "du Beffroi", "de l'Orme"], f: ["de la Fontaine", "de la Croix", "de la Balance", "de la Stèle"] },
  temple: { m: ["du Seuil", "du Silence", "de l'Autel", "du Calice", "de l'Œil"], f: ["de l'Aube", "de la Lampe", "de l'Offrande", "de la Cloche", "de la Source"] },
  workshop: { m: ["du Marteau", "du Rabot", "du Soufflet", "du Fuseau", "du Compas"], f: ["de l'Enclume", "de la Navette", "de la Gouge", "de la Tenaille", "de la Meule"] },
  barracks: { m: ["du Guet", "du Bastion", "de l'Écu", "du Griffon"], f: ["de la Herse", "de la Hallebarde", "de l'Arbalète", "de la Bannière"] },
};
const COULEURS: readonly (readonly [string, string])[] = [
  ["blanc", "blanche"],
  ["noir", "noire"],
  ["gris", "grise"],
  ["doré", "dorée"],
  ["rouge", "rouge"],
  ["bleu", "bleue"],
  ["vert", "verte"],
  ["pâle", "pâle"],
  ["ancien", "ancienne"],
  ["sombre", "sombre"],
];

/** Les lieux ordinaires de la ville, genre par genre, tous de noms différents. */
export function lieuxOrdinaires(ville: SettlementBlockData): LieuOrdinaire[] {
  const nombres = combien(ville);
  const foi = ville.history_present?.faiths?.find((f) => f.status !== "hidden");
  const chapelles = (ville.history_present?.faiths ?? []).filter((f) => f.status !== "hidden" && f !== foi);
  const deTous = GENRES.flatMap((type) => {
    const rng = new SeededRng(deriveSeed(ville.seed, "lieux-ordinaires", type));
    const { m, f } = NOMS[type];
    const tous = [...m, ...f];
    // Deux lieux d'un même genre n'ont pas le même complément : « l'auberge du Cerf » n'en désigne qu'un.
    const premier = rng.nextInt(tous.length);
    const lieux = Array.from({ length: nombres[type] }, (_, i): LieuOrdinaire => {
      const rang = (premier + i) % tous.length;
      const couleur = COULEURS[rng.nextInt(COULEURS.length)]![rang < m.length ? 0 : 1];
      return { type, name: `${TYPE_FR[type]} ${tous[rang]} ${couleur}`, ...(type === "temple" && foi ? { foi: direLaFoi(foi) } : {}) };
    });
    return type === "temple" && lieux.length > 0 ? [...lieux, ...lesChapelles(ville.seed, chapelles, tous, m.length, premier)] : lieux;
  });
  const desPactes = lieuxDesPactes(ville.history_present?.diplomacy);
  return [...deTous, ...desPactes, ...laMaisonDAventure(ville).filter((m) => !desPactes.some((l) => l.name === m.name)), ...lieuxDesCoutumes(ville)];
}

/** V4-355 — la maison de la guilde d'aventure : le même lieu, qu'un corps la tienne ou qu'elle soit seule. Un panneau n'est pas un lieu : il est cloué chez d'autres. */
function laMaisonDAventure(ville: SettlementBlockData): LieuOrdinaire[] {
  const maison = ville.history_present?.society?.institutions.find((i) => i.key === "adventurers_hall");
  return maison && formeDeLaMaison(ville, maison.force) !== "board" ? [{ type: "inn", name: "Maison de la Guilde d'aventure", mot: "Maison" }] : [];
}

/** Une chapelle par foi admise à côté de la première. Son nom suit la foi et non son rang : il ne change pas quand une autre foi naît ou s'éteint. */
function lesChapelles(graine: number, fois: readonly FoiDeVille[], complements: readonly string[], masculins: number, duTemple: number): LieuOrdinaire[] {
  const pris = new Set([duTemple]);
  return [...fois].sort((a, b) => (a.id < b.id ? -1 : 1)).map((f) => {
    const rng = new SeededRng(deriveSeed(graine, "chapelle", f.id));
    let rang = rng.nextInt(complements.length);
    while (pris.has(rang)) rang = (rang + 1) % complements.length;
    pris.add(rang);
    return { type: "temple", name: `Chapelle ${complements[rang]} ${COULEURS[rng.nextInt(COULEURS.length)]![rang < masculins ? 0 : 1]}`, foi: direLaFoi(f) };
  });
}

/**
 * Ceux qui manquent à une ville née de la carte, d'après le genre des lieux
 * qu'elle a déjà : un genre présent, écrit à la main ou né plus tôt, ne naît
 * plus. V4-326 : pour les lieux de culte, c'est leur foi qui compte ; un temple
 * dont la page n'en dit aucune est celui de la foi la plus suivie. Une ville écrite à la main (sans `siteId`) reste telle quelle.
 */
export function lieuxQuiManquent(ville: SettlementBlockData, dejaLa: readonly { type: OccupantPlaceType | null; name?: string; foi?: string }[]): LieuOrdinaire[] {
  if (!ville.siteId) return [];
  const temples = dejaLa.filter((d) => d.type === "temple");
  const premiere = lieuxOrdinaires(ville).find((l) => l.type === "temple")?.foi;
  const nom = (foi: string) => lireLaFoi(foi, ville.history_present?.faiths ?? [])?.name;
  const desservie = (foi: string): boolean => temples.some((t) => t.foi !== undefined && nom(t.foi) === nom(foi)) || (foi === premiere && temples.some((t) => t.foi === undefined));
  return lieuxOrdinaires(ville).filter((l) => (l.mot !== undefined ? !dejaLa.some((d) => d.name === l.name) : l.type === "temple" && l.foi !== undefined ? !desservie(l.foi) : !dejaLa.some((d) => d.type === l.type)));
}

/** L'infobox de la page, lisible par la personne qui joue : le lieu a pignon sur rue. */
export function infoboxDuLieuOrdinaire(lieu: LieuOrdinaire, ville: string): InfoboxBlockData {
  return { __v: 1, entries: [{ label: "Type", value: lieu.mot ?? (lieu.name.startsWith("Chapelle") ? "Chapelle" : TYPE_FR[lieu.type as GenreDeLieuOrdinaire]) }, { label: "Ville", value: ville }, ...(lieu.foi ? [{ label: "Foi", value: lieu.foi }] : []), ...(lieu.pays ? [{ label: "Pays représenté", value: lieu.pays }] : [])] };
}
