import type { DeedKind } from "../reputation/natures";
import type { PhraseDeVue, VueADire } from "./premiereVue";
import type { Axes } from "./conditions";

/**
 * V4-311 — La mémoire du récit (`specs/plume-du-moteur.md` §10). Rien n'y est
 * gardé à part : les tournures lues se relisent des derniers textes du journal,
 * et ce que le personnage a fait, de ses hauts faits. « Annuler ce tour » efface
 * donc aussi le souvenir. Module PUR.
 */

/** Les textes relus : assez pour que rien de fréquent ne revienne dans la même séance. */
export const TOURS_RELUS = 60;
/** Au plus, tournures et mots de touches ensemble. */
export const ANNEAU = 256;

/** Où l'on était, et avec combien de monde (`null` : on ne sait pas les compter). */
export interface Passage { lieu: string; piece: string | null; monde: number | null }
/** Ce qu'un texte laisse à la mémoire. */
export interface TraceDUnTexte {
  tournures: readonly string[];
  passage: Passage | null;
  /** « ouvrir:le coffre » : le geste du personnage et ce qu'il visait. */
  gestes: readonly string[];
}
export interface Memoire {
  /** La plus ancienne d'abord : la grammaire reprend par là quand tout a servi. */
  dejaDites: readonly string[];
  traces: readonly TraceDUnTexte[];
}
export const SANS_MEMOIRE: Memoire = { dejaDites: [], traces: [] };

/** `traces` : du texte le plus récent au plus ancien. */
export function memoireDe(traces: readonly TraceDUnTexte[]): Memoire {
  const vues = new Set<string>();
  for (const t of traces) {
    for (const id of [...t.tournures].reverse()) vues.add(id);
    if (vues.size >= ANNEAU) break;
  }
  return { dejaDites: [...vues].slice(0, ANNEAU).reverse(), traces };
}

const mots = (x: unknown): string[] => (Array.isArray(x) ? x.filter((y): y is string => typeof y === "string") : []);
export function lireLaTrace(brut: { tournures?: unknown; replique?: unknown; passage?: unknown; gestes?: unknown }): TraceDUnTexte {
  const p = brut.passage as Partial<Passage> | null | undefined;
  return {
    // La réplique du tour s'est dite avant la scène.
    tournures: [...(typeof brut.replique === "string" ? [brut.replique] : []), ...mots(brut.tournures)],
    gestes: mots(brut.gestes),
    passage: typeof p?.lieu === "string" ? { lieu: p.lieu, piece: typeof p.piece === "string" ? p.piece : null, monde: typeof p.monde === "number" ? p.monde : null } : null,
  };
}

// --- les rappels ----------------------------------------------------------------

/** Un acte du personnage, tel que `pc_deeds` le garde. */
export interface ActeVecu {
  id: string;
  kind: DeedKind;
  placeEntityId: string | null;
  occurredHour: number;
  victimEntityId: string | null;
  isTrue: boolean;
  /** 0 : mineur ; 3 : légendaire. */
  gravite: number;
}

/** Ce qui vient d'avoir lieu n'est pas un souvenir. */
const HEURES_AVANT_D_Y_REPENSER = 3;
/** Un petit acte s'oublie en un mois ; un acte marquant reste. */
const HEURES_D_UN_PETIT_ACTE = 30 * 24;
const MARQUANT = 2;
/** L'écart de monde qui se remarque d'une visite à l'autre. */
const ECART_DE_MONDE = 3;
/** Au-delà, compter les fois ne dit plus rien. */
const RANGS = ["", "", "deuxième", "troisième", "quatrième", "cinquième", "sixième"];
/** « Pour la troisième fois » vaut dans la foulée, pas d'un mois à l'autre. */
const TEXTES_D_UNE_FOULEE = 12;

const NOMBRES = ["", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze"];
export function ilYA(heures: number, heureDuJour: number): string {
  if (heures <= heureDuJour) return "plus tôt dans la journée";
  const jours = Math.ceil((heures - heureDuJour) / 24);
  if (jours <= 1) return "la veille";
  return `${duree(jours)} plus tôt`;
}
/** Ce qui suit un autre fait, `jours` jours après. */
export function apresJours(jours: number): string {
  return jours <= 1 ? "le lendemain" : jours === 2 ? "le surlendemain" : `${duree(jours)} plus tard`;
}
function duree(jours: number): string {
  const [n, mot] = jours < 14 ? [jours, "jours"] : jours < 45 ? [Math.round(jours / 7), "semaines"] : jours < 375 ? [Math.round(jours / 30), "mois"] : [Math.round(jours / 365), jours < 548 ? "an" : "ans"];
  return `${NOMBRES[n] ?? n} ${mot}`;
}

/** Comment un rappel se retient parmi les tournures : il ne revient pas tant que l'anneau le porte. */
const marqueDe = (quoi: string) => `rappel:${quoi}`;
const vue = (id: string, phrase: PhraseDeVue, marque: string, facettes: readonly string[] = []): VueADire => ({ id, phrases: [phrase], facettes, marque });

export interface PourSeSouvenir {
  memoire: Memoire;
  pcId: string;
  lieu: string;
  piece: string | null;
  jour: number;
  heure: number;
  monde: number | null;
  actes: readonly ActeVecu[];
  presents: readonly { id: string; name: string }[];
  /** Les facettes du personnage : ce qui n'arrive qu'une fois. */
  connues: ReadonlySet<string>;
}

export const FACETTE_PREMIERE_MORT = "seen:premiere_mort";
export const FACETTE_PREMIERE_NEIGE = "seen:premiere_neige";
const TUER: ReadonlySet<DeedKind> = new Set(["meurtre", "victoire"]);

/** En entrant, un rappel au plus : la première mort, la personne, le lieu, puis la salle d'hier. */
export function rappelEnEntrant(p: PourSeSouvenir): { ou: "lieu" | "personne"; vue: VueADire } | null {
  const maintenant = p.jour * 24 + p.heure;
  const dits = new Set(p.memoire.dejaDites);
  const age = (a: ActeVecu) => maintenant - a.occurredHour;
  // Une rumeur fausse sur le personnage n'est pas un souvenir.
  const vecus = p.actes.filter((a) => a.isTrue && age(a) >= 0);

  const morts = vecus.filter((a) => TUER.has(a.kind));
  if (morts.length === 1 && age(morts[0]!) <= 24 && !p.connues.has(FACETTE_PREMIERE_MORT))
    return { ou: "lieu", vue: vue(p.pcId, { symbole: "premiere.mort", situation: {}, cases: {} }, marqueDe("premiere_mort"), [FACETTE_PREMIERE_MORT]) };

  const reviennent = vecus
    .filter((a) => age(a) >= HEURES_AVANT_D_Y_REPENSER && (a.gravite >= MARQUANT || age(a) <= HEURES_D_UN_PETIT_ACTE) && !dits.has(marqueDe(a.id)))
    .sort((a, b) => b.gravite - a.gravite || b.occurredHour - a.occurredHour);
  const quand = (a: ActeVecu) => ilYA(age(a), p.heure);
  for (const a of reviennent) {
    const present = p.presents.find((x) => x.id === a.victimEntityId);
    if (present && !TUER.has(a.kind)) return { ou: "personne", vue: vue(present.id, { symbole: "rappel.personne", situation: { acte: a.kind }, cases: { nom: present.name, quand: quand(a) } }, marqueDe(a.id)) };
  }
  const ici = reviennent.find((a) => a.placeEntityId === p.lieu);
  if (ici) return { ou: "lieu", vue: vue(p.lieu, { symbole: "rappel.lieu", situation: { acte: ici.kind }, cases: { quand: quand(ici) } }, marqueDe(ici.id)) };

  const avant = p.memoire.traces.find((t) => t.passage?.lieu === p.lieu && t.passage.piece === p.piece)?.passage;
  const flot = p.monde === null || avant?.monde == null ? null : flotEntre(avant.monde, p.monde);
  return flot && !dits.has(marqueDe("foule")) ? { ou: "lieu", vue: vue(p.lieu, { symbole: "rappel.foule", situation: { flot }, cases: {} }, marqueDe("foule")) } : null;
}

function flotEntre(avant: number, apres: number): Axes["flot"] | null {
  // Une salle vide se dit déjà vide : ce n'est pas « moins de monde ».
  if (avant === 0 || apres === 0 || Math.abs(apres - avant) < ECART_DE_MONDE) return null;
  return apres >= avant * 1.5 ? "plus" : avant >= apres * 1.5 ? "moins" : null;
}

/** Le même geste sur la même cible, dans la foulée : combien de fois. */
export function rappelDuGeste(memoire: Memoire, geste: string | null): VueADire | null {
  if (geste === null) return null;
  const fois = 1 + memoire.traces.slice(0, TEXTES_D_UNE_FOULEE).filter((t) => t.gestes.includes(geste)).length;
  const rang = RANGS[fois];
  return rang ? { id: geste, phrases: [{ symbole: "rappel.geste", situation: {}, cases: { fois: `la ${rang} fois`, rang } }], facettes: [] } : null;
}

export const premiereNeige = (pcId: string): VueADire => vue(pcId, { symbole: "premiere.neige", situation: {}, cases: {} }, marqueDe("premiere_neige"), [FACETTE_PREMIERE_NEIGE]);
