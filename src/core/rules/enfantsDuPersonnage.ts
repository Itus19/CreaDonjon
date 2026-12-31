import { z } from "zod";
import type { NaissancesDeLaVille } from "../family/naissances";
import { voiesOuvertes } from "../family/naissances";
import type { Aisance } from "../worldgen/condition";
import { SERVICES_SRD, type TablesDeServices } from "./servicesSrd";

/**
 * V4-387 (`specs/societes.md` §4.6 bis, point 6) — le personnage et les
 * enfants : en vouloir un, par les mêmes voies que les foyers de la ville ; être
 * sollicité pour porter ou pour donner ; ce que chaque partie doit.
 *
 * Des faits fermés, gardés dans la scène avec sa maison. Adultes seulement et
 * d'accord : personne ne peut contraindre, et le moteur n'offre aucun geste
 * pour le faire. Module PUR.
 */

/** `birth` : un enfant du couple, sans détour. Les cinq autres sont les voies de `VOIES`. */
export const VOIES_DU_PERSONNAGE = ["birth", "adoption", "carried", "donor", "shared", "rite"] as const;
export type VoieDuPersonnage = (typeof VOIES_DU_PERSONNAGE)[number];

const zId = z.string().min(1).max(160);
const zNom = z.string().min(1).max(200);

export const zEnfantDuPersonnage = z.object({
  id: zId,
  voie: z.enum(VOIES_DU_PERSONNAGE),
  /** `parent` : l'enfant est le sien ; `carries`, `gives` : le personnage porte ou donne pour d'autres. */
  role: z.enum(["parent", "carries", "gives"]),
  maniere: z.enum(["gift", "contract"]),
  /** L'autre personne de l'accord ; absente d'une adoption et d'un rite. */
  avec: z.object({ id: zId, nom: zNom }).optional(),
  cityId: zId,
  jour: z.number().int().min(0),
  /** Le jour où l'enfant arrive. */
  attendu: z.number().int().min(0),
  arrive: z.literal(true).optional(),
  /** Ce qui reste dû à l'arrivée de l'enfant. */
  soldeCp: z.number().int().min(0),
  /** La ville tient cet enfant pour celui de la maison. */
  reconnu: z.boolean(),
  prenom: z.string().min(1).max(60).optional(),
  /** Confié à un temple, à une nourrice ou à une autre maison. */
  confie: z.literal(true).optional(),
});
export type EnfantDuPersonnage = z.infer<typeof zEnfantDuPersonnage>;
export const ENFANTS_MAX = 8;

// ——— Les termes —————————————————————————————————————————————————————————————

/** Neuf mois sur douze, quelle que soit la longueur de l'année du monde. */
export const joursDAttente = (voie: VoieDuPersonnage, joursParAn: number): number => (voie === "adoption" ? Math.round(joursParAn / 12) : Math.round(joursParAn * 0.75));
const JOURS_PAR_SEMAINE = 7;
const PO = 100;
/** Ce que coûte un rite (choix maison) : un service courant, ou une faveur rare. */
export const PRIX_DU_RITE_CP = { common: 100 * PO, rare: 1_000 * PO } as const;

/** Ce que vaut l'accord (choix maison) : porter, l'attente entière au train de vie modeste ; donner, une semaine. */
export function prixDeLAccord(voie: "carried" | "donor", joursParAn: number, tables: TablesDeServices = SERVICES_SRD): number {
  return tables.trainDeVieCp.modeste * (voie === "carried" ? joursDAttente(voie, joursParAn) : JOURS_PAR_SEMAINE);
}
/** Une moitié à l'accord, l'autre à l'arrivée de l'enfant. */
export const partager = (prixCp: number): { accordCp: number; soldeCp: number } => ({ accordCp: Math.ceil(prixCp / 2), soldeCp: Math.floor(prixCp / 2) });

export type QuiVeutUnEnfant = { genre?: "f" | "m"; conjoint?: { genre?: "f" | "m" } | null };
const foyerDe = (q: QuiVeutUnEnfant) =>
  !q.conjoint ? ("alone" as const) : q.genre && q.genre === q.conjoint.genre ? (q.genre === "f" ? ("women" as const) : ("men" as const)) : ("couple" as const);

/** La ville tient-elle l'enfant venu par cette voie pour celui de la maison ? La même règle que pour ses propres foyers. */
export function enfantReconnu(voie: VoieDuPersonnage, q: QuiVeutUnEnfant, aisance: Aisance, v: NaissancesDeLaVille): boolean {
  if (voie === "adoption" || voie === "rite") return true;
  if (voie === "birth") return q.conjoint ? true : v.enfants === "equal";
  const ouverte = voiesOuvertes({ qui: foyerDe(q), femme: q.genre === "f", aisance }, v).find((o) => o.voie === voie);
  return ouverte?.reconnue ?? v.enfants === "equal";
}

export type RefusDUnEnfant = "minor" | "not_possible" | "not_close" | "no_money" | "no_rite" | "no_temple" | "pending" | "infertile";

/** Au-dessus de cette amitié, on porte ou l'on donne sans rien demander ; un contrat se contente de ne pas se détester. */
export const AMITIE_POUR_UN_DON = 40;
export const AMITIE_POUR_UN_LIGNAGE = 25;
export const AMITIE_POUR_UN_CONTRAT = -10;
export const AMITIE_POUR_ELEVER_ENSEMBLE = 50;

export interface DemandeDEnfant {
  voie: VoieDuPersonnage;
  contrat: boolean;
  adultes: boolean;
  dejaEnAttente: boolean;
  pj: QuiVeutUnEnfant;
  /** La personne à qui on le demande ; `null` pour une adoption ou un rite. */
  autre: { genre?: "f" | "m"; amitie: number; conjoint: boolean } | null;
  /** Ce couple-là ne peut pas avoir d'enfant ensemble. */
  sterile: boolean;
  bourseCp: number;
  prixCp: number;
  ville: NaissancesDeLaVille;
}

/** La réponse : `null`, c'est oui. La décision est celle du moteur, le récit la met en scène. */
export function refusDeLEnfant(d: DemandeDEnfant): RefusDUnEnfant | null {
  if (!d.adultes) return "minor";
  if (d.dejaEnAttente) return "pending";
  const { voie, autre, pj, ville } = d;
  if (voie === "adoption") return null;
  if (voie === "rite") {
    if (ville.rites === "none") return "no_rite";
    if (ville.rites === "rare" && !ville.temple) return "no_temple";
    return d.bourseCp < d.prixCp ? "no_money" : null;
  }
  if (!autre) return "not_possible";
  if (voie === "birth") {
    if (!autre.conjoint || (pj.genre && pj.genre === autre.genre)) return "not_possible";
    if (d.sterile) return "infertile";
    return autre.amitie < AMITIE_POUR_UN_LIGNAGE ? "not_close" : null;
  }
  if (voie === "carried" && autre.genre === "m") return "not_possible";
  if (voie === "donor" && (autre.genre === "f" || pj.genre === "m")) return "not_possible";
  if (voie === "shared") return autre.amitie < (ville.unions === "group" || ville.unions === "free" ? AMITIE_POUR_UN_DON : AMITIE_POUR_ELEVER_ENSEMBLE) ? "not_close" : null;
  if (d.contrat) return autre.amitie < AMITIE_POUR_UN_CONTRAT ? "not_close" : d.bourseCp < partager(d.prixCp).accordCp ? "no_money" : null;
  return autre.amitie < (ville.lignage > 0.25 ? AMITIE_POUR_UN_LIGNAGE : AMITIE_POUR_UN_DON) ? "not_close" : null;
}

// ——— Ce que dit le personnage ——————————————————————————————————————————————

const normaliser = (t: string): string => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/’/g, "'").toLowerCase();

const ENFANT = String.raw`(?:un|notre|mon|l'|cet) ?(?:enfant|bebe)`;
const VEUT = /\b(?:je (?:veux|voudrais|souhaite|desire|demande)|nous (?:voulons|voudrions|souhaitons)|veux-tu|voudrais-tu|voulez-vous|voudriez-vous|accepterais-tu|accepteriez-vous|pourrais-tu|pourriez-vous|peux-tu|pouvez-vous|ayons|faisons|elevons|j'adopte|nous adoptons|porterais-tu|porteriez-vous|donnerais-tu|donneriez-vous)\b/;
const CONTRAT = /\b(?:contrat|je te paie\w*|je vous paie\w*|contre paiement|je paierai|remunere\w*|\d+ (?:po|pieces))\b/;

/** Le personnage demande-t-il un enfant, et comment ? Une demande nette seulement : parler d'enfants n'en est pas une. */
export function demandeDEnfant(texte: string): { voie: VoieDuPersonnage; contrat: boolean } | null {
  const t = normaliser(texte);
  if (!VEUT.test(t) || !new RegExp(`\\b${ENFANT}\\b`).test(t)) return null;
  const contrat = CONTRAT.test(t);
  if (/\badopt\w*/.test(t)) return { voie: "adoption", contrat: false };
  if (/\b(?:rite|rituel|ceremonie|miracle|sortilege)\b/.test(t)) return { voie: "rite", contrat: false };
  if (new RegExp(`\\b(?:porter|porterais-tu|porteriez-vous)\\b.{0,20}\\b${ENFANT}\\b`).test(t)) return { voie: "carried", contrat };
  if (/\b(?:m'aider a concevoir|pere de naissance|mere de naissance|donneur)\b/.test(t) || new RegExp(`\\b(?:me |nous )?donner(?:ais-tu|iez-vous)?\\b.{0,12}\\b${ENFANT}\\b`).test(t)) return { voie: "donor", contrat };
  if (/\belev(?:er|ons)\b/.test(t) && /\b(?:ensemble|avec (?:moi|nous|vous|toi)|a plusieurs)\b/.test(t)) return { voie: "shared", contrat: false };
  if (/\b(?:avoir|ayons|faire|faisons)\b/.test(t)) return { voie: "birth", contrat: false };
  return null;
}

export type ParoleSurUnEnfant = { geste: "nommer"; prenom: string } | { geste: "confier" } | { geste: "renoncer" };
/** Ce que le personnage fait d'un enfant attendu ou venu ; lu seulement quand il y en a un. */
export function paroleSurUnEnfant(texte: string): ParoleSurUnEnfant | null {
  const nom = /\b(?:j['’]appelle|je nomme|nous appelons|nous nommons|appelons|nommons)\s+(?:(?:mon|notre|cet|l['’])\s?enfant)\s+(\p{Lu}[\p{L}'’-]{0,59})/iu.exec(texte);
  if (nom && /^\p{Lu}/u.test(nom[1]!)) return { geste: "nommer", prenom: nom[1]!.replace(/['’-]+$/u, "") };
  const t = normaliser(texte);
  if (/\bje (?:confie|laisse)\b.{0,12}\benfant\b.{0,20}\b(?:au|a la|a une|a un|aux)\b.{0,20}\b(?:temple|nourrice|maison|famille|moines|pretres\w*)\b/.test(t)) return { geste: "confier" };
  if (/\bje renonce a (?:cet|l'|notre) ?enfant\b|\bje renonce a (?:cet|l'|notre) ?accord\b/.test(t)) return { geste: "renoncer" };
  return null;
}

/** Les enfants arrivés entre deux jours : ceux qu'on n'a pas encore dits. */
export function enfantsQuiArrivent(enfants: readonly EnfantDuPersonnage[], jour: number): { enfants: EnfantDuPersonnage[]; arrives: EnfantDuPersonnage[] } {
  const arrives: EnfantDuPersonnage[] = [];
  const suite = enfants.map((e) => {
    if (e.arrive || e.attendu > jour) return e;
    const venu: EnfantDuPersonnage = { ...e, arrive: true, soldeCp: 0 };
    arrives.push({ ...venu, soldeCp: e.soldeCp });
    return venu;
  });
  return { enfants: suite, arrives };
}
