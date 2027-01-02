import { VALEURS_DES_TRAITS, couleursDites, traitsEnMots, type TraitsLus } from "../worldgen/traits";
import { nettoyerRecit } from "./conteuse";
import { UNTRUSTED_DATA_PREAMBLE, fenceDataOnly } from "./promptSafety";

/**
 * V3.2-54, V4-31 (ADR 0148) — Le portrait d'un PNJ, bloc « Apparence » : un
 * paragraphe romancé que la personne qui joue lit. Les FAITS sont ailleurs :
 * les traits, tirés par le moteur (`worldgen/traits.ts`) et rangés dans
 * l'encadré de la page. Le moteur ne relit jamais le paragraphe pour en tirer
 * une donnée ; il le refuse seulement s'il contredit un trait.
 *
 * Un signe caché (un tatouage sous la manche) ne part jamais au modèle : la
 * sortie est lue par la personne qui joue (règle 11).
 */

export const APPEARANCE_LABEL = "Apparence";
export const HIDDEN_LABEL = "Ce qui ne se voit pas";

/** Un paragraphe : assez long pour être un portrait, assez court pour qu'un petit modèle le tienne. */
const APPEARANCE_MIN = 120;
const APPEARANCE_MAX = 1600;

export interface NpcPortraitInput {
  /** Le libellé de la fiche (« Aubergiste, d'âge mûr ») : jamais un vrai nom secret. */
  label: string;
  /** Les traits rangés sur sa page (`lireLesTraits`) : des faits, à ne pas contredire. */
  mots: TraitsLus["mots"];
  /** Le texte déjà écrit sur le PNJ (bloc Description) : à ne pas contredire. */
  description?: string;
  /** Les objets portés à la vue de tous, tirés par le moteur (`seenAtAGlance`). */
  worn: readonly string[];
  /** V4-33 — l'air de famille avec un parent que le personnage connaît (« les yeux de Mabelle ») : un fait du moteur. */
  ressemblances?: readonly string[];
}

export interface PortraitMessage {
  role: "system" | "user";
  content: string;
}

const SYSTEM = [
  "Tu écris le portrait d'une personne dans un jeu de rôle médiéval-fantastique, en français.",
  "Écris UN paragraphe de 60 à 120 mots, au présent, à la troisième personne, comme dans un roman : ce qu'un regard attentif voit, du général au détail.",
  "Reprends tous les traits donnés, tels quels : ce sont des faits. N'en change aucun, et n'ajoute aucune autre couleur de cheveux ou d'yeux.",
  "Si un genre est donné, accorde avec lui ; neutre : « iel », « une personne ». Sinon, une tournure qui vaut pour tout le monde.",
  "Si un air de famille est donné, dis-le en quelques mots, avec le nom donné.",
  "Montre les objets portés, et n'ajoute aucune arme, armure ni objet notable qui n'y figure pas.",
  "N'écris jamais son nom, ni son histoire, ni ses pensées, ni ce qu'elle cache.",
  "Rends le paragraphe seul, en texte simple, sans titre ni liste.",
  UNTRUSTED_DATA_PREAMBLE,
].join("\n");

export function buildNpcPortraitMessages(input: NpcPortraitInput, erreurs: readonly string[] = []): PortraitMessage[] {
  const parts = [
    fenceDataOnly("personne", input.label),
    fenceDataOnly("traits", traitsEnMots(input.mots, { toutLeVisage: true }) ?? "Rien de particulier"),
    input.mots.gender ? fenceDataOnly("genre", input.mots.gender) : null,
    fenceDataOnly("porte", input.worn.length > 0 ? input.worn.join(", ") : "Rien de notable"),
    input.ressemblances?.length ? fenceDataOnly("air-de-famille", input.ressemblances.join(" ; ")) : null,
    input.description?.trim() ? fenceDataOnly("description", input.description.trim()) : null,
    erreurs.length > 0 ? `Ton portrait précédent a été refusé : ${erreurs.join(" ; ")}. Réécris-le.` : null,
  ].filter((p): p is string => p !== null);
  return [
    { role: "system", content: SYSTEM },
    { role: "user", content: parts.join("\n\n") },
  ];
}

/** Des nuances voisines, qu'un portrait peut mêler sans mentir. */
const NUANCES: Record<string, readonly string[]> = { "poivre et sel": ["gris", "noirs", "blancs"], gris: ["blancs"], blancs: ["gris"], bruns: ["châtains", "noisette"], châtains: ["bruns"], noisette: ["bruns"] };

/**
 * V4-31 — Ce que le paragraphe dit de faux : une autre couleur de cheveux ou
 * d'yeux que le trait (`couleursDites`).
 * Un trait réécrit à la main, hors des listes, n'est pas contrôlé.
 */
export function contredit(texte: string, mots: TraitsLus["mots"]): string[] {
  return (["hair_color", "eyes"] as const).flatMap((trait) => {
    const noms: Record<string, string> = VALEURS_DES_TRAITS[trait];
    const vrai = Object.values(noms).find((nom) => nom === mots[trait]);
    if (!vrai) return [];
    const dites = couleursDites(trait, texte).map((cle) => noms[cle]!);
    const fausse = dites.includes(vrai) ? undefined : dites.find((d) => !(NUANCES[vrai] ?? []).includes(d));
    return fausse ? [`${trait === "eyes" ? "les yeux sont" : "les cheveux sont"} ${vrai}, pas ${fausse}`] : [];
  });
}

export type PortraitCheck = { ok: true; apparence: string } | { ok: false; errors: string[] };

/** La sortie du modèle, nettoyée puis contrôlée : un seul paragraphe, d'une longueur de portrait, qui ne contredit aucun trait. */
export function validerPortrait(brut: string, mots: TraitsLus["mots"]): PortraitCheck {
  const apparence = (nettoyerRecit(brut) ?? "").replace(/\s*\n+\s*/g, " ").trim();
  const errors = [
    ...(apparence.length < APPEARANCE_MIN ? ["le portrait est trop court"] : []),
    ...(apparence.length > APPEARANCE_MAX ? ["le portrait est trop long"] : []),
    ...contredit(apparence, mots),
  ];
  return errors.length > 0 ? { ok: false, errors } : { ok: true, apparence };
}

/** Le libellé d'un bloc (`display.label`), tel que l'éditeur l'affiche ; `null` sans libellé. */
export function blockLabel(block: { display: unknown }): string | null {
  const label = (block.display as { label?: unknown } | null)?.label;
  return typeof label === "string" ? label : null;
}

/** Les trois sortes de note que le récit peut proposer pour une fiche (V3.2-54). */
export const WORLD_NOTE_ASPECTS = ["apparence", "cache", "recit"] as const;
export type WorldNoteAspect = (typeof WORLD_NOTE_ASPECTS)[number];

/**
 * Le bloc texte qui reçoit une note du récit : l'apparence au bloc
 * « Apparence », un détail caché au bloc réservé au MJ ; une note de récit
 * (ou sans aspect) au premier autre bloc texte (`null`).
 */
export function worldNoteBlockLabel(aspect: WorldNoteAspect | undefined): string | null {
  if (aspect === "apparence") return APPEARANCE_LABEL;
  if (aspect === "cache") return HIDDEN_LABEL;
  return null;
}
