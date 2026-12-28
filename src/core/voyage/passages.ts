import { GROUPE_CROISE_FR, PASSAGE_SUR_LA_ROUTE_FR, traitDuVoyageur } from "../../i18n/passagesFr";
import { SeededRng } from "../dice/rng";
import { figurantDeSecours } from "../generators/figurantDeSecours";
import { archetypeParCle } from "../worldgen/archetypes";
import { anneeDuPassage, passageEnCours, type GenreDePassage, type RepereDeLAnnee } from "../worldgen/passages";
import { CRANS_DU_TRAFIC } from "../worldgen/history/sim/crans";
import { deriveSeed } from "../worldgen/seed";
import type { PassageDuTroncon, TronconDeVoyage } from "./etat";

/**
 * V4-215 (specs/histoire-du-monde.md §13.3) — Les gens qui passent sur la
 * route où marche le personnage : quels passages y ont lieu ce jour-là, ce
 * qu'ils changent au trafic, et le groupe que l'on croise. Fonctions pures.
 */

/** Les passages de ce tronçon la semaine de ce jour. */
export function passagesDuTroncon(t: Pick<TronconDeVoyage, "passages">, jour: number, annee?: RepereDeLAnnee): PassageDuTroncon[] {
  return (t.passages ?? []).filter((p) => passageEnCours(p.semaines, jour, annee));
}

/** Le trafic du tronçon ce jour-là : le plus fort de ses passages l'emporte, un cran au plus au-dessus de l'ordinaire. */
export function traficDuJour(t: Pick<TronconDeVoyage, "trafic" | "passages">, jour: number, annee?: RepereDeLAnnee): TronconDeVoyage["trafic"] {
  if (!t.trafic) return undefined;
  const rang = (c: (typeof CRANS_DU_TRAFIC)[number]) => CRANS_DU_TRAFIC.indexOf(c);
  const cran = passagesDuTroncon(t, jour, annee).reduce((haut, p) => (rang(p.cran) > rang(haut) ? p.cran : haut), t.trafic.cran);
  return { ...t.trafic, cran };
}

/** Ce que la route montre de ses passages à qui s'y engage. */
export function phrasesDesPassages(t: Pick<TronconDeVoyage, "passages" | "kind">, jour: number, annee?: RepereDeLAnnee): string[] {
  if (t.kind === "sea") return [];
  const genres = new Set<GenreDePassage>();
  return passagesDuTroncon(t, jour, annee).flatMap((p) => {
    // Un genre ne se dit qu'une fois, même quand plusieurs villes l'envoient.
    if (genres.has(p.genre)) return [];
    genres.add(p.genre);
    return [PASSAGE_SUR_LA_ROUTE_FR[p.genre](p)];
  });
}

/** L'imprévu qui fait croiser chaque genre de passage. */
export const IMPREVU_DU_PASSAGE: Readonly<Record<GenreDePassage, string>> = {
  foire: "marchands",
  pelerinage: "pelerins",
  transhumance: "troupeau",
  saisonniers: "saisonniers",
  refugies: "refugies",
};

const METIERS: Readonly<Record<GenreDePassage, readonly string[]>> = {
  foire: ["marchand_ambulant", "marchand_ambulant", "saltimbanque"],
  pelerinage: ["pelerin", "pelerin", "pelerin"],
  transhumance: ["paysan", "paysan"],
  saisonniers: ["paysan", "paysan", "paysan"],
  refugies: ["refugie", "refugie", "refugie"],
};

export interface VoyageurCroise {
  id: string;
  /** Le titre vu ; le nom reste à apprendre (ADR 0144). */
  titre: string;
  nom: string;
  trait: string;
  archetype: string;
}

export interface GroupeCroise {
  phrase: string;
  gens: VoyageurCroise[];
}

/** Les ids des gens croisés sur la route : la scène les laisse derrière quand la marche reprend. */
export const PREFIXE_DU_PASSAGE = "passage-";

/**
 * Le groupe que l'imprévu fait croiser, si un passage explique cet imprévu.
 * Sa graine est celle du passage (genre, ville, année) et de la ville d'où il
 * vient : recroisé la même année, c'est le même groupe.
 */
export function groupeCroise(p: { graine: number; imprevu: string; seed: number; troncon: Pick<TronconDeVoyage, "passages">; jour: number; annee?: RepereDeLAnnee }): GroupeCroise | null {
  const possibles = passagesDuTroncon(p.troncon, p.jour, p.annee).filter((x) => IMPREVU_DU_PASSAGE[x.genre] === p.imprevu && x.origines.length > 0);
  if (possibles.length === 0) return null;
  const choix = new SeededRng(deriveSeed(p.seed, "passage"));
  const passage = possibles[choix.nextInt(possibles.length)];
  const origine = passage.origines[choix.nextInt(passage.origines.length)];
  const base = deriveSeed(p.graine, "passage", passage.genre, passage.villeId, anneeDuPassage(p.jour, p.annee), origine.nom);
  const titres = new Set<string>();
  const gens = METIERS[passage.genre].map((archetype, rang): VoyageurCroise => {
    // Deux personnes du groupe ne portent pas le même titre : on retire tant qu'il est pris.
    let essai = 0;
    let figurant = figurantDeSecours(deriveSeed(base, rang, essai));
    while (titres.has(figurant.titre) && essai < 8) figurant = figurantDeSecours(deriveSeed(base, rang, ++essai));
    titres.add(figurant.titre);
    return {
      id: `${PREFIXE_DU_PASSAGE}${base}-${rang}`,
      titre: figurant.titre,
      nom: figurant.name,
      archetype,
      trait: traitDuVoyageur({ metier: archetypeParCle(archetype)?.label ?? archetype, detail: figurant.trait, origine: origine.nom, peuple: tirerPeuple(origine.peuples, deriveSeed(base, rang, "peuple")), foi: origine.foi }),
    };
  });
  return { phrase: GROUPE_CROISE_FR[passage.genre]({ ...passage, origine: origine.nom, vers: passage.vers }), gens };
}

function tirerPeuple(peuples: readonly { nom: string; part: number }[], seed: number): string | null {
  const total = peuples.reduce((s, x) => s + x.part, 0);
  if (total <= 0) return null;
  let reste = (new SeededRng(seed).nextInt(1_000_000) / 1_000_000) * total;
  for (const x of peuples) {
    if (reste < x.part) return x.nom;
    reste -= x.part;
  }
  return peuples[peuples.length - 1].nom;
}
