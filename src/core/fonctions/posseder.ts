import { gageDuJour } from "../economie/services";
import { QUARTIERS_A_LOUER } from "../economie/seLoger";
import type { Logis } from "../economie/logement";
import { valeurDuTroupeau } from "../economie/troupeau";
import { enfantsAppeles, UN_SEUL_HERITIER, type Pretendant, type RegleDHeritage } from "../family/heritage";
import type { LienDHeritage } from "../rules/heritage";
import { normaliser } from "../nature/lexique";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { conditionDe } from "../worldgen/condition";
import { deriveSeed } from "../worldgen/seed";
import type { WardKind } from "../worldgen/ville/quartiers";
import { valeurDeSaison, type CompteDeSaison } from "./comptes";
import { cranDe, SAISONS_PAR_AN, type CauseDImpaye, type Fonction, type FonctionTenue, type ObjetDe } from "./fonction";
import { idDeFonction, regler, saisonsPassees, type PourCompter } from "./registre";
import type { VilleDesFonctions } from "./ville";

/**
 * V4-294 (`specs/societes.md` §12.3) — posséder : ce qui se vend dans une
 * ville et à quel prix, qui loue, pourquoi un loyer ne rentre pas, et comment
 * on perd un bien. Les comptes sont ceux de `comptes.ts`, les mêmes pour un
 * PNJ. Les seuils sont des choix maison (§12.17). Module PUR.
 */

export type Bien = ObjetDe<"owner">;
/** Le troupeau vient avec sa propre règle (V4-385). */
export const BIENS_EN_VENTE = ["house", "shop", "land", "ship", "shares"] as const satisfies readonly Bien[];
export type BienEnVente = (typeof BIENS_EN_VENTE)[number];

const ANS_DE_RAPPORT = 15;
/** Ce qu'on tire d'un bien qu'on vend soi-même, et de ce qu'on saisit. */
const REVENTE = 0.9;
export const VENTE_FORCEE = 0.5;
/** Un navire de mer fait vivre douze personnes : à quinze ans de rapport, son prix rejoint celui d'un voilier du SRD. */
const EQUIPAGE = 12;

export interface BienAVendre {
  objet: BienEnVente;
  quartier: WardKind;
  gens: number;
  prixCp: number;
}

/** Quinze ans de ce qu'il rapporte, à la pièce d'or près. */
export const prixDuBien = (f: Fonction, v: VilleDesFonctions): number => Math.round((ANS_DE_RAPPORT * SAISONS_PAR_AN * valeurDeSaison(f, v)) / 100) * 100;

const bien = (objet: BienEnVente, quartier: WardKind, cityId: string, gens: number): Fonction => ({
  id: idDeFonction("owner", `${cityId}:${objet}:${quartier}`), genre: "owner", objet, nom: objet, cityId, quartier, gens,
  // Des murs qu'on vient d'acheter sont vides ; une terre, un navire et des parts ont déjà leurs gens.
  decisions: objet === "house" || objet === "shop" ? { use: "empty" } : {},
});
export const MURS: ReadonlySet<string> = new Set<Bien>(["house", "shop"]);
const ECHOPPES: readonly WardKind[] = ["craftsmen", "market", "merchant", "village"];

/** Ce qui se vend dans cette ville, quoi qu'en dise la loi (`exigencesDe`) ; rien là où les prix ne suivent pas la ville. */
export function biensEnVente(v: VilleDesFonctions, cityId: string, quartiers: readonly WardKind[]): (BienAVendre & { fonction: Fonction })[] {
  if (!v.services || !v.landlord) return [];
  const dans = (voulus: readonly WardKind[]) => {
    const ici = voulus.filter((q) => quartiers.includes(q));
    return ici.length > 0 ? ici : (["craftsmen"] as const);
  };
  const murs = v.landlord === "houses" || v.landlord === "self";
  const tous = [
    ...(murs ? dans(QUARTIERS_A_LOUER).map((q) => bien("house", q, cityId, 0)) : []),
    ...(murs ? dans(ECHOPPES).map((q) => bien("shop", q, cityId, 0)) : []),
    bien("land", "farm", cityId, 1),
    ...(v.port ? [bien("ship", "gate", cityId, EQUIPAGE)] : []),
    // Des parts se vendent là où une compagnie à charte tient le négoce ou les mines.
    ...(v.secteurs.trade?.owner === "company" || v.secteurs.mines?.owner === "company" ? [bien("shares", "merchant", cityId, 1)] : []),
  ];
  return tous.map((fonction) => ({ objet: fonction.objet as BienEnVente, quartier: fonction.quartier, gens: fonction.gens, prixCp: prixDuBien(fonction, v), fonction }));
}

/** Ce qu'il en tire en le vendant : ce qu'il doit dessus part d'abord. */
export const prixDeRevente = (t: FonctionTenue, v: VilleDesFonctions, part = REVENTE): number =>
  t.troupeau ? Math.max(0, Math.round(valeurDuTroupeau(t.troupeau) * part) - t.duCp) : Math.max(0, Math.round((prixDuBien(t.fonction, v) * part) / 100) * 100 - t.duCp);

// ——— Qui loue ——————————————————————————————————————————————————————————————————

export type Locataire = NonNullable<FonctionTenue["locataire"]>;

/** Louer : quelqu'un s'y installe, et le bien se met à rapporter. */
export const louer = (t: FonctionTenue, qui: Pick<Locataire, "id" | "nom" | "seed">): FonctionTenue => ({ ...sansOccupants(t), fonction: { ...t.fonction, decisions: { ...t.fonction.decisions, use: "let" } }, locataire: { ...qui, duCp: 0 } });
/** Le reprendre : qui louait s'en va, et ce qu'elle devait avec. */
export function reprendre(t: FonctionTenue, use: "live" | "empty"): FonctionTenue {
  const { locataire: _parti, ...reste } = sansOccupants(t);
  void _parti;
  return { ...reste, fonction: { ...t.fonction, decisions: { ...t.fonction.decisions, use } } };
}
function sansOccupants(t: FonctionTenue): FonctionTenue {
  const { occupee: _partis, ...reste } = t;
  void _partis;
  return reste;
}

/** Pourquoi elle n'a pas payé : ce qui accable la ville d'abord, puis le loyer qu'on lui demande, puis sa vie à elle. */
export function causeDeLImpaye(f: Fonction, seed: number, v: VilleDesFonctions, page: SettlementBlockData): CauseDImpaye {
  if (v.famine) return "famine";
  if (v.epidemie) return "epidemic";
  if (v.guerre) return "war";
  if (cranDe(f, "rent") === "high") return "rent_too_high";
  const c = conditionDe({ seed, archetype: null }, page);
  return c.travail === "none" ? "no_work" : c.aisance === "destitute" || c.aisance === "poor" ? "poverty" : c.dette ? "debt" : "bad_year";
}

/** Les quatre marches du §10.4, à la main de qui possède ; attendre ne se dit pas : c'est ne rien faire. */
export const MARCHES = ["forgive", "seize", "evict"] as const;
export type Marche = (typeof MARCHES)[number];

/** Remettre la dette, saisir (la moitié se retrouve en meubles), ou mettre dehors. */
export function marcher(t: FonctionTenue, m: Marche): { tenue: FonctionTenue; recuCp: number } | null {
  if (m === "evict") return t.locataire || t.occupee ? { tenue: reprendre(t, "empty"), recuCp: 0 } : null;
  const du = t.locataire?.duCp ?? 0;
  if (!t.locataire || du === 0) return null;
  const { cause: _dite, ...l } = t.locataire;
  void _dite;
  return { tenue: { ...t, locataire: { ...l, duCp: 0 } }, recuCp: m === "seize" ? Math.floor(du * VENTE_FORCEE) : 0 };
}

// ——— Les saisons d'un bien ————————————————————————————————————————————————————————

export const PERTES = ["seized", "confiscated", "enclosed", "burnt"] as const;
export type Perte = (typeof PERTES)[number];
/** Un an sans rien payer, et l'on saisit ; deux ans vide, et l'on s'y installe. */
export const SAISONS_AVANT_LA_SAISIE = SAISONS_PAR_AN;
const SAISONS_AVANT_L_OCCUPATION = 2 * SAISONS_PAR_AN;
/** Par saison : sous une garnison pour qui n'est pas d'ici, ou quand les murs ne sont plus à vendre ; et une petite terre sous l'enclosure. */
const CONFISQUE = 0.1;
const ENCLOT = 0.05;
const PETITE_TERRE = 2;
/** Un feu sur quatre emporte tout ; une maison qu'on n'entretient pas, toujours. */
const FEU_QUI_EMPORTE = 0.25;

/** Ce qui fait perdre un bien cette saison-là ; `null` : rien. La même règle pour un PNJ. */
export function perteDeLaSaison(f: Fonction, c: Pick<CompteDeSaison, "incidents">, v: VilleDesFonctions, p: { graine: number; desNotres: boolean }): Perte | null {
  const de = (quoi: string) => (deriveSeed(p.graine, "perte", quoi) % 10_000) / 10_000;
  if (MURS.has(f.objet) && c.incidents.includes("fire") && (cranDe(f, "upkeep") === "none" || de("feu") < FEU_QUI_EMPORTE)) return "burnt";
  const reprises = v.occupee && !p.desNotres ? true : MURS.has(f.objet) && v.landlord !== null && v.landlord !== "houses" && v.landlord !== "self";
  if (reprises && de("confisque") < CONFISQUE) return "confiscated";
  return f.objet === "land" && v.enclot && f.gens <= PETITE_TERRE && de("enclot") < ENCLOT ? "enclosed" : null;
}

export interface SuiteDUnBien {
  /** `null` : il ne l'a plus. */
  tenue: FonctionTenue | null;
  comptes: CompteDeSaison[];
  bourseCp: number;
  perte: Perte | null;
  /** Le loyer n'est pas rentré : combien, et pourquoi. */
  impaye: { cp: number; cause: CauseDImpaye } | null;
  /** Qui devait a rendu, d'une bonne saison. */
  renduCp: number;
}

/**
 * Les saisons passées d'un bien : ses comptes, ce que doit qui le loue, et ce
 * qui le fait perdre. Une saison où l'on paie rembourse aussi ce qu'on devait.
 */
export function vivreUnBien(t: FonctionTenue, p: PourCompter & { bourseCp: number; page: SettlementBlockData; desNotres: boolean }): SuiteDUnBien {
  const tous = saisonsPassees(t, p);
  const rien: SuiteDUnBien = { tenue: t, comptes: [], bourseCp: 0, perte: null, impaye: null, renduCp: 0 };
  if (tous.length === 0) return rien;
  let l = t.locataire;
  let perte: Perte | null = null;
  let impayeCp = 0;
  let cause: CauseDImpaye | undefined;
  let renduCp = 0;
  const comptes: CompteDeSaison[] = [];
  for (const [k, c] of tous.entries()) {
    comptes.push(c);
    if (l && c.incidents.includes("unpaid_rent")) {
      cause = causeDeLImpaye(t.fonction, l.seed, p.ville, p.page);
      l = { ...l, duCp: l.duCp + c.manqueCp, cause };
      impayeCp += c.manqueCp;
    } else if (l && l.duCp > 0) {
      renduCp += l.duCp;
      l = { id: l.id, nom: l.nom, seed: l.seed, duCp: 0 };
      if (l.id === undefined) delete l.id;
    }
    perte = perteDeLaSaison(t.fonction, c, p.ville, { graine: deriveSeed(p.graine, t.fonction.id, t.aCompter + k), desNotres: p.desNotres });
    if (perte) break;
  }
  const soldeCp = comptes.reduce((s, c) => s + c.soldeCp, 0) + renduCp;
  const r = regler(t, { saison: p.saison, bourseCp: p.bourseCp, soldeCp });
  const { duDepuis, locataire: _avant, ...reste } = r.tenue;
  void _avant;
  const depuis = r.tenue.duCp > 0 ? (duDepuis ?? p.saison) : undefined;
  if (!perte && depuis !== undefined && p.saison - depuis >= SAISONS_AVANT_LA_SAISIE) perte = "seized";
  const vide = MURS.has(t.fonction.objet) && cranDe(t.fonction, "use") !== "let" && !p.gere && comptes.length > SAISONS_AVANT_L_OCCUPATION;
  const tenue: FonctionTenue = { ...reste, ...(l ? { locataire: l } : {}), ...(depuis !== undefined ? { duDepuis: depuis } : {}), ...(vide ? { occupee: true as const } : {}) };
  // Saisi, il est vendu de force : ce qui dépasse la dette lui revient.
  const resteCp = perte === "seized" ? prixDeRevente(tenue, p.ville, VENTE_FORCEE) : 0;
  return { tenue: perte ? null : tenue, comptes, bourseCp: r.bourseCp + resteCp, perte, impaye: cause ? { cp: impayeCp, cause } : null, renduCp };
}

/** §5.8 — la bourse et les bêtes ne suffisent pas à une dette : on prend le bien d'ici le moins cher qui la couvre, sinon le plus cher ; vendu de force, il vaut la moitié. */
export function bienASaisir(tenues: readonly FonctionTenue[], v: VilleDesFonctions, cityId: string, manqueCp: number): { tenue: FonctionTenue; cp: number } | null {
  if (manqueCp <= 0) return null;
  const siens = tenues
    .filter((t) => t.fonction.genre === "owner" && t.fonction.cityId === cityId)
    .map((tenue) => ({ tenue, cp: prixDeRevente(tenue, v, VENTE_FORCEE) }))
    .filter((x) => x.cp > 0)
    .sort((a, b) => a.cp - b.cp);
  return siens.find((x) => x.cp >= manqueCp) ?? siens[siens.length - 1] ?? null;
}

// ——— La maison où l'on loge ——————————————————————————————————————————————————————

const estMaison = (t: FonctionTenue) => t.fonction.genre === "owner" && t.fonction.objet === "house";

/**
 * Le registre et le logis (V4-351) disent la même chose : la maison où il loge
 * est habitée, les autres maisons à lui sont vides ou louées. Une maison
 * achetée avant le registre y entre ; une maison louée ou perdue ne loge plus.
 */
export function accorderLeRegistre(tenues: readonly FonctionTenue[], logis: Logis | undefined, saison: number, nom: (f: Fonction) => string): FonctionTenue[] {
  const chezLui = logis?.toit === "own" ? [{ cityId: logis.cityId, quartier: logis.quartier }] : [];
  const voulues = [...chezLui, ...(logis?.biens ?? [])];
  const memes = (t: FonctionTenue, b: { cityId: string; quartier: WardKind }) => estMaison(t) && t.fonction.cityId === b.cityId && t.fonction.quartier === b.quartier;
  const nouvelles = voulues.filter((b, i) => !tenues.some((t) => memes(t, b)) && voulues.findIndex((x) => x.cityId === b.cityId && x.quartier === b.quartier) === i);
  const toutes = [
    ...tenues,
    ...nouvelles.map((b): FonctionTenue => {
      const f = bien("house", b.quartier, b.cityId, 0);
      return { fonction: { ...f, nom: nom(f) }, depuis: saison, aCompter: saison + 1, duCp: 0, coffreCp: 0 };
    }),
  ];
  return toutes.map((t) => {
    if (!estMaison(t)) return t;
    const habite = chezLui.some((b) => memes(t, b));
    const use = cranDe(t.fonction, "use");
    return habite && use !== "live" ? reprendre(t, "live") : !habite && use === "live" ? reprendre(t, "empty") : t;
  });
}

const memeMaison = (t: FonctionTenue, b: { cityId: string; quartier: WardKind }) => estMaison(t) && t.fonction.cityId === b.cityId && t.fonction.quartier === b.quartier;

/** L'autre sens : une maison perdue, vendue ou louée ne le loge plus ; les autres l'attendent. */
export function accorderLeLogis(logis: Logis | undefined, tenues: readonly FonctionTenue[], partis: readonly FonctionTenue[] = []): Logis | undefined {
  if (!logis) return undefined;
  const { biens, ...l } = logis;
  const dehors = l.toit === "own" && (partis.some((t) => memeMaison(t, l)) || tenues.some((t) => memeMaison(t, l) && cranDe(t.fonction, "use") === "let"));
  const suite: Logis = dehors ? { ...l, toit: "street", parMoisCp: 0, impayes: 0 } : l;
  const hors = (biens ?? []).filter((b) => ![...tenues, ...partis].some((t) => memeMaison(t, b)));
  const siens = [...hors, ...maisonsOuRentrer(tenues, suite)].slice(-4);
  return siens.length > 0 ? { ...suite, biens: siens } : suite;
}

/** Ce que le logis doit savoir du registre : les maisons à lui où il peut rentrer. */
export function maisonsOuRentrer(tenues: readonly FonctionTenue[], logis: Logis | undefined): NonNullable<Logis["biens"]> {
  return tenues.flatMap((t) => (estMaison(t) && !t.occupee && cranDe(t.fonction, "use") !== "let" && !(logis?.toit === "own" && logis.cityId === t.fonction.cityId && logis.quartier === t.fonction.quartier) ? [{ cityId: t.fonction.cityId, quartier: t.fonction.quartier }] : []));
}

// ——— Ce que dit le personnage ——————————————————————————————————————————————————

const MOTS_DU_BIEN: Readonly<Record<BienEnVente, RegExp>> = {
  house: /\bmaisons?\b/, shop: /\b(?:echoppes?|boutiques?|ateliers?)\b/, land: /\b(?:terres?|champs?|fermes?)\b/, ship: /\b(?:navires?|bateaux?|voiliers?)\b/, shares: /\bparts\b/,
};
const MOTS_DU_QUARTIER: Partial<Record<WardKind, RegExp>> = {
  slum: /\b(?:bas quartiers?|bas-fonds)\b/, gate: /\bquartier des portes\b|\bpres des portes\b/, craftsmen: /\bquartier des artisans\b/, market: /\bquartier du marche\b/, merchant: /\bquartier des marchands\b/, patriciate: /\bbeaux quartiers\b/, village: /\bau village\b/,
};
const A_SOI = String.raw`(?:ma|mon|mes|cette|ce)\s+(?:\w+\s+){0,2}?`;
const NOM = String.raw`(?:maison|echoppe|boutique|atelier|terre|champ|ferme|navire|bateau|voilier|parts)`;
const DIT = {
  acheter: new RegExp(String.raw`\bachet\w*\b.{0,30}\b(?:une?|des|cette|ce|la|le|l')\s*(?:\w+\s+){0,2}?${NOM}`),
  vendre: new RegExp(String.raw`\b(?:vend(?:s|re|ons|rai)|me separe de|cede)\b\s+${A_SOI}${NOM}`),
  louer: new RegExp(String.raw`\b(?:lou(?:e|er|ons|erai))\b\s+${A_SOI}${NOM}|\bmet(?:s|tre|tons)?\b\s+${A_SOI}${NOM}.{0,40}\b(?:en location|a louer)\b`),
  reprendre: new RegExp(String.raw`\b(?:reprend(?:s|re)|recuper\w*)\b\s+${A_SOI}${NOM}`),
  baisser: /\b(?:baiss|dimin|redui)\w*\b.{0,12}\bloyers?\b/,
  monter: /\b(?:mont|augment|hauss)\w*\b.{0,12}\bloyers?\b/,
  usuel: /\bloyers? (?:au|du) prix (?:d'usage|ordinaire|du lieu)\b/,
  forgive: /\b(?:remet\w*|efface\w*|annul\w*|pardonn\w*)\b.{0,20}\b(?:dette|loyers?|arrieres?)\b/,
  seize: /\bsaisi\w*\b.{0,30}\b(?:meubles?|biens|affaires|locataire)\b/,
  evict: new RegExp(String.raw`\b(?:chass\w*|expuls\w*|met\w* (?:dehors|a la porte|a la rue)|deloge\w*)\b.{0,40}\b(?:locataires?|occupants?|${NOM})\b`),
  soigner: new RegExp(String.raw`\b(?:entret\w*|soign\w*|repar\w*)\b.{0,10}\bmieux\b.{0,10}\b${NOM}|\bfais (?:bien )?entretenir\b.{0,20}\b${NOM}`),
  negliger: new RegExp(String.raw`\b(?:n'entret\w*|arret\w* d'entretenir)\b.{0,12}\b${NOM}`),
} as const;
/** Il l'achète pour y mettre quelqu'un tout de suite. */
export const pourLouer = (texte: string): boolean => POUR_LOUER.test(normaliser(texte));
const POUR_LOUER = /\bpour (?:la |le |les )?(?:louer|mettre en location)\b/;

export type GesteDeBien = "vendre" | "louer" | "reprendre" | "baisser" | "monter" | "usuel" | "soigner" | "negliger" | Marche;
export type ParoleDeBien = { geste: "acheter" | GesteDeBien; objet: BienEnVente | null; quartier: WardKind | null };

/** Ce que cette phrase veut dire d'un bien ; `null` : rien. Une maison où l'on s'installe reste au logis (V4-351). */
export function paroleDeBien(texte: string): ParoleDeBien | null {
  const t = normaliser(texte).replace(/\bpommes? de terre\b/g, "legumes");
  if (!/\b(?:je|j'|nous)/.test(t)) return null;
  const objet = BIENS_EN_VENTE.find((b) => MOTS_DU_BIEN[b].test(t)) ?? null;
  const quartier = (Object.keys(MOTS_DU_QUARTIER) as WardKind[]).find((q) => MOTS_DU_QUARTIER[q]!.test(t)) ?? null;
  if (DIT.acheter.test(t)) return objet === null || (objet === "house" && !POUR_LOUER.test(t)) ? null : { geste: "acheter", objet, quartier };
  for (const g of ["forgive", "seize", "evict", "baisser", "monter", "usuel", "soigner", "negliger", "vendre", "louer", "reprendre"] as const) if (DIT[g].test(t)) return { geste: g, objet, quartier };
  return null;
}

/** Monter ou baisser va d'un cran ; `null` : il y est déjà. */
export function reglerLeBien(t: FonctionTenue, geste: GesteDeBien): FonctionTenue | null {
  const poser = (levier: string, cran: string) => (cranDe(t.fonction, levier) === cran ? null : { ...t, fonction: { ...t.fonction, decisions: { ...t.fonction.decisions, [levier]: cran } } });
  const loyer = cranDe(t.fonction, "rent");
  switch (geste) {
    case "usuel":
      return poser("rent", "usual");
    case "monter":
      return poser("rent", loyer === "low" ? "usual" : "high");
    case "baisser":
      return poser("rent", loyer === "high" ? "usual" : "low");
    case "soigner":
      return poser("upkeep", cranDe(t.fonction, "upkeep") === "none" ? "usual" : "good");
    case "negliger":
      return poser("upkeep", "none");
    default:
      return null;
  }
}

/** Ce qu'on lui propose de faire de ce bien, du plus pressant au reste. */
export function gestesDuBien(t: FonctionTenue): GesteDeBien[] {
  const loyer = cranDe(t.fonction, "rent");
  const loyers = [...(loyer === "high" ? [] : ["monter" as const]), ...(loyer === "low" ? [] : ["baisser" as const])];
  if (t.occupee) return ["evict", "vendre"];
  if (t.locataire) return t.locataire.duCp > 0 ? ["forgive", "seize", "evict", ...loyers.filter((g) => g === "baisser")] : [...loyers, "reprendre", "vendre"];
  return MURS.has(t.fonction.objet) ? ["louer", "vendre"] : t.fonction.objet === "land" ? [...loyers, "vendre"] : ["vendre"];
}

// ——— À la relève ————————————————————————————————————————————————————————————————

/**
 * Ce que la coutume du lieu laisse à qui prend la relève, de `n` biens qui y
 * sont. Sans coutume connue, tout suit. Un seul enfant hérite de tout, ou bien
 * les enfants partagent, l'arrondi pour qui joue ; la fratrie ne vient qu'à
 * défaut d'enfant, et l'apprentissage ne donne pas les murs (choix maison).
 */
export function biensHerites(n: number, p: { regle: RegleDHeritage | null; lien: LienDHeritage; heritierId: string; enfants: readonly Pretendant[] }): number {
  if (!p.regle) return n;
  if (p.regle.inheritance === "none" || p.lien === "apprenti") return 0;
  const appeles = enfantsAppeles(p.enfants, p.regle);
  if (p.lien === "fratrie") return appeles.length > 0 ? 0 : n;
  if (!appeles.some((e) => e.id === p.heritierId)) return 0;
  if (UN_SEUL_HERITIER.has(p.regle.inheritance)) return appeles[0]!.id === p.heritierId ? n : 0;
  return p.regle.inheritance === "undivided" ? n : Math.ceil(n / appeles.length);
}

/** V4-296 : les établis où l'on peut mettre des gens au travail : ses échoppes d'ici, ni louées ni occupées. */
export const PLACES_PAR_ATELIER = 6;
export const placesPourTravailler = (tenues: readonly FonctionTenue[], cityId: string): number =>
  PLACES_PAR_ATELIER * tenues.filter((t) => t.fonction.genre === "owner" && t.fonction.objet === "shop" && t.fonction.cityId === cityId && !t.occupee && !t.usurpee && cranDe(t.fonction, "use") !== "let").length;

/** Celui dont il parle, parmi ceux qu'il a ici : par ce qu'il en dit, ou parce qu'il n'y en a qu'un ; pour une marche, celui qui l'appelle. */
export function bienDontIlParle(tenues: readonly FonctionTenue[], cityId: string, p: ParoleDeBien): FonctionTenue | "lequel" | null {
  const siens = tenues.filter((t) => t.fonction.genre === "owner" && !t.usurpee && t.fonction.cityId === cityId && (p.objet === null || t.fonction.objet === p.objet) && (p.quartier === null || t.fonction.quartier === p.quartier));
  const appelle = siens.filter((t) => (p.geste === "forgive" || p.geste === "seize" ? (t.locataire?.duCp ?? 0) > 0 : p.geste === "evict" ? t.occupee || t.locataire : p.geste === "baisser" || p.geste === "monter" || p.geste === "usuel" ? t.locataire : true));
  const choix = appelle.length > 0 ? appelle : siens;
  return choix.length === 0 ? null : choix.length === 1 ? choix[0]! : "lequel";
}

/** Un premier loyer d'avance n'existe pas ici ; mais qui n'a pas de quoi vivre un mois ne trouve pas de clef (choix maison) : une personne de métier d'ici le peut toujours. */
export const peutLouer = (aisance: string, loyerDuMoisCp: number, v: VilleDesFonctions): boolean => (aisance === "destitute" ? false : aisance !== "poor" || loyerDuMoisCp <= 30 * gageDuJour(v.services, false));
