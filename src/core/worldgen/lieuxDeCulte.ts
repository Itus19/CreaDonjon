import { doctrineEnBref } from "@/src/i18n/doctrineFr";
import { SeededRng } from "../dice/rng";
import { normalizeForMatching } from "../linker/normalize";
import { infoboxValueText, type InfoboxBlockData, type InfoboxEntry } from "../schemas/blocks/infobox";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { direLaFoi, direLesEcarts, foiDeLaPersonne, type FoiDeVille } from "./courants";
import { aUnLieu, enversDUn, seCacheIci } from "./enversEnVille";
import { demandeOuCEst } from "./lieuxDuVice";
import type { DegreDeLOmbre } from "./envers";
import { deriveSeed } from "./seed";

/**
 * V4-326 (specs/histoire-du-monde.md §25.5) — la foi d'une ville, dans ses
 * lieux et dans l'accueil qu'on y fait. Le temple et les chapelles des fois
 * admises sont des lieux ordinaires (`lieuxOrdinaires.ts`) ; ici, le lieu
 * caché d'une foi pourchassée, qui en indique le chemin, et ce que coûte un
 * soin selon la foi du lieu et celle du personnage. Rien n'est gardé : tout se
 * retire de `history_present.faiths` et de la graine de la ville.
 *
 * Module PUR.
 */

// ——— Le lieu caché ———

export interface LieuDeCulteCache {
  name: string;
  foi: FoiDeVille;
}

/** Ni « porte », ni « rue », ni « place » : une phrase qui les dit y ferait entrer. */
const NOMS_CACHES = ["La Cave aux cierges", "Le Grenier aux cantiques", "Le Cellier muré", "La Chambre basse", "La Citerne aux lampes", "Le Fournil éteint", "La Remise aux linges", "Le Souterrain des voix"] as const;

/** V4-337 — où vit cette foi pourchassée ; `null` au réglage « simple ». */
export const degreDuCulte = (ville: SettlementBlockData, foi: Pick<FoiDeVille, "id" | "family">): DegreDeLOmbre | null => enversDUn(ville, foi.family === null ? "faith" : "current", foi.id)?.degre ?? null;

/** Un lieu par foi que l'État pourchasse ; jamais d'enseigne, jamais dit d'emblée. Trop serrée, elle n'en a plus (V4-337) : elle vit chez des personnes, ou se tait. */
export function lieuxDeCulteCaches(ville: SettlementBlockData): LieuDeCulteCache[] {
  if (ville.population === 0) return [];
  const cachees = (ville.history_present?.faiths ?? []).filter((f) => f.status === "hidden" && aUnLieu(degreDuCulte(ville, f) ?? "front"));
  const pris = new Set<string>();
  return cachees.map((foi) => {
    let k = new SeededRng(deriveSeed(ville.seed, "culte-cache", foi.id)).nextInt(NOMS_CACHES.length);
    while (pris.has(NOMS_CACHES[k]!)) k = (k + 1) % NOMS_CACHES.length;
    pris.add(NOMS_CACHES[k]!);
    return { name: NOMS_CACHES[k]!, foi };
  });
}

/** L'infobox du lieu caché : elle ne s'écrit que lorsque le personnage en apprend le chemin. `placeTypeOf` relit « Temple ». */
export function infoboxDuLieuCache(lieu: LieuDeCulteCache, ville: string): InfoboxBlockData {
  return { __v: 1, entries: [{ label: "Type", value: "Temple caché" }, { label: "Ville", value: ville }, { label: "Foi", value: direLaFoi(lieu.foi) }, { label: "Entrée", value: "Gardée : la loi poursuit cette foi, on y vient par connaissance" }] };
}

// ——— La foi écrite sur une page ———

/** Une foi telle qu'une page la dit, avec ce que la ville sait d'elle. */
export interface FoiDite {
  name: string;
  family: string | null;
  ways: readonly string[];
  /** Comment cette ville la tient ; `null` : on ne l'y pratique pas. */
  status: FoiDeVille["status"] | null;
}

const ENTREES_DE_LA_FOI: ReadonlySet<string> = new Set(["foi", "religion", "culte", "divinite", "dieu", "deesse"]);

export const estUneEntreeDeFoi = (e: Pick<InfoboxEntry, "label">): boolean => ENTREES_DE_LA_FOI.has(normalizeForMatching(e.label).trim());

/** L'entrée « Foi » (ou « Religion », « Divinité »…) d'une infobox. */
export function foiEcrite(entries: readonly InfoboxEntry[]): string | null {
  const e = entries.find(estUneEntreeDeFoi);
  const texte = e ? infoboxValueText(e.value).trim() : "";
  return texte === "" ? null : texte;
}

const cle = (s: string): string => normalizeForMatching(s).trim();
const memeFoi = (texte: string, f: Pick<FoiDeVille, "name" | "family">): boolean => cle(texte) === cle(direLaFoi(f)) || cle(texte) === cle(f.name);

/** La foi d'un texte de page, reconnue parmi celles de la ville ; « Rite de X (Ordre Y) » garde sa famille partout. */
export function lireLaFoi(texte: string | null, fois: readonly FoiDeVille[]): FoiDite | null {
  if (texte === null) return null;
  const f = fois.find((x) => memeFoi(texte, x));
  if (f) return f;
  const parentheses = /^(.+?)\s*\((.+)\)$/.exec(texte);
  return { name: parentheses?.[1] ?? texte, family: parentheses?.[2] ?? null, ways: [], status: null };
}

// ——— L'accueil et le prix ———

/** `fidele` : la même foi. `parente` : un autre courant de la même religion. `neutre` : le personnage n'en dit aucune, ou la maison accueille tout le monde. */
export type Accueil = "fidele" | "parente" | "neutre" | "autre" | "ferme";

const memeReligion = (a: FoiDite, b: FoiDite): boolean => cle(a.family ?? a.name) === cle(b.family ?? b.name);

/**
 * Comment un lieu de culte reçoit le personnage, d'après les rapports entre
 * fois (§25.4) : une foi pourchassée ici n'est reçue que dans l'ombre ; une
 * foi qui « ne se mêle pas aux gens d'une autre foi » ne soigne que les siens.
 */
export function accueilDuLieu(lieu: FoiDite, personnage: FoiDite | null): Accueil {
  if (personnage && cle(personnage.name) === cle(lieu.name)) return "fidele";
  if (lieu.ways.includes("purity")) return "ferme";
  if (personnage?.status === "hidden" && lieu.status !== "hidden") return "ferme";
  if (!personnage || lieu.ways.includes("open_doors")) return "neutre";
  return memeReligion(lieu, personnage) ? "parente" : "autre";
}

/** Ce que l'accueil fait au prix de la table ; les composantes, elles, se paient au prix coûtant. Réglages maison. */
export const PRIX_SELON_L_ACCUEIL: Readonly<Record<Exclude<Accueil, "ferme">, number>> = { fidele: 0.75, parente: 1, neutre: 1, autre: 1.25 };

/** Pourquoi le prix s'écarte de la table, ou pourquoi on refuse ; `null` : rien à dire. */
export function direLAccueil(accueil: Accueil, lieu: FoiDite, personnage: FoiDite | null): string | null {
  const foi = `« ${lieu.name} »`;
  if (accueil === "fidele") return `On y suit la même foi que le personnage, ${foi} : le prix est d'un quart moins cher.`;
  if (accueil === "autre") return `Le personnage n'est pas de la foi du lieu, ${foi} : le prix est d'un quart plus cher.`;
  if (accueil !== "ferme") return null;
  return personnage?.status === "hidden" && lieu.status !== "hidden" && !lieu.ways.includes("purity") ? `« ${personnage.name} » est une foi pourchassée ici, et le clergé du lieu ne la reçoit pas` : `${foi} ne se mêle pas aux gens d'une autre foi, et ne soigne que les siens`;
}

// ——— Demander où prier ———

const PRIER = /\b(temples?|chapelles?|eglises?|sanctuaires?|lieux? de cultes?|cultes?|prier|prieres?|religions?|clerge|pretres?|pretresses?|quels? dieux|divinites?|(?:quelle|une|la|leur|votre) foi|se recueillir)\b/;
const OU_PRIER = /\bou (?:prier|prie|l'on prie|on prie)\b|\bquel(?:le)?s?\b/;
const EN_CACHETTE = /\b(cache(?:e|s|es)?|en cachette|interdit(?:e|s|es)?|secret(?:s)?|secrete(?:s)?|clandestin(?:e|s|es)?|pourchasse(?:e|s|es)?|persecute(?:e|s|es)?|proscrit(?:e|s|es)?)\b/;

/** « Où prier ici ? » (`ouvert`), « où se cache le culte interdit ? » ou une foi pourchassée appelée par son nom (`cache`) ; `null` sinon. */
export function culteCherche(phrase: string, fois: readonly FoiDeVille[]): "ouvert" | "cache" | null {
  const t = normalizeForMatching(phrase).replace(/[’`]/g, "'");
  if (!demandeOuCEst(phrase) && !OU_PRIER.test(t)) return null;
  const nommee = fois.some((f) => f.status === "hidden" && t.includes(cle(f.name)));
  if (!nommee && !PRIER.test(t)) return null;
  return nommee || EN_CACHETTE.test(t) ? "cache" : "ouvert";
}

/** Le lieu d'une foi pourchassée ici : on ne le dit pas à la cantonade, et rien ne le signale en passant. */
export function estUnCulteCache(ville: SettlementBlockData, lieu: { foi?: string }): boolean {
  const fois = ville.history_present?.faiths ?? [];
  const foi = lireLaFoi(lieu.foi ?? null, fois);
  if (foi?.status !== "hidden") return false;
  const deVille = fois.find((f) => f.name === foi.name);
  return seCacheIci((deVille && degreDuCulte(ville, deVille)) ?? "front");
}

/** Une personne sur trois se fie à qui elle ne connaît pas. */
const SE_FIE = 3;

/**
 * Qui indique le lieu caché d'une foi : les siens seulement. Ils le disent à
 * quelqu'un de leur religion ; à une autre personne, une fois sur trois,
 * toujours la même.
 */
export function indiqueLeLieuCache(foi: FoiDeVille, graine: number, fois: readonly FoiDeVille[], personnage: FoiDite | null): boolean {
  if (foiDeLaPersonne(graine, fois)?.id !== foi.id) return false;
  return (personnage !== null && memeReligion(foi, personnage)) || deriveSeed(graine, "confiance") % SE_FIE === 0;
}

/** Le fait établi, pour le récit : les lieux ouverts qu'on indique, chacun avec sa foi quand sa page la dit. */
export function reponseSurLesLieuxOuverts(lieux: readonly { name: string; foi: string | null }[]): string {
  if (lieux.length === 0) return "Il n'y a ni temple ni chapelle ici.";
  const dits = lieux.map((l) => `« ${l.name} »${l.foi ? ` (${l.foi})` : ""}`);
  return `On lui indique où l'on prie ici : ${dits.join(", ")}. Le personnage en connaît maintenant le chemin, sans y être encore.`;
}

/** Avec `null`, personne ne dit rien, et rien ne trahit qu'il y ait quelque chose à taire. */
export const reponseSurLeLieuCache = (lieu: { name: string; foi: string } | null): string =>
  lieu ? `À voix basse, on lui indique « ${lieu.name} », où l'on suit en cachette ${lieu.foi}. Le personnage en connaît maintenant le chemin, sans y être encore.` : "Personne de présent ne dit rien d'un culte qu'on cacherait. S'il y en a un, seuls les siens savent où.";

/** V4-326 — « quelles sont les coutumes ? » : la foi du lieu et celles qu'on y admet ; une foi pourchassée se dit telle, sans la nommer. */
export function phraseDesFois(fois: readonly FoiDeVille[]): string | null {
  const premiere = fois.find((f) => f.status === "first");
  if (!premiere) return null;
  const admises = fois.filter((f) => f.status === "tolerated").map(direLaFoi);
  const usages = direLesEcarts(premiere.ways);
  return [
    `La foi la plus suivie ici : ${direLaFoi(premiere)}${usages ? ` ; ${usages}` : ""}.`,
    // V4-384 : qui l'on y prie, et ce qu'on y tient pour bien et pour mal.
    doctrineEnBref(premiere),
    admises.length > 0 ? `On y admet aussi : ${admises.join(", ")}.` : null,
    fois.some((f) => f.status === "hidden") ? "Toutes les fois n'y sont pas admises : on baisse la voix sur les autres." : null,
  ].filter((x) => x !== null).join(" ");
}
