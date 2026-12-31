import { normalizeForMatching } from "../linker/normalize";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { deriveSeed } from "../worldgen/seed";
import { comprend, langueInterdite, languePublique, parentes, parlersDIci, type Comprehension, type Parler, type ParlersDeVille } from "../worldgen/parlers";
import type { Voix } from "../worldgen/voixListe";
import { JOURS_D_UNE_LANGUE } from "./etudes";
import { enRoute } from "./compagnie";
import type { GroupeQuiTraduit, LanguesDuPersonnage } from "./languesEtat";
import { LE_COMMUN, parlerDesRegles } from "./languesDesRegles";
import { cleDeLangue, langueDeLaCle, niveauDe } from "./pratique";
import type { SceneState } from "./scene";
import { villeDeLaScene } from "./sceneLife";
import { presentsIci } from "./scenePresence";

/**
 * V4-375 (`specs/societes.md` §1.10) — ce qu'un personnage comprend de la ville
 * où il est, et ce que lui coûte une langue qu'il ne parle pas : le désavantage
 * aux épreuves de Charisme, pas de marchandage, les nouvelles et les coutumes à
 * moitié. Une langue fille, celle du commerce ou un interprète lèvent les deux
 * premiers. Rien au réglage `langues` simple.
 *
 * V4-376 (§1.10 ter) — au cran des règles, le personnage parle les langues de
 * sa fiche, et le commun suffit pour tout ; la langue des gens d'ici ouvre ce
 * qui se dit entre soi. Module PUR.
 */

/** Une langue parente de celles qu'il parle (sa mère, sa fille ou sa sœur) s'apprend deux fois plus vite (choix maison : le SRD n'en dit rien). */
export const JOURS_D_UNE_LANGUE_PARENTE = JOURS_D_UNE_LANGUE / 2;
const VILLES_DITES = 80;

/** Les langues de la ville où la scène se tient ; `null` en route, et là où tout le monde se comprend. */
export const pageDesLangues = (scene: SceneState | null | undefined): ParlersDeVille | null => (scene && villeDeLaScene(scene) ? (scene.life?.settlement.history_present?.languages ?? null) : null);

// ——— Ce qu'il parle ——————————————————————————————————————————————————————————

/** Ce qu'il parle en arrivant dans ce réglage : la langue de son peuple (celui de son espèce s'il y en a un ici, sinon le plus nombreux), et celle du commerce d'ici. */
export function languesDeDepart(ville: SettlementBlockData, espece: string | null): LanguesDuPersonnage | null {
  const page = ville.history_present?.languages;
  if (!page) return null;
  if (page.rules) return { origine: LE_COMMUN, choisies: [], regles: [], dites: [] };
  const siens = [...(ville.history_present?.ancestry?.peoples ?? [])].sort((a, b) => b.share - a.share).find((p) => espece !== null && p.species === espece);
  const origine = parlersDIci(page).find((x) => x.key === siens?.key) ?? page.people;
  return { origine, ...(page.trade ? { commerce: page.trade } : {}), choisies: [], regles: [], dites: [] };
}

const selonLesRegles = (l: LanguesDuPersonnage): boolean => l.origine.key === LE_COMMUN.key;
/** Ses langues, quand elles valent encore : le réglage a pu changer depuis, et un peuple du monde n'est pas une langue des règles. */
export const languesTenues = (l: LanguesDuPersonnage | undefined, page: ParlersDeVille): LanguesDuPersonnage | null => (l && selonLesRegles(l) === (page.rules === 1) ? l : null);

/** Avec des classes, on parle une langue ou non. Sans classes (V5-48), à partir du niveau où elle se parle couramment. */
export function languesConnues(scene: SceneState | null | undefined, pc: string): Parler[] | null {
  const dites = languesDites(scene, pc);
  if (!scene || !dites || !compteSesLangues(scene, pc)) return dites;
  const page = pageDesLangues(scene);
  const vues = new Set<string>();
  return [...dites, ...(page ? parlersDIci(page) : [])].filter((l) => !vues.has(l.key) && vues.add(l.key) && niveauDansLaLangue(scene, pc, l) >= PARLER_COURAMMENT);
}

/** V5-48 (`specs/regles-sans-classes.md` §2.5) — les paliers d'une langue : se débrouiller, puis la parler couramment. */
export const SE_DEBROUILLER = 3;
export const PARLER_COURAMMENT = 6;
/** Sans heures comptées : la maternelle, une langue de sa fiche ou du commerce, une langue apprise en ville *(choix maison)*. */
const NIVEAU_SANS_HEURES = { maternelle: 9, connue: 6, etudiee: 4 } as const;
/** Un interprète qu'on paie fait passer les mots, pas les nuances : la parole n'y dépasse pas ce niveau. */
const NIVEAU_D_UN_INTERPRETE = 5;

/** Ses langues ont-elles un niveau (un jeu de règles sans classes) ? */
export const compteSesLangues = (scene: SceneState, pc: string): boolean => scene.langues?.[pc]?.heures !== undefined;

/** À quel niveau il parle et lit cette langue, sans classes : le sien, ou la moitié du meilleur d'une langue de même souche. `Infinity` là où tout le monde se comprend. `heures` : sa pratique, quand l'appel l'a sous la main. */
export function niveauDansLaLangue(scene: SceneState, pc: string, langue: Pick<Parler, "key" | "name"> & Partial<Parler>, pratique?: Readonly<Record<string, number>>): number {
  const dites = languesDites(scene, pc);
  if (!dites) return Infinity;
  const heures = pratique ?? Object.fromEntries(Object.entries(scene.langues?.[pc]?.heures ?? {}).map(([k, h]) => [cleDeLangue(k), h]));
  const etudiees = new Set((scene.etudes?.[pc]?.langues ?? []).map((l) => l.key));
  // La maternelle comptée à la naissance l'emporte sur celle que la ville de départ lui suppose.
  const neeAilleurs = Object.entries(heures).some(([k, h]) => langueDeLaCle(k) !== null && niveauDe(h) >= NIVEAU_SANS_HEURES.maternelle);
  const propre = (key: string): number => {
    const comptees = heures[cleDeLangue(key)];
    if (comptees !== undefined) return niveauDe(comptees);
    if (dites[0]?.key === key) return neeAilleurs && key !== LE_COMMUN.key ? 0 : NIVEAU_SANS_HEURES.maternelle;
    if (etudiees.has(key)) return NIVEAU_SANS_HEURES.etudiee;
    return dites.some((l) => l.key === key) ? NIVEAU_SANS_HEURES.connue : 0;
  };
  const page = pageDesLangues(scene);
  const ici = page ? parlersDIci(page) : [];
  const entiere = ici.find((x) => x.key === langue.key) ?? langue;
  const voisines = [...dites, ...ici].filter((l) => l.key !== langue.key && parentes(l, entiere)).map((l) => propre(l.key));
  return Math.max(propre(langue.key), Math.floor(Math.max(0, ...voisines) / 2));
}

/** Ses langues et leur niveau, la mieux sue d'abord ; `null` avec des classes. */
export function niveauxDesLangues(scene: SceneState, pc: string): { langue: Parler; niveau: number }[] | null {
  if (!compteSesLangues(scene, pc)) return null;
  const page = pageDesLangues(scene);
  const toutes = new Map([...(page ? parlersDIci(page) : []), ...(languesDites(scene, pc) ?? [])].map((l) => [l.key, l]));
  return [...toutes.values()].map((langue) => ({ langue, niveau: niveauDansLaLangue(scene, pc, langue) })).filter((x) => x.niveau > 0).sort((a, b) => b.niveau - a.niveau);
}

/** Ce qu'un niveau fait comprendre. */
const comprisAuNiveau = (n: number): Comprehension => (n >= PARLER_COURAMMENT ? "fluent" : n >= SE_DEBROUILLER ? "half" : "none");

/**
 * V5-48 — jusqu'où la parole porte quand on emploie une de ces langues : le
 * niveau de la meilleure, ou de qui traduit. `null` : rien ne plafonne (des
 * classes, un sort, un monde où tout le monde se comprend).
 */
export function plafondDeLaParole(scene: SceneState | null | undefined, pc: string, langues: readonly Parler[]): number | null {
  if (!scene || !compteSesLangues(scene, pc) || scene.langues?.[pc]?.sort === "speaks" || langues.length === 0) return null;
  const direct = Math.max(...langues.map((l) => niveauDansLaLangue(scene, pc, l)));
  const par = traducteurDe(scene, pc, langues.map((l) => l.key));
  const porte = Math.max(direct, par === null ? 0 : par.sorte === "compagnon" ? Infinity : NIVEAU_D_UN_INTERPRETE);
  return porte === Infinity ? null : porte;
}
/** Le même plafond face à la foule d'ici : on lui parle la langue de la rue, ou le commun des règles. */
export function plafondFaceALaFoule(scene: SceneState | null | undefined, pc: string): number | null {
  const page = pageDesLangues(scene);
  return page && !scene!.voyage ? plafondDeLaParole(scene, pc, [languePublique(page), ...(page.rules && !page.isolated ? [LE_COMMUN] : [])]) : null;
}

/** Toutes les langues dont sa fiche et sa vie disent quelque chose ; `null` là où tout le monde se comprend. En route, sans ville autour, celles qu'on lui sait. */
function languesDites(scene: SceneState | null | undefined, pc: string): Parler[] | null {
  const page = pageDesLangues(scene);
  const gardees = scene?.langues?.[pc];
  const l = page ? (languesTenues(gardees, page) ?? languesDeDepart(scene!.life!.settlement, null)) : gardees;
  if (!scene || !l || (!page && villeDeLaScene(scene))) return null;
  if (selonLesRegles(l)) return [LE_COMMUN, ...l.regles.flatMap((r) => parlerDesRegles(r, l.ajoutees) ?? []), ...(scene.etudes?.[pc]?.langues ?? [])];
  const savantes = new Set((page?.scholarly ?? []).flatMap((s) => (l.regles.includes(s.rule) ? [s.key] : [])));
  // V4-381 : une langue savante morte ne s'entend nulle part ; il la sait quand même.
  const mortes = (page?.scholarly ?? []).flatMap((s): Parler[] => (s.dead !== undefined && s.name !== undefined && savantes.has(s.key) ? [{ key: s.key, name: s.name, dead: s.dead }] : []));
  return [l.origine, ...(l.commerce ? [l.commerce] : []), ...l.choisies, ...(scene.etudes?.[pc]?.langues ?? []), ...(page ? parlersDIci(page).filter((x) => savantes.has(x.key)) : []), ...mortes];
}

/** Combien de langues de sa fiche ne nomment encore aucun peuple du monde. */
export function languesAChoisir(l: LanguesDuPersonnage, page: ParlersDeVille): number {
  if (page.rules) return 0;
  const savantes = new Set((page.scholarly ?? []).map((s) => s.rule));
  return Math.max(0, l.regles.filter((r) => !savantes.has(r)).length - l.choisies.length);
}

const forfaitEnCours = (scene: SceneState, pc: string): boolean => {
  const i = scene.langues?.[pc]?.interprete;
  return i !== undefined && i.cityId === villeDeLaScene(scene) && i.jusqua >= scene.time.day;
};

/** Qui se tient entre lui et les autres. `forfait` : un interprète sans nom, loué avant V4-379. */
export interface Traducteur {
  sorte: "compagnon" | "interprete" | "forfait";
  id: string | null;
  nom: string | null;
  groupe: GroupeQuiTraduit | null;
}

/** Ce qui passe par cette personne : tout par qui le suit de bon gré, la moitié par qui l'on paie. */
export const passePar = (t: Traducteur): Comprehension => (t.sorte === "compagnon" ? "fluent" : "half");

/**
 * V4-379 — qui, à côté du personnage, traduit une de ces langues : quelqu'un de
 * sa compagnie d'abord, sinon l'interprète à ses gages, sinon un forfait encore
 * payé. La personne parle la langue demandée et une que le personnage parle.
 */
export function traducteurDe(scene: SceneState, pc: string, langues: readonly string[]): Traducteur | null {
  const suite = scene.langues?.[pc]?.suite ?? {};
  const ici = new Set(presentsIci(scene).map((x) => x.entityId));
  const connues = new Set((languesConnues(scene, pc) ?? []).map((l) => l.key));
  const traduit = (id: string) => ici.has(id) && (suite[id]?.langues ?? []).some((l) => langues.includes(l.key)) && suite[id]!.langues.some((l) => connues.has(l.key));
  const ami = enRoute(scene.compagnies?.[pc]).find((m) => traduit(m.entityId));
  if (ami) return { sorte: "compagnon", id: ami.entityId, nom: ami.nom, groupe: null };
  const paye = (scene.gages?.[pc] ?? []).find((e) => e.tache === "traduire" && traduit(e.entityId));
  if (paye) return { sorte: "interprete", id: paye.entityId, nom: paye.nom, groupe: suite[paye.entityId]?.groupe ?? null };
  return forfaitEnCours(scene, pc) ? { sorte: "forfait", id: null, nom: null, groupe: null } : null;
}

/** La langue par laquelle quelqu'un d'ici pourrait lui traduire celle des gens : une qu'il parle, et qu'on entend dans la ville. `null` : personne ne parle les deux. */
export function langueDUnInterprete(scene: SceneState, pc: string): Parler | null {
  const page = pageDesLangues(scene);
  const connues = new Set((languesConnues(scene, pc) ?? []).map((l) => l.key));
  return page ? (parlersDIci(page).find((x) => x.key !== languePublique(page).key && connues.has(x.key)) ?? null) : null;
}

/** De quel côté penche qui a appris cette langue ici : le commerce, la cour ou le rite (choix maison). */
export function groupeDeLaLangue(page: ParlersDeVille, cle: string): GroupeQuiTraduit | null {
  return page.trade?.key === cle ? "merchants" : page.court?.key === cle ? "power" : page.cult?.key === cle ? "faith" : null;
}

/** À mi-chemin de ses leçons, il comprend la langue à demi (V4-377, choix maison). */
const etudieeAMoitie = (scene: SceneState, pc: string, langue: Parler): boolean => {
  const l = scene.etudes?.[pc]?.lecon;
  return l?.quoi.genre === "langue" && l.quoi.langue.key === langue.key && 2 * l.faits >= l.jours;
};

/** Ce qu'il comprend de cette langue : par celles qu'il parle, ou par celle qu'il apprend. */
export function ceQuIlComprend(scene: SceneState, pc: string, langue: Parler): Comprehension {
  if (compteSesLangues(scene, pc)) return comprisAuNiveau(niveauDansLaLangue(scene, pc, langue));
  const c = comprend(langue, languesConnues(scene, pc) ?? []);
  return c === "none" && etudieeAMoitie(scene, pc, langue) ? "half" : c;
}

// ——— Ce qu'il comprend ici ————————————————————————————————————————————————————

/**
 * Se fait-il comprendre des gens d'ici ? Tout à fait dans leur langue ; à demi
 * dans une langue parente, celle du commerce, celle d'un autre peuple de la
 * ville ou par un interprète. Au cran des règles, le commun suffit partout,
 * sauf dans un hameau sans route. `null` : la question ne se pose pas.
 */
export function comprisIci(scene: SceneState | null | undefined, pc: string): Comprehension | null {
  const page = pageDesLangues(scene);
  const connues = languesConnues(scene, pc);
  if (!scene || !page || !connues || scene.voyage) return null;
  if (scene.langues?.[pc]?.sort === "speaks" || ceQuIlComprend(scene, pc, page.people) === "fluent" || (page.rules && !page.isolated)) return "fluent";
  // V4-425 : là où la loi interdit la langue des gens d'ici, tout se dit en public dans celle de la cour.
  const publique = languePublique(page);
  if (ceQuIlComprend(scene, pc, publique) === "fluent") return "fluent";
  const par = traducteurDe(scene, pc, [publique.key]);
  if (par?.sorte === "compagnon") return "fluent";
  const autres = [page.trade, page.policy === "official" ? page.court : undefined, ...(page.others ?? [])].filter((x) => x !== undefined);
  return ceQuIlComprend(scene, pc, publique) === "half" || autres.some((x) => comprend(x, connues) === "fluent") || par !== null ? "half" : "none";
}

/** V4-376 — la langue que les gens d'ici parlent entre eux quand ce n'est pas celle qui sert en public, et s'il la parle : au cran des règles, une autre que le commun ; V4-425, celle que la loi interdit. */
export function langueEntreSoi(scene: SceneState | null | undefined, pc: string): { langue: Parler; parlee: boolean; interdite?: true } | null {
  const page = pageDesLangues(scene);
  if (!scene || scene.voyage || !page) return null;
  const interdite = langueInterdite(page) !== null;
  if (!interdite && (!page.rules || page.people.key === LE_COMMUN.key)) return null;
  return { langue: page.people, ...(interdite ? { interdite: true as const } : {}), parlee: scene.langues?.[pc]?.sort === "speaks" || comprend(page.people, languesConnues(scene, pc) ?? []) === "fluent" };
}

/** Une moitié des nouvelles, toujours la même pour une même nouvelle. */
const saisie = (id: string): boolean => deriveSeed(0, "langue", id) % 2 === 0;

/**
 * Ce fait lui parvient-il ? Une voix n'atteint que qui comprend sa langue, fût-ce
 * à demi. Sans voix (réglage `parole` simple), ce qui vient d'ailleurs se saisit
 * une fois sur deux quand on ne comprend rien. Ce qu'on voit n'a pas de langue.
 */
export function parvientIci(scene: SceneState, pc: string | null, voix: readonly { voix: Voix; langue: string | null }[], fait: { id: string; voix?: Voix | undefined; ailleurs?: boolean | undefined }): boolean {
  const page = pageDesLangues(scene);
  const connues = pc === null ? null : languesConnues(scene, pc);
  if (!page || !connues || pc === null || scene.langues?.[pc]?.sort || forfaitEnCours(scene, pc)) return true;
  if (fait.voix === undefined) return !fait.ailleurs || comprisIci(scene, pc) !== "none" || saisie(fait.id);
  const cle = voix.find((v) => v.voix === fait.voix)?.langue;
  const langue = parlersDIci(page).find((x) => x.key === cle);
  return langue === undefined || ceQuIlComprend(scene, pc, langue) !== "none" || traducteurDe(scene, pc, [langue.key]) !== null;
}

/** Les langues qu'on peut lui apprendre ici : celles qu'on y entend et qu'il ne parle pas. */
export function languesDIciAApprendre(scene: SceneState, pc: string): Parler[] {
  const page = pageDesLangues(scene);
  const connues = languesConnues(scene, pc);
  return page && connues ? parlersDIci(page).filter((x) => comprend(x, connues) !== "fluent") : [];
}

/** Les journées que demande une langue : moins quand il en parle une parente. `langue` peut venir d'un livre, sans sa parenté : celle d'ici la donne. */
export function joursDeLaLangue(scene: SceneState, pc: string, langue: Pick<Parler, "key" | "name">): number {
  const page = pageDesLangues(scene);
  const entiere = (page && parlersDIci(page).find((x) => x.key === langue.key)) ?? langue;
  return (languesConnues(scene, pc) ?? []).some((c) => parentes(c, entiere)) ? JOURS_D_UNE_LANGUE_PARENTE : JOURS_D_UNE_LANGUE;
}

export const villeDite = (l: LanguesDuPersonnage, cityId: string): LanguesDuPersonnage => ({ ...l, dites: [...l.dites.filter((x) => x !== cityId), cityId].slice(-VILLES_DITES) });

// ——— Ce que dit la personne qui joue ——————————————————————————————————————————

export type ParoleDesLangues = { quoi: "interprete" } | { quoi: "remercie" } | { quoi: "connait"; nom: string };

const mots = (t: string): string => normalizeForMatching(t).replace(/['’]/g, " ");

/** Il engage ou remercie un interprète, ou dit parler une langue de longue date ; `null` : rien de tel. */
export function paroleDesLangues(texte: string): ParoleDesLangues | null {
  const t = mots(texte);
  if (/\b(?:remercie|congedie|renvoie|me passe de|me separe de) (?:mon |de mon |l |de l |notre )?\s*interprete\b/.test(t)) return { quoi: "remercie" };
  if (/\b(?:engage|paie|paye|prends|embauche|loue|recrute) (?:un |une |l )?\s*interprete\b|\b(?:engage|embauche|prends|recrute) .{2,120}? comme interprete\b/.test(t)) return { quoi: "interprete" };
  const nom = /\b(?:parle|connais|sais) (?:deja |aussi )*la langue (?:du peuple |des |du |de |d )?\s*(.{2,120}?) (?:depuis|de longue date)\b/.exec(t)?.[1];
  return nom ? { quoi: "connait", nom } : null;
}

/** La phrase nomme-t-elle le peuple qui parle cette langue ? */
export const nommeLaLangue = (texte: string, langue: Pick<Parler, "name">): boolean => ` ${mots(texte).replace(/[^\p{L}\p{N}]+/gu, " ")} `.includes(` ${mots(langue.name).replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `);
/** La langue d'ici que nomme la phrase. */
export const langueNommee = (langues: readonly Parler[], nom: string): Parler | null => langues.find((x) => nommeLaLangue(nom, x)) ?? null;
