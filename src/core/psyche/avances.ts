import { z } from "zod";
import type { UsagesDeLIntime } from "../worldgen/intime";
import type { Penchant, RelationalStyle } from "./orientation";

/**
 * V4-388 (`specs/plume-du-moteur.md` §13 sexies) — L'intime décidé par le moteur.
 *
 * Une avance est une demande : un geste, de quelqu'un à quelqu'un. La réponse
 * se lit dans ce que la personne ressent, ce qu'elle est et où l'on se trouve,
 * sans aucun dé : la même situation donne la même réponse, et sa cause a un nom.
 * Rien ne se raconte avant d'avoir été accordé.
 *
 * Les règles valent dans les deux sens : `avanceDUnPnj` ne propose que ce que
 * la personne accepterait elle-même. Entre adultes seulement (V4-49) : sans deux
 * adultes d'un âge connu, `repondreALAvance` rend `null`, et il n'y a pas de geste.
 * Module PUR.
 */

/** L'échelle de la cour, du plus léger au plus engageant. */
export const GESTES_DE_LA_COUR = ["regard", "cour", "contact", "baiser", "declaration", "invitation", "nuit"] as const;
/** Les étapes d'une nuit accordée : chacune se demande et s'accorde à son tour. */
export const ETAPES_DE_LA_NUIT = ["approche", "devetir", "caresses", "actes", "jouissance", "apres"] as const;
export const AVANCES = [...GESTES_DE_LA_COUR, ...ETAPES_DE_LA_NUIT, "matin"] as const;
export type EtapeDeLaNuit = (typeof ETAPES_DE_LA_NUIT)[number];
export type GesteDeLaCour = (typeof GESTES_DE_LA_COUR)[number];
export type Avance = (typeof AVANCES)[number];

export const ISSUES_DE_L_AVANCE = ["welcome", "tempers", "refuses", "offended"] as const;
export type IssueDeLAvance = (typeof ISSUES_DE_L_AVANCE)[number];
/** Pourquoi cette réponse. `free` : rien ne s'y oppose. */
export const MOTIFS_DE_L_AVANCE = ["free", "not_attracted", "taken", "solitary", "not_enough", "not_yet", "not_here", "slows", "offers_else", "hostile", "insists"] as const;
export type MotifDeLAvance = (typeof MOTIFS_DE_L_AVANCE)[number];
export interface ReponseALAvance {
  issue: IssueDeLAvance;
  motif: MotifDeLAvance;
}

/** Ce qu'il faut ressentir pour accueillir chaque geste, de −100 à 100. Le plus haut est celui d'une union (V4-49). */
const SEUILS: Readonly<Record<GesteDeLaCour, { attirance: number; amitie: number }>> = {
  regard: { attirance: 0, amitie: -10 },
  cour: { attirance: 3, amitie: 0 },
  contact: { attirance: 11, amitie: 8 },
  baiser: { attirance: 22, amitie: 15 },
  declaration: { attirance: 34, amitie: 34 },
  invitation: { attirance: 30, amitie: 20 },
  nuit: { attirance: 34, amitie: 25 },
};
/** Au-dessous du seuil de moins que cela, on répond « pas encore », pas « non ». */
const PRESQUE = 12;
/** La rancune où toute avance offense : la bande « hostile ». */
const RANCUNE = -34;
/** La pudeur, ou l'aisance, qui change une réponse. */
const PUDIQUE = -25;
/** Une confiance assez grande pour ne plus ralentir. */
const EN_CONFIANCE = 50;

const rang = (g: Avance): number => (GESTES_DE_LA_COUR as readonly string[]).indexOf(g);
export const estUneEtape = (g: Avance): g is EtapeDeLaNuit => (ETAPES_DE_LA_NUIT as readonly string[]).includes(g);
/** Au-dessus d'un regard et d'une cour : ce qui engage le corps ou le cœur. */
const engage = (g: Avance): boolean => estUneEtape(g) || rang(g) >= rang("contact");

export interface Demandee {
  /** Les deux personnes ont la maturité de leur espèce ET dix-huit ans, d'âges connus (`estAdulteDIntimite`). */
  adultes: boolean;
  geste: Exclude<Avance, "matin">;
  penchants: { sexual: Penchant; romantic: Penchant };
  /** `null` : on ne le sait pas, donc on n'en juge pas. */
  memeGenre: boolean | null;
  style: RelationalStyle | null;
  /** Elle est unie à quelqu'un d'autre que qui demande. */
  uni: boolean;
  /** Leur lien est écrit : une personne mariée ou en couple avec qui demande. */
  ensemble: boolean;
  /** `null` : hors d'une ville aux usages connus, on n'a qu'un lien à la fois. */
  usages: Pick<UsagesDeLIntime, "couple" | "modesty"> | null;
  amitie: number;
  attirance: number;
  /** La facette `intimacy` : − pudeur, + liberté ; − engagement, + légèreté. */
  pudeur: number;
  engagement: number;
  /** D'autres personnes sont là et voient. */
  temoins: boolean;
  /** Le geste le plus léger qu'elle a déjà refusé aujourd'hui. */
  refuse: Avance | null;
  /** Ce qu'elle a déjà ralenti ou détourné cette nuit : elle ne le fait qu'une fois. */
  ralentis: readonly Avance[];
}

const attiree = (p: Penchant, memeGenre: boolean | null): boolean => p !== "none" && (memeGenre === null || p === "any" || (p === "same") === memeGenre);

/** `null` : une des deux personnes n'est pas adulte, ou son âge n'est pas connu. Il ne se passe rien. */
export function repondreALAvance(d: Demandee): ReponseALAvance | null {
  if (!d.adultes) return null;
  const { geste } = d;
  // Un refus se respecte : revenir à la charge est un geste hostile.
  if (d.refuse !== null && (engage(geste) || rang(geste) >= rang(d.refuse))) return { issue: "offended", motif: "insists" };
  if (d.amitie <= RANCUNE) return { issue: "offended", motif: "hostile" };
  const coeur = attiree(d.penchants.romantic, d.memeGenre);
  const desir = attiree(d.penchants.sexual, d.memeGenre);
  const intime = estUneEtape(geste) || geste === "invitation" || geste === "nuit";
  if (intime ? !desir : !coeur && !desir) return { issue: "refuses", motif: "not_attracted" };
  if (geste === "declaration" && !coeur) return { issue: "refuses", motif: "not_attracted" };
  if (d.uni && engage(geste) && (d.usages?.couple ?? "one") === "one" && d.style !== "open" && d.style !== "polyamorous") return { issue: "refuses", motif: "taken" };
  if (d.style === "solitary" && geste === "declaration") return { issue: "refuses", motif: "solitary" };

  if (!estUneEtape(geste) && !d.ensemble) {
    const { attirance, amitie } = SEUILS[geste];
    // La pudeur retient les gestes, la légèreté ouvre la porte d'une nuit ; jamais de plus de dix points.
    const retenue = (engage(geste) && geste !== "declaration" ? -d.pudeur / 10 : 0) + (intime ? -d.engagement / 10 : 0);
    const manque = Math.max(attirance + retenue - d.attirance, amitie - d.amitie);
    if (manque > PRESQUE) return { issue: "refuses", motif: "not_enough" };
    if (manque > 0) return { issue: "tempers", motif: "not_yet" };
  }
  const discrete = d.pudeur <= PUDIQUE || d.usages?.modesty === "strict";
  if (d.temoins && (estUneEtape(geste) || geste === "nuit" || (discrete && (geste === "baiser" || geste === "contact")))) return { issue: "tempers", motif: "not_here" };
  // Une nuit accordée ne l'est pas d'avance pour chaque étape : ce qui va trop vite se ralentit, une fois.
  if (!d.ralentis.includes(geste)) {
    if (geste === "devetir" && d.pudeur <= PUDIQUE) return { issue: "tempers", motif: "slows" };
    if (geste === "actes" && !d.ensemble && d.amitie < EN_CONFIANCE && d.engagement < 0) return { issue: "tempers", motif: "offers_else" };
  }
  return { issue: "welcome", motif: "free" };
}

/** À plusieurs, chacun répond pour soi, et la réponse la plus réservée l'emporte. */
export function repondreEnsemble(reponses: readonly (ReponseALAvance & { id: string })[]): (ReponseALAvance & { id: string }) | null {
  const gravite = (r: ReponseALAvance) => ISSUES_DE_L_AVANCE.indexOf(r.issue);
  return reponses.reduce<(ReponseALAvance & { id: string }) | null>((pire, r) => (pire === null || gravite(r) > gravite(pire) ? r : pire), null);
}

/** À trois ou plus : il faut que chaque personne l'admette, par son style ou par l'usage du lieu. */
export const admetPlusieurs = (d: Pick<Demandee, "style" | "usages">): boolean => d.style === "open" || d.style === "polyamorous" || (d.style === null && d.usages?.couple === "free");

/** Ce qu'un PNJ ose de lui-même : rien de plus engageant qu'une invitation, et rien qu'il n'accepterait pas. */
const INITIATIVES = ["invitation", "declaration", "baiser", "contact", "cour", "regard"] as const;
/** Il ose quand il ressent nettement plus que ce qu'il faut. */
const ELAN = 6;
export function avanceDUnPnj(d: Omit<Demandee, "geste">, osees: readonly Avance[]): GesteDeLaCour | null {
  return INITIATIVES.find((geste) => !osees.includes(geste) && repondreALAvance({ ...d, geste, attirance: d.attirance - ELAN, amitie: Math.min(d.amitie, d.amitie - ELAN / 2) })?.issue === "welcome") ?? null;
}

/** L'étape demandée, dans une nuit ouverte : « je continue » mène à la suivante ; une caresse, une étreinte prennent leur place. */
export function etapeDemandee(mot: string, etape: EtapeDeLaNuit | null): EtapeDeLaNuit | null {
  if (mot === "continuer") return ETAPES_DE_LA_NUIT[etape === null ? 0 : ETAPES_DE_LA_NUIT.indexOf(etape) + 1] ?? null;
  if (mot === "contact") return etape === "jouissance" || etape === "apres" ? "apres" : "caresses";
  if (mot === "nuit") return "actes";
  return (ETAPES_DE_LA_NUIT as readonly string[]).includes(mot) ? (mot as EtapeDeLaNuit) : null;
}

// --- ce que la scène en garde -----------------------------------------------------

const zAvance = z.enum(AVANCES);
const zNote = z.object({ id: z.string().min(1), geste: zAvance, jour: z.number().int() });
type Note = z.infer<typeof zNote>;
const NOTES_MAX = 24;
export const zIntimeEnScene = z.object({
  /** La nuit ouverte : avec qui, où, et la dernière étape accordée. */
  cours: z
    .object({ avec: z.array(z.string().min(1)).min(1).max(2), lieu: z.string().min(1), heure: z.number(), etape: z.enum(ETAPES_DE_LA_NUIT).nullable(), ralentis: z.array(zAvance).max(AVANCES.length).default([]) })
    .optional(),
  /** Ce qu'un PNJ vient de proposer, et qui attend la réponse du personnage. */
  propose: z.object({ par: z.string().min(1), geste: zAvance, lieu: z.string().min(1), heure: z.number() }).optional(),
  /** Les refus du jour, et ce qui a déjà touché chacun aujourd'hui : redit, un geste ne compte pas deux fois. */
  refus: z.array(zNote).max(NOTES_MAX).default([]),
  touches: z.array(zNote).max(NOTES_MAX).default([]),
  /** Les initiatives du jour : une par personne. */
  osees: z.array(zNote).max(NOTES_MAX).default([]),
});
export type IntimeEnScene = z.infer<typeof zIntimeEnScene>;
export const INTIME_VIDE: IntimeEnScene = { refus: [], touches: [], osees: [] };

/** Une nuit laissée là s'oublie au bout de ce temps, et une proposition sans réponse aussi. */
const HEURES_D_UNE_NUIT = 12;
const HEURES_D_UNE_PROPOSITION = 1;

/** Ce qui tient encore, ici et maintenant ; les notes des autres jours tombent. */
export function intimeQuiTient(e: IntimeEnScene | undefined, ici: { lieu: string; heure: number; presents: readonly string[] }): IntimeEnScene {
  if (!e) return INTIME_VIDE;
  const jour = Math.floor(ici.heure / 24);
  const duJour = (l: readonly Note[]) => l.filter((n) => n.jour === jour);
  const { cours, propose } = e;
  return {
    ...(cours && cours.lieu === ici.lieu && ici.heure - cours.heure < HEURES_D_UNE_NUIT && cours.avec.every((id) => ici.presents.includes(id)) ? { cours } : {}),
    ...(propose && propose.lieu === ici.lieu && ici.heure - propose.heure <= HEURES_D_UNE_PROPOSITION && ici.presents.includes(propose.par) ? { propose } : {}),
    refus: duJour(e.refus),
    touches: duJour(e.touches),
    osees: duJour(e.osees),
  };
}
export const noter = (l: readonly Note[], id: string, geste: Avance, jour: number): Note[] => [...l, { id, geste, jour }].slice(-NOTES_MAX);
/** Le geste le plus léger que cette personne a refusé aujourd'hui. */
export const dernierRefus = (l: readonly Note[], id: string): Avance | null => AVANCES.find((g) => l.some((n) => n.id === id && n.geste === g)) ?? null;
export const estVide = (e: IntimeEnScene): boolean => !e.cours && !e.propose && e.refus.length + e.touches.length + e.osees.length === 0;
