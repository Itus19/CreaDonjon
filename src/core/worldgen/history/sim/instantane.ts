import { zVivant } from "./vivants";
import { z } from "zod";
import { CAUSES_DE_BANDE, GENRES_DE_BANDE } from "../../bandes";
import { alignerLesReponses } from "./reponses";
import type { BandeSim, WorldSimState } from "./etat";

/**
 * V3.2-196 (spec §8, §12.2, lignes directrices) — l'instantané de l'état de
 * la simulation, gardé avec le monde pour que l'histoire continue après le
 * présent (`avancerDUnAn`). Il sérialise `WorldSimState` tel quel, en JSON,
 * avec trois allègements :
 * - les nombres non entiers gardent trois chiffres utiles (trois décimales
 *   sous 1, l'entier le plus proche dès 100) ; les entiers restent exacts ;
 * - les mémoires qui ne servent qu'au récit d'avant le présent, et que le
 *   résumé garde déjà (V3.2-193), repartent courtes : fléaux de chaque ville
 *   vidés, maîtres et capitales réduits au dernier, villes au sommet d'un
 *   royaume disparu oubliées, série du climat réduite au dernier siècle ;
 * - la table des périodes de guerre (`Map`) devient une liste de paires.
 *
 * Après relecture, l'année suivante est déterministe : même instantané, même
 * année. L'arrondi fait que l'instantané ne redonne pas au bit près l'état
 * d'avant l'écriture ; il redonne exactement celui qu'on a écrit.
 */

/** Le siècle du climat que l'instantané garde : l'évolution d'un siècle (`presentClimate`) le lit. */
const SERIE_GARDEE = 101;

/** V4-216 — une bande vivante, telle que l'instantané la garde. */
const zBande = z
  .object({
    id: z.string(),
    genre: z.enum(GENRES_DE_BANDE),
    naissance: z.number().int(),
    cause: z.enum(CAUSES_DE_BANDE),
    because: z.array(z.string()),
    origine: z.number().int(),
    etat: z.string().nullable(),
    liens: z.array(z.number().int()).max(4),
    effectif: z.number().int(),
    effectifMax: z.number().int(),
    butin: z.number(),
    graine: z.number().int(),
    sansContrat: z.number().int(),
    chefs: z.number().int(),
  })
  .strict() satisfies z.ZodType<BandeSim>;

export const zSimSnapshot = z.object({
  __v: z.literal(1),
  /** La dernière année simulée : l'année suivante est `derniereAnnee + 1` (une seule fois, V3.2-196). */
  derniereAnnee: z.number().int(),
  etat: z
    .object({
      year: z.number().int(),
      startYear: z.number().int(),
      presentYear: z.number().int(),
      sites: z.array(z.unknown()),
      states: z.array(z.unknown()),
      busy: z.array(z.tuple([z.string(), z.array(z.tuple([z.number(), z.number()]))])),
      climat: z.record(z.string(), z.unknown()),
      recoltes: z.record(z.string(), z.unknown()),
      catastrophes: z.record(z.string(), z.unknown()),
      population: z.record(z.string(), z.unknown()),
      economie: z.record(z.string(), z.unknown()),
      politique: z.record(z.string(), z.unknown()),
      guerres: z.record(z.string(), z.unknown()),
      fleaux: z.array(z.array(z.unknown())),
      /** V3.2-201 — absent tant qu'aucune ville n'a été rattrapée. */
      /** V3.2-199 — absentes d'une carte sans religions, et d'un instantané écrit avant. */
      religions: z.record(z.string(), z.unknown()).optional(),
      /** V4-35 — absentes d'un instantané écrit avant : elles se tirent alors à l'année suivante. */
      moeurs: z.record(z.string(), z.unknown()).optional(),
      /** V4-214 — absentes d'un instantané écrit avant : les chemins repartent de la carte. */
      routes: z.object({ usage: z.array(z.number()), genre: z.array(z.number().int()), depuis: z.array(z.number().int()), foireDepuis: z.array(z.number().int().nullable()).optional(), foireSerie: z.array(z.number().int()).optional() }).optional(),
      /** V4-216 — absentes d'un instantané écrit avant : aucune bande, elles naissent ensuite. */
      bandes: z.array(zBande).max(80).optional(),
      /** V4-36 — absentes d'un instantané écrit avant : le monde part alors sans traces. */
      reponses: z.record(z.string(), z.unknown()).optional(),
      /** V4-40 — absentes d'un instantané écrit avant : les terres repartent alors intactes. */
      terres: z.record(z.string(), z.unknown()).optional(),
      /** V4-44 — absentes d'un instantané écrit avant : chaque trône tire alors sa loi. */
      successions: z.record(z.string(), z.unknown()).optional(),
      /** V4-42 — absentes d'un instantané écrit avant : aucune puissance n'y est encore venue. */
      puissances: z.record(z.string(), z.unknown()).optional(),
      /** V4-50 — absentes d'un instantané écrit avant : aucune ville n'est alors marquée. */
      violences: z.record(z.string(), z.unknown()).optional(),
      /** V4-219 — absente d'un instantané écrit avant : chaque État tire alors sa loi. */
      servitude: z.record(z.string(), z.unknown()).optional(),
      /** V4-39 — absente d'un instantané écrit avant : aucune ville n'a encore d'institution. */
      societe: z.record(z.string(), z.unknown()).optional(),
      /** V4-48 — absente d'un instantané écrit avant : chaque État repart d'une bonne monnaie. */
      monnaie: z.record(z.string(), z.unknown()).optional(),
      /** V4-87 — absents d'un instantané écrit avant : aucun État n'a alors rien édicté. */
      edits: z.record(z.string(), z.unknown()).optional(),
      /** V4-277 — absents d'un instantané écrit avant, et d'un monde au réglage simple : chaque État tire alors son régime de sa capitale. */
      regimes: z.record(z.string(), z.unknown()).optional(),
      /** V4-330 — absents d'un instantané écrit avant, et d'un monde à la parenté simple : tout y est neutre jusqu'à la relecture. */
      foyers: z.record(z.string(), z.unknown()).optional(),
      /** V4-279 — absents d'un instantané écrit avant, et d'un monde au réglage simple : aucun pacte ne tient encore. */
      diplomatie: z.record(z.string(), z.unknown()).optional(),
      /** V4-268 : les rancunes des trônes ; absentes quand les personnes ne décident pas. */
      personnes: z.object({ rancunes: z.array(z.tuple([z.number().int(), z.number().int(), z.number().int(), z.number().int(), z.string()])), /** V4-364 : le cercle ; absent quand le présent n'est pas décidé. */ vivants: z.array(zVivant).optional() }).optional(),
      /** V4-338 — absents d'un instantané écrit avant, et d'un monde au réglage simple : les interdits se relisent dans les dix ans. */
      envers: z.record(z.string(), z.unknown()).optional(),
      /** V4-341 — absentes d'un instantané écrit avant, et d'un monde au réglage simple : chaque État refait son budget à l'année suivante. */
      finances: z.record(z.string(), z.unknown()).optional(),
      /** V4-217 — absent d'un instantané écrit avant : chaque ville repart de la part ordinaire, chaque État tire ses statuts. */
      vice: z.record(z.string(), z.unknown()).optional(),
      /** V4-79 — absente d'un instantané écrit avant : elle repart à l'équilibre à l'année suivante. */
      nature: z.record(z.string(), z.unknown()).optional(),
      /** V4-380 — absentes d'un instantané écrit avant, et d'un monde où les langues ne vivent pas : chaque peuple part de la sienne. */
      langues: z.record(z.string(), z.unknown()).optional(),
      /** V5-38 — absentes d'un monde sans catalogue de sorts. */
      recettes: z.object({ trouvees: z.array(z.tuple([z.number().int(), z.number().int(), z.number().int()])), villes: z.array(z.array(z.number().int())), ruines: z.record(z.string(), z.array(z.number().int())) }).optional(),
      rattrapage: z.object({ faitJusqua: z.array(z.number().int()), frappes: z.array(z.tuple([z.string(), z.number().int(), z.number()])), faits: z.array(z.tuple([z.string(), z.number()])).optional() }).optional(),
    })
    .strict(),
});
export type SimSnapshot = z.infer<typeof zSimSnapshot>;

/**
 * Trois chiffres utiles, ou trois décimales sous 1 ; un entier ne bouge pas.
 * V3.2-201 : à partir de 100, l'entier le plus proche (une population, des
 * greniers) : trois chiffres utiles effaçaient la croissance d'une saison
 * (6 215 âmes relues 6 200).
 */
export function arrondi3(v: number): number {
  if (Number.isInteger(v) || !Number.isFinite(v)) return v;
  if (Math.abs(v) < 1) return Math.round(v * 1000) / 1000 || 0;
  if (Math.abs(v) >= 100) return Math.round(v);
  return Number(v.toPrecision(3));
}

function arrondirTout(v: unknown): unknown {
  if (typeof v === "number") return arrondi3(v);
  if (Array.isArray(v)) return v.map(arrondirTout);
  if (v !== null && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, arrondirTout(x)]));
  return v;
}

/** V3.2-201 — les années de fléaux que l'instantané garde par ville. */
export const FLEAUX_RECENTS_ANS = 3;

/** L'instantané d'un état (qui n'est pas modifié). */
export function versInstantane(state: WorldSimState): SimSnapshot {
  const allege = {
    ...state,
    busy: [...state.busy.entries()],
    climat: { ...state.climat, series: state.climat.series.slice(-SERIE_GARDEE) },
    politique: { ...state.politique, maitres: state.politique.maitres.map((m) => m.slice(-1)) },
    states: state.states.map((s) => ({ ...s, capitales: s.capitales.slice(-1), etendueMaxVilles: s.mort !== null ? [] : s.etendueMaxVilles })),
    // V3.2-201 : seuls les fléaux des dernières années, que la visite suivante d'une ville compare ; les autres sont dans la frise.
    // V4-36 : les facteurs se relisent des traces.
    ...(state.reponses ? { reponses: { ...state.reponses, facteurs: [] } } : {}),
    fleaux: state.fleaux.map((m) => m.filter(([annee]) => annee >= state.year - FLEAUX_RECENTS_ANS)),
  };
  return zSimSnapshot.parse({ __v: 1, derniereAnnee: state.year - 1, etat: arrondirTout(allege) });
}

/**
 * L'état relu d'un instantané. La forme de chaque couche n'est vérifiée qu'au
 * premier niveau : l'instantané n'est écrit que par `versInstantane`, dans un
 * bloc réservé au MJ, jamais par l'IA ni par une saisie.
 */
export function depuisInstantane(snapshot: SimSnapshot): WorldSimState {
  const copie = structuredClone(zSimSnapshot.parse(snapshot).etat);
  const state = { ...copie, busy: new Map(copie.busy) } as unknown as WorldSimState;
  if (state.reponses) state.reponses = alignerLesReponses(state.reponses);
  return state;
}

/**
 * V3.2-196 — l'instantané tel qu'il est gardé dans le bloc `generated_world` :
 * le JSON de `zSimSnapshot`, compressé (gzip) puis écrit en base64. En clair
 * il pèse ≈ 310 ko sur Anteau ; compressé ≈ 50 ko, ≈ 70 ko en base64
 * (docs/QUOTAS.md). `derniereAnnee` reste lisible sans décompresser : c'est
 * elle que l'année de jeu relit pour ne passer qu'une fois (PR 3).
 */
export const zInstantaneGarde = z.object({
  __v: z.literal(1),
  derniereAnnee: z.number().int(),
  gz: z.string().min(1).max(2_000_000),
});
export type InstantaneGarde = z.infer<typeof zInstantaneGarde>;

async function lireTout(flux: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  const morceaux: Uint8Array[] = [];
  const lecteur = flux.getReader();
  for (;;) {
    const { done, value } = await lecteur.read();
    if (done) break;
    morceaux.push(value);
  }
  const total = morceaux.reduce((n, m) => n + m.length, 0);
  const sortie = new Uint8Array(total);
  let k = 0;
  for (const m of morceaux) {
    sortie.set(m, k);
    k += m.length;
  }
  return sortie;
}

/** Base64 par tranches (`btoa` existe dans le navigateur comme dans Node). */
function versBase64(octets: Uint8Array): string {
  let binaire = "";
  for (let i = 0; i < octets.length; i += 0x8000) binaire += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return btoa(binaire);
}

function depuisBase64(texte: string): Uint8Array<ArrayBuffer> {
  const binaire = atob(texte);
  const octets = new Uint8Array(binaire.length);
  for (let i = 0; i < binaire.length; i++) octets[i] = binaire.charCodeAt(i);
  return octets;
}

/** Une valeur JSON en texte compressé (`CompressionStream`, natif du navigateur et de Node 18+). */
export async function compresserEnTexte(valeur: unknown): Promise<string> {
  const flux = new Blob([new TextEncoder().encode(JSON.stringify(valeur))]).stream().pipeThrough(new CompressionStream("gzip"));
  return versBase64(await lireTout(flux));
}
export async function decompresserDuTexte(gz: string): Promise<unknown> {
  const flux = new Blob([depuisBase64(gz)]).stream().pipeThrough(new DecompressionStream("gzip"));
  return JSON.parse(new TextDecoder().decode(await lireTout(flux)));
}

/** Compresse un instantané pour le garder. */
export async function compresserInstantane(snapshot: SimSnapshot): Promise<InstantaneGarde> {
  return { __v: 1, derniereAnnee: snapshot.derniereAnnee, gz: await compresserEnTexte(snapshot) };
}

/** Relit un instantané gardé ; lève une erreur s'il est illisible (jamais de repli silencieux). */
export async function decompresserInstantane(garde: InstantaneGarde): Promise<SimSnapshot> {
  return zSimSnapshot.parse(await decompresserDuTexte(garde.gz));
}
