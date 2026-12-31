import { z } from "zod";
import { SeededRng } from "../dice/rng";
import { eventPhrase, type CityEvent } from "../worldgen/events";
import { zNouvelleQuIlPorterait } from "../worldgen/nouvelles";
import { VOIX } from "../worldgen/voixListe";
import { deriveSeed } from "../worldgen/seed";

/**
 * V4-222 — Le tamis du présent (`specs/vie-du-monde.md` §17) : parmi ce que
 * la simulation a produit près du personnage, ce qui vient au-devant de lui.
 *
 * Il ne crée rien : chaque fil montré renvoie aux faits dont il est fait, et le
 * fait à dire est l'un d'eux. Il n'écrit aucune phrase : une rumeur, une
 * demande d'aide, un événement ou un détail passent par les moyens du tour.
 *
 * La visibilité vient avant la note : un fait caché ne prend jamais une forme
 * que le personnage verrait de ses yeux, et un secret n'a pas de phrase du tout.
 *
 * Module PUR.
 */

/** Un fait simulé, tel que le personnage peut l'apprendre dans une ville. */
export const zFaitProche = z.object({
  id: z.string().min(1).max(160),
  /** La ville où il se raconte. */
  villeId: z.string().min(1),
  jour: z.number().int(),
  genre: z.string().min(1).max(60),
  /** De 0 à 1. */
  gravite: z.number().min(0).max(1),
  /** Les sauts entre la ville du fait et celle-ci ; `null` : aucun chemin connu. */
  sauts: z.number().int().min(0).nullable(),
  /** Il a eu lieu ailleurs : on n'en a que l'écho. */
  ailleurs: z.boolean().optional(),
  /** La ville où il a eu lieu, quand c'est ailleurs. */
  origine: z.string().min(1).optional(),
  /** Étouffé ou secret : jamais vu de ses yeux. */
  cache: z.boolean().optional(),
  /** Il a laissé une trace que l'on voit encore en ville. */
  trace: z.boolean().optional(),
  /** Une suite de ce que le personnage a fait. */
  deLui: z.boolean().optional(),
  causes: z.array(z.string().min(1).max(160)).max(8).optional(),
  /** Ce qui relie des faits sans cause écrite : une menace, une affaire. */
  sujets: z.array(z.string().min(1).max(160)).max(8).optional(),
  personnes: z.array(z.string().min(1)).max(12).optional(),
  /** Qui, dans cette affaire, aurait besoin d'aide. */
  aide: z.array(z.string().min(1)).max(6).optional(),
  /** La graine de l'intrigue ou de la menace, pour la quête qui en naîtrait. */
  affaire: z.number().int().optional(),
  /** Ce qui s'en dit ; absente : le fait est un secret, rien ne s'en dit tout haut. */
  phrase: z.string().min(1).max(300).optional(),
  /** V4-46 : ce qu'il pourra annoncer ailleurs avant la route, dès que ce fait lui a été dit. */
  nouvelle: zNouvelleQuIlPorterait.optional(),
  /** V4-347 : la voix qui le dit ici. */
  voix: z.enum(VOIX).optional(),
  /** V4-347 : ce qu'on n'en dirait qu'à qui a la confiance ; du niveau du MJ, jamais envoyé avant d'avoir été dit (règle 5). */
  enConfidence: z.object({ phrase: z.string().min(1).max(300), nouvelle: zNouvelleQuIlPorterait.optional() }).optional(),
});
export type FaitProche = z.infer<typeof zFaitProche>;

export const FORMES = ["rumeur", "demande", "evenement", "detail"] as const;
export type Forme = (typeof FORMES)[number];

export const zFilMontre = z.object({ id: z.string().min(1).max(160), forme: z.enum(FORMES), jour: z.number().int(), genre: z.string().min(1).max(60), lieu: z.string().min(1) });
export type FilMontre = z.infer<typeof zFilMontre>;

/** Les faits que la scène garde entre deux passages de la semaine : au-delà, les plus légers tombent. */
export const FAITS_GARDES = 24;
const MONTRES_GARDES = 20;
/** Un fait plus vieux n'est plus une nouvelle. */
const JOURS_D_UN_FAIT = 28;

export const zFilsDeLaScene = z.object({ faits: z.array(zFaitProche).max(FAITS_GARDES), montres: z.array(zFilMontre).max(MONTRES_GARDES) });
export type FilsDeLaScene = z.infer<typeof zFilsDeLaScene>;

/** Les poids de la note (spec §17.2). Des points de départ, à régler ici seulement. */
export const POIDS_DU_TAMIS = {
  lien: 3,
  proximite: 2,
  gravite: 2,
  nouveaute: 1,
  /** Le même fil sous la même forme, moins de trois jours après. */
  repetition: 3,
  /** Chaque fois qu'il a été montré sans que rien ne s'y ajoute : trois fois ignoré, il se tait. */
  ignore: 2,
  memeGenre: 1,
  plancher: 3,
} as const;

const FILS_PAR_JOUR = 3;

/** Ce que pèse un événement de la semaine, et s'il se voit encore après coup. */
const POIDS_D_UN_EVENEMENT: Record<string, { gravite: number; trace?: true }> = {
  emeute: { gravite: 0.8, trace: true },
  incendie: { gravite: 0.6, trace: true },
  epidemie: { gravite: 0.9, trace: true },
  foire: { gravite: 0.3, trace: true },
  execution_publique: { gravite: 0.5 },
  mariage_notable: { gravite: 0.2 },
  mort_notable: { gravite: 0.4 },
  disette: { gravite: 0.8, trace: true },
  complot_decouvert: { gravite: 0.7 },
  refugies: { gravite: 0.6, trace: true },
  greve: { gravite: 0.4, trace: true },
  // V4-277 : une loi contestée.
  supplique: { gravite: 0.35, trace: true },
  refus_de_l_impot: { gravite: 0.5, trace: true },
  assemblee: { gravite: 0.3, trace: true },
  // V4-342 : ce que l'État décide de ses armes et de ses coffres.
  levee: { gravite: 0.5, trace: true },
  mutinerie: { gravite: 0.7, trace: true },
  garde_sans_solde: { gravite: 0.35, trace: true },
  grenier_vide: { gravite: 0.4, trace: true },
  contestation: { gravite: 0.6 },
  // V4-347 : une ville passée à un autre État ; la fête que paie un pouvoir.
  defaite: { gravite: 0.9 },
  fete: { gravite: 0.25 },
  // V4-348 : ce qu'une personne fait dire.
  bruit: { gravite: 0.45 },
  // Le présent de l'histoire, venu d'ailleurs (`rumeursDeLHistoire`).
  famine: { gravite: 0.9 },
  guerre: { gravite: 1 },
};

export const graviteDe = (genre: string): number => POIDS_D_UN_EVENEMENT[genre]?.gravite ?? 0.3;

/** Un événement de la semaine de la ville où l'on est ; `null` quand il est resté caché : rien n'en vient au personnage. */
export function faitVuIci(ev: CityEvent, villeId: string): FaitProche | null {
  if (ev.visibility === "hidden") return null;
  return {
    id: ev.id,
    villeId,
    jour: ev.day,
    genre: ev.key,
    gravite: graviteDe(ev.key),
    sauts: 0,
    phrase: eventPhrase(ev).slice(0, 300),
    ...(ev.visibility === "stifled" ? { cache: true } : {}),
    ...(POIDS_D_UN_EVENEMENT[ev.key]?.trace ? { trace: true } : {}),
    ...(ev.causeId ? { causes: [ev.causeId] } : {}),
  };
}

// ——— Les fils ———

/** Une suite de faits liés par leurs causes ou leur sujet, du plus ancien au plus récent. */
export interface Fil {
  /** Celui de son fait le plus ancien. */
  id: string;
  faits: FaitProche[];
}

/** Les fils en cours dans cette ville, à ce jour. */
export function filsProches(faits: readonly FaitProche[], villeId: string, jour: number): Fil[] {
  const ici = faits.filter((f) => f.villeId === villeId && f.jour <= jour && jour - f.jour <= JOURS_D_UN_FAIT).sort((a, b) => a.jour - b.jour || (a.id < b.id ? -1 : 1));
  // Chaque fait tient par ce qu'il est, ce qui l'a causé et ce dont il parle ; deux faits qui partagent un nœud sont du même fil.
  const chef = new Map<string, string>();
  const trouver = (n: string): string => {
    let r = n;
    while (chef.has(r) && chef.get(r) !== r) r = chef.get(r)!;
    return r;
  };
  for (const f of ici) {
    for (const n of [...(f.causes ?? []), ...(f.sujets ?? [])]) {
      const [a, b] = [trouver(f.id), trouver(n)];
      if (a !== b) chef.set(b, a);
    }
  }
  const fils = new Map<string, FaitProche[]>();
  for (const f of ici) {
    const racine = trouver(f.id);
    fils.set(racine, [...(fils.get(racine) ?? []), f]);
  }
  return [...fils.values()].map((siens) => ({ id: siens[0]!.id, faits: siens }));
}

// ——— La note ———

export interface ContexteDuTamis {
  jour: number;
  /** Où se tient la scène : un seul fil par lieu et par jour. */
  lieu: string;
  graine: number;
  /** Les personnes que le personnage connaît. */
  connus: ReadonlySet<string>;
  /** Celles qui sont là, et qui peuvent venir à lui. */
  presents: ReadonlySet<string>;
  villesVisitees: ReadonlySet<string>;
  /** Les sujets dont il s'occupe déjà (la menace d'une quête acceptée). */
  suivis: ReadonlySet<string>;
  /** Quelqu'un est là pour rapporter une rumeur. */
  entoure: boolean;
  enCombat: boolean;
}

/** À quel point un fait touche le personnage, de 0 à 1. */
function lienDe(f: FaitProche, c: ContexteDuTamis): number {
  if (f.deLui || f.sujets?.some((s) => c.suivis.has(s))) return 1;
  if (f.personnes?.some((p) => c.connus.has(p))) return 1;
  return f.origine !== undefined && c.villesVisitees.has(f.origine) ? 0.5 : 0;
}

/** Deux villes d'une même région sont à deux sauts dans l'arbre des lieux : c'est un lien. */
const proximiteDe = (f: FaitProche): number => (f.sauts === 0 ? 1 : f.sauts === null ? 0 : f.sauts <= 2 ? 0.5 : f.sauts <= 4 ? 0.25 : 0);

const nouveauteDe = (age: number): number => (age < 7 ? 1 : Math.max(0, (JOURS_D_UN_FAIT - age) / (JOURS_D_UN_FAIT - 7)));

const maximum = (faits: readonly FaitProche[], lire: (f: FaitProche) => number) => faits.reduce((m, f) => Math.max(m, lire(f)), 0);

/** Un fil grandit : son fait le plus ancien peut avoir été oublié, l'un des siens le rattache encore à la mémoire. */
const montresDe = (fil: Fil, montres: readonly FilMontre[]) => montres.filter((m) => fil.faits.some((f) => f.id === m.id));

/** La note d'un fil sous une forme (spec §17.2). Un calcul : aucun tirage. */
export function noteDuFil(fil: Fil, forme: Forme, c: ContexteDuTamis, montres: readonly FilMontre[]): number {
  const p = POIDS_DU_TAMIS;
  const siens = montresDe(fil, montres);
  const dernier = fil.faits.at(-1)!;
  const sansSuite = siens.filter((m) => m.jour >= dernier.jour).length;
  return (
    p.lien * maximum(fil.faits, (f) => lienDe(f, c)) +
    p.proximite * maximum(fil.faits, proximiteDe) +
    p.gravite * maximum(fil.faits, (f) => f.gravite) +
    p.nouveaute * nouveauteDe(c.jour - dernier.jour) -
    (siens.some((m) => m.forme === forme && c.jour - m.jour < 3) ? p.repetition : 0) -
    p.ignore * sansSuite -
    p.memeGenre * montres.slice(-5).filter((m) => m.genre === dernier.genre).length
  );
}

// ——— Les formes ———

export interface FilChoisi {
  id: string;
  forme: Forme;
  /** Les faits dont il est fait. */
  faits: string[];
  /** Celui qu'on dit, ou pour lequel on demande de l'aide. */
  fait: FaitProche;
  /** La personne présente qui demande. */
  par?: string;
}

/** Comment ce fait peut arriver au personnage maintenant ; `null` : il ne le peut pas. */
function formeDe(f: FaitProche, c: ContexteDuTamis): { forme: Forme; par?: string } | null {
  const par = f.aide?.find((id) => c.presents.has(id));
  if (par !== undefined) return { forme: "demande", par };
  if (f.phrase === undefined) return null;
  if (!f.cache && !f.ailleurs && f.sauts === 0) {
    if (f.jour === c.jour) return { forme: "evenement" };
    if (f.trace) return { forme: "detail" };
  }
  return c.entoure ? { forme: "rumeur" } : null;
}

/**
 * Le fil qui se présente dans cette scène, ou rien (spec §17.3) : un par lieu
 * et par jour, trois par jour, aucun en combat, aucun sous le plancher. La
 * graine et le jour ne servent qu'à départager deux notes égales.
 */
export function choisirLesFils(fils: readonly Fil[], c: ContexteDuTamis, montres: readonly FilMontre[]): FilChoisi[] {
  const duJour = montres.filter((m) => m.jour === c.jour);
  if (c.enCombat || duJour.length >= FILS_PAR_JOUR || duJour.some((m) => m.lieu === c.lieu)) return [];
  const candidats = fils.flatMap((fil) => {
    const siens = montresDe(fil, montres);
    return [...fil.faits].reverse().flatMap((fait, rang) => {
      const f = formeDe(fait, c);
      // Jamais deux jours de suite sous la même forme, quelle que soit la note.
      if (!f || siens.some((m) => m.forme === f.forme && c.jour - m.jour <= 1)) return [];
      const depart = new SeededRng(deriveSeed(c.graine, "tamis", c.jour, fil.id)).nextInt(1_000_000);
      return [{ choisi: { id: fil.id, faits: fil.faits.map((x) => x.id), fait, ...f }, note: noteDuFil(fil, f.forme, c, montres), depart, rang }];
    });
  });
  // Dans un même fil : une personne qui demande d'abord, puis le fait le plus récent.
  const poids = (x: (typeof candidats)[number]) => (x.choisi.forme === "demande" ? -1 : x.rang);
  const [premier] = candidats.filter((x) => x.note >= POIDS_DU_TAMIS.plancher).sort((a, b) => b.note - a.note || a.depart - b.depart || poids(a) - poids(b));
  return premier ? [premier.choisi] : [];
}

// ——— Ce que la scène garde ———

export function noterMontre(montres: readonly FilMontre[], fil: FilChoisi, c: Pick<ContexteDuTamis, "jour" | "lieu">): FilMontre[] {
  return [...montres, { id: fil.id, forme: fil.forme, jour: c.jour, genre: fil.fait.genre, lieu: c.lieu }].slice(-MONTRES_GARDES);
}

/**
 * Les faits d'un passage de la semaine entrent dans la réserve. Un fait déjà
 * gardé reste à sa date (une famine qui dure n'est pas une nouvelle chaque
 * semaine) ; une affaire en cours prend son état du jour, et une affaire de
 * cette ville que le passage ne donne plus est finie.
 */
export function ajouterLesFaits(fils: FilsDeLaScene | undefined, p: { villeId: string; jour: number; faits: readonly FaitProche[] }): FilsDeLaScene {
  const cle = (f: FaitProche) => `${f.villeId}|${f.id}`;
  const anciens = new Map((fils?.faits ?? []).map((f) => [cle(f), f]));
  const nouveaux = new Map(p.faits.map((f) => [cle(f), f]));
  const gardes = [
    ...[...anciens.values()].flatMap((f) => {
      if (f.affaire === undefined || f.phrase !== undefined || f.villeId !== p.villeId) return [f];
      const maintenant = nouveaux.get(cle(f));
      return maintenant ? [{ ...maintenant, jour: maintenant.gravite > f.gravite ? maintenant.jour : f.jour }] : [];
    }),
    ...[...nouveaux.values()].filter((f) => !anciens.has(cle(f))),
  ].filter((f) => p.jour - f.jour <= JOURS_D_UN_FAIT);
  const legers = new Set([...gardes].sort((a, b) => b.gravite - a.gravite || b.jour - a.jour).slice(FAITS_GARDES).map(cle));
  return { faits: gardes.filter((f) => !legers.has(cle(f))), montres: fils?.montres ?? [] };
}

export const retirerLeFait = (fils: FilsDeLaScene, id: string): FilsDeLaScene => ({ ...fils, faits: fils.faits.filter((f) => f.id !== id) });
