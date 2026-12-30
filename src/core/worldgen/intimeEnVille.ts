import { SeededRng } from "../dice/rng";
import { drawPenchant, type Penchant, type RelationalStyle } from "../psyche/orientation";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { accueilDeLUnion, phrasesDesUsages, suiteDUneLiaison, usagesDeLIntime, usagesMarquants, type SuiteDUneLiaison, type UsagesDeLIntime } from "./intime";
import { loiDeLaVille } from "./loi";
import { phrasesDeLaParente } from "../../i18n/parenteFr";
import { axesSinguliers, parenteDeLaVille, partSansConjoint, type AxeDeParente } from "./parente";
import { parenteDeLaPage, villeDeParenteDeLaPage } from "./parenteEnVille";
import { deriveSeed } from "./seed";

/**
 * V4-49 (specs/histoire-du-monde.md §29) — l'intime vu de près : la situation
 * d'une personne d'après les usages de sa ville, son âge et son orientation,
 * et ce que l'écart entre elle et sa ville lui coûte.
 *
 * **Jamais avant l'âge adulte** : la maturité de son espèce ET dix-huit ans.
 * En dessous, ou sans âge connu, aucun tirage n'a lieu.
 *
 * Rien n'est stocké (règle 16). Le moteur produit des faits sobres ; ce que le
 * récit en montre suit le réglage « scènes intimes ». Module PUR.
 */

/** Le plancher, quelle que soit l'espèce. */
export const MAJORITE = 18;

/** Est adulte qui a la maturité de son espèce et au moins dix-huit ans ; un âge inconnu ne vaut pas un âge adulte. */
export const estAdulteDIntimite = (age: number | null | undefined, maturite: number): boolean => age != null && age >= Math.max(MAJORITE, maturite);

/** L'âge adulte quand l'espèce d'une personne n'est pas connue : le plus précoce des peuples de la ville, jamais moins que la majorité. */
export function maturiteParDefaut(ville: SettlementBlockData): number {
  const ages = (ville.history_present?.species ?? []).map((e) => e.adult);
  return Math.max(MAJORITE, ages.length > 0 ? Math.min(...ages) : MAJORITE);
}

export interface PersonneIntime {
  seed: number;
  age: number | null;
  /** L'âge où son espèce devient adulte. */
  adulte: number;
  archetype?: string | null;
  /** V4-331 — son genre, quand on le sait : là où quelques maisons ont plusieurs épouses, des hommes n'en ont aucune. */
  genre?: "f" | "m";
  /** Son orientation si elle est connue (`penchantsOf`) ; sinon tirée de sa graine. */
  penchants?: { sexual: Penchant; romantic: Penchant };
  style?: RelationalStyle | null;
  /** Un lien écrit au wiki (`married_to`, `partner_of`) : il l'emporte sur le tirage. */
  unionEcrite?: "married" | "couple" | null;
  /** Une intrigue l'a prise pour l'amour qu'elle cache (condition `hidden_love`) : elle le garde, même une fois devenue une page. */
  amourCache?: boolean;
}

export type EtatDUnion = "single" | "couple" | "married" | "widowed";

export interface SituationIntime {
  etat: EtatDUnion;
  /** La personne avec qui elle vit est de même genre ; `null` : elle vit seule, ou le wiki ne le dit pas. */
  memeGenre: boolean | null;
  /** On l'a mariée sans qu'elle choisisse : cette union peut contredire son orientation. */
  imposee: boolean;
  /** Une liaison qu'elle cache, et ce qui arriverait si elle se savait. */
  liaison: { memeGenre: boolean; adultere: boolean; suite: Exclude<SuiteDUneLiaison, "none"> } | null;
  /** L'écart avec sa ville lui pèse assez pour vouloir partir. */
  veutPartir: boolean;
}

/** La chance d'une union, selon les années passées depuis l'âge adulte, comptées en années humaines. */
const chanceDUnion = (annees: number): number => (annees < 7 ? 0.35 : annees < 22 ? 0.75 : 0.85);
const chanceDeVeuvage = (annees: number): number => (annees < 22 ? 0.03 : annees < 40 ? 0.1 : 0.3);
/** Ce que l'archétype change à la chance d'une union. */
const UNION_DE: Readonly<Record<string, number>> = { pretre: 0.4, pilier_de_bar: 0.6, joueur: 0.6, malfrat: 0.6, marchand_ambulant: 0.7 };
/** Là où l'on arrange les unions, la part des mariages que la personne n'a pas choisis. */
const PART_IMPOSEE = 0.5;
/** Qui n'aime personne, ou veut vivre sans couple, n'est uni que si on l'y oblige. */
const UNION_CONTRAINTE = 0.4;
const LIAISON_ORDINAIRE = 0.05;
const LIAISON_D_UN_MAL_MARIE = 0.25;
const LIAISON_SANS_AUTRE_CHOIX = 0.5;
const LIAISON_LIBRE = 0.35;

/** La part des couples qui se marient, là où rien ne l'empêche. */
const MARIES: Record<UsagesDeLIntime["couple"], number> = { one: 0.9, several: 0.75, free: 0.45 };

/** La loi de cette ville a-t-elle une peine pour les unions hors de l'usage ? */
export const unionPunie = (ville: SettlementBlockData): boolean => loiDeLaVille(ville).peines.forbidden_union !== "tolerated";

const SANS_CONJOINT = new WeakMap<SettlementBlockData, { hommes: number; femmes: number } | null>();
/** Ce que les foyers à plusieurs unions laissent sans conjoint, lu une fois par page ; `null` : ce monde n'a pas de parenté. */
function sansConjointDe(ville: SettlementBlockData): { hommes: number; femmes: number } | null {
  const connu = SANS_CONJOINT.get(ville);
  if (connu !== undefined) return connu;
  const v = villeDeParenteDeLaPage(ville);
  const parts = v && partSansConjoint(v, parenteDeLaVille(v, ville.kinship));
  SANS_CONJOINT.set(ville, parts);
  return parts;
}

/** V4-331 — cette personne fait-elle partie de celles que les grandes maisons laissent seules ? Un tirage à part : les autres ne bougent pas. */
function laisseeSeule(p: PersonneIntime, ville: SettlementBlockData): boolean {
  const parts = p.genre ? sansConjointDe(ville) : null;
  if (!parts) return false;
  const part = p.genre === "m" ? parts.hommes : parts.femmes;
  return part > 0 && new SeededRng(deriveSeed(p.seed, "sans-conjoint")).nextInt(10_000) < part * 10_000;
}

/** La situation d'une personne dans sa ville, la même à chaque visite ; `null` : elle n'est pas adulte, ou la ville n'a pas d'usages connus. */
export function situationIntimeDe(p: PersonneIntime, ville: SettlementBlockData): SituationIntime | null {
  if (p.archetype === "enfant" || !estAdulteDIntimite(p.age, p.adulte)) return null;
  const u = usagesDeLIntime(ville.history_present);
  if (u === null) return null;

  // Tous les tirages d'abord, dans un ordre fixe : aucun ne dépend de la ville.
  const rng = new SeededRng(deriveSeed(p.seed, "intime"));
  const de = () => rng.nextInt(10_000) / 10_000;
  const [uUnion, uNoces, uVeuf, uImposee, uGenre, uLiaison, uGenreLiaison, uPartir] = [de(), de(), de(), de(), de(), de(), de(), de()] as const;

  const majorite = Math.max(MAJORITE, p.adulte);
  const annees = ((p.age! - majorite) * MAJORITE) / majorite;
  const coeur = p.penchants?.romantic ?? drawPenchant(p.seed, "romantic");
  const desir = p.penchants?.sexual ?? drawPenchant(p.seed, "sexual");
  const arrangee = u.arranged_by !== "persons";
  const choisit = coeur !== "none" && p.style !== "solitary";
  const versLeMeme = coeur === "same" || (coeur === "any" && uGenre < 0.5);
  // Qui aime les deux et vit là où l'une des deux unions est refusée se marie du côté admis.
  const admise = (memeGenre: boolean) => accueilDeLUnion(u, { memeGenre, dejaUni: false });
  const dansLUsage = coeur === "any" && admise(versLeMeme) === "refused" ? false : versLeMeme;

  let etat: EtatDUnion = "single";
  let memeGenre: boolean | null = null;
  let imposee = false;
  const chance = chanceDUnion(annees) * (UNION_DE[p.archetype ?? ""] ?? 1);
  if (p.unionEcrite) etat = p.unionEcrite;
  else if (choisit && admise(dansLUsage) !== "refused") {
    if (uUnion < chance) {
      imposee = arrangee && uImposee < PART_IMPOSEE && admise(dansLUsage) === "wed";
      // Une famille marie comme le veut l'usage, pas comme on aime.
      memeGenre = imposee && u.acceptance !== "ordinary" ? false : dansLUsage;
      etat = admise(memeGenre) === "wed" && (imposee || uNoces < MARIES[u.couple]) ? "married" : "couple";
    }
  } else if (arrangee && uUnion < chance * UNION_CONTRAINTE) {
    imposee = true;
    memeGenre = false;
    etat = "married";
  }
  // Un couple de même genre ne prend personne à ceux qui cherchent.
  if (!p.unionEcrite && etat !== "single" && memeGenre === false && laisseeSeule(p, ville)) {
    etat = "single";
    memeGenre = null;
    imposee = false;
  }
  if (!p.unionEcrite && etat === "married" && uVeuf < chanceDeVeuvage(annees)) etat = "widowed";

  // La liaison : ce que son désir cherche hors de ce qu'elle vit.
  const vitAvec = etat === "couple" || etat === "married";
  const contrarie = desir === "same" ? memeGenre !== true : desir === "other" && memeGenre === true;
  const empeche = desir === "same" && admise(true) === "refused";
  const libre = p.style === "open" || p.style === "polyamorous";
  const chanceDeLiaison = desir === "none" ? 0 : empeche ? LIAISON_SANS_AUTRE_CHOIX : vitAvec && libre ? LIAISON_LIBRE : vitAvec && (imposee || contrarie) ? LIAISON_D_UN_MAL_MARIE : LIAISON_ORDINAIRE;
  let liaison: SituationIntime["liaison"] = null;
  if (uLiaison < chanceDeLiaison || p.amourCache) {
    const avec = { memeGenre: desir === "same" || (desir === "any" && uGenreLiaison < 0.5), adultere: vitAvec };
    const suite = suiteDUneLiaison(u, avec, unionPunie(ville));
    // Ce que tout le monde admet n'est pas un secret.
    if (p.amourCache && (suite === "none" || suite === "gossip")) liaison = { ...avec, suite: "scandal" };
    else if (suite !== "none") liaison = { ...avec, suite };
  }
  const pese = (liaison?.suite === "punished" ? 0.5 : liaison?.suite === "scandal" ? 0.2 : 0) + (imposee && vitAvec ? 0.15 : 0) + (empeche ? 0.15 : 0);
  return { etat, memeGenre, imposee, liaison, veutPartir: uPartir < pese };
}

/** Cache-t-elle une liaison qui lui coûterait cher ? La condition `hidden_love` des intrigues. */
export const cacheUnAmour = (s: SituationIntime | null): boolean => s?.liaison != null && s.liaison.suite !== "gossip";

// ——— La dire ————————————————————————————————————————————————————————————

const DE_L_ETAT: Record<EtatDUnion, string> = { single: "vit sans couple", couple: "vit en couple, sans noces", married: "est mariée", widowed: "a perdu la personne qui partageait sa vie" };
const DE_LA_SUITE: Record<Exclude<SuiteDUneLiaison, "none">, string> = {
  gossip: "Si cela se savait, on en parlerait, rien de plus.",
  scandal: "Si cela se savait, ce serait un scandale : on lui fermerait des portes.",
  punished: "Si cela se savait, la loi d'ici la punirait.",
};

/** Ce que tout le monde sait d'elle : sa situation. */
export function phraseDeLEtat(s: SituationIntime): string {
  const avec = (s.etat === "couple" || s.etat === "married") && s.memeGenre === true ? ", avec quelqu'un de même genre" : "";
  return `Cette personne ${DE_L_ETAT[s.etat]}${avec}.`;
}

/** Réservé au MJ : sa situation, ce qu'elle cache, et ce que cela lui coûterait. */
export function phraseDeLaSituation(s: SituationIntime): string {
  const imposee = s.imposee ? "On a arrangé cette union sans lui demander son avis." : "";
  const liaison = s.liaison ? `Cache une liaison avec quelqu'un${s.liaison.memeGenre ? " de même genre" : ""}${s.liaison.adultere ? ", à l'insu de son foyer" : ""}. ${DE_LA_SUITE[s.liaison.suite]}` : "";
  const partir = s.veutPartir ? "Songe à quitter la ville pour vivre autrement." : "";
  return [phraseDeLEtat(s), imposee, liaison, partir].filter((x) => x !== "").join(" ");
}

/** A-t-elle quelque chose à cacher ou à fuir ? Le récit n'a pas besoin des situations ordinaires. */
export const situationAuSecret = (s: SituationIntime): boolean => s.liaison !== null || s.imposee || s.veutPartir;

/** Au plus tant d'usages de famille dits au récit : ce qui frappe, jamais la liste des axes. */
const FAMILLE_DITE = 2;
/** Ce qui se voit d'abord d'une famille étrangère. */
const AXES_QUI_SE_VOIENT: readonly AxeDeParente[] = ["unions", "residence", "inheritance", "descent", "authority", "exchange"];
function parenteSinguliere(ville: SettlementBlockData): string[] {
  const p = parenteDeLaPage(ville);
  if (!p) return [];
  const singuliers = axesSinguliers(p);
  return phrasesDeLaParente(p, AXES_QUI_SE_VOIENT.filter((a) => singuliers.includes(a)).slice(0, FAMILLE_DITE));
}

/** Les usages marquants d'une ville pour le récit, réservés au MJ ; `null` quand rien n'y frappe. */
export function phraseDeLIntime(ville: SettlementBlockData): string | null {
  const u = usagesDeLIntime(ville.history_present);
  const phrases = u === null ? [] : [...phrasesDesUsages(u, usagesMarquants(u)), ...parenteSinguliere(ville)];
  return phrases.length === 0 ? null : phrases.join(" ");
}
