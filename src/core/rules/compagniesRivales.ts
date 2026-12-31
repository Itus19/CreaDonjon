import { z } from "zod";
import { COMPAGNIES_FR } from "@/src/i18n/compagniesFr";
import { SeededRng } from "../dice/rng";
import { givenName } from "../worldgen/history/lineages";
import type { FormeDeMaison } from "../worldgen/guilde";
import type { Langue } from "../worldgen/langue";
import { deriveSeed } from "../worldgen/seed";
import type { WorldviewPoleKey } from "../psyche/keys";
import { rangDeLaCompagnie, rangDuPnj, type Rang } from "./rangs";
import { GENRES_D_AFFICHE, type Affiche, type GenreDAffiche } from "./tableauDeQuetes";

/**
 * V4-354 (`specs/societes.md` §11.8) — les autres compagnies : tirées à graine
 * fixe pour chaque maison, elles prennent des affiches et en reviennent, ou
 * pas. Rien n'est joué : l'issue se tire à l'échéance. La scène ne garde que
 * leurs parties en cours et ce qui en est sorti. Module PUR.
 */
export const MANIERES = ["prudent", "venal", "loyal", "reckless", "devout"] as const;
export type Maniere = (typeof MANIERES)[number];

export interface CompagnieDIci {
  /** Stable : la maison et son rang d'ordre. */
  id: string;
  nom: string;
  maniere: Maniere;
  /** Les membres, qui mène en premier. */
  gens: readonly { nom: string; rang: Rang }[];
  rang: Rang;
  recrute: boolean;
}

/** Une compagnie de passage reste deux semaines. */
const PASSAGE = 14;
/** Il en passe une à un panneau, une fois sur trois. */
const CHANCE_DE_PASSAGE = 3;
const COMBIEN: Readonly<Record<Exclude<FormeDeMaison, "board">, readonly [min: number, max: number]>> = { counter: [1, 2], hall: [3, 6] };
const GENS: readonly [min: number, max: number] = [3, 5];

/** Les compagnies d'une maison ; toujours les mêmes, sauf celle de passage à un panneau. */
export function compagniesDe(p: { cityId: string; forme: FormeDeMaison; graine: number; jour: number; langue: Langue | null }): CompagnieDIci[] {
  const passage = Math.floor(p.jour / PASSAGE);
  const graine = deriveSeed(p.graine, "compagnies", p.cityId, ...(p.forme === "board" ? [passage] : []));
  const rng = new SeededRng(graine);
  const n = p.forme === "board" ? (rng.nextInt(CHANCE_DE_PASSAGE) === 0 ? 1 : 0) : COMBIEN[p.forme][0] + rng.nextInt(COMBIEN[p.forme][1] - COMBIEN[p.forme][0] + 1);
  const pris = new Set<string>();
  return Array.from({ length: n }, (_, i) => {
    const sien = new SeededRng(deriveSeed(graine, "compagnie", i));
    let k = sien.nextInt(COMPAGNIES_FR.noms.length);
    while (pris.has(COMPAGNIES_FR.noms[k]!)) k = (k + 1) % COMPAGNIES_FR.noms.length;
    const nom = COMPAGNIES_FR.noms[k]!;
    pris.add(nom);
    const gens = Array.from({ length: GENS[0] + sien.nextInt(GENS[1] - GENS[0] + 1) }, (_, j) => ({
      nom: givenName(sien, p.langue),
      rang: rangDuPnj({ graine: deriveSeed(graine, "membre", i, j), niveau: 20, age: null, maison: p.forme }),
    })).sort((a, b) => b.rang - a.rang);
    return {
      id: `${p.cityId}:${p.forme === "board" ? `p${passage}` : i}`,
      nom,
      maniere: MANIERES[sien.nextInt(MANIERES.length)]!,
      gens,
      rang: rangDeLaCompagnie(gens.map((g) => g.rang)),
      recrute: gens.length < GENS[1] && sien.nextInt(2) === 0,
    };
  });
}

/** Ce que la manière de qui mène dit de ses valeurs (échelle des fiches : −100 au premier pôle). */
export const VALEURS_DE_LA_MANIERE: Readonly<Record<Maniere, Partial<Record<WorldviewPoleKey, number>>>> = {
  prudent: { peace_force: -40 },
  venal: { wealth_honor: -70 },
  loyal: { individual_collective: 60, wealth_honor: 50 },
  reckless: { peace_force: 60 },
  devout: { sacred_profane: -70, mercy_justice: -30 },
};
/** L'entente du personnage avec elle, de −1 à 1 : ses convictions contre celles de qui mène ; 0 sans convictions connues. */
export function entente(maniere: Maniere, siennes: Partial<Record<WorldviewPoleKey, number>>): number {
  let somme = 0;
  let poids = 0;
  for (const [pole, v] of Object.entries(VALEURS_DE_LA_MANIERE[maniere]) as [WorldviewPoleKey, number][]) {
    somme += (v * (siennes[pole] ?? 0)) / 100;
    poids += Math.abs(v);
  }
  return poids === 0 ? 0 : somme / poids;
}

// ——— Ce que la scène garde ———

const zRang = z.number().int().min(0).max(6).transform((n) => n as Rang);
const zPartie = z.object({
  compagnie: z.string().min(1),
  nom: z.string().min(1).max(80),
  rang: zRang,
  meneur: z.string().min(1).max(120),
  /** L'affiche prise. */
  source: z.string().min(1).max(300),
  titre: z.string().min(1).max(80),
  rangDeLaQuete: zRang,
  genre: z.enum(GENRES_D_AFFICHE),
  affaire: z.object({ genre: z.enum(["menace", "intrigue"]), seed: z.number().int().nonnegative() }).optional(),
  /** La page du lieu où elle va, quand on la connaît. */
  lieu: z.string().min(1).optional(),
  force: z.number().int().nonnegative().optional(),
  cityId: z.string().min(1),
  depuis: z.number().int().min(0),
  fin: z.number().int().min(0),
});
export type PartieEnCours = z.infer<typeof zPartie>;
const zPerdue = z.object({ compagnie: z.string().min(1), nom: z.string().min(1).max(80), titre: z.string().min(1).max(80), rang: zRang, membre: z.object({ id: z.string().min(1), nom: z.string().min(1).max(120) }), ou: z.string().min(1), depuis: z.number().int().min(0) });
export type CompagniePerdue = z.infer<typeof zPerdue>;

const PARTIES_MAX = 24;
const PERDUES_MAX = 6;
const FAITES_MAX = 40;
export const zRivales = z.object({
  /** Le dernier jour vécu, par maison. */
  jours: z.record(z.string(), z.number().int().min(0)).refine((r) => Object.keys(r).length <= FAITES_MAX),
  parties: z.array(zPartie).max(PARTIES_MAX),
  perdues: z.array(zPerdue).max(PERDUES_MAX),
  /** Les affiches qu'elles ont honorées : on ne les recloue pas avant ce jour. */
  faites: z.array(z.object({ source: z.string().min(1).max(300), jusqua: z.number().int().min(0) })).max(FAITES_MAX),
  /** Les compagnies défaites, qu'on ne reverra pas. */
  finies: z.array(z.string().min(1)).max(FAITES_MAX),
});
export type Rivales = z.infer<typeof zRivales>;
export const SANS_RIVALES: Rivales = { jours: {}, parties: [], perdues: [], faites: [], finies: [] };

/** Une affiche déjà prise, ou honorée, ne se lit plus au tableau. */
export const encoreAffichees = (affiches: readonly Affiche[], r: Rivales | undefined, jour: number): Affiche[] =>
  r === undefined ? [...affiches] : affiches.filter((a) => !r.parties.some((x) => x.source === a.source) && !r.faites.some((x) => x.source === a.source && x.jusqua > jour));

/** Elle n'est ni partie, ni perdue, ni défaite. */
export const estIci = (c: Pick<CompagnieDIci, "id">, r: Rivales | undefined): boolean => r === undefined || (!r.parties.some((x) => x.compagnie === c.id) && !r.perdues.some((x) => x.compagnie === c.id) && !r.finies.includes(c.id));

// ——— Prendre une affiche ———

/** Au-delà, on ne rejoue pas chaque journée manquée : le tableau d'il y a un mois n'existe plus. */
const JOURS_REJOUES = 14;
/** Une compagnie libre se décide un jour sur quatre : sans cela, une salle vide son tableau avant que le personnage ne le lise. */
const CHANCE_DE_PARTIR = 4;
/** Jusqu'où une compagnie regarde au-dessus de son rang. */
const AUDACE: Readonly<Record<Maniere, number>> = { prudent: -1, venal: 0, loyal: 0, reckless: 1, devout: 0 };
/** Ce qui se prend sans y laisser sa vie, et que l'on ne raconte pas. */
const SANS_DANGER: ReadonlySet<GenreDAffiche> = new Set(["survey", "gather", "delivery", "guard", "missing", "inquiry", "escort"]);

/** Les départs depuis le dernier jour vécu, à graine fixe ; `affiches` : ce que personne n'a pris. */
export function prendreDesAffiches(r: Rivales, p: { cityId: string; graine: number; jour: number; compagnies: readonly CompagnieDIci[]; affiches: readonly Affiche[]; /** La page du lieu d'une affiche. */ lieuDe?: (a: Affiche) => string | undefined }): Rivales {
  const dernier = r.jours[p.cityId];
  let parties = r.parties;
  // Le premier jour, tout le monde est là : le personnage voit la maison au complet.
  const debut = dernier === undefined ? p.jour : Math.max(dernier + 1, p.jour - JOURS_REJOUES + 1);
  for (let jour = debut; jour <= p.jour && dernier !== undefined; jour++) {
    for (const c of p.compagnies) {
      if (parties.length >= PARTIES_MAX || !estIci(c, { ...r, parties })) continue;
      const rng = new SeededRng(deriveSeed(p.graine, "depart", c.id, jour));
      if (rng.nextInt(CHANCE_DE_PARTIR) !== 0) continue;
      const aSaMesure = encoreAffichees(p.affiches, { ...r, parties }, jour).filter((a) => a.genre !== "rescue" && !a.pourTous && a.echeance > jour && a.rang <= Math.max(0, c.rang + AUDACE[c.maniere]) && a.rang >= c.rang - 1);
      if (aSaMesure.length === 0) continue;
      // Qui aime l'argent prend la plus grosse prime ; les autres, au hasard.
      const a = c.maniere === "venal" ? [...aSaMesure].sort((x, y) => y.primeCp - x.primeCp)[0]! : aSaMesure[rng.nextInt(aSaMesure.length)]!;
      const lieu = p.lieuDe?.(a);
      const bande = a.quete.objectives.find((o) => o.check?.kind === "band_broken")?.check;
      parties = [
        ...parties,
        { compagnie: c.id, nom: c.nom, rang: c.rang, meneur: c.gens[0]!.nom, source: a.source, titre: a.quete.title, rangDeLaQuete: a.rang, genre: a.genre, ...(a.affaire ? { affaire: a.affaire } : {}), ...(lieu ? { lieu } : {}), ...(bande?.kind === "band_broken" ? { force: bande.strength } : {}), cityId: p.cityId, depuis: jour, fin: a.echeance },
      ];
    }
  }
  // Les maisons vues le plus récemment : un long voyage n'allonge pas la scène.
  const jours = Object.entries({ ...r.jours, [p.cityId]: p.jour }).sort((a, b) => b[1] - a[1]).slice(0, FAITES_MAX);
  return { ...r, parties, jours: Object.fromEntries(jours) };
}

// ——— En revenir, ou pas ———

export type IssueDeLaPrise = "succeeded" | "returned" | "one_dead" | "lost";
/** §11.8 : l'écart de rang fait la chance ; un échec coûte d'autant plus qu'on visait haut. */
export function issueDeLaQuetePrise(p: { graine: number; compagnie: Rang; quete: Rang; sansDanger?: boolean }): IssueDeLaPrise {
  const rng = new SeededRng(deriveSeed(p.graine, "issue"));
  const ecart = p.compagnie - p.quete;
  const reussit = ecart > 0 ? 9 : ecart === 0 ? 7 : 4;
  if (rng.nextInt(10) < reussit) return "succeeded";
  if (ecart > 0 || p.sansDanger) return "returned";
  if (ecart === 0) return rng.nextInt(3) === 0 ? "one_dead" : "returned";
  return rng.nextInt(2) === 0 ? "lost" : "returned";
}

/** Une affiche honorée ne revient pas de la saison. */
const REPOS_DE_L_AFFICHE = 60;
/** Au-delà, plus personne ne cherche une compagnie perdue. */
const RECHERCHES = 90;

/** Les parties dont l'échéance est venue, et leur issue. Le service en tire ce que le monde y gagne ou y perd. */
export function cellesQuiRentrent(r: Rivales, p: { graine: number; jour: number }): { rivales: Rivales; issues: { partie: PartieEnCours; issue: IssueDeLaPrise }[] } {
  const issues = r.parties.filter((x) => x.fin <= p.jour).map((partie) => ({ partie, issue: issueDeLaQuetePrise({ graine: deriveSeed(p.graine, partie.compagnie, partie.source, partie.depuis), compagnie: partie.rang, quete: partie.rangDeLaQuete, sansDanger: SANS_DANGER.has(partie.genre) }) }));
  const vieilles = r.perdues.filter((x) => p.jour - x.depuis >= RECHERCHES);
  if (issues.length === 0 && vieilles.length === 0) return { rivales: r, issues };
  const faites = issues.filter((x) => x.issue === "succeeded").map((x) => ({ source: x.partie.source, jusqua: p.jour + REPOS_DE_L_AFFICHE }));
  return {
    rivales: {
      ...r,
      parties: r.parties.filter((x) => x.fin > p.jour),
      perdues: r.perdues.filter((x) => !vieilles.includes(x)),
      finies: [...r.finies, ...vieilles.map((x) => x.compagnie)].slice(-FAITES_MAX),
      faites: [...r.faites.filter((x) => x.jusqua > p.jour), ...faites].slice(-FAITES_MAX),
    },
    issues,
  };
}

/** Une compagnie qui n'est pas rentrée : `membre`, la page de qui en reste. */
export const noterPerdue = (r: Rivales, partie: PartieEnCours, membre: { id: string; nom: string }, ou: string): Rivales => ({
  ...r,
  perdues: [...r.perdues, { compagnie: partie.compagnie, nom: partie.nom, titre: partie.titre, rang: partie.rangDeLaQuete, membre, ou, depuis: partie.fin }].slice(-PERDUES_MAX),
});
/** Retrouvée, elle ne s'affiche plus ; ce qu'il en reste ne repart pas. */
export function retrouver(r: Rivales, membreId: string): Rivales {
  const elle = r.perdues.find((x) => x.membre.id === membreId);
  return elle ? { ...r, perdues: r.perdues.filter((x) => x !== elle), finies: [...r.finies, elle.compagnie].slice(-FAITES_MAX) } : r;
}

// ——— Une annonce au comptoir ———

/** Qui répond à l'annonce du personnage, à graine fixe : un à trois, meilleurs quand son rang et son renom sont hauts. */
export function candidatsPour(p: { cityId: string; graine: number; jour: number; forme: FormeDeMaison; rangDuPj: Rang; /** De 0 à 1. */ renom: number; langue: Langue | null }): { nom: string; rang: Rang }[] {
  const rng = new SeededRng(deriveSeed(p.graine, "candidats", p.cityId, p.jour));
  const n = 1 + Math.min(2, rng.nextInt(2) + (p.renom >= 0.5 || p.rangDuPj >= 3 ? 1 : 0));
  // Le meilleur de quelques tirages : on se presse auprès d'un nom connu.
  const essais = 1 + Math.min(3, Math.floor(p.rangDuPj / 2) + (p.renom >= 0.5 ? 1 : 0));
  return Array.from({ length: n }, (_, i) => {
    const nom = givenName(rng, p.langue);
    const rangs = Array.from({ length: essais }, (_, j) => rangDuPnj({ graine: deriveSeed(p.graine, "candidat", p.cityId, p.jour, i, j), niveau: 20, age: null, maison: p.forme }));
    // Personne ne se présente à deux rangs au-dessus de qui recrute.
    return { nom, rang: Math.min(Math.max(...rangs), p.rangDuPj + 1) as Rang };
  });
}
