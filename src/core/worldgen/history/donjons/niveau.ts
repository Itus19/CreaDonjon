import { SeededRng } from "../../../dice/rng";
import type { Ecart } from "../../../rules/donjonsEtat";
import type { LangueEcrite } from "../../../rules/etudesEtat";
import type { HistorySummary } from "../../../schemas/blocks/historySummary";
import { motifsDuPeuple, type Motif } from "../../culture/peuple";
import type { Manieres } from "../../coutumes";
import { especeDe } from "../../especes";
import { graineDesMorts, maniereDueLegere } from "../../jugementDesCoutumes";
import { deriveSeed } from "../../seed";
import { NOUVELLES_VALEURS } from "../../valeurs";
import type { AbstractWorld } from "../../world";
import type { LieuDAventure } from "../lieuxAventure";
import { contenuDuLieu, identifiant, peupleDuLieu, piegesDuGenre, type Piece } from "../pagesDesLieux";
import {
  BATISSEURS_DEF, batisseursDuGenre, chuteDuFait, POUR_LA_PRISE, POUR_LE_SOMMET, SIGNES_DE_L_OCCUPANT, traceDeLaChute, type Batisseur, type SigneDeLOccupant, type TraceDeLaChute,
} from "./batisseurs";
import { chefDuNiveau } from "./ecologie";
import { profondeurDe } from "./profondeur";

/**
 * V4-356 (`specs/histoire-du-monde.md` §32.2, §32.3, ADR 0210) — un niveau
 * d'un lieu d'aventure : un petit graphe de salles, tiré à graine fixe quand
 * on y entre, jamais avant, et jamais gardé. La graine est celle du lieu et le
 * rang du niveau : deux visites donnent le même. Seul ce qu'on y change est
 * gardé avec la partie (`rules/donjonsEtat.ts`), et `avecLesEcarts` le repose.
 *
 * Le premier niveau garde les pièces de V4-43 ; un lieu sans profondeur n'a
 * qu'elles, sans graphe, comme avant. La forme ne dépend pas de la profondeur
 * du lieu : si le réglage change en cours de partie, les salles gardent leur
 * identifiant, et les écarts leur place. Module PUR.
 */

export const SALLES_MIN = 5;
export const SALLES_MAX = 9;
/** Dès tant de salles, un niveau a une boucle ; dès tant, une seconde descente. */
const SALLES_D_UNE_BOUCLE = 6;
const SALLES_D_UNE_SECONDE_DESCENTE = 7;
/** Une boucle sur tant (en pour cent) passe par un passage caché. */
const BOUCLE_CACHEE = 50;

/** Les cinq rôles d'un niveau : un seuil gardé, une épreuve sans combat, un revers, le plus grand danger, ce qu'on gagne. Les autres salles sont de passage. */
export const ROLES_DE_SALLE = ["threshold", "trial", "setback", "summit", "reward"] as const;
export type RoleDeSalle = (typeof ROLES_DE_SALLE)[number];

/** Ce qu'on a changé dans une salle. */
export interface EtatDeSalle {
  videe?: true;
  /** Ce qui vivait là a fui, et sait qui est venu. */
  alertee?: true;
  occupant?: "killed" | "left";
  enigmeResolue?: true;
  piege?: "sprung" | "disarmed";
  laisse?: { id: string; label: string; qty: number }[];
}

export interface Salle {
  /** Stable d'une visite à l'autre : la pièce de V4-43 garde le sien. */
  id: string;
  /** `null` : une des pièces de V4-43, qui se décrit elle-même. */
  batisseur: Batisseur | null;
  piece?: Piece;
  /** Le combien-t-ième de ce bâtisseur dans le niveau, pour ne pas nommer deux salles pareil. */
  numero: number;
  plan: string;
  role: RoleDeSalle | null;
  chute: TraceDeLaChute | null;
  signe: SigneDeLOccupant | null;
  /** La langue de ce qu'on y a gravé, celle de qui a bâti ; `null` : rien d'écrit. */
  grave: LangueEcrite | null;
  motif: Motif | null;
  /** La manière dont ce peuple traite ses morts, dans un caveau. */
  morts: Manieres | null;
  /** Une clé de piège du SRD ; ses chiffres viennent de sa fiche. */
  piege: string | null;
  etat: EtatDeSalle;
}

export interface Lien {
  /** Deux rangs de `salles`, le plus petit d'abord. */
  salles: readonly [number, number];
  acces: "open" | "closed" | "hidden";
}

export interface Descente {
  salle: number;
  acces: "open" | "hidden" | "guarded";
}

export interface Niveau {
  lieuId: string;
  rang: number;
  /** Le dernier niveau du lieu. */
  fond: boolean;
  /** La première est l'entrée : on y arrive du dehors, ou du niveau d'au-dessus. */
  salles: Salle[];
  /** Vide dans un lieu sans profondeur : on y va partout, comme avant. */
  liens: Lien[];
  /** Vides au fond. Toutes mènent à l'entrée du niveau d'en dessous. */
  descentes: Descente[];
  /** La taille des portes et des meubles, d'après l'espèce de qui a bâti ; `null` : ordinaire. */
  portes: "low" | "high" | null;
}

export interface SourcesDuNiveau {
  world: AbstractWorld;
  resume: HistorySummary;
}

const tirer = <T>(rng: SeededRng, liste: readonly T[]): T => liste[rng.nextInt(liste.length)]!;

/** La forme seule : le chemin de l'entrée à la prise, des salles de côté, et de quoi contourner. */
function forme(rng: SeededRng, n: number): { prise: number; liens: Lien[] } {
  // Le chemin tient quatre salles au moins : seuil, épreuve, sommet, prise.
  const chemin = Math.max(4, Math.ceil(n * 0.6));
  const prise = chemin - 1;
  const liens: Lien[] = [];
  for (let i = 1; i < chemin; i++) liens.push({ salles: [i - 1, i], acces: i === prise ? "closed" : "open" });
  for (let i = chemin; i < n; i++) {
    // Une salle de côté part de n'importe où, sauf de la prise.
    const autour = Array.from({ length: i }, (_, k) => k).filter((k) => k !== prise);
    liens.push({ salles: [tirer(rng, autour), i], acces: "open" });
  }
  if (n >= SALLES_D_UNE_BOUCLE) {
    const joints = new Set(liens.map((l) => l.salles.join()));
    // Tout passage de plus ferme une boucle ; aucun ne va droit de l'entrée à la prise.
    const possibles: [number, number][] = [];
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) if (!joints.has(`${a},${b}`) && !(a === 0 && b === prise)) possibles.push([a, b]);
    liens.push({ salles: tirer(rng, possibles), acces: rng.nextInt(100) < BOUCLE_CACHEE ? "hidden" : "open" });
  }
  return { prise, liens };
}

/** Qui a bâti : les signes de son peuple, sa taille, sa manière de traiter les morts. */
function marquesDesBatisseurs(lieu: LieuDAventure, { world, resume }: SourcesDuNiveau) {
  const peuple = peupleDuLieu(lieu, world);
  if (peuple === null) return { motifs: [] as Motif[], morts: null, portes: null };
  const present = resume.present;
  const climat = present?.ancestry?.peoples.find(([id]) => id === peuple)?.[1] ?? null;
  const espece = world.cultures.find((c) => c.id === peuple)?.species?.key;
  const stature = espece ? especeDe(espece)?.change.stature : undefined;
  const ville = world.sites.find((s) => s.id === lieu.anchorSiteId)?.settlement;
  const ancetres = (present?.values?.peoples.find(([id]) => id === peuple)?.[1][NOUVELLES_VALEURS.indexOf("ancestors")] ?? 0) / 10;
  return {
    motifs: motifsDuPeuple(world.seed, peuple, climat),
    morts: maniereDueLegere(graineDesMorts(world.seed, peuple), ville?.biome ?? "grassland", ville?.townFeatures?.port === true, ancetres),
    portes: stature?.[0] === 100 ? ("low" as const) : (stature?.[4] ?? 0) > 50 ? ("high" as const) : null,
  };
}

const NUE = { role: null, chute: null, signe: null, grave: null, motif: null, morts: null, piege: null };
const salleDe = (piece: Piece): Salle => ({ ...NUE, id: identifiant(piece.name), batisseur: null, piece, numero: 1, plan: piece.kind, etat: {} });

/** Le niveau `rang` de ce lieu (1 : on y entre du dehors) ; `null` : le lieu ne descend pas jusque-là. */
export function niveauDe(lieu: LieuDAventure, rang: number, sources: SourcesDuNiveau): Niveau | null {
  const { world, resume } = sources;
  const profondeur = profondeurDe(lieu, world, resume);
  if (rang < 1 || rang > profondeur) return null;
  const fond = rang === profondeur;
  const contenu = contenuDuLieu(lieu, world, resume);
  if (profondeur === 1) return { lieuId: lieu.id, rang, fond, salles: contenu.pieces.map(salleDe), liens: [], descentes: [], portes: null };

  const rng = new SeededRng(deriveSeed(world.seed, "donjon", lieu.id, rang));
  const fixes = rang === 1 ? contenu.pieces : [];
  const n = Math.max(SALLES_MIN + rng.nextInt(SALLES_MAX - SALLES_MIN + 1), Math.min(SALLES_MAX, fixes.length + 2));
  const { prise, liens } = forme(rng, n);
  const sommet = prise - 1;

  // Où vont les pièces de V4-43 : la première à l'entrée, les autres depuis le bout, donc d'abord dans les salles de côté.
  const pieces = new Map<number, Piece>(fixes.map((p, k) => [k === 0 ? 0 : n - k, p]));
  const piegee = contenu.piege ? [...pieces].find(([, p]) => p.name === contenu.piege!.piece)?.[0] : undefined;
  const passage = Array.from({ length: n }, (_, k) => k).filter((k) => k !== 0 && k !== sommet && k !== prise);
  const revers = piegee !== undefined && passage.includes(piegee) ? piegee : passage.at(-1)!;
  const epreuve = passage.find((k) => k !== revers)!;
  const roles = new Map<number, RoleDeSalle>([[0, "threshold"], [epreuve, "trial"], [revers, "setback"], [sommet, "summit"], [prise, "reward"]]);

  // Ce qui est bâti ne dépend pas de la profondeur du lieu ; ce que montre qui l'occupe, si.
  const monstres = chefDuNiveau(lieu, rang, false, contenu, sources) === "monstres";
  const occupant = chefDuNiveau(lieu, rang, fond, contenu, sources);
  const compte = new Map<Batisseur, number>();
  const choisir = (k: number): Batisseur => {
    if (k === 0) return lieu.genre === "mine" ? "shaft" : "stair";
    const libres = batisseursDuGenre(lieu.genre, monstres).filter((b) => (compte.get(b) ?? 0) < BATISSEURS_DEF[b].max);
    const faits = k === sommet ? libres.filter((b) => POUR_LE_SOMMET.has(b)) : k === prise ? libres.filter((b) => POUR_LA_PRISE.has(b)) : [];
    return tirer(rng, faits.length > 0 ? faits : libres);
  };

  const marques = marquesDesBatisseurs(lieu, sources);
  const cause = lieu.ruinSiteId === null ? null : (resume.ruins.find((r) => r[0] === lieu.ruinSiteId)?.[5] ?? null);
  const chute = chuteDuFait(lieu.factId.split(":")[0]!, cause);
  const signes = occupant === "personne" ? null : SIGNES_DE_L_OCCUPANT[occupant];
  const signeDe = (k: number) => (signes === null ? null : k === 0 ? signes.seuil : k === sommet ? signes.sommet : null);
  const pieges = piegesDuGenre(lieu.genre);
  const salles = Array.from({ length: n }, (_, k): Salle => {
    const piege = rang === 1 ? (k === piegee ? contenu.piege!.cle : null) : k === revers && pieges.length > 0 ? tirer(rng, pieges) : null;
    const piece = pieces.get(k);
    if (piece) return { ...salleDe(piece), role: roles.get(k) ?? null, signe: signeDe(k), piege };
    const tire = choisir(k);
    compte.set(tire, (compte.get(tire) ?? 0) + 1);
    // Le fond remplace la prise du dernier niveau, sans rien changer aux tirages des autres salles.
    const batisseur = fond && k === prise ? "sanctum" : tire;
    const grave = BATISSEURS_DEF[batisseur].grave ? contenu.inscriptions : null;
    return {
      id: `n${rang}-s${k}`,
      batisseur,
      numero: batisseur === tire ? compte.get(tire)! : 1,
      plan: BATISSEURS_DEF[batisseur].plan,
      role: roles.get(k) ?? null,
      chute: traceDeLaChute(chute, batisseur),
      signe: signeDe(k),
      grave,
      motif: BATISSEURS_DEF[batisseur].grave ? (marques.motifs[k % marques.motifs.length] ?? null) : null,
      morts: batisseur === "crypt" ? marques.morts : null,
      piege,
      etat: {},
    };
  });

  const descentes: Descente[] = [];
  if (n >= SALLES_D_UNE_SECONDE_DESCENTE) descentes.push({ salle: tirer(rng, passage), acces: rng.nextInt(2) === 0 ? "hidden" : "guarded" });
  return { lieuId: lieu.id, rang, fond, salles, liens, descentes: fond ? [] : [{ salle: prise, acces: "open" }, ...descentes], portes: marques.portes };
}

/** Le niveau tel qu'on l'a laissé. Un écart sur une salle qui n'y est plus ne compte pas. */
export function avecLesEcarts(niveau: Niveau, ecarts: readonly Ecart[]): Niveau {
  if (ecarts.length === 0) return niveau;
  const rang = new Map(niveau.salles.map((s, k) => [s.id, k]));
  const salles = niveau.salles.map((s) => ({ ...s, etat: { ...s.etat } }));
  const liens = niveau.liens.map((l) => ({ ...l }));
  const descentes = niveau.descentes.map((d) => ({ ...d }));
  for (const e of ecarts) {
    if (e.kind === "door" || e.kind === "passage") {
      const [a, b] = e.link.map((id) => rang.get(id));
      const lien = liens.find((l) => l.salles.every((k) => k === a || k === b));
      if (lien) lien.acces = "open";
      continue;
    }
    const k = rang.get(e.room);
    if (k === undefined) continue;
    const { etat } = salles[k]!;
    switch (e.kind) {
      case "stair": {
        const descente = descentes.find((d) => d.salle === k);
        if (descente) descente.acces = "open";
        break;
      }
      case "emptied":
        etat.videe = true;
        break;
      case "occupant":
        etat.occupant = e.how;
        break;
      case "alerted":
        etat.alertee = true;
        break;
      case "puzzle":
        etat.enigmeResolue = true;
        break;
      case "trap":
        etat.piege = e.how;
        break;
      case "left":
        etat.laisse = [...(etat.laisse ?? []), { id: e.id, label: e.label, qty: e.qty }];
        break;
    }
  }
  return { ...niveau, salles, liens, descentes };
}
