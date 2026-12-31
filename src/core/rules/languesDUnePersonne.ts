import { archetypeDuMetier } from "../worldgen/lifeArchetype";
import { COMPREHENSIONS, langueInterdite, parlersDIci, type Comprehension, type Parler, type ParlersDeVille } from "../worldgen/parlers";
import { AMES_D_UNE_VILLE_DE_NEGOCE, METIERS_DE_CHARGE, METIERS_DE_LA_FOI, METIERS_DE_LA_ROUTE } from "../worldgen/metiersQuiParlent";
import { deriveSeed } from "../worldgen/seed";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { nomsDesLangues, languesNommees } from "./influence";
import { ceQuIlComprend, languesConnues, nommeLaLangue, pageDesLangues, passePar, plafondDeLaParole, plafondFaceALaFoule, traducteurDe, type Traducteur } from "./langues";
import { LE_COMMUN, estUneLangueAjoutee, langueDesRegles, parlerDesRegles, parlerDuPeuple, SRD_LANGUAGES } from "./languesDesRegles";
import type { SceneState } from "./scene";
import { gensDevantLui, gensDuLieu, graineCalculee } from "./sceneLife";

/**
 * V4-377 (`specs/societes.md` §1.10 quater) — les langues d'une personne, et ce
 * qu'elle et le personnage se comprennent. Rien n'est gardé : tout se déduit à
 * graine fixe de son peuple et de son métier, et une ligne « Langues » écrite
 * sur sa fiche l'emporte. La foule, elle, garde `comprisIci`. Module PUR.
 */

export interface LangueParlee {
  parler: Parler;
  force: Exclude<Comprehension, "none">;
}

/** Ce qu'il faut savoir d'une personne pour dire ce qu'elle parle. */
export interface PersonneQuiParle {
  graine: number;
  /** Son peuple, une clé de `settlement.peoples` ; `null` : on ne le sait pas. */
  people: string | null;
  archetype: string | null;
  /** La ligne « Langues » de sa fiche. */
  ligne?: string | null | undefined;
}

const NOMS = nomsDesLangues(Object.fromEntries(SRD_LANGUAGES.map((k) => [k, langueDesRegles(k).fr])));

/**
 * Ce que dit la ligne écrite ; `null` : rien qu'on sache lire. Le commun seul
 * est la ligne passe-partout des profils du SRD : il s'ajoute à ce qu'on déduit,
 * il ne fait pas oublier à une naine sa langue.
 */
function languesEcrites(ligne: string | null | undefined, page: ParlersDeVille): { parlers: Parler[]; seules: boolean } | "aucune" | null {
  if (!ligne?.trim()) return null;
  const cles = languesNommees(ligne, NOMS);
  if (cles === "aucune") return "aucune";
  // Au cran des règles, la ligne nomme les langues du SRD par leur clé ; celles que le jeu ajoute (V4-420), par leur nom.
  const duMonde = parlersDIci(page).filter((x) => (!page.rules || estUneLangueAjoutee(x.key)) && nommeLaLangue(ligne, x));
  const desRegles = cles.flatMap((cle): Parler[] => {
    if (page.rules) return [parlerDesRegles(cle)].filter((x) => x !== null);
    if (cle === LE_COMMUN.key) return page.trade ? [page.trade] : [];
    const savante = page.scholarly?.find((s) => s.rule === cle)?.key;
    return parlersDIci(page).filter((x) => x.key === savante);
  });
  const parlers = [...duMonde, ...desRegles];
  return parlers.length === 0 ? null : { parlers, seules: duMonde.length > 0 || cles.some((c) => c !== LE_COMMUN.key) };
}

/** Le peuple d'une personne dont on ne sait rien : tiré parmi ceux de la ville, toujours le même. */
function peupleTire(graine: number, ville: SettlementBlockData): string | null {
  const total = ville.peoples.reduce((s, p) => s + p.share, 0);
  let reste = total > 0 ? deriveSeed(graine, "langue-du-foyer") % total : 0;
  return ville.peoples.find((p) => (reste -= p.share) < 0)?.key ?? null;
}

/** La langue qu'on parle chez elle. */
function langueDuFoyer(p: PersonneQuiParle, ville: SettlementBlockData, page: ParlersDeVille): Parler {
  const people = p.people ?? peupleTire(p.graine, ville);
  if (page.rules) {
    const sien = ville.history_present?.ancestry?.peoples.find((x) => x.key === people);
    return people === null ? page.people : parlerDuPeuple(sien?.species === undefined ? undefined : { key: sien.species, language: sien.language });
  }
  return parlersDIci(page).find((x) => x.key === people) ?? page.people;
}

/** Les langues d'une personne, chacune une fois, celle du foyer d'abord. */
export function languesDeLaPersonne(p: PersonneQuiParle, ville: SettlementBlockData): LangueParlee[] {
  const page = ville.history_present?.languages;
  if (!page) return [];
  const ecrites = languesEcrites(p.ligne, page);
  if (ecrites === "aucune") return [];
  const bien = (parler: Parler | undefined): LangueParlee[] => (parler ? [{ parler, force: "fluent" }] : []);
  const aDemi = (parler: Parler): LangueParlee => ({ parler, force: "half" });
  if (ecrites?.seules) return uniques(ecrites.parlers.flatMap(bien));
  const metier = p.archetype;
  const est = (liste: ReadonlySet<string>) => metier !== null && liste.has(metier);
  const negoce = est(METIERS_DE_LA_ROUTE) || (ville.population >= AMES_D_UNE_VILLE_DE_NEGOCE && deriveSeed(p.graine, "langue-de-commerce") % 4 === 0);
  return uniques([
    ...bien(langueDuFoyer(p, ville, page)),
    ...(ecrites?.parlers ?? []).flatMap(bien),
    // Comme dans les règles, tout le monde parle le commun ; à demi dans un hameau à part.
    ...(page.rules ? (page.isolated && !negoce ? [aDemi(LE_COMMUN)] : bien(LE_COMMUN)) : []),
    ...(negoce ? bien(page.trade) : []),
    // V4-425 : la loi qui interdit les autres langues fait parler celle de la cour à tout le monde ; une langue officielle s'apprend à demi, à force de juges et de percepteurs.
    ...(est(METIERS_DE_CHARGE) || langueInterdite(page) ? bien(page.court) : page.policy === "official" && page.court ? [aDemi(page.court)] : []),
    ...(est(METIERS_DE_LA_FOI) ? bien(page.cult) : []),
    aDemi(page.people),
  ]);
}

const rang = (c: Comprehension): number => COMPREHENSIONS.indexOf(c);
const pire = (a: Comprehension, b: Comprehension): Comprehension => (rang(a) <= rang(b) ? a : b);
const meilleure = (cs: readonly Comprehension[]): Comprehension => cs.reduce((a, b) => (rang(a) >= rang(b) ? a : b), "none");

function uniques(langues: readonly LangueParlee[]): LangueParlee[] {
  const vues = new Map<string, LangueParlee>();
  for (const l of langues) if (vues.get(l.parler.key)?.force !== "fluent") vues.set(l.parler.key, l);
  return [...vues.values()];
}

/** Une personne de la scène : son identifiant, et ce que l'appel sait déjà de sa fiche. */
export interface VisDansLaScene {
  id: string;
  archetype?: string | null | undefined;
  metier?: string | null | undefined;
  langues?: string | null | undefined;
}

function laPersonne(scene: SceneState, v: VisDansLaScene): PersonneQuiParle {
  const graine = graineCalculee(v.id);
  const place = gensDuLieu(scene).find((o) => (graine === null ? o.entityId === v.id : o.seed === graine));
  return {
    graine: graine ?? place?.seed ?? deriveSeed(0, "langues", v.id),
    people: place?.people ?? null,
    archetype: v.archetype ?? (v.metier ? archetypeDuMetier(v.metier) : null) ?? place?.archetype ?? null,
    ligne: v.langues,
  };
}

/** Les langues d'une personne de la scène ; vide là où tout le monde se comprend, et en route. */
export function languesDuPresent(scene: SceneState, v: VisDansLaScene): LangueParlee[] {
  if (!pageDesLangues(scene) || scene.voyage) return [];
  // V4-379 : qui suit le personnage garde ses langues d'une ville à l'autre.
  const suite = Object.values(scene.langues ?? {}).find((l) => l.suite?.[v.id])?.suite?.[v.id];
  return suite ? suite.langues.map((parler) => ({ parler, force: "fluent" })) : languesDeLaPersonne(laPersonne(scene, v), scene.life!.settlement);
}

function entre(scene: SceneState, pc: string, siennes: readonly LangueParlee[]): Comprehension {
  if (scene.langues?.[pc]?.sort === "speaks" && siennes.length > 0) return "fluent";
  const direct = enDirect(scene, pc, siennes);
  const par = direct === "fluent" ? null : traducteurDe(scene, pc, siennes.map((l) => l.parler.key));
  return par && siennes.length > 0 ? meilleure([direct, passePar(par)]) : direct;
}

const enDirect = (scene: SceneState, pc: string, siennes: readonly LangueParlee[]): Comprehension => meilleure(siennes.map((l) => pire(l.force, ceQuIlComprend(scene, pc, l.parler))));

/** V4-379 — qui traduit entre lui et cette personne ; `null` : ils se comprennent sans personne, ou pas du tout. */
export function traducteurEntre(scene: SceneState, pc: string, v: VisDansLaScene): Traducteur | null {
  const siennes = languesDuPresent(scene, v);
  if (siennes.length === 0 || scene.langues?.[pc]?.sort || enDirect(scene, pc, siennes) !== "none") return null;
  return traducteurDe(scene, pc, siennes.map((l) => l.parler.key));
}

/**
 * Le personnage et cette personne se comprennent-ils ? La meilleure langue
 * qu'ils ont en commun. `null` : la question ne se pose pas (`comprisIci`).
 */
export function comprisDe(scene: SceneState | null | undefined, pc: string, v: VisDansLaScene): Comprehension | null {
  if (!scene || scene.voyage || !pageDesLangues(scene) || !languesConnues(scene, pc)) return null;
  return entre(scene, pc, languesDuPresent(scene, v));
}

/**
 * V5-48 — jusqu'où porte sa parole, sans classes : face à cette personne, le
 * niveau de la meilleure langue qu'elle parle vraiment ; face à la foule
 * (`null`), celui de la langue de la rue. `parole` : le niveau de la compétence
 * jouée ; `retire` : ce que la langue lui prend.
 */
export function porteeDeLaParole(scene: SceneState | null | undefined, pc: string, v: VisDansLaScene | null, parole: number): { plafond: number | null; retire: number } {
  const siennes = scene && !scene.voyage && v ? languesDuPresent(scene, v) : [];
  const bien = siennes.filter((l) => l.force === "fluent");
  const plafond = v ? plafondDeLaParole(scene, pc, (bien.length > 0 ? bien : siennes).map((l) => l.parler)) : plafondFaceALaFoule(scene, pc);
  return { plafond, retire: plafond === null ? 0 : Math.max(0, parole - plafond) };
}

/** Se fait-il comprendre de qui tient le comptoir ? La personne présente qui le comprend le mieux ; `null` : personne ne le tient, ou la question ne se pose pas. */
export function comprisAuComptoir(scene: SceneState, pc: string): Comprehension | null {
  if (scene.voyage || !pageDesLangues(scene) || !languesConnues(scene, pc)) return null;
  const gens = gensDevantLui(scene).filter((o) => o.role === "head" || o.role === "staff");
  if (gens.length === 0) return null;
  return meilleure(gens.map((o) => entre(scene, pc, languesDeLaPersonne({ graine: o.seed, people: o.people, archetype: o.archetype }, scene.life!.settlement))));
}

/** V4-376 — le personnage parle-t-il la langue que cette personne parle chez elle ? Au cran des règles, quand ce n'est pas le commun ; V4-425, quand la loi d'ici l'interdit. */
export function parleLaLangueDesSiens(scene: SceneState, pc: string, v: VisDansLaScene): boolean {
  const page = pageDesLangues(scene);
  const interdite = page && langueInterdite(page);
  if (!page?.rules && !interdite) return false;
  const siennes = languesDuPresent(scene, v).filter((l) => l.force === "fluent" && (interdite ? l.parler.key === interdite.key : l.parler.key !== LE_COMMUN.key));
  return siennes.some((l) => scene.langues?.[pc]?.sort === "speaks" || ceQuIlComprend(scene, pc, l.parler) === "fluent");
}
