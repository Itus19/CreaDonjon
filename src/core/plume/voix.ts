import type { Rng } from "../dice/rng";
import { SeededRng } from "../dice/rng";
import { INCISE_ACCENT_ET_VOIX_FR, INCISE_ACCENT_FR } from "@/src/i18n/plume/accentsFr";
import { FACONS_FR, INCISE_FR, NOMBRES_FR, VOIX_CONTRAIRES_FR } from "@/src/i18n/plume/voixFr";
import { prononcer, type Accent } from "./accents";

/**
 * V4-309 (ADR 0198, `specs/plume-du-moteur.md` §9) — Les voix : une façon de
 * prononcer est un trait de la personne, et récrit ce qu'elle dit entre
 * guillemets. Le filtre reçoit la réplique seule, jamais le récit autour.
 *
 * Les noms, les chiffres et les sujets de conversation sont mis à part
 * (`segmenter`) avant tout filtre : aucun ne les touche. À graine fixe.
 * Module PUR ; le texte rendu n'est jamais relu par le moteur.
 */

/** Liste fermée, gardée sur la fiche (`personality.speech.voice`). */
export const FACONS_DE_PRONONCER = ["lisp", "hushing", "stutter", "nasal", "clipped", "halting", "loud", "whisper"] as const;
export type FaconDePrononcer = (typeof FACONS_DE_PRONONCER)[number];

/** Le réglage de la partie (`table_settings.recit.voix`). */
export const VOIX_ECRITES = ["marquees", "legeres", "non"] as const;
export type VoixEcrites = (typeof VOIX_ECRITES)[number];
type Ecrite = Exclude<VoixEcrites, "non">;

export interface Segment {
  texte: string;
  /** Un nom, un nombre, un sujet : il sort tel quel. */
  protege: boolean;
}

/** Sur cent personnes, combien ont une voix qui se remarque. */
const CHANCE_D_UNE_VOIX = 12;

const net = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Tirée une fois, avec la façon de parler ; `null` : rien de particulier, le cas ordinaire. */
export function tirerLaVoix(rng: Rng, register: string): FaconDePrononcer | null {
  if (rng.nextInt(100) >= CHANCE_D_UNE_VOIX) return null;
  const parle = net(register);
  const possibles = FACONS_DE_PRONONCER.filter((f) => !(VOIX_CONTRAIRES_FR[f] ?? []).some((r) => parle.includes(r)));
  return possibles[rng.nextInt(possibles.length)] ?? null;
}

const LETTRE = "[\\p{L}\\p{M}]";
const echapper = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Avec sa pièce : « 4 pc » est un seul prix. */
const NOMBRES = `(?:[\\p{L}\\p{M}]*\\d[\\p{L}\\d.,]*\\d|[\\p{L}\\p{M}]*\\d${LETTRE}*|(?:${NOMBRES_FR.join("|")}))(?:\\s(?:p[oacep]|pièces?)(?!${LETTRE}))?`;
/** Une majuscule après un mot de la même phrase, ou deux mots à majuscule de suite. */
const NOM_PROPRE = `(?<=[\\p{L}\\d,;:'’-]\\s?)\\p{Lu}${LETTRE}*(?:-${LETTRE}+)*|\\p{Lu}${LETTRE}+(?:[ -]\\p{Lu}${LETTRE}+)+`;

/** La réplique découpée : ce qu'une voix peut changer, et ce qu'elle doit laisser. `noms` : ceux que le moteur connaît. */
export function segmenter(texte: string, noms: readonly string[]): Segment[] {
  const bas = texte.toLowerCase();
  const connus = [...new Set(noms.map((n) => n.trim()))].filter((n) => n.length > 1 && bas.includes(n.toLowerCase())).sort((a, b) => b.length - a.length);
  const sources = [
    ...(connus.length > 0 ? [new RegExp(`(?<!${LETTRE})(?:${connus.map(echapper).join("|")})(?!${LETTRE})`, "giu")] : []),
    new RegExp(`(?<!${LETTRE})${NOMBRES}(?!${LETTRE})`, "giu"),
    new RegExp(NOM_PROPRE, "gu"),
  ];
  const gardes = sources
    .flatMap((r) => [...texte.matchAll(r)].map((m) => ({ de: m.index, a: m.index + m[0].length })))
    .sort((x, y) => x.de - y.de || y.a - x.a);
  const segments: Segment[] = [];
  let ici = 0;
  for (const g of gardes) {
    if (g.a <= ici) continue;
    const de = Math.max(g.de, ici);
    if (de > ici) segments.push({ texte: texte.slice(ici, de), protege: false });
    segments.push({ texte: texte.slice(de, g.a), protege: true });
    ici = g.a;
  }
  if (ici < texte.length) segments.push({ texte: texte.slice(ici), protege: false });
  return segments;
}

/** Un mot de la réplique et ce qui le suit (espaces, ponctuation). */
interface Mot {
  mot: string;
  suite: string;
  protege: boolean;
}

/** `tete` : ce qui précède le premier mot. */
function enMots(segments: readonly Segment[]): { tete: string; mots: Mot[] } {
  const mots: Mot[] = [];
  let tete = "";
  for (const s of segments) {
    for (const m of s.protege ? [s.texte] : s.texte.match(/[\p{L}\p{M}]+(?:['’-][\p{L}\p{M}]+)*['’]?|[^\p{L}\p{M}]+/gu) ?? []) {
      if (s.protege || /^\p{L}/u.test(m)) mots.push({ mot: m, suite: "", protege: s.protege });
      else if (mots.length > 0) mots.at(-1)!.suite += m;
      else tete += m;
    }
  }
  return { tete, mots };
}

const recoller = (tete: string, mots: readonly Mot[]) => tete + mots.map((m) => m.mot + m.suite).join("");

const commeAvant = (avant: string, apres: string) => (/^\p{Lu}/u.test(avant) ? apres.charAt(0).toLocaleUpperCase("fr") + apres.slice(1) : apres);

const DOUX = "(?=[eiyéèêëîï'’])";
/** Muet dans la bouche de tout le monde. */
const MUETS = new Set(["est", "es"]);
const VOYELLE = "[aeiouyàâéèêëîïôûùœ]";
/** Celui de la fin d'un mot est le plus souvent muet, et « ch » se dit déjà ainsi : ils ne bougent pas. */
const SIFFLANTES = new RegExp(`sc${DOUX}|ss|s(?!ch|h|$)|ç|c${DOUX}`, "giu");
/** Un « s » seul entre deux voyelles sonne déjà « z ». */
const DEJA_SONORE = new RegExp(`^${VOYELLE}s${VOYELLE}$`, "iu");
const JOTES = /j|ge(?=[aoâôu])|g(?=[eiyéèêëîï])/giu;

function siffler(mot: string, par: "z" | "ch", jotes: boolean): string {
  if (MUETS.has(mot.toLowerCase())) return mot;
  // Chaque partie d'un mot élidé ou composé a sa propre fin muette (« vas-y »).
  const parties = mot.split(/(?<=['’-])/u).map((p) => {
    if (MUETS.has(p.toLowerCase())) return p;
    const siffle = p.replace(SIFFLANTES, (x: string, place: number) => (DEJA_SONORE.test(p.slice(Math.max(0, place - 1), place + 2)) ? x : commeAvant(x, par)));
    return jotes ? siffle.replace(JOTES, (x) => commeAvant(x, "z")) : siffle;
  });
  return parties.join("");
}

const CONSONNE = /^[bcdfgkmnpqrstvxz]/iu;
const compter = (mots: readonly Mot[]) => mots.reduce((n, m) => n + m.mot.split(/\s+/u).length, 0);
const minuscule = (m: Mot | undefined) => m?.mot.toLowerCase() ?? "";

/** Combien de mots on peut toucher, accent et façon ensemble. */
const limite = (segments: readonly Segment[], reglage: Ecrite) => Math.ceil(compter(enMots(segments).mots) / (reglage === "marquees" ? 3 : 6));

/** Garde, parmi les mots qu'un filtre toucherait, les plus courts : les mots longs portent le sens. */
function choisir(mots: readonly Mot[], touchables: readonly number[], max: number): number[] {
  return [...touchables].sort((a, b) => mots[a]!.mot.length - mots[b]!.mot.length || a - b).slice(0, max);
}

function remplacer(segments: readonly Segment[], max: number, f: (mot: string) => string): string {
  const { tete, mots } = enMots(segments);
  const pris = new Set(choisir(mots, mots.flatMap((m, i) => (!m.protege && f(m.mot) !== m.mot ? [i] : [])), max));
  return recoller(tete, mots.map((m, i) => (pris.has(i) ? { ...m, mot: f(m.mot) } : m)));
}

/** La fin d'un mot après une consonne : « rendre » → « rend' ». Ni « parle » ni « terre », qui y perdraient leur son. */
const avalee = (mot: string) => mot.replace(/(?<=[bcdfgptv])[rl]es?$/iu, "'");

function manger(segments: readonly Segment[], max: number): string {
  const { tete, mots } = enMots(segments);
  const colle = (i: number) => mots[i]!.suite === " " && mots[i + 1] !== undefined && !mots[i + 1]!.protege;
  const nElide = (m: Mot | undefined) => m !== undefined && !m.protege && /^n['’]\p{L}/iu.test(m.mot) && !/^n['’]importe/iu.test(m.mot);
  /** Le mot récrit ; `null` : rien à y manger. */
  const essayer = (i: number): Mot | null => {
    const m = mots[i]!;
    const bas = minuscule(m);
    if (m.protege) return null;
    if (colle(i)) {
      if (bas === "ne") return { ...m, mot: "", suite: "" };
      if ((bas === "je" || bas === "ce") && nElide(mots[i + 1])) return { ...m, mot: `${m.mot[0]}'`, suite: "" };
      if ((bas === "je" || bas === "le") && CONSONNE.test(mots[i + 1]!.mot) && !(bas === "je" && /^g/iu.test(mots[i + 1]!.mot))) return { ...m, mot: `${m.mot[0]}'`, suite: "" };
    }
    const court = avalee(m.mot);
    return court !== m.mot ? { ...m, mot: court } : null;
  };
  const pris = new Set(choisir(mots, mots.flatMap((_, i) => (essayer(i) ? [i] : [])), max));
  const rendus = mots.map((m, i) => (pris.has(i) ? essayer(i)! : m));
  for (const i of pris) if (nElide(mots[i + 1]) && ["je", "ce"].includes(minuscule(mots[i]))) rendus[i + 1] = { ...mots[i + 1]!, mot: mots[i + 1]!.mot.slice(2) };
  // « Ne » tombé en tête : la majuscule passe au mot suivant.
  for (const i of pris) if (mots[i]!.mot === "Ne" && rendus[i]!.mot === "") rendus[i + 1] = { ...rendus[i + 1]!, mot: commeAvant("N", rendus[i + 1]!.mot) };
  return recoller(tete, rendus);
}

/** Ce que tout le monde laisse tomber en parlant vite : « ne », et le « il » de « il y a » (V4-318). Rend des segments : l'accent et la façon passent dessus. */
function relacher(segments: readonly Segment[], max: number): { segments: Segment[]; touches: number } {
  const { tete, mots } = enMots(segments);
  const rendus = mots.map((m) => ({ ...m }));
  let touches = 0;
  for (let i = 0; i < rendus.length && touches < max; i++) {
    const [m, avant, apres] = [rendus[i]!, rendus[i - 1], rendus[i + 1]];
    if (m.protege) continue;
    const bas = minuscule(m);
    const colle = m.suite === " " && apres !== undefined && !apres.protege;
    if (bas === "ne" && colle) {
      apres.mot = commeAvant(m.mot, apres.mot);
      Object.assign(m, { mot: "", suite: "" });
    } else if (/^n['’]\p{L}/iu.test(m.mot) && !/^n['’]importe/iu.test(m.mot)) {
      // « Je n'ai » → « J'ai », « ce n'est » → « c'est ».
      if (avant && avant.suite === " " && ["je", "ce"].includes(minuscule(avant))) Object.assign(avant, { mot: `${avant.mot[0]}'`, suite: "" });
      m.mot = commeAvant(m.mot, m.mot.slice(2));
    } else if (bas === "il" && colle && (/^(?:y|faut)$/iu.test(apres.mot) || /^n['’]y$/iu.test(apres.mot))) {
      apres.mot = commeAvant(m.mot, apres.mot.replace(/^n['’]/iu, ""));
      Object.assign(m, { mot: "", suite: "" });
    } else if (bas === "tu" && colle && /^(?:as|es|avais|auras|aurais)$/iu.test(apres.mot)) {
      Object.assign(m, { mot: `${m.mot[0]}'`, suite: "" });
    } else continue;
    touches++;
  }
  const sortie = rendus.flatMap((m): Segment[] => [
    ...(m.mot ? [{ texte: m.mot, protege: m.protege }] : []),
    ...(m.suite ? [{ texte: m.suite, protege: false }] : []),
  ]);
  return { segments: tete ? [{ texte: tete, protege: false }, ...sortie] : sortie, touches };
}

function begayer(segments: readonly Segment[], reglage: Ecrite, max: number, graine: number): string {
  const { tete, mots } = enMots(segments);
  const rng = new SeededRng(graine);
  const reste = mots.flatMap((m, i) => (!m.protege && m.mot.length > 1 && /^[bcdfgjklmnpqrstv]/iu.test(m.mot) ? [i] : []));
  const pris = new Set<number>();
  for (let n = Math.min(max, Math.max(1, Math.floor(compter(mots) / (reglage === "marquees" ? 5 : 10)))); n > 0 && reste.length > 0; n--) pris.add(reste.splice(rng.nextInt(reste.length), 1)[0]!);
  return recoller(
    tete,
    mots.map((m, i) => {
      if (!pris.has(i)) return m;
      const debut = /^(?:ch|ph|th|qu)/iu.exec(m.mot)?.[0] ?? m.mot[0]!;
      return { ...m, mot: `${debut}-${m.mot.charAt(0).toLocaleLowerCase("fr")}${m.mot.slice(1)}` };
    })
  );
}

function hacher(segments: readonly Segment[], reglage: Ecrite): string {
  const { tete, mots } = enMots(segments);
  const rendus = mots.map((m) => ({ ...m }));
  let vues = 0;
  rendus.forEach((m, i) => {
    const apres = rendus[i + 1];
    // Un nom protégé garde sa minuscule : pas de point devant lui.
    if (m.suite !== ", " || !apres || (apres.protege && /^\p{Ll}/u.test(apres.mot))) return;
    if (reglage === "legeres" && vues++ % 2 === 1) return;
    m.suite = ". ";
    if (!apres.protege) apres.mot = commeAvant("A", apres.mot);
  });
  return recoller(tete, rendus);
}

function crier(segments: readonly Segment[], reglage: Ecrite): string {
  const { tete, mots } = enMots(segments);
  let reste = reglage === "marquees" ? 2 : 1;
  return recoller(
    tete,
    mots.map((m) => {
      const fort = reste > 0 && !m.protege ? { ...m, mot: m.mot.toLocaleUpperCase("fr") } : m;
      if (/[.!?…]/u.test(m.suite)) reste--;
      return fort;
    })
  );
}

function murmurer(segments: readonly Segment[]): string {
  const texte = segments.map((s) => s.texte).join("");
  if (texte.startsWith("…")) return texte;
  return `… ${segments[0]?.protege ? texte : texte.charAt(0).toLocaleLowerCase("fr") + texte.slice(1)}`;
}

function filtrer(segments: readonly Segment[], f: FaconDePrononcer, reglage: Ecrite, max: number, graine: number): string {
  switch (f) {
    case "lisp":
      return remplacer(segments, max, (m) => siffler(m, "z", true));
    case "hushing":
      return remplacer(segments, max, (m) => siffler(m, "ch", false));
    case "stutter":
      return begayer(segments, reglage, max, graine);
    case "clipped":
      return manger(segments, max);
    case "halting":
      return hacher(segments, reglage);
    case "loud":
      return crier(segments, reglage);
    case "whisper":
      return murmurer(segments);
    case "nasal":
      return segments.map((s) => s.texte).join("");
  }
}

/** Les façons qui récrivent des mots : elles partagent la limite avec l'accent. */
const TOUCHE_DES_MOTS: ReadonlySet<FaconDePrononcer> = new Set(["lisp", "hushing", "stutter", "clipped"]);

/** L'accent d'abord (§9) ; rend des segments, pour que la façon passe dessus, et le nombre de mots touchés. */
function accentuer(segments: readonly Segment[], accent: Accent, max: number): { segments: Segment[]; touches: number } {
  const { tete, mots } = enMots(segments);
  const pris = new Set(choisir(mots, mots.flatMap((m, i) => (!m.protege && prononcer(m.mot, accent) !== m.mot ? [i] : [])), max));
  const rendus = mots.flatMap((m, i): Segment[] => [
    { texte: pris.has(i) ? prononcer(m.mot, accent) : m.mot, protege: m.protege },
    ...(m.suite ? [{ texte: m.suite, protege: false }] : []),
  ]);
  return { segments: tete ? [{ texte: tete, protege: false }, ...rendus] : rendus, touches: pris.size };
}

/** Que l'écriture ne montre pas, ou pas assez : l'incise la dit à tous les réglages. */
const SE_DIT: ReadonlySet<FaconDePrononcer> = new Set(["nasal", "whisper"]);

export interface RepliqueDite {
  /** Ce qui va entre les guillemets. */
  texte: string;
  /** Une phrase à mettre après la réplique, ou rien. */
  incise: string | null;
}

/** La phrase qui dit ce que l'écriture ne montre pas. */
function inciseDe(facon: FaconDePrononcer | null, accent: Accent | null, reglage: VoixEcrites): string | null {
  const dite = facon && (reglage === "non" || SE_DIT.has(facon)) ? FACONS_FR[facon] : null;
  if (accent && reglage === "non") return dite ? INCISE_ACCENT_ET_VOIX_FR.replace("{facon}", dite) : INCISE_ACCENT_FR;
  return dite ? INCISE_FR.replace("{facon}", dite) : null;
}

/**
 * La réplique (sans ses guillemets) telle que cette voix la prononce : l'accent
 * (V4-310, seulement s'il est étranger ici), puis la façon. `premiere` : on
 * entend la personne pour la première fois de la conversation. `populaire` :
 * son niveau de langue (V4-318) laisse tomber les « ne », dans la même limite.
 */
export function direAvecSaVoix(p: { texte: string; facon: FaconDePrononcer | null; accent?: Accent | null; noms: readonly string[]; reglage: VoixEcrites; graine: number; premiere: boolean; populaire?: boolean }): RepliqueDite {
  const accent = p.accent ?? null;
  if (!p.facon && !accent && !p.populaire) return { texte: p.texte, incise: null };
  const incise = p.premiere ? inciseDe(p.facon, accent, p.reglage) : null;
  if (p.reglage === "non") return { texte: p.texte, incise };
  const bruts = segmenter(p.texte, p.noms);
  const permis = limite(bruts, p.reglage);
  const relache = p.populaire ? relacher(bruts, permis) : { segments: bruts, touches: 0 };
  const nets = relache.segments;
  const max = permis - relache.touches;
  const partage = p.facon !== null && TOUCHE_DES_MOTS.has(p.facon);
  const dits = accent ? accentuer(nets, accent, partage ? Math.floor(max / 2) : max) : { segments: nets, touches: 0 };
  return { texte: p.facon ? filtrer(dits.segments, p.facon, p.reglage, max - dits.touches, p.graine) : dits.segments.map((s) => s.texte).join(""), incise };
}
