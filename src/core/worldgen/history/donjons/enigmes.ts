import { SeededRng } from "../../../dice/rng";
import { thingDc, thingLabelFr, type ThingKind, type ThingQuality } from "../../../rules/fineDc";
import type { LangueEcrite } from "../../../rules/etudesEtat";
import { CRANS_D_EAU, FORME_DU_MECANISME, MECANISMES, motSimple, type Choix, type FamilleDOffrande, type Mecanisme, type Solution } from "../../../rules/mecanismes";
import { etatDuResume, figureDuResume, villeDuResume } from "../../../schemas/blocks/historySummary";
import { fetesDeLAnnee, type GenreDeFete } from "../../culture/fetes";
import { MOTIFS, motifsDuPeuple, type Motif } from "../../culture/peuple";
import { deriveSeed } from "../../seed";
import { AGE_DE_LA_LEGENDE } from "../legendes";
import { langueDuLieu } from "../livresAnciens";
import type { LieuDAventure } from "../lieuxAventure";
import { peupleDuLieu, piegesDuGenre } from "../pagesDesLieux";
import type { Besoin, Groupe } from "./ecologie";
import type { MainDuMj } from "../../../schemas/blocks/dungeon";
import type { Niveau, SourcesDuNiveau } from "./niveau";

/**
 * V4-358 (`specs/histoire-du-monde.md` §32.5) — l'énigme d'un niveau. Sa
 * solution sort d'un fait du monde, à graine fixe, et l'indice est ce fait :
 * qui connaît l'histoire du lieu répond, sans que le moteur le fasse à sa
 * place. Le mécanisme est dans la salle de l'épreuve ; il ouvre la porte de ce
 * qu'on gagne, et cette porte a toujours d'autres chemins. Côté serveur
 * seulement (règle absolue 5) ; ce qu'on en montre : `src/i18n/enigmesFr.ts`.
 * Module PUR.
 */

/** Une chose de l'histoire, et l'année où elle prend sa place. */
export interface Date {
  id: string;
  nom: string;
  annee: number;
}
type Nomme = Pick<Date, "id" | "nom">;

/** Les quatre feux d'une lumière à mener : les fêtes de saison, que tout peuple tient ou non. */
export const FETES_DES_FEUX = ["longest_night", "sowing", "longest_day", "harvest"] as const satisfies readonly GenreDeFete[];
export type FeteDuFeu = (typeof FETES_DES_FEUX)[number];

/** Le fait du monde dont la solution sort : ce que la page d'une ville, d'un État, d'une figure ou d'un peuple dit déjà. */
export type FaitDEnigme =
  /** Les pouvoirs qui ont tenu la ville, dans l'ordre. */
  | { genre: "masters"; sujet: Nomme; suite: Date[] }
  /** Les malheurs qui l'ont frappée, par leur genre (`GENRES_DE_FLEAU`). */
  | { genre: "scourges"; sujet: Nomme; suite: Date[] }
  /** Les capitales d'un État. */
  | { genre: "capitals"; sujet: Nomme; suite: Date[] }
  /** Qui tenait la ville l'année où le lieu s'est vidé. */
  | { genre: "last_master"; sujet: Nomme; annee: number; maitre: Nomme }
  | { genre: "figure"; figure: Nomme; role: ReturnType<typeof figureDuResume>["role"]; maison: string | null; etat: Nomme | null; annee: number; factId: string }
  /** Le nom d'avant de la ville, et l'année où elle l'a perdu. */
  | { genre: "old_name"; sujet: Nomme; nom: string; annee: number }
  | { genre: "count"; quoi: "masters" | "capitals" | "centuries"; sujet: Nomme; nombre: number }
  /** `emptied` : l'année où ce lieu s'est vidé, `factId` le fait de la frise. */
  | { genre: "year"; quoi: "founding" | "taken" | "emptied"; sujet: Nomme; annee: number; factId?: string }
  | { genre: "motifs"; peuple: Nomme; motifs: Motif[] }
  | { genre: "feasts"; peuple: Nomme; fetes: FeteDuFeu[]; motifs: Motif[] }
  /** V4-359 : la question du MJ, et sa réponse. */
  | { genre: "written"; question: string; reponse: string };

export interface Enigme {
  /** La salle du mécanisme. */
  salle: string;
  mecanisme: Mecanisme;
  forme: "demande" | "plan";
  /** La porte qu'il ouvre. */
  porte: readonly [string, string];
  fait: FaitDEnigme;
  choix: Choix;
  solution: Solution;
  /** Fausse d'un cran : ce que dit une légende, et l'une des deux réponses que laisse le second indice. */
  leurre: Solution;
  /** Le fait est assez vieux pour que les gens le racontent de travers ; le lieu le dément par une inscription. */
  legende: boolean;
  /** Ce que déclenche une erreur, une fois ; `null` : le mécanisme revient à zéro, sans plus. */
  piege: string | null;
  /** Où pendent les clés, pour une serrure. */
  cles: string | null;
  /** La langue de ce qu'on y a gravé ; `null` : tout le monde la lit. */
  langue: LangueEcrite | null;
}

/** Un poids de plomb, en livres : cinq kilos. */
const POIDS = 10;
const POIDS_MAX = 12;
/** Combien de pouvoirs, de malheurs ou de capitales une énigme demande de ranger. */
const SUITE_MIN = 3;
const SUITE_MAX = 4;

const tirer = <T>(rng: SeededRng, liste: readonly T[]): T => liste[rng.nextInt(liste.length)]!;
function melanger<T>(rng: SeededRng, liste: readonly T[]): T[] {
  const out = [...liste];
  for (let k = out.length - 1; k > 0; k--) {
    const j = rng.nextInt(k + 1);
    [out[k], out[j]] = [out[j]!, out[k]!];
  }
  return out;
}

/** La famille d'offrande où chaque signe se range. */
export const OFFRANDE_DU_MOTIF: Readonly<Record<Motif, FamilleDOffrande>> = {
  salt: "food", honey: "food", bread: "food", grain: "food", vine: "food", bee: "food",
  stars: "flame", ash: "flame", lamp: "flame", fire: "flame", moon: "flame", sun: "flame",
  iron: "metal", bell: "metal", key: "metal", needle: "metal", hammer: "metal",
  spring: "water", river: "water", wave: "water", snow: "water", shell: "water", mist: "water",
  rope: "cloth", wind: "cloth", mask: "cloth", wool: "cloth", hand: "cloth",
  stag: "bone", bone: "bone", yew: "bone", raven: "bone", horse: "bone", wolf: "bone", serpent: "bone",
  glass: "gem", amber: "gem", standing_stone: "gem", mirror: "gem", tower: "gem",
};

/** Les fêtes de saison d'un peuple, telles que les tiennent ses villes. */
function fetesDuPeuple(monde: number, peuple: string, climat: number | null): FeteDuFeu[] {
  const ville = { seed: monde, history_present: { ancestry: { seed: monde, peoples: [{ key: peuple, share: 100, climate: climat }] } } } as Parameters<typeof fetesDeLAnnee>[0];
  const tenues = new Set(fetesDeLAnnee(ville).map((f) => f.genre));
  return FETES_DES_FEUX.filter((f) => tenues.has(f));
}

/** Ce que l'histoire sait du lieu l'année où il se vide : qui a posé l'énigme n'a rien su d'après. */
function connu(lieu: LieuDAventure, { world, resume }: SourcesDuNiveau) {
  const id = lieu.ruinSiteId ?? lieu.anchorSiteId;
  const nomDe = (s: string): string | null => world.sites.find((x) => x.id === s)?.name ?? resume.ruins.find((r) => r[0] === s)?.[1] ?? (world.freeSites ?? []).find((x) => x.id === s)?.name ?? null;
  const etats = new Map(resume.states.map((e) => [e[0], etatDuResume(e)]));
  const nomDEtat = (s: string): string | null => etats.get(s)?.name ?? null;
  const ligne = resume.towns.find((t) => t[0] === id);
  const dite = ligne ? villeDuResume(ligne) : null;
  const ville: Nomme = { id, nom: nomDe(id) ?? lieu.name };
  const tenue = (dite?.masters ?? []).filter(([annee]) => annee <= lieu.year);
  // Qui la reprend après un temps sans maître l'a tenue deux fois : ce sont deux places dans la suite.
  const maitres = tenue.flatMap(([annee, e]): Date[] => {
    const nom = e === null ? null : nomDEtat(e);
    return e === null || nom === null ? [] : [{ id: e, nom, annee }];
  });
  const etat = lieu.stateId === null ? undefined : etats.get(lieu.stateId);
  const capitales = (etat?.capitals ?? []).flatMap(([annee, s]): Date[] => {
    const nom = nomDe(s);
    return nom === null || annee > lieu.year ? [] : [{ id: s, nom, annee }];
  });
  const peuple = peupleDuLieu(lieu, world);
  const climat = resume.present?.ancestry?.peoples.find(([p]) => p === peuple)?.[1] ?? null;
  const fonde = dite?.foundedYear ?? null;
  const fleaux = (dite?.scourges ?? []).filter((f) => f.year <= lieu.year).map((f): Date => ({ id: f.kind, nom: f.kind, annee: f.year })).sort((a, b) => a.annee - b.annee);
  return { ville, tenue, fonde: fonde !== null && fonde <= lieu.year ? fonde : null, fleaux, maitres, etat, capitales, nomDEtat, etats, peuple: peuple === null ? null : { id: peuple, nom: world.cultures.find((c) => c.id === peuple)?.name ?? peuple, climat } };
}

/** Trois ou quatre places de suite, sans que rien y revienne ni ne partage une année : l'ordre n'a qu'une lecture. */
function suiteSansRepetition(rng: SeededRng, liste: readonly Date[]): Date[] | null {
  const bonnes: Date[][] = [];
  for (let n = SUITE_MAX; n >= SUITE_MIN && bonnes.length === 0; n--) {
    for (let k = 0; k + n <= liste.length; k++) {
      const s = liste.slice(k, k + n);
      // Une place ailleurs dans la suite rendrait l'ordre douteux.
      const seul = s.every((d) => liste.filter((x) => x.id === d.id || x.nom === d.nom).length === 1);
      if (seul && s.every((d, i) => i === 0 || d.annee > s[i - 1]!.annee)) bonnes.push(s);
    }
  }
  return bonnes.length > 0 ? tirer(rng, bonnes) : null;
}

type Tiree = Pick<Enigme, "fait" | "choix" | "solution" | "leurre">;

/** La solution d'un mécanisme dans ce lieu, et le fait dont elle sort ; `null` : l'histoire du lieu n'a pas de quoi. */
export function solutionDe(lieu: LieuDAventure, rang: number, mecanisme: Mecanisme, sources: SourcesDuNiveau): Tiree | null {
  const { world, resume } = sources;
  const rng = new SeededRng(deriveSeed(world.seed, "donjon:enigme", lieu.id, rang, mecanisme));
  const c = connu(lieu, sources);
  const motifs = c.peuple ? motifsDuPeuple(world.seed, c.peuple.id, c.peuple.climat) : [];
  const autresMotifs = (n: number): Motif[] => melanger(rng, MOTIFS.filter((m) => !motifs.includes(m))).slice(0, n);

  switch (mecanisme) {
    case "key_lock": {
      const maitre = c.maitres.filter((m) => m.annee < lieu.year).at(-1);
      // Un maître parti avant ne tenait plus la ville : le résumé garde aussi l'année où elle n'a plus personne.
      if (!maitre || c.tenue.filter(([a]) => a < lieu.year).at(-1)?.[1] !== maitre.id) return null;
      const autres = new Map<string, string>();
      for (const m of [...c.maitres].reverse()) if (m.id !== maitre.id && m.nom !== maitre.nom) autres.set(m.id, m.nom);
      for (const e of melanger(rng, [...c.etats.values()])) if (autres.size < 3 && e.stateId !== maitre.id && e.name !== maitre.nom) autres.set(e.stateId, e.name);
      const fausses = [...autres.keys()].slice(0, 3);
      if (fausses.length < 2) return null;
      return {
        fait: { genre: "last_master", sujet: c.ville, annee: lieu.year, maitre: { id: maitre.id, nom: maitre.nom } },
        choix: { of: "key_lock", keys: melanger(rng, [maitre.id, ...fausses]) },
        solution: { of: "key_lock", key: maitre.id },
        // Le maître d'avant, s'il y en a eu un.
        leurre: { of: "key_lock", key: fausses[0]! },
      };
    }
    case "lever_order": {
      const possibles = [
        { genre: "masters" as const, sujet: c.ville, suite: suiteSansRepetition(rng, c.maitres) },
        { genre: "scourges" as const, sujet: c.ville, suite: suiteSansRepetition(rng, c.fleaux) },
        ...(c.etat ? [{ genre: "capitals" as const, sujet: { id: c.etat.stateId, nom: c.etat.name }, suite: suiteSansRepetition(rng, c.capitales) }] : []),
      ].flatMap((p) => (p.suite ? [{ ...p, suite: p.suite }] : []));
      if (possibles.length === 0) return null;
      const fait = tirer(rng, possibles);
      const ordre = fait.suite.map((d) => d.id);
      const k = rng.nextInt(ordre.length - 1);
      const faux = [...ordre];
      [faux[k], faux[k + 1]] = [faux[k + 1]!, faux[k]!];
      return { fait, choix: { of: "lever_order", levers: melanger(rng, ordre) }, solution: { of: "lever_order", order: ordre }, leurre: { of: "lever_order", order: faux } };
    }
    case "weight_plate": {
      const siecles = c.fonde === null ? 0 : Math.floor((lieu.year - c.fonde) / 100);
      const possibles = [
        { quoi: "masters" as const, sujet: c.ville, nombre: new Set(c.maitres.map((m) => m.id)).size },
        ...(c.etat ? [{ quoi: "capitals" as const, sujet: { id: c.etat.stateId, nom: c.etat.name }, nombre: new Set(c.capitales.map((m) => m.id)).size }] : []),
        { quoi: "centuries" as const, sujet: c.ville, nombre: siecles },
      ].filter((p) => p.nombre >= 2 && p.nombre < POIDS_MAX);
      if (possibles.length === 0) return null;
      const p = tirer(rng, possibles);
      const autour = (n: number): Solution => ({ of: "weight_plate", min: n * POIDS - POIDS / 2 + 1, max: n * POIDS + POIDS / 2 - 1 });
      return {
        fait: { genre: "count", ...p },
        choix: { of: "weight_plate", unit: POIDS, pieces: POIDS_MAX },
        solution: autour(p.nombre),
        leurre: autour(p.nombre + (rng.nextInt(2) === 0 ? 1 : -1)),
      };
    }
    case "symbol_match": {
      if (!c.peuple || motifs.length < 2) return null;
      // Chaque roue porte un seul signe du peuple, parmi quatre.
      const wheels = motifs.map((m) => melanger(rng, [m, ...autresMotifs(3)]));
      const k = rng.nextInt(motifs.length);
      const faux = tirer(rng, wheels[k]!.filter((x) => x !== motifs[k]));
      return {
        fait: { genre: "motifs", peuple: { id: c.peuple.id, nom: c.peuple.nom }, motifs },
        choix: { of: "symbol_match", wheels },
        solution: { of: "symbol_match", wheels: motifs },
        leurre: { of: "symbol_match", wheels: motifs.map((m, i) => (i === k ? faux : m)) },
      };
    }
    case "light_beam": {
      if (!c.peuple || motifs.length === 0) return null;
      const fetes = fetesDuPeuple(world.seed, c.peuple.id, c.peuple.climat);
      if (fetes.length === 0) return null;
      const targets = melanger(rng, [motifs[0]!, ...autresMotifs(3)]);
      return {
        fait: { genre: "feasts", peuple: { id: c.peuple.id, nom: c.peuple.nom }, fetes, motifs },
        choix: { of: "light_beam", sources: [...FETES_DES_FEUX], targets },
        solution: { of: "light_beam", lit: fetes, mirror: motifs[0]! },
        leurre: { of: "light_beam", lit: fetes, mirror: tirer(rng, targets.filter((t) => t !== motifs[0])) },
      };
    }
    case "water_level": {
      const prises = c.tenue.slice(1).filter(([, e]) => e !== null);
      const possibles = [
        { quoi: "emptied" as const, sujet: { id: lieu.id, nom: lieu.name }, annee: lieu.year, factId: lieu.factId },
        ...(c.fonde === null ? [] : [{ quoi: "founding" as const, sujet: c.ville, annee: c.fonde }]),
        ...(prises.length === 0 ? [] : [{ quoi: "taken" as const, sujet: c.ville, annee: prises.at(-1)![0] }]),
      ];
      const p = tirer(rng, possibles);
      // Une seule des six marques est la bonne année ; les autres s'en écartent de sept à vingt ans chacune.
      const niveau = 1 + rng.nextInt(CRANS_D_EAU);
      const marks: number[] = [];
      for (let k = niveau - 1, a = p.annee; k >= 0; k--) {
        marks[k] = a;
        a -= 7 + rng.nextInt(14);
      }
      for (let k = niveau; k < CRANS_D_EAU; k++) marks[k] = marks[k - 1]! + 7 + rng.nextInt(14);
      return {
        fait: { genre: "year", ...p },
        choix: { of: "water_level", marks },
        solution: { of: "water_level", level: niveau },
        leurre: { of: "water_level", level: niveau === 1 ? 2 : niveau === CRANS_D_EAU || rng.nextInt(2) === 0 ? niveau - 1 : niveau + 1 },
      };
    }
    case "password": {
      const figures = (resume.figures ?? []).map(figureDuResume).filter((f) => anneeDuFait(f.events[0]!) <= lieu.year);
      const siennes = figures.filter((f) => (lieu.stateId !== null && f.stateId === lieu.stateId) || f.siteId === c.ville.id);
      const ancien = (resume.oldNames ?? []).filter(([s, a]) => s === c.ville.id && a <= lieu.year).at(-1);
      // Un nom que deux personnes portent, ou dont on ne sait pas dire laquelle, n'est pas un mot de passe.
      const nommables = siennes.filter((f) => figures.filter((x) => motSimple(x.name) === motSimple(f.name)).length === 1 && siennes.filter((x) => x.role === f.role && anneeDuFait(x.events[0]!) === anneeDuFait(f.events[0]!)).length === 1);
      const fondatrices = nommables.filter((f) => f.role === "fondateur");
      const f = nommables.length === 0 ? null : tirer(rng, fondatrices.length > 0 ? fondatrices : nommables);
      const mots = (nom: string): Solution => ({ of: "password", name: nom, words: motsQuiPassent(nom) });
      if (f) {
        const autres = figures.filter((x) => !motsQuiPassent(x.name).some((m) => motsQuiPassent(f.name).includes(m)));
        const etat = f.stateId === null ? null : c.nomDEtat(f.stateId);
        return {
          fait: { genre: "figure", figure: { id: f.id, nom: f.name }, role: f.role, maison: f.houseName, etat: etat === null ? null : { id: f.stateId!, nom: etat }, annee: anneeDuFait(f.events[0]!), factId: f.events[0]! },
          choix: { of: "password" },
          solution: mots(f.name),
          leurre: mots(autres.length > 0 ? tirer(rng, autres).name : c.ville.nom),
        };
      }
      if (!ancien) return null;
      return { fait: { genre: "old_name", sujet: c.ville, nom: ancien[2], annee: ancien[1] }, choix: { of: "password" }, solution: mots(ancien[2]), leurre: mots(c.ville.nom) };
    }
    case "offering": {
      if (!c.peuple || motifs.length === 0) return null;
      const families = [...new Set(motifs.map((m) => OFFRANDE_DU_MOTIF[m]))];
      const autres = [...new Set(Object.values(OFFRANDE_DU_MOTIF))].filter((x) => !families.includes(x));
      return { fait: { genre: "motifs", peuple: { id: c.peuple.id, nom: c.peuple.nom }, motifs }, choix: { of: "offering" }, solution: { of: "offering", families }, leurre: { of: "offering", families: [tirer(rng, autres)] } };
    }
  }
}

/** L'année écrite dans l'identifiant d'un fait (`idOf`). */
const anneeDuFait = (id: string): number => Number(id.split(":")[1]);

/** Le nom entier, ou le prénom seul : « Ysolde », pour « Ysolde de Brac ». */
function motsQuiPassent(nom: string): string[] {
  const entier = motSimple(nom);
  const premier = entier.split(" ")[0]!;
  return premier.length >= 3 && premier !== entier ? [entier, premier] : [entier];
}

/** L'année du fait, quand il en a une que les gens peuvent déformer. */
export function anneeDuFaitDEnigme(f: FaitDEnigme): number | null {
  if (f.genre === "motifs" || f.genre === "feasts" || f.genre === "count" || f.genre === "written") return null;
  return "suite" in f ? f.suite.at(-1)!.annee : f.annee;
}

/** V4-359 : la porte que le MJ a écrite est un mot de passe ; un nom du même monde, qui ne passe pas, sert d'autre réponse au second indice. */
function reponseDuMj(p: MainDuMj["doors"][number], lieu: LieuDAventure, { world, resume }: SourcesDuNiveau, rng: SeededRng): Tiree {
  const words = [...new Set(p.answers.map(motSimple))];
  const noms = [...world.sites.map((s) => s.name), ...resume.states.map((e) => etatDuResume(e).name)].filter((n) => !words.includes(motSimple(n)));
  const faux = noms.length > 0 ? tirer(rng, noms) : lieu.name;
  return { fait: { genre: "written", question: p.question, reponse: p.answers[0]! }, choix: { of: "password" }, solution: { of: "password", name: p.answers[0]!, words }, leurre: { of: "password", name: faux, words: [motSimple(faux)] } };
}

/** Une énigme à ce niveau ? Au réglage « quelques », un sur trois. */
function enAUne(world: SourcesDuNiveau["world"], lieu: LieuDAventure, rang: number): boolean {
  if (world.enigmes === "nombreuses") return true;
  return world.enigmes === "quelques" && deriveSeed(world.seed, "donjon:enigme", lieu.id, rang) % 3 === 0;
}

/**
 * L'énigme de ce niveau, `niveau` tel qu'il se tire (sans les écarts) ;
 * `null` : aucune. Un lieu sans profondeur n'a pas de porte à ouvrir.
 */
export function enigmeDuNiveau(lieu: LieuDAventure, niveau: Niveau, sources: SourcesDuNiveau): Enigme | null {
  const { world, resume } = sources;
  const duMj = lieu.main?.doors.find((d) => d.level === niveau.rang);
  if (!duMj && !enAUne(world, lieu, niveau.rang)) return null;
  const prise = niveau.salles.findIndex((s) => s.role === "reward");
  const epreuve = niveau.salles.find((s) => s.role === "trial");
  const lien = niveau.liens.find((l) => l.acces === "closed" && l.salles.includes(prise));
  if (!epreuve || !lien) return null;

  const rng = new SeededRng(deriveSeed(world.seed, "donjon:enigme", lieu.id, niveau.rang, "salle"));
  // Un même lieu ne pose pas deux fois la même question : chaque niveau prend le mécanisme suivant.
  const ordre = melanger(new SeededRng(deriveSeed(world.seed, "donjon:enigme", lieu.id)), MECANISMES);
  const possibles = duMj ? [{ mecanisme: "password" as const, ...reponseDuMj(duMj, lieu, sources, rng) }] : ordre.flatMap((m) => {
    const t = solutionDe(lieu, niveau.rang, m, sources);
    return t ? [{ mecanisme: m, ...t }] : [];
  });
  // L'eau n'a besoin que de l'année du lieu : il y en a toujours au moins une.
  const tiree = possibles[(niveau.rang - 1) % possibles.length]!;
  const pieges = piegesDuGenre(lieu.genre);
  const annee = anneeDuFaitDEnigme(tiree.fait);
  const ailleurs = niveau.salles.filter((s, k) => k !== prise && s !== epreuve);
  return {
    ...tiree,
    salle: epreuve.id,
    forme: FORME_DU_MECANISME[tiree.mecanisme],
    porte: [niveau.salles[lien.salles[0]]!.id, niveau.salles[lien.salles[1]]!.id],
    legende: annee !== null && resume.presentYear - annee >= AGE_DE_LA_LEGENDE,
    piege: pieges.length > 0 && rng.nextInt(2) === 0 ? tirer(rng, pieges) : null,
    cles: tiree.mecanisme === "key_lock" ? tirer(rng, ailleurs).id : null,
    langue: langueDuLieu(lieu, world, resume),
  };
}

/** Les sorts du SRD qui passent une porte, et comment ; l'emplacement est leur coût. */
export const SORTS_DE_PASSAGE = [
  { cle: "knock", niveau: 2, effet: "opens", bruit: true },
  { cle: "gaseous-form", niveau: 3, effet: "crosses", bruit: false },
  { cle: "stone-shape", niveau: 4, effet: "opens", bruit: false },
  { cle: "dimension-door", niveau: 4, effet: "crosses", bruit: false },
  { cle: "passwall", niveau: 5, effet: "opens", bruit: false },
] as const;
/** Celui qui fait lire l'inscription, sans rien ouvrir. */
export const SORT_DE_TRADUCTION = { cle: "comprehend-languages", niveau: 1 } as const;

export type AutreChemin =
  /** Du bruit : le niveau est alerté. Un jet de Force. */
  | { genre: "force"; qualite: ThingQuality<"forcible"> }
  /** Du temps ; un échec vaut une erreur au mécanisme. */
  | { genre: "pick"; qualite: ThingQuality<"lock">; minutes: number }
  /** Une autre route jusqu'à la même salle ; `cache` : elle reste à trouver. */
  | { genre: "detour"; par: string[]; cache: boolean }
  | { genre: "magic"; sorts: typeof SORTS_DE_PASSAGE }
  /** Qui vit là connaît le passage ; son prix est son besoin. */
  | { genre: "someone"; groupe: string; besoin: Besoin };

const MINUTES_POUR_CROCHETER = 10;
const PORTES = ["flimsy", "sturdy", "reinforced"] as const;
const SERRURES = ["simple", "good", "master"] as const;
/** La solidité suit la profondeur (choix maison) : ce qu'on descend chercher est mieux fermé. */
const solidite = (rang: number): 0 | 1 | 2 => (rang === 1 ? 0 : rang <= 4 ? 1 : 2);

/** Ce que la phrase vise est-il la porte de la salle, et non un coffre qui s'y trouve ? */
export const estLaPorte = (chose: { kind: ThingKind; noun: string }): boolean => chose.kind !== "wall" && ["porte", "serrure", "verrou", "cadenas"].includes(chose.noun);
/** Le DD de la porte d'un niveau, le même que celui que l'écran annonce. */
export function ddDeLaPorte(rang: number, kind: "lock" | "forcible"): { label: string; dc: number } {
  const qualite = kind === "lock" ? SERRURES[solidite(rang)] : PORTES[solidite(rang)];
  return { label: thingLabelFr(kind, qualite), dc: thingDc(kind, qualite) };
}

/** Les autres chemins de cette porte. Les trois premiers genres n'en dépendent de rien : il y en a toujours. */
export function autresChemins(niveau: Niveau, enigme: Pick<Enigme, "porte">, groupes: readonly (Pick<Groupe, "id"> & { besoin: Besoin | null })[] = []): AutreChemin[] {
  const s = solidite(niveau.rang);
  const chemins: AutreChemin[] = [
    { genre: "force", qualite: PORTES[s] },
    { genre: "pick", qualite: SERRURES[s], minutes: MINUTES_POUR_CROCHETER },
    { genre: "magic", sorts: SORTS_DE_PASSAGE },
  ];
  const autour = detour(niveau, enigme.porte);
  if (autour) chemins.push(autour);
  for (const g of groupes) if (g.besoin) chemins.push({ genre: "someone", groupe: g.id, besoin: g.besoin });
  return chemins;
}

/** Le plus court chemin jusqu'à la salle fermée sans passer par sa porte. */
function detour(niveau: Niveau, porte: readonly [string, string]): Extract<AutreChemin, { genre: "detour" }> | null {
  const but = niveau.salles.findIndex((s) => s.role === "reward");
  const rang = new Map(niveau.salles.map((s, k) => [s.id, k]));
  const fermee = porte.map((id) => rang.get(id));
  const liens = niveau.liens.filter((l) => !l.salles.every((k) => fermee.includes(k)));
  const venu = new Map<number, { de: number; cache: boolean } | null>([[0, null]]);
  for (const k of venu.keys()) {
    for (const l of liens) {
      if (!l.salles.includes(k)) continue;
      const vers = l.salles[0] === k ? l.salles[1] : l.salles[0];
      if (!venu.has(vers)) venu.set(vers, { de: k, cache: l.acces === "hidden" });
    }
  }
  if (!venu.has(but)) return null;
  const par: string[] = [];
  let cache = false;
  for (let k = but, v = venu.get(k); v; k = v.de, v = venu.get(k)) {
    cache ||= v.cache;
    par.unshift(niveau.salles[v.de]!.id);
  }
  return { genre: "detour", par, cache };
}
