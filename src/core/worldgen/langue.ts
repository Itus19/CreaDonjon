import { z } from "zod";
import type { SeededRng } from "../dice/rng";
import { SeededRng as Tirage } from "../dice/rng";
import { deriveSeed } from "./seed";
import type { AbstractWorld } from "./world";

/**
 * V4-37 (specs/histoire-du-monde.md §16) — la langue de nommage d'un peuple :
 * un jeu de sons et quelques terminaisons, d'où sortent ses noms de personnes,
 * de maisons et de lieux.
 *
 * Elle s'apprend des villes que la carte donne à ce peuple, pour que ses gens
 * sonnent comme ses villes. Un peuple sans assez de villes la tire à graine
 * fixe d'une palette de sons, ou la tient de son peuple parent, à quelques
 * glissements près.
 *
 * Module PUR.
 */

const zSons = (max: number) => z.array(z.string().max(4)).min(1).max(max);
export const zLangue = z.object({
  /** Débuts de syllabe, le plus fréquent d'abord ("" : la syllabe commence par sa voyelle). */
  onsets: zSons(16),
  /** Voyelles. */
  nuclei: zSons(9),
  /** Fins de syllabe ("" : ouverte). */
  codas: zSons(9),
  /** Terminaisons (voyelle et fin) : des lieux, des personnes, des maisons. */
  places: zSons(6),
  people: zSons(8),
  houses: zSons(6),
});
export type Langue = z.infer<typeof zLangue>;
export type GenreDeNom = "places" | "people" | "houses";

/** Les débuts de syllabe qu'une bouche française dit sans buter. */
const ATTAQUES = new Set(
  "b c d f g h j k l m n p r s t v w z bl br ch cl cr dr fl fr gl gr kl kr pl pr ph sh sk sl sm sn sp st sv th tr ts vr qu gu kh gw dj ny ly tl".split(" "),
);
/** Les fins de syllabe qu'on dit de même. */
const FINS = new Set("b c d f g k l m n p r s t v x z ch ck ld lf lk ll ln ls lt nd ng nk nn ns nt rd rg rk rl rm rn rs rt sh sk ss st th tt".split(" "));
const VOYELLES = "aeiouy";
/** Les voyelles doubles que l'on garde ; une autre suite se réduit à sa première. */
const DIPHTONGUES = new Set("ai au ei eu ia ie io oi ou ua".split(" "));

/** Sous tant de noms de villes distincts, une langue ne s'apprend pas. */
export const VILLES_POUR_APPRENDRE = 10;

/** Un nom en minuscules sans accents, premier mot seulement. */
function nu(nom: string): string {
  return (nom.trim().split(/[\s'’-]/)[0] ?? "").toLowerCase().normalize("NFD").replace(/[^a-z]/g, "");
}

interface Syllabe {
  o: string;
  v: string;
  c: string;
}

/** Découpe un nom en syllabes que l'on sait dire ; ce qui ne se dit pas est rogné. */
export function syllabes(nom: string): Syllabe[] {
  const groupes = nu(nom).match(/[aeiouy]+|[^aeiouy]+/g) ?? [];
  const out: Syllabe[] = [];
  let o = "";
  for (let g = 0; g < groupes.length; g++) {
    const groupe = groupes[g];
    if (!VOYELLES.includes(groupe[0])) {
      const dernier = g === groupes.length - 1;
      if (out.length === 0) o = ATTAQUES.has(groupe) ? groupe : ATTAQUES.has(groupe.slice(-2)) ? groupe.slice(-2) : groupe.slice(-1);
      else if (dernier) out[out.length - 1].c = FINS.has(groupe) ? groupe : FINS.has(groupe.slice(0, 2)) ? groupe.slice(0, 2) : FINS.has(groupe[0]) ? groupe[0] : "";
      else if (groupe.length === 1) o = groupe;
      else {
        const attaque = ATTAQUES.has(groupe.slice(-2)) ? 2 : 1;
        o = groupe.slice(-attaque);
        const fin = groupe.slice(0, -attaque);
        out[out.length - 1].c = FINS.has(fin) ? fin : FINS.has(fin[0]) ? fin[0] : "";
      }
      continue;
    }
    out.push({ o, v: groupe.length === 1 ? groupe : DIPHTONGUES.has(groupe.slice(0, 2)) ? groupe.slice(0, 2) : groupe[0], c: "" });
    o = "";
  }
  return out;
}

type Compte = Map<string, number>;
const compter = (m: Compte, k: string) => m.set(k, (m.get(k) ?? 0) + 1);

interface Releve {
  onsets: Compte;
  nuclei: Compte;
  codas: Compte;
  fins: Compte;
}

function relever(noms: readonly string[]): Releve {
  const r: Releve = { onsets: new Map(), nuclei: new Map(), codas: new Map(), fins: new Map() };
  for (const nom of noms) {
    const s = syllabes(nom);
    for (const x of s) {
      compter(r.onsets, x.o);
      compter(r.nuclei, x.v);
      compter(r.codas, x.c);
    }
    const derniere = s.at(-1);
    if (derniere && s.length > 1) compter(r.fins, derniere.v + derniere.c);
  }
  return r;
}

/** Les `n` sons qui font le mieux reconnaître ce peuple : fréquents chez lui, et plus chez lui qu'ailleurs. */
function marquants(ici: Compte, partout: Compte, n: number): string[] {
  const total = (m: Compte) => [...m.values()].reduce((a, b) => a + b, 0) || 1;
  const [ti, tp] = [total(ici), total(partout)];
  const poids = ([k, c]: [string, number]) => (c / ti) * Math.min(2.5, c / ti / ((partout.get(k) ?? c) / tp));
  return [...ici].sort((a, b) => poids(b) - poids(a) || a[0].localeCompare(b[0])).slice(0, n).map(([k]) => k);
}

/** Des terminaisons faites des sons de la langue ; `fermees` : elles finissent par une consonne quand la langue en a. */
function terminaisons(rng: SeededRng, nuclei: readonly string[], codas: readonly string[], n: number, fermees: boolean, sauf: ReadonlySet<string>): string[] {
  const fins = fermees && codas.some((c) => c !== "") ? codas.filter((c) => c !== "") : codas;
  const out: string[] = [];
  for (let essai = 0; essai < 60 && out.length < n; essai++) {
    const t = enTete(rng, nuclei) + enTete(rng, fins);
    if (!out.includes(t) && (!sauf.has(t) || essai > 30)) out.push(t);
  }
  return out;
}

function langueApprise(noms: readonly string[], partout: Releve, rng: SeededRng): Langue {
  const r = relever(noms);
  const onsets = marquants(r.onsets, partout.onsets, 14);
  const nuclei = marquants(r.nuclei, partout.nuclei, 6);
  const codas = marquants(r.codas, partout.codas, 6);
  const places = marquants(r.fins, partout.fins, 6);
  const people = terminaisons(rng, nuclei, codas, 8, false, new Set(places));
  return { onsets, nuclei, codas, places, people, houses: terminaisons(rng, nuclei, codas, 5, true, new Set([...places, ...people])) };
}

/** Des palettes de consonnes et de voyelles qui ne se confondent pas à l'oreille. */
const PALETTES: ReadonlyArray<{ onsets: string; codas: string }> = [
  { onsets: "k g kr gr dr t br d r z b", codas: "k rk g r rg d" },
  { onsets: "l m n v ly r s f ny p d", codas: "- l n r - s" },
  { onsets: "h th f w s st sv v r l n", codas: "th f ld rn s nd" },
  { onsets: "ch j sh ts y t m kh n k", codas: "- n ng sh - m" },
  { onsets: "p t b pl tr m qu c gu l s", codas: "- s t x nt l" },
  { onsets: "z v dj b sm vr sl d m r n", codas: "v z - m sk r" },
  { onsets: "tl x c qu t ch n p m h", codas: "tl - c x l n" },
  { onsets: "gw br c gl d m p r n l f", codas: "nn r g th n s" },
];
const VOYELLES_PALETTES = ["a o u e", "i e ie a", "a e ei o", "u i a ou", "o a ia e", "e i a ei", "a i au o", "o e oi u"];
const melanger = <T>(rng: SeededRng, xs: readonly T[]): T[] => {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.nextInt(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

function languePure(rng: SeededRng, consonnes: number, voyelles: number): Langue {
  const p = PALETTES[consonnes % PALETTES.length];
  const onsets = [...melanger(rng, p.onsets.split(" ").filter((o) => ATTAQUES.has(o))), ""];
  const nuclei = melanger(rng, VOYELLES_PALETTES[voyelles % VOYELLES_PALETTES.length].split(" "));
  const codas = [...new Set(p.codas.split(" ").map((c) => (c === "-" ? "" : c)).filter((c) => c === "" || FINS.has(c)))];
  const places = terminaisons(rng, nuclei, codas, 5, true, new Set());
  const people = terminaisons(rng, nuclei, codas, 8, false, new Set(places));
  return { onsets, nuclei, codas, places, people, houses: terminaisons(rng, nuclei, codas, 5, true, new Set([...places, ...people])) };
}

/** Une langue tirée seule, pour un peuple dont le monde ne garde pas la langue (V4-310). */
export const langueTiree = (rng: SeededRng): Langue => languePure(rng, rng.nextInt(PALETTES.length), rng.nextInt(VOYELLES_PALETTES.length));

/** Des glissements comme en font les langues : une consonne en devient une autre, partout. */
const GLISSEMENTS: ReadonlyArray<readonly [RegExp, string]> = [
  [/^p$/, "b"], [/^t$/, "d"], [/^k$/, "g"], [/^c$/, "ch"], [/^f$/, "v"], [/^s$/, "z"], [/^b$/, "v"], [/^d$/, "th"], [/^g$/, "gu"], [/^w$/, "v"], [/^h$/, ""], [/^kr$/, "gr"], [/^tr$/, "dr"], [/^qu$/, "k"], [/^ch$/, "sh"], [/^j$/, "dj"],
];

/** La langue d'un peuple né d'un autre : la même, à deux glissements, une voyelle et quelques terminaisons près. */
export function langueFille(mere: Langue, rng: SeededRng): Langue {
  const possibles = GLISSEMENTS.filter(([de]) => mere.onsets.some((o) => de.test(o)));
  const choisis = melanger(rng, possibles).slice(0, 2);
  const uniques = (xs: string[]) => [...new Set(xs)];
  const onsets = uniques(mere.onsets.map((o) => choisis.find(([de]) => de.test(o))?.[1] ?? o));
  const nuclei = [...mere.nuclei];
  const change = rng.nextInt(nuclei.length);
  nuclei[change] = "aeiou"[("aeiou".indexOf(nuclei[change][0]) + 1 + rng.nextInt(4)) % 5];
  const renouveler = (xs: string[], fermees: boolean) => uniques([...xs.slice(0, Math.ceil(xs.length / 2)), ...terminaisons(rng, uniques(nuclei), mere.codas, Math.floor(xs.length / 2), fermees, new Set(xs))]);
  return { onsets, nuclei: uniques(nuclei), codas: mere.codas, places: renouveler(mere.places, true), people: renouveler(mere.people, false), houses: renouveler(mere.houses, true) };
}

/** V4-381 — la langue née de deux autres dans une même ville : les consonnes des deux, les voyelles de la première, les fins de syllabe de la seconde. */
export function langueMelee(mere: Langue, autre: Langue, rng: SeededRng): Langue {
  const tresser = (xs: readonly string[], ys: readonly string[], n: number) => [...new Set(Array.from({ length: Math.max(xs.length, ys.length) }, (_, k) => [xs[k], ys[k]]).flat())].filter((x) => x !== undefined).slice(0, n);
  const nuclei = [...mere.nuclei];
  const codas = [...autre.codas];
  const fins = (n: number, xs: readonly string[], ys: readonly string[], fermees: boolean) => [...new Set([...tresser(xs, ys, Math.ceil(n / 2)), ...terminaisons(rng, nuclei, codas, Math.floor(n / 2), fermees, new Set([...xs, ...ys]))])];
  return { onsets: tresser(mere.onsets, autre.onsets, 14), nuclei, codas, places: fins(6, mere.places, autre.places, true), people: fins(8, mere.people, autre.people, false), houses: fins(5, mere.houses, autre.houses, true) };
}

/** Un élément tiré, les premiers plus souvent que les derniers (une pente douce, pour ne pas toujours redire les mêmes). */
function enTete(rng: SeededRng, xs: readonly string[]): string {
  const u = rng.nextInt(1_000) / 1_000;
  return xs[Math.floor(Math.pow(u, 1.4) * xs.length)];
}

/** La langue de chaque peuple du monde, à la graine du monde : apprise de ses villes, sinon de son parent, sinon tirée. */
export function languesDuMonde(world: Pick<AbstractWorld, "seed" | "cultures" | "sites">): Map<string, Langue> {
  const cultures = [...world.cultures].sort((a, b) => a.id.localeCompare(b.id));
  const nomsDe = new Map<string, string[]>();
  for (const c of cultures) nomsDe.set(c.id, [...new Set(world.sites.filter((s) => s.cultureId === c.id).map((s) => nu(s.name)))].filter((n) => syllabes(n).length >= 2).sort());
  const appris = cultures.filter((c) => nomsDe.get(c.id)!.length >= VILLES_POUR_APPRENDRE);
  const partout = relever(appris.flatMap((c) => nomsDe.get(c.id)!));
  const ordre = new Tirage(deriveSeed(world.seed, "langues"));
  const consonnes = melanger(ordre, PALETTES.map((_, k) => k));
  const voyelles = melanger(ordre, VOYELLES_PALETTES.map((_, k) => k));
  const rngDe = (id: string) => new Tirage(deriveSeed(world.seed, "langues", id));
  const out = new Map<string, Langue>();
  for (const c of appris) out.set(c.id, langueApprise(nomsDe.get(c.id)!, partout, rngDe(c.id)));

  let tirees = 0;
  const donner = (id: string, enCours: ReadonlySet<string>): Langue => {
    const deja = out.get(id);
    if (deja) return deja;
    const parent = cultures.find((c) => c.id === id)?.parentId;
    const mere = parent && !enCours.has(parent) && cultures.some((c) => c.id === parent) ? donner(parent, new Set([...enCours, id])) : null;
    // Les palettes tournent avant de se répéter, et les voyelles se décalent au tour suivant.
    const k = mere ? 0 : tirees++;
    const langue = mere ? langueFille(mere, rngDe(id)) : languePure(rngDe(id), consonnes[k % consonnes.length], voyelles[(k + Math.floor(k / consonnes.length)) % voyelles.length]);
    out.set(id, langue);
    return langue;
  };
  for (const c of cultures) donner(c.id, new Set());
  return out;
}

/** La langue de chaque État, par son peuple. */
export function languesDesEtats(world: Pick<AbstractWorld, "seed" | "cultures" | "sites" | "states">): Map<string, Langue> {
  const langues = languesDuMonde(world);
  return new Map(world.states.flatMap((s) => (s.cultureId !== null && langues.has(s.cultureId) ? [[s.id, langues.get(s.cultureId)!] as const] : [])));
}

/** Un nom de cette langue, avec sa majuscule : une à trois syllabes, puis une terminaison du genre voulu. */
export function nommer(langue: Langue, genre: GenreDeNom, rng: SeededRng): string {
  const corps = rng.nextInt(4) === 0 ? 2 : 1;
  let nom = "";
  for (let k = 0; k < corps; k++) {
    nom += attaque(langue, rng, nom);
    nom += voyelleApres(langue.nuclei, rng, nom);
    // Une syllabe fermée au milieu d'un nom, une fois sur trois, et d'une seule consonne : deux de suite se disent, trois butent.
    const c = rng.nextInt(3) === 0 ? enTete(rng, langue.codas) : "";
    if (/^[lmnrs]$/.test(c)) nom += c;
  }
  nom += attaque(langue, rng, nom, true);
  nom += voyelleApres(langue[genre], rng, nom);
  return `${nom[0].toUpperCase()}${nom.slice(1)}`;
}

/** Une voyelle, ou une terminaison, qui suit ce début : « quu » et « guou » ne se disent pas. */
function voyelleApres(xs: readonly string[], rng: SeededRng, avant: string): string {
  const possibles = /[qg]u$/i.test(avant) ? xs.filter((x) => !/^(u|ou|y)/.test(x)) : xs;
  return enTete(rng, possibles.length > 0 ? possibles : ["e"]);
}

/** Un début de syllabe qui se dit après ce qui précède : ni voyelles qui se heurtent, ni trois consonnes de suite, ni une lettre doublée. */
function attaque(langue: Langue, rng: SeededRng, avant: string, pleine = false): string {
  const fin = avant.at(-1) ?? "";
  const debut = avant.match(/^[^aeiouy]+/i)?.[0]?.toLowerCase();
  const convient = (o: string) => {
    if (avant === "") return true;
    if (VOYELLES.includes(fin)) return o !== "";
    if (o === "") return !pleine;
    return o.length === 1 && o !== fin && !"hxyw".includes(o);
  };
  for (let essai = 0; essai < 12; essai++) {
    const o = enTete(rng, langue.onsets);
    // Un nom ne bégaie pas : sa deuxième syllabe ne reprend pas l'attaque de la première.
    if (convient(o) && (o === "" || o !== debut)) return o;
  }
  return langue.onsets.find(convient) ?? (VOYELLES.includes(fin) ? "l" : "");
}

/** Un nom que personne ne porte encore (`pris` : en minuscules) ; il y entre. */
export function nomLibre(langue: Langue, genre: GenreDeNom, rng: SeededRng, pris: Set<string>): string {
  let nom = nommer(langue, genre, rng);
  for (let essai = 0; essai < 200 && pris.has(nom.toLowerCase()); essai++) nom = nommer(langue, genre, rng);
  for (let n = 2; pris.has(nom.toLowerCase()); n++) nom = `${nom.replace(/ \d+$/, "")} ${n}`;
  pris.add(nom.toLowerCase());
  return nom;
}
