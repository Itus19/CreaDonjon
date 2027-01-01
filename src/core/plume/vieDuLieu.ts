import { EDIT_RAPPORTE, EVENEMENTS_RAPPORTES, LOI_RAPPORTEE, PRIX_RAPPORTE } from "@/src/i18n/plume/entenduFr";
import { etatDeLaDenreeFr } from "@/src/i18n/denreesFr";
import { SeededRng } from "../dice/rng";
import type { NiveauDAbondance } from "../economie/familles";
import { facetteDEdit, nomDeLEdit, type PolitiqueDuLieu } from "../economie/politiques";
import { NEWS_KEPT, regimeDeLaVie, villeDe, type SceneLife } from "../rules/sceneLife";
import { eventsAt } from "../worldgen/events";
import { delitAvecArticle, delitsDeLaVille, facetteDeLoi, loiDeLaVille } from "../worldgen/loi";
import type { OccupantPlaceType } from "../worldgen/occupants";
import { deriveSeed } from "../worldgen/seed";
import { fouleDe } from "./sensible";

/**
 * V4-321 — La vie du lieu (`specs/plume-du-moteur.md` §13 quater) : quand il y
 * a du monde, le personnage surprend une phrase sur un sujet VRAI du monde. Ici,
 * les sujets et le tirage, purs ; ce qui s'apprend s'écrit dans `vieDuLieu.ts` (services).
 *
 * Les sources sont fermées, et publiques par nature : ce qui s'est passé au vu de
 * tous en ville, la loi, un édit, un cours du marché. Une intrigue, une quête, un
 * secret ou un événement étouffé n'y entrent jamais : ce module ne les reçoit pas.
 */
export type SorteDEntendu = "evenement" | "prix" | "loi" | "edit";

export interface CoursQuiFaitParler { good: string; level: Exclude<NiveauDAbondance, "ordinaire"> }
export interface SujetEntendu {
  sorte: SorteDEntendu;
  /** Le même sujet garde le même identifiant : il ne s'entend pas deux fois. */
  id: string;
  /** La phrase, telle qu'elle est dite. */
  dit: string;
  /** Ce que la page de la ville saura (loi, édit). */
  facette?: string;
  /** Ce que retiendra « Cours connus ». */
  cours?: CoursQuiFaitParler;
}

/** Une ville parle deux jours de ce qui s'y est passé. */
const HEURES_DONT_ON_PARLE = 48;
/** Au plus, par lieu et par jour de jeu : une salle n'est pas une gazette. */
export const ENTENDUS_PAR_JOUR = 3;
/** Une chance sur trois à chaque tour où l'on peut entendre quelque chose. */
const CHANCES = 3;
/** Un ermitage n'a pas de voisins de table. */
const SANS_VOISINS: ReadonlySet<OccupantPlaceType> = new Set(["hermitage", "street"]);

const PREFIXE = "entendu:";
const idDansLesNouvelles = (jour: number, id: string) => `${PREFIXE}${jour}:${id}`;

/** Ce tour, quelqu'un parle-t-il assez haut ? `presents` : ceux qui peuvent parler, sans le personnage. */
export function onParleIci(p: { graine: number; tour: string; life: SceneLife; jour: number; presents: number }): boolean {
  const foule = fouleDe(p.presents, null);
  if ((foule !== "du_monde" && foule !== "plein") || SANS_VOISINS.has(p.life.placeType)) return false;
  if (p.life.news.filter((n) => n.id.startsWith(`${PREFIXE}${p.jour}:`)).length >= ENTENDUS_PAR_JOUR) return false;
  return new SeededRng(deriveSeed(p.graine, "vie_du_lieu", p.tour)).nextInt(CHANCES) === 0;
}

/** Tout ce dont on peut parler ici, et que le personnage ne sait pas encore. */
export function sujetsDuLieu(p: {
  life: SceneLife;
  jour: number;
  heure: number;
  /** Les facettes connues de la page de la ville ; `null` : sans page de ville, ni loi ni édit ne s'apprennent. */
  connues: ReadonlySet<string> | null;
  politiques: readonly PolitiqueDuLieu[];
  cours: readonly CoursQuiFaitParler[];
}): SujetEntendu[] {
  const { life, connues } = p;
  const une = (phrases: readonly string[], id: string) => phrases[deriveSeed(life.settlement.seed, "entendu", id) % phrases.length]!;
  const sujets: SujetEntendu[] = [];

  const ville = villeDe(life);
  const regime = regimeDeLaVie(life);
  const maintenant = p.jour * 24 + p.heure;
  for (let h = Math.max(0, maintenant - HEURES_DONT_ON_PARLE); h < maintenant; h++) {
    for (const e of eventsAt(ville, regime, Math.floor(h / 24), h % 24)) {
      const phrases = EVENEMENTS_RAPPORTES[e.key];
      // Étouffé ou caché, personne n'en parle à voix haute.
      if (phrases && e.visibility === "visible") sujets.push({ sorte: "evenement", id: e.id, dit: une(phrases, e.id) });
    }
  }
  if (connues) {
    const { peines } = loiDeLaVille(life.settlement, regime);
    // V4-270 : un délit de coutume que la ville tolère n'existe pas chez elle.
    for (const d of delitsDeLaVille({ peines })) {
      const facette = facetteDeLoi(d);
      if (!connues.has(facette)) sujets.push({ sorte: "loi", id: facette, facette, dit: une(LOI_RAPPORTEE[peines[d]], facette).replace("{delit}", delitAvecArticle(d)) });
    }
    for (const x of p.politiques) {
      const facette = facetteDEdit(x.family);
      const nom = nomDeLEdit(x);
      if (!connues.has(facette)) sujets.push({ sorte: "edit", id: facette, facette, dit: une(EDIT_RAPPORTE, facette).replace("{edit}", nom.charAt(0).toLocaleLowerCase("fr") + nom.slice(1)) });
    }
  }
  for (const c of p.cours) {
    const etat = etatDeLaDenreeFr(c.good, c.level);
    const id = `prix:${c.good}:${c.level}`;
    if (etat) sujets.push({ sorte: "prix", id, cours: c, dit: une(PRIX_RAPPORTE[c.level], id).replace("{etat}", etat.charAt(0).toLocaleLowerCase("fr") + etat.slice(1)) });
  }
  // Vu de ses yeux ou déjà entendu : `news` garde l'événement sous son identifiant, ou sous le nôtre.
  return sujets.filter((s) => !life.news.some((n) => n.id === s.id || (n.id.startsWith(PREFIXE) && n.id.endsWith(`:${s.id}`))));
}

/** Une sorte d'abord, puis un sujet : quarante rixes ne couvrent pas l'unique édit. */
export function choisirLeSujet(sujets: readonly SujetEntendu[], graine: number, tour: string): SujetEntendu | null {
  const sortes = [...new Set(sujets.map((s) => s.sorte))];
  if (sortes.length === 0) return null;
  const rng = new SeededRng(deriveSeed(graine, "vie_du_lieu_sujet", tour));
  const sorte = sortes[rng.nextInt(sortes.length)]!;
  const siens = sujets.filter((s) => s.sorte === sorte);
  return siens[rng.nextInt(siens.length)]!;
}

/** Ce qui s'est entendu devient une nouvelle du lieu, déjà dite : un sujet de conversation de plus. */
export function apresLAvoirEntendu(life: SceneLife, sujet: SujetEntendu, jour: number): SceneLife {
  return { ...life, news: [...life.news, { id: idDansLesNouvelles(jour, sujet.id), name: sujet.dit, change: "event" as const, told: true }].slice(-NEWS_KEPT) };
}
