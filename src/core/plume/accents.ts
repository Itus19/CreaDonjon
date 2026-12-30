import { SeededRng } from "../dice/rng";
import { langueTiree, nommer, type Langue } from "../worldgen/langue";
import { deriveSeed } from "../worldgen/seed";
import type { SorteDeReplique } from "../rules/conversation";
import { MOTS_DU_PAYS_FR, REGLES_D_ACCENT_FR } from "@/src/i18n/plume/accentsFr";

/**
 * V4-310 (ADR 0198, `specs/plume-du-moteur.md` §9) — L'accent d'un peuple :
 * deux ou trois règles d'écriture et quelques mots, tirés de la graine du
 * monde et de sa langue de nommage (V4-37). Recalculé, jamais stocké.
 * Module PUR.
 */

export interface RegleDAccent {
  cle: string;
  /** Une seule place par mot : l'expression n'est pas globale. */
  de: RegExp;
  vers: string;
  sons: readonly string[];
}

export interface MotsDuPays {
  salut: string;
  juron: string;
  oui: string;
  etranger: string;
}

export interface Accent {
  regles: readonly RegleDAccent[];
  mots: MotsDuPays;
}

const POIDS_D_UN_SON_DU_PAYS = 5;
const ESSAIS = 60;

function tirerLesRegles(langue: Langue, rng: SeededRng): RegleDAccent[] {
  const sons = new Set([...langue.onsets, ...langue.nuclei, ...langue.codas]);
  const reste = REGLES_D_ACCENT_FR.map((r) => ({ r, poids: 1 + POIDS_D_UN_SON_DU_PAYS * (r.sons.filter((s) => sons.has(s)).length / r.sons.length) }));
  const prises: RegleDAccent[] = [];
  for (let n = 2 + rng.nextInt(2); n > 0; n--) {
    let u = (rng.nextInt(10_000) / 10_000) * reste.reduce((s, x) => s + x.poids, 0);
    const i = reste.findIndex((x) => (u -= x.poids) < 0);
    prises.push(reste.splice(i < 0 ? reste.length - 1 : i, 1)[0]!.r);
  }
  return prises;
}

function tirerLesMots(langue: Langue, rng: SeededRng): MotsDuPays {
  const pris = new Set<string>();
  const mot = (max: number) => {
    let m = "";
    for (let k = 0; k < ESSAIS && (m === "" || m.length > max || pris.has(m)); k++) m = nommer(langue, "people", rng).toLowerCase();
    pris.add(m);
    return m;
  };
  return { salut: mot(6), juron: mot(7), oui: mot(5), etranger: mot(7) };
}

/** L'accent de chaque peuple du monde. Deux peuples n'ont pas les mêmes règles. `langue` nulle (monde sans histoire) : tirée à la même graine. */
export function accentsDuMonde(graine: number, peuples: readonly { id: string; langue: Langue | null }[]): Map<string, Accent> {
  const pris = new Set<string>();
  const accents = new Map<string, Accent>();
  for (const { id, langue } of [...peuples].sort((a, b) => a.id.localeCompare(b.id))) {
    const rng = new SeededRng(deriveSeed(graine, "accent", id));
    const sienne = langue ?? langueTiree(new SeededRng(deriveSeed(graine, "accent-langue", id)));
    let regles = tirerLesRegles(sienne, rng);
    const cle = () => regles.map((r) => r.cle).sort().join();
    for (let k = 0; k < ESSAIS && pris.has(cle()); k++) regles = tirerLesRegles(sienne, rng);
    pris.add(cle());
    accents.set(id, { regles, mots: tirerLesMots(sienne, rng) });
  }
  return accents;
}

/** Un mot dit avec cet accent : une règle au plus, la première qui prend, pour que le mot se reconnaisse. */
export function prononcer(mot: string, accent: Accent): string {
  const parties = mot.split(/(?<=['’-])/u);
  for (const r of accent.regles)
    for (const [i, p] of parties.entries()) {
      const place = r.de.exec(p);
      if (!place) continue;
      const debut = place.index === 0 && /^\p{Lu}/u.test(p);
      const change = p.slice(0, place.index) + r.vers + (debut && place[0] === "" ? p.charAt(0).toLocaleLowerCase("fr") + p.slice(1) : p.slice(place.index + place[0].length));
      parties[i] = debut ? change.charAt(0).toLocaleUpperCase("fr") + change.slice(1) : change;
      return parties.join("");
    }
  return mot;
}

/** Une part, et sa clé : ce que la ville déclare de ses peuples. */
type Parts = readonly { key: string; share: number }[];

/** Le peuple du pays : le plus nombreux ici. */
export function peupleDuPays(peuples: Parts): string | null {
  return [...peuples].sort((a, b) => b.share - a.share || a.key.localeCompare(b.key))[0]?.key ?? null;
}

/** Le peuple d'une personne d'une autre ville, tiré parmi ceux de chez elle ; toujours le même pour elle. */
export function peupleDeChezElle(graine: number, id: string, peuples: Parts): string | null {
  const total = peuples.reduce((s, p) => s + p.share, 0);
  let u = (new SeededRng(deriveSeed(graine, "peuple-de", id)).nextInt(10_000) / 10_000) * total;
  return peuples.find((p) => (u -= p.share) < 0)?.key ?? peupleDuPays(peuples);
}

/** Une réplique sur trois porte un mot du pays (une sur six en `legeres`), et le salut toujours. */
export function motDuPays(p: { mots: MotsDuPays; sorte: SorteDeReplique; graine: number; legeres: boolean }): string | null {
  const gabarit = MOTS_DU_PAYS_FR[p.sorte];
  if (!gabarit || (p.sorte !== "saluer" && new SeededRng(deriveSeed(p.graine, "mot-du-pays")).nextInt(p.legeres ? 6 : 3) !== 0)) return null;
  const dit = gabarit.replace(/\{(salut|juron|oui|etranger)\}/g, (_, cle: keyof MotsDuPays) => p.mots[cle]);
  return dit.charAt(0).toLocaleUpperCase("fr") + dit.slice(1);
}
