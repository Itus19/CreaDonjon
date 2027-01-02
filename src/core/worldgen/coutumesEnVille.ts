import type { SettlementBlockData } from "../schemas/blocks/settlement";
import type { CalendarConfig } from "../calendar/types";
import { weekdayIndexForDate } from "../calendar/weekday";
import { normalizeForMatching } from "../linker/normalize";
import { CRANS, PRATIQUES, rangDeCran, reprobation, type Cran, type Pratique, type PratiqueDef } from "./coutumes";
import { fetesDeLAnnee, type Fete } from "./culture/fetes";
import { beteInterdite, cultureDuPeuple, type Motif } from "./culture/peuple";
import { CORPS, tenueDeLaVille, type Corps, type Tenue } from "./culture/tenue";
import { jugementDeLaPratique, jugementsDeLaVille } from "./jugementDesCoutumes";
import type { LoiDeLaVille } from "./loi";
import { deriveSeed } from "./seed";
import type { CoutumesDuPersonnage, VilleVue } from "../rules/coutumesEtat";
import type { TenueDuPersonnage } from "../rules/tenue";

/**
 * V4-271 (`specs/societes.md` §1.12) — les coutumes d'une ville vécues en
 * partie : ce qu'on y voit, ce à quoi le personnage manque, et ce qui lui en
 * coûte. Rien ne s'active hors du réglage `coutumes` vivant. Le moteur ne juge
 * que ce qu'il sait sans modèle : une tenue, un sort, un achat, un geste dit
 * avec des mots connus. Aucun nombre ne sort d'ici vers l'écran. Module PUR.
 *
 * Les durées et les forces sont des choix maison, à régler au jeu.
 */
export const coutumesVivantes = (ville: Pick<SettlementBlockData, "history_present"> | null | undefined): boolean => ville?.history_present?.customs === 1;

// ——— Les fêtes du jour ———————————————————————————————————————————————————

type Date = { year: number; month: number | null; day: number | null };
const longueurDeLAn = (cal: Pick<CalendarConfig, "months">): number => cal.months.reduce((s, m) => s + m.days, 0);
const jourDeLAn = (cal: Pick<CalendarConfig, "months">, mois: number, jour: number): number => cal.months.slice(0, mois - 1).reduce((s, m) => s + m.days, 0) + jour - 1;

/** Les fêtes qui tombent à cette date, une fête de plusieurs jours comprise. */
export function fetesDuJour(ville: SettlementBlockData, calendrier: CalendarConfig | null, date: Date | null): Fete[] {
  if (!calendrier || !date || date.month === null || date.day === null) return [];
  const an = longueurDeLAn(calendrier);
  if (an === 0) return [];
  const ici = jourDeLAn(calendrier, date.month, date.day);
  const semaine = weekdayIndexForDate(date, calendrier);
  return fetesDeLAnnee(ville, calendrier).filter((f) => (f.jourDeLaSemaine !== undefined ? f.jourDeLaSemaine === semaine : f.jour !== null && (((ici - jourDeLAn(calendrier, f.jour.mois, f.jour.jour)) % an) + an) % an < f.duree));
}
export const onChome = (fetes: readonly Pick<Fete, "gestes">[]): boolean => fetes.some((f) => f.gestes.includes("rest"));
export const onJeune = (fetes: readonly Pick<Fete, "gestes">[]): boolean => fetes.some((f) => f.gestes.includes("fast"));

/** Les prochaines fêtes à date fixe, la plus proche d'abord, dans combien de jours ; le jour chômé de la semaine n'y est pas. */
export function prochainesFetes(ville: SettlementBlockData, calendrier: CalendarConfig | null, date: Date | null, n: number): { fete: Fete; dans: number }[] {
  if (!calendrier || !date || date.month === null || date.day === null) return [];
  const an = longueurDeLAn(calendrier);
  const ici = jourDeLAn(calendrier, date.month, date.day);
  return fetesDeLAnnee(ville, calendrier)
    .flatMap((f) => (f.jour === null ? [] : [{ fete: f, dans: (((jourDeLAn(calendrier, f.jour.mois, f.jour.jour) - ici) % an) + an) % an }]))
    .sort((a, b) => a.dans - b.dans)
    .slice(0, n);
}

// ——— La tenue des gens ———————————————————————————————————————————————————

/** Une personne sur sept s'habille un peu plus que sa ville, une sur sept un peu moins. */
const ECART_DE_TENUE = 7;

/**
 * La tenue d'une personne calculée : celle de sa ville, à son écart près. `null`
 * pour une personne mineure ou d'âge inconnu : aucun fait de tenue n'en sort (§1.13).
 */
export function tenueDe(personne: { seed: number; adulte: boolean }, ville: SettlementBlockData, options: { dedans?: boolean; fete?: boolean } = {}): Tenue | null {
  if (!personne.adulte) return null;
  const t = tenueDeLaVille(ville, options);
  const tire = deriveSeed(personne.seed, "tenue") % ECART_DE_TENUE;
  const rang = CORPS.indexOf(t.corps) + (tire === 0 ? 1 : tire === 1 ? -1 : 0);
  return { ...t, corps: CORPS[Math.min(CORPS.length - 1, Math.max(0, rang))]! };
}

// ——— Ce à quoi le personnage manque ———————————————————————————————————————

/** Ce qui se voit ou se manque en partie : le reste n'entre pas dans le jeu (§1.12). */
export const EN_JEU = [
  "public_nudity", "bare_head", "veiled_face", "body_marks", "bear_arms", "nude_bathing", "forbidden_meat", "drunkenness", "break_fast", "refuse_shared_meal", "work_on_rest_day",
  "magic_in_public", "raise_dead", "speak_with_dead", "animate_dead", "disturb_dead", "trespass", "break_oath", "harm_guest", "refuse_shelter", "usury", "bury", "burn", "expose", "keep_home",
] as const satisfies readonly Pratique[];

export interface Manquement {
  pratique: Pratique;
  /** `omis` : la chose est attendue, et il ne la fait pas. */
  sens: "fait" | "omis";
  cran: Cran;
}

/** Ne pas faire ce qui est dû se juge selon la force de ce dû (§1.3). */
const cranDeLOmission = (r: number): Cran => (r <= -1.1 ? "punished" : r <= -0.85 ? "shunned" : "frowned");
const omission = (pratique: Pratique, ville: SettlementBlockData): Manquement => ({ pratique, sens: "omis", cran: cranDeLOmission(reprobation(pratique, ville)) });
const plusDoux = (c: Cran): Cran => CRANS[Math.max(rangDeCran("accepted"), rangDeCran(c) - 1)]!;
/** On ne relève rien de ce qui est dû ou admis. */
const seVoit = (m: Manquement): boolean => m.sens === "omis" || rangDeCran(m.cran) >= rangDeCran("private");
const dansLOrdre = (ms: Manquement[]): Manquement[] => ms.filter(seVoit).sort((a, b) => rangDeCran(b.cran) - rangDeCran(a.cran));

/** Ce que sa tenue a contre l'usage d'ici, le plus grave d'abord. `marques` : il porte des marques sur le corps, et elles se voient. */
export function manquementsDeLaTenue(tenue: TenueDuPersonnage & { marques?: boolean }, ville: SettlementBlockData, loi?: LoiDeLaVille, aLEtuve = false): Manquement[] {
  const juge = (p: Pratique) => jugementDeLaPratique(p, ville, loi);
  const nudite = juge("public_nudity");
  const out: Manquement[] = [];
  // À l'étuve, c'est l'usage du bain qui juge, et rien d'autre : on y va comme tout le monde.
  if (aLEtuve) {
    const bain = juge("nude_bathing");
    return dansLOrdre(tenue.corps === "nude" ? [{ pratique: "nude_bathing", sens: "fait", cran: bain }] : bain === "due" ? [omission("nude_bathing", ville)] : []).filter((m) => m.cran !== "private");
  }
  if (tenue.corps === "nude") out.push({ pratique: "public_nudity", sens: "fait", cran: nudite });
  else if (tenue.corps === "barely") out.push({ pratique: "public_nudity", sens: "fait", cran: plusDoux(nudite) });
  else if (nudite === "due") out.push(omission("public_nudity", ville));
  // Là où l'on va nu sans que ce soit dû, l'habit se remarque sans se blâmer ; par grand froid, tout le monde en porte.
  else if (PEU_VETUS.has(tenueDeLaVille(ville).corps)) out.push({ pratique: "public_nudity", sens: "omis", cran: "private" });
  // « Affaire privée » ne se relève que pour le corps : une tête ou une arme à la vue de tous n'arrête personne.
  const net = (pratique: Pratique) => {
    const cran = juge(pratique);
    if (rangDeCran(cran) >= rangDeCran("frowned")) out.push({ pratique, sens: "fait", cran });
  };
  if (tenue.tete === "bare") net("bare_head");
  if (tenue.tete === "veiled") net("veiled_face");
  else if (juge("veiled_face") === "due") out.push(omission("veiled_face", ville));
  if (tenue.marques) net("body_marks");
  if (tenue.armee) net("bear_arms");
  else if (juge("bear_arms") === "due") out.push(omission("bear_arms", ville));
  return dansLOrdre(out);
}
const PEU_VETUS: ReadonlySet<Corps> = new Set(["nude", "barely"]);

const SORTS: Partial<Record<Pratique, readonly string[]>> = {
  raise_dead: ["revivify", "raise-dead", "reincarnate", "resurrection", "true-resurrection"],
  speak_with_dead: ["speak-with-dead"],
  animate_dead: ["animate-dead", "create-undead"],
};
const NOMS_DE_LA_BETE: Partial<Record<Motif, RegExp>> = {
  stag: /\b(cerf|biche|venaison|gibier|chevreuil)\b/, raven: /\b(corbeau|corneille)\b/, horse: /\b(cheval|jument|poulain)\b/, bee: /\b(miel|hydromel)\b/, wolf: /\bloup\b/, serpent: /\b(serpent|anguille|vipere)\b/,
};
/** La bête interdite ici est-elle nommée dans ce texte ? */
function nommeLaBete(texte: string, ville: SettlementBlockData): boolean {
  const bete = beteInterdite(cultureDuPeuple(ville));
  return (bete && NOMS_DE_LA_BETE[bete]?.test(normalizeForMatching(texte))) === true;
}
/** Là où la manger se punit, personne ne sert la bête interdite. */
export const servie = (plat: string, ville: SettlementBlockData): boolean =>
  !coutumesVivantes(ville) || !nommeLaBete(plat, ville) || rangDeCran(jugementDeLaPratique("forbidden_meat", ville)) < rangDeCran("punished");
/** Un jour chômé, les échoppes ferment là où vendre se paie ; ailleurs on vend, et cela se remarque. */
export const echoppesFermees = (ville: SettlementBlockData, fetes: readonly Pick<Fete, "gestes">[]): boolean =>
  coutumesVivantes(ville) && onChome(fetes) && rangDeCran(jugementDeLaPratique("work_on_rest_day", ville)) >= rangDeCran("shunned");
/** Les rubriques d'une ardoise où l'on mange. */
const REPAS: ReadonlySet<string> = new Set(["starters", "mains", "desserts"]);
const MANGE = /\bje (?:mange|devore|goute|avale|croque|dine|dejeune|soupe|commande|me fais servir|me ressers)\b/;
const GESTES: readonly [Pratique, RegExp][] = [
  ["drunkenness", /\bje (?:me (?:soule|saoule|enivre)|m enivre|bois (?:jusqu a|plus que de raison|comme un trou)|(?:suis|titube) ivre)\b/],
  ["disturb_dead", /\b(?:j ouvre|je (?:fouille|deterre|profane|pille|creuse|deplace|violente)) .{0,25}\b(?:tombe|cercueil|sepulture|caveau|tombeau|ossements|urne|cadavre enterre)\b/],
  ["trespass", /\bje (?:force|crochete|fracture|enfonce) .{0,25}\b(?:porte|serrure|fenetre|volets?)\b|\bj entre (?:par effraction|sans (?:y etre )?invitation)\b|\bje m introduis chez\b/],
  ["refuse_shared_meal", /\bje (?:refuse|decline|repousse) .{0,25}\b(?:repas|pain|plat|verre|coupe|invitation|hospitalite)\b/],
];

/** Les usages que la phrase ou le sort touchent, où que l'on soit et que quelqu'un le voie ou non. */
export function pratiquesDuTour(p: { texte: string; sort?: string | null; serment?: boolean; hote?: boolean }): Set<Pratique> {
  const t = normalizeForMatching(p.texte).replace(/[’']/g, " ").replace(/\s+/g, " ");
  const faits = new Set<Pratique>();
  for (const [pratique, cles] of Object.entries(SORTS) as [Pratique, readonly string[]][]) if (p.sort && cles.includes(p.sort)) faits.add(pratique);
  if (!/\bje ne\b|\bje n\b/.test(t)) for (const [pratique, r] of GESTES) if (r.test(t)) faits.add(pratique);
  if (p.serment) faits.add("break_oath");
  if (p.hote) faits.add("harm_guest");
  return faits;
}

/** Ce que le personnage vient de faire contre l'usage : un sort, un achat, un geste dit avec les mots d'une liste fermée. */
export function manquementsDesActes(p: { texte: string; sort?: string | null; echange?: { groupe: string | null; article: string } | null; fetes: readonly Pick<Fete, "gestes">[]; serment?: boolean; hote?: boolean }, ville: SettlementBlockData, loi?: LoiDeLaVille): Manquement[] {
  const t = normalizeForMatching(p.texte).replace(/[’']/g, " ").replace(/\s+/g, " ");
  const nie = /\bje ne\b|\bje n\b/.test(t);
  const faits = pratiquesDuTour(p);
  const mange = (!nie && MANGE.test(t)) || REPAS.has(p.echange?.groupe ?? "");
  if (mange) {
    if (nommeLaBete(`${t} ${p.echange?.article ?? ""}`, ville)) faits.add("forbidden_meat");
    if (onJeune(p.fetes)) faits.add("break_fast");
  }
  if (p.echange && onChome(p.fetes)) faits.add("work_on_rest_day");
  return dansLOrdre([...faits].map((pratique) => ({ pratique, sens: "fait" as const, cran: jugementDeLaPratique(pratique, ville, loi) })).filter((m) => rangDeCran(m.cran) >= rangDeCran("frowned")));
}

// ——— Ce qui lui arrive ———————————————————————————————————————————————————

export const SUITES_DU_MANQUEMENT = ["rien", "regards", "excuse", "scandale", "avertissement", "peine"] as const;
export type SuiteDuManquement = (typeof SUITES_DU_MANQUEMENT)[number];

/**
 * Sur le modèle de `suiteDUneLiaison`. L'excuse ne vaut qu'une fois, dans une
 * ville ouverte, pour qui vient d'ailleurs, et jamais pour ce que la loi punit.
 * Avant la peine, on prévient, quand le manquement dure (une tenue, une arme).
 */
export function suiteDuManquement(m: Manquement, p: { excusable: boolean; dure: boolean; prevenu: boolean }): SuiteDuManquement {
  const rang = rangDeCran(m.cran);
  if (rang < rangDeCran("private")) return "rien";
  if (m.cran === "private") return "regards";
  if (rang >= rangDeCran("punished")) return p.dure && !p.prevenu ? "avertissement" : "peine";
  if (p.excusable) return "excuse";
  return m.cran === "frowned" ? "regards" : "scandale";
}

/** Le délit que la garde retient ; `null` : la loi n'a pas de nom pour cela, et la garde n'y peut rien. */
export const delitDuManquement = (m: Manquement): NonNullable<PratiqueDef["delit"]> | null => (PRATIQUES[m.pratique] as PratiqueDef).delit ?? null;

const FROID: Partial<Record<SuiteDuManquement, { force: number; jours: number }>> = { regards: { force: 8, jours: 1 }, avertissement: { force: 8, jours: 1 }, scandale: { force: 20, jours: 7 }, peine: { force: 20, jours: 7 } };
export const vueDeLaVille = (c: CoutumesDuPersonnage, cityId: string): VilleVue => c.villes[cityId] ?? { releves: {} };
const VILLES_MAX = 40;
/** Au-delà, on oublie la ville vue depuis le plus longtemps. */
export function retenirLaVille(c: CoutumesDuPersonnage, cityId: string, v: VilleVue): CoutumesDuPersonnage {
  const autres = Object.entries(c.villes).filter(([id]) => id !== cityId);
  return { ...c, villes: Object.fromEntries([...autres.slice(-(VILLES_MAX - 1)), [cityId, v]]) };
}

/**
 * Un manquement par tour, le plus grave ; le même ne se relève qu'une fois par
 * jour, sauf quand on a prévenu et que rien n'a changé. Sans témoin, rien.
 */
export function releverLesManquements(
  avant: VilleVue,
  p: { tenue: readonly Manquement[]; actes: readonly Manquement[]; jour: number; heure: number; temoins: number; excusable: boolean },
): { vue: VilleVue; suite: { manquement: Manquement; suite: Exclude<SuiteDuManquement, "rien"> } | null } {
  const encore = Object.entries(avant.prevenus ?? {}).filter(([k]) => p.tenue.some((m) => m.pratique === k && rangDeCran(m.cran) >= rangDeCran("punished")));
  const { prevenus: _avant, ...reste } = avant;
  void _avant;
  let vue: VilleVue = encore.length > 0 ? { ...reste, prevenus: Object.fromEntries(encore) } : reste;
  if (p.temoins <= 0) return { vue, suite: null };
  const candidats = [...p.actes.map((m) => ({ m, dure: false })), ...p.tenue.map((m) => ({ m, dure: true }))].sort((a, b) => rangDeCran(b.m.cran) - rangDeCran(a.m.cran));
  for (const { m, dure } of candidats) {
    const averti = vue.prevenus?.[m.pratique];
    if (averti !== undefined ? p.heure <= averti : vue.releves[m.pratique] === p.jour) continue;
    const suite = suiteDuManquement(m, { excusable: p.excusable && !vue.excuse, dure, prevenu: averti !== undefined });
    if (suite === "rien") continue;
    const { [m.pratique]: _regle, ...prevenus } = vue.prevenus ?? {};
    void _regle;
    const { prevenus: _p, ...sans } = vue;
    void _p;
    const suivants = suite === "avertissement" ? { ...prevenus, [m.pratique]: p.heure } : prevenus;
    vue = { ...sans, releves: { ...vue.releves, [m.pratique]: p.jour }, ...(Object.keys(suivants).length > 0 ? { prevenus: suivants } : {}), ...(suite === "excuse" ? { excuse: true as const } : {}) };
    const froid = FROID[suite];
    if (froid) vue = { ...vue, froid: { force: Math.max(froid.force, vue.froid && vue.froid.jusqua > p.jour ? vue.froid.force : 0), jusqua: Math.max(p.jour + froid.jours, vue.froid?.jusqua ?? 0) } };
    return { vue, suite: { manquement: m, suite } };
  }
  return { vue, suite: null };
}

/** L'étranger a une excuse là où l'on s'ouvre aux gens de passage (§1.3). */
const OUVERTURE_QUI_EXCUSE = 0.25;
export const excuseLesGensDAilleurs = (ouverture: number, resident: boolean): boolean => !resident && ouverture >= OUVERTURE_QUI_EXCUSE;

// ——— Ce qu'on en apprend —————————————————————————————————————————————————

/** Ce que la ville a de plus marqué, le plus net d'abord : ce qui s'écarte de l'ordinaire, et ce qui est dû ou impensable. */
export function coutumesMarquantes(ville: SettlementBlockData, loi?: LoiDeLaVille): { pratique: Pratique; cran: Cran }[] {
  return EN_JEU.map((pratique) => {
    const cran = jugementDeLaPratique(pratique, ville, loi);
    const def: PratiqueDef = PRATIQUES[pratique];
    const ecart = Math.abs(reprobation(pratique, ville) - (def.ailleurs ? 0 : def.base));
    return { pratique, cran, poids: ecart + (cran === "due" || cran === "unthinkable" ? 0.5 : 0) + (ville.customs?.crans?.[pratique] ? 2 : 0) };
  })
    // Une façon d'enterrer ne se dit que si c'est celle d'ici ; ce que personne ne remarque ne se dit que là où on l'attendrait autrement.
    .filter((x) => (MANIERES.has(x.pratique) ? x.cran === "due" : x.cran !== "private" && (x.cran !== "accepted" || (PRATIQUES[x.pratique] as PratiqueDef).base > 0.2)))
    .sort((a, b) => b.poids - a.poids)
    .map(({ pratique, cran }) => ({ pratique, cran }));
}
const MANIERES: ReadonlySet<Pratique> = new Set(["bury", "burn", "expose", "keep_home"]);

const PREFIXE = "custom:";
export const facetteDeLaPratique = (p: Pratique): string => `${PREFIXE}${p}`;
export const FACETTE_DES_FETES = `${PREFIXE}feasts`;
export const FACETTE_DE_LA_VILLE = `${PREFIXE}town`;
export const pratiquesConnues = (facettes: Iterable<string>): Pratique[] => {
  const sues = new Set(facettes);
  return EN_JEU.filter((p) => sues.has(facetteDeLaPratique(p)));
};

/** Pour le bloc du MJ : chaque pratique rangée sous son cran, les affaires privées et les façons d'enterrer qu'on n'attend pas mises à part. */
export function coutumesParCran(ville: SettlementBlockData, loi?: LoiDeLaVille): { cran: Cran; pratiques: Pratique[] }[] {
  const juges = Object.entries(jugementsDeLaVille(ville, loi)) as [Pratique, Cran][];
  return CRANS.filter((c) => c !== "private")
    .map((cran) => ({ cran, pratiques: juges.filter(([p, c]) => c === cran && (cran === "due" || !MANIERES.has(p))).map(([p]) => p) }))
    .filter((g) => g.pratiques.length > 0);
}
