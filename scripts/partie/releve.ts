import type { Couche } from "../../src/core/worldgen/history/sim/couches";
import { COUCHES } from "../../src/core/worldgen/history/sim/couches";

/**
 * V4-262 — Le relevé d'une partie jouée par le banc : ce que chaque tour coûte
 * et ce qu'il montre, puis les sommes. Pur : aucune base, aucune horloge.
 */
export const GENRES_DE_TOUR = ["ordinaire", "déplacement", "combat", "sans tour", "arrivée en ville", "changement de saison", "passage d'année"] as const;
export type GenreDeTour = (typeof GENRES_DE_TOUR)[number];

export interface CoutDeTour {
  jour: number;
  genre: GenreDeTour;
  phrase: string;
  requetes: number;
  /** Les allers-retours l'un après l'autre : ce que la distance à la base fait vraiment attendre. */
  vagues: number;
  ecritures: number;
  octetsLus: number;
  octetsEcrits: number;
  /** Le tour entier, moins l'attente de la base. */
  msMoteur: number;
  msBase: number;
  /** La relecture de l'écran après le tour. */
  ecranRequetes: number;
  ecranOctets: number;
  /** L'état de la scène, tel que gardé en base. */
  sceneOctets: number;
}

export interface FaitMontre {
  texte: string;
  fonction: string;
  genre: string | null;
}

export interface JourDuReleve {
  jour: number;
  date: string;
  saison: string | null;
  lieu: string;
  tours: { phrase: string; refus: string | null; faits: FaitMontre[] }[];
  /** Ce que la base garde en fin de journée. */
  croissance: { revisions: number; evenements: number; mondeOctets: number };
}

export interface RelevePartie {
  __v: 1;
  carte: string;
  graine: number;
  classe: string;
  annees: number;
  /** L'empreinte des faits montrés, dans l'ordre : deux passages de même graine rendent la même. */
  empreinte: string;
  morts: number;
  tours: CoutDeTour[];
  jours: JourDuReleve[];
  /** Octets lus par table, tours et relectures de l'écran compris. */
  parTable: Record<string, { requetes: number; octets: number }>;
}

export interface LigneDeCout {
  genre: GenreDeTour | "tous";
  tours: number;
  requetes: number;
  vagues: number;
  ecritures: number;
  octetsLus: number;
  octetsEcrits: number;
  msMoteur: number;
  msBase: number;
  requetesMax: number;
  ecranRequetes: number;
  ecranOctets: number;
}

export const mediane = (valeurs: readonly number[]): number => {
  if (valeurs.length === 0) return 0;
  const t = [...valeurs].sort((a, b) => a - b);
  const m = t.length >> 1;
  return t.length % 2 === 1 ? t[m]! : (t[m - 1]! + t[m]!) / 2;
};

/** Le tableau des coûts : la médiane de chaque genre de tour, et le pire nombre de requêtes. */
export function coutsParGenre(tours: readonly CoutDeTour[]): LigneDeCout[] {
  const ligne = (genre: LigneDeCout["genre"], ici: readonly CoutDeTour[]): LigneDeCout => {
    const m = (cle: Exclude<keyof CoutDeTour, "jour" | "genre" | "phrase">) => mediane(ici.map((t) => t[cle]));
    return { genre, tours: ici.length, requetes: m("requetes"), vagues: m("vagues"), ecritures: m("ecritures"), octetsLus: m("octetsLus"), octetsEcrits: m("octetsEcrits"), msMoteur: m("msMoteur"), msBase: m("msBase"), requetesMax: Math.max(0, ...ici.map((t) => t.requetes)), ecranRequetes: m("ecranRequetes"), ecranOctets: m("ecranOctets") };
  };
  const joues = GENRES_DE_TOUR.map((g) => [g, tours.filter((t) => t.genre === g)] as const).filter(([, t]) => t.length > 0);
  return [...joues.map(([g, t]) => ligne(g, t)), ligne("tous", tours)];
}

/** Un texte de scène aligne plusieurs faits : on les compte un par un. */
export function phrasesDuFait(texte: string): string[] {
  return texte
    .split(/(?<=[.!?…»])\s+(?=[A-ZÀÂÇÉÈÊËÎÏÔÛ«])/u)
    .map((p) => p.trim())
    .filter((p) => p !== "");
}

export type Origine = Couche | "personnage" | "présent" | "langue" | "à ranger";

/** Le premier motif qui convient range une source : `module#fonction` puis `:genre`. */
export type Rangement = readonly (readonly [RegExp, Origine])[];

export function originesDuFait(fait: FaitMontre, rangement: Rangement): Origine {
  const cle = `${fait.fonction}:${fait.genre ?? ""}|${fait.texte}`;
  return rangement.find(([motif]) => motif.test(cle))?.[1] ?? "à ranger";
}

export interface LigneDOrigine {
  origine: Origine;
  montres: number;
  distincts: number;
  premierJour: number;
  exemple: string;
  sources: string[];
}

/** Les faits montrés, rangés par couche du pas annuel, ou par ce qui les produit d'autre. */
export function faitsParOrigine(jours: readonly JourDuReleve[], rangement: Rangement): LigneDOrigine[] {
  const lignes = new Map<Origine, { montres: number; textes: Set<string>; premierJour: number; exemple: string; sources: Set<string> }>();
  for (const j of jours) {
    for (const f of j.tours.flatMap((t) => t.faits)) {
      const origine = originesDuFait(f, rangement);
      const l = lignes.get(origine) ?? { montres: 0, textes: new Set<string>(), premierJour: j.jour, exemple: f.texte, sources: new Set<string>() };
      l.montres += 1;
      l.textes.add(f.texte);
      l.sources.add(f.genre ? `${f.fonction} (${f.genre})` : f.fonction);
      lignes.set(origine, l);
    }
  }
  return [...lignes].map(([origine, l]) => ({ origine, montres: l.montres, distincts: l.textes.size, premierJour: l.premierJour, exemple: l.exemple, sources: [...l.sources].sort() })).sort((a, b) => b.montres - a.montres);
}

/** Les couches du pas annuel dont rien ne s'est montré. */
export function couchesMuettes(lignes: readonly LigneDOrigine[]): Couche[] {
  const vues = new Set(lignes.map((l) => l.origine));
  return COUCHES.filter((c) => !vues.has(c));
}
