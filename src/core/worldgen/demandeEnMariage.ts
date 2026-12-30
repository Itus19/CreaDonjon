import type { Penchant } from "../psyche/orientation";
import type { Aisance } from "./condition";
import { accueilDeLUnion, type Usage, type UsagesDeLIntime } from "./intime";

/**
 * V4-49 (specs/histoire-du-monde.md §29) — le personnage demande quelqu'un en
 * mariage : le moteur décide de la réponse d'après l'orientation de la
 * personne, ce qu'elle ressent, les usages de la ville, et l'accord de qui
 * arrange les unions. Le récit ne fait que la dire (règle 8). Entre adultes
 * seulement. Module PUR.
 */

const normaliser = (t: string): string =>
  t
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/’/g, "'")
    .toLowerCase();

const DEMANDE =
  /\b(?:[mt]'epouser(?:ai[st]?)?|(?:vous|nous) epouser|(?:t'|l'|vous )epouserai|epousez?[- ]moi|marions[- ]nous|demand\w+ .{0,40}\b(?:en mariage|sa main|ta main|votre main)|nous marier|se marier avec moi|celebr\w+ (?:nos|notre) (?:noces|mariage|union))\b/;
/** « Veux-tu m'épouser ? », « je la demande en mariage », « célébrons nos noces ». */
export const demandeEnMariage = (texte: string): boolean => DEMANDE.test(normaliser(texte));

const COUTUMES =
  /\b(?:(?:quel(?:le)?s? (?:sont|est) )?(?:les|des|vos|leurs) (?:coutumes?|moeurs)|(?:les|des|vos|leurs) usages? (?:d'ici|de la ville|du lieu|du pays|locaux)|comment (?:est-ce qu'on |on )?se marie(?:-t-on)?|(?:comment|avec qui|qui) .{0,30}\bse marier|a-t-on le droit de s'aimer)\b/;
/** Le personnage demande les usages du lieu. */
export const demandeLesUsages = (texte: string): boolean => COUTUMES.test(normaliser(texte).replace(/œ/g, "oe"));

export const REPONSES_A_LA_DEMANDE = ["not_adult", "taken", "not_attracted", "not_in_love", "refused_by_custom", "consent_refused", "no_right", "spouse_refuses", "service_first", "together", "promised", "wed"] as const;
export type ReponseALaDemande = (typeof REPONSES_A_LA_DEMANDE)[number];

export interface Demande {
  /** Les deux personnes sont adultes, d'un âge connu (`estAdulteDIntimite`). */
  adultes: boolean;
  usages: UsagesDeLIntime;
  /** L'une des deux est unie à quelqu'un d'autre. */
  pnjUni: boolean;
  pjUni: boolean;
  /** Vers qui vont les sentiments de la personne. */
  penchant: Penchant;
  /** Les deux sont-elles de même genre ? `null` : on ne le sait pas, donc on n'en juge pas. */
  memeGenre: boolean | null;
  /** Ce qu'elle ressent pour le personnage, de −100 à 100. */
  amitie: number;
  attirance: number;
  /** Elles se sont déjà promises l'une à l'autre. */
  promis: boolean;
  /** Le jet de l'accord des familles, du temple ou du pouvoir, dans [0, 1). */
  accord: number;
  /** L'aisance que montre la personne qui demande. */
  aisance: Aisance;
  /** V4-331 — l'une des deux est déjà unie, là où l'usage l'admet : y a-t-elle droit (`aDroitAUneAutreUnion`), et les conjoints déjà là y consentent-ils ? Absent : ce monde n'a pas de parenté. */
  seconde?: { droit: boolean; accord: boolean; reconnue: boolean };
  /** V4-331 — les jours de service encore dus aux beaux-parents avant les noces. */
  serviceDu?: number;
}

/** V4-331 — l'accord d'un conjoint déjà là se joue comme une demande : les mêmes seuils. De qui ne partage pas la vie de l'autre, on n'attend que l'amitié. */
export const conjointConsent = (c: { amitie: number; attirance: number; sien: boolean }): boolean => c.amitie >= LIEN_POUR_UNE_UNION && (!c.sien || c.attirance >= LIEN_POUR_UNE_UNION);

/** Il faut un lien franc : le seuil des bandes « ami·e » et « attiré·e ». */
export const LIEN_POUR_UNE_UNION = 34;

const ACCORD_DE: Record<Exclude<UsagesDeLIntime["arranged_by"], "persons">, number> = { families: 0.55, temple: 0.6, state: 0.45 };
const ACCORD_SELON_LA_MISE: Record<Aisance, number> = { destitute: -0.25, poor: -0.15, enough: 0, comfortable: 0.15, wealthy: 0.25 };

export function repondreALaDemande(d: Demande): ReponseALaDemande {
  if (!d.adultes) return "not_adult";
  const memeGenre = d.memeGenre === true;
  const accueil = accueilDeLUnion(d.usages, { memeGenre, dejaUni: d.pnjUni || d.pjUni });
  // Promises ailleurs, elles restent un couple, mais on ne les marie que là où l'usage l'admet.
  if (d.promis) {
    if (accueil === "refused") return "refused_by_custom";
    if ((d.serviceDu ?? 0) > 0) return "service_first";
    // Une seconde union que la loi ne reconnaît pas se vit sans noces.
    return d.seconde?.reconnue === false ? "together" : accueil;
  }
  if (d.pnjUni && d.usages.couple === "one") return "taken";
  if (d.penchant === "none" || (d.memeGenre !== null && d.penchant !== "any" && (d.penchant === "same") !== d.memeGenre)) return "not_attracted";
  if (d.amitie < LIEN_POUR_UNE_UNION || d.attirance < LIEN_POUR_UNE_UNION) return "not_in_love";
  if (accueil === "refused") return "refused_by_custom";
  if (d.seconde && !d.seconde.droit) return "no_right";
  if (d.seconde && !d.seconde.accord) return "spouse_refuses";
  const qui = d.usages.arranged_by;
  if (qui !== "persons" && d.accord >= ACCORD_DE[qui] + ACCORD_SELON_LA_MISE[d.aisance]) return "consent_refused";
  return accueil === "together" || d.seconde?.reconnue === false ? "together" : "promised";
}

/** Le lien que la réponse écrit au wiki. */
export const lienDeLaReponse = (r: ReponseALaDemande): "partner_of" | "married_to" | null => (r === "wed" ? "married_to" : r === "promised" || r === "together" ? "partner_of" : null);

/** Ce que la réponse apprend au personnage des usages du lieu. */
export function usagesAppris(r: ReponseALaDemande): Usage[] {
  switch (r) {
    case "refused_by_custom":
      return ["couple", "acceptance"];
    case "consent_refused":
    case "promised":
    case "wed":
      return ["arranged_by"];
    case "together":
      return ["couple", "acceptance"];
    case "taken":
    case "no_right":
    case "spouse_refuses":
      return ["couple"];
    default:
      return [];
  }
}

const QUI: Record<UsagesDeLIntime["arranged_by"], string> = { state: "le pouvoir", temple: "le temple", families: "sa famille", persons: "" };

/** Le fait établi que le récit reçoit : la réponse, et ce qui la décide. */
export function faitDeLaDemande(r: ReponseALaDemande, p: { pj: string; pnj: string; usages: UsagesDeLIntime }): string {
  const { pj, pnj, usages } = p;
  const qui = QUI[usages.arranged_by];
  switch (r) {
    case "not_adult":
      return `${pnj} écarte la demande en mariage de ${pj}, net, et parle d'autre chose. Aucune romance n'a lieu.`;
    case "taken":
      return `${pnj} refuse la demande en mariage de ${pj} : cette personne est déjà unie à quelqu'un, et l'on n'a ici qu'un seul lien à la fois.`;
    case "not_attracted":
      return `${pnj} refuse la demande en mariage de ${pj} : son cœur ne va pas de ce côté, et rien ne l'y fera aller. Ce refus peut être doux.`;
    case "not_in_love":
      return `${pnj} refuse la demande en mariage de ${pj} : le lien entre ces deux personnes n'est pas assez fort pour cela.`;
    case "refused_by_custom":
      return `${pnj} voudrait dire oui à ${pj}, mais les usages d'ici refusent cette union : personne ne la célébrera, et la vivre au grand jour coûterait cher. Reste à se cacher, à partir, ou à renoncer.`;
    case "consent_refused":
      return `${pnj} dit oui à ${pj}, mais ${qui} décide des unions ici et refuse celle-ci. Il faudra convaincre, passer outre ou partir.`;
    case "no_right":
      return `${pnj} refuse la demande en mariage de ${pj} : ici, l'usage n'ouvre pas une autre union à qui en a déjà une dans ces conditions.`;
    case "spouse_refuses":
      return `${pnj} dirait oui à ${pj}, mais l'une de ces deux personnes a déjà quelqu'un, et ce conjoint refuse d'en accueillir un autre. Sans son accord, rien ne se fera.`;
    case "service_first":
      return `${pnj} attend les noces autant que ${pj}, mais le service promis aux beaux-parents n'est pas fini : on ne célèbre rien avant.`;
    case "together":
      return `${pnj} dit oui à ${pj}. Les usages d'ici admettent que ces deux personnes vivent ensemble, sans noces.`;
    case "promised":
      return `${pnj} dit oui à ${pj}${qui ? `, et ${qui} donne son accord` : ""} : ces deux personnes sont promises l'une à l'autre. Les noces restent à célébrer.`;
    case "wed":
      return `Les noces de ${pj} et de ${pnj} sont célébrées : ces deux personnes sont mariées.`;
  }
}
