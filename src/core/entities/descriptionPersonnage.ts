import type { TextBlockData } from "../schemas/blocks/text";

/**
 * V3.2-104 — La description qu'écrit la personne qui joue à l'étape
 * « Description » de l'assistant : des paragraphes de texte brut, chacun
 * éventuellement dissimulé avec sa difficulté (V3.2-81, un tatouage sous un
 * bandage). Elle devient le bloc Texte de la fiche, là où la narration lit
 * l'apparence du personnage (`turnContext.ts`).
 */
export interface ParagrapheDescription {
  text: string;
  /** `null` : visible de tous. Un nombre : dissimulé, avec la difficulté pour le trouver. */
  concealedDc: number | null;
}

/** Les segments du bloc Texte, publics comme les autres blocs de l'assistant. `nouvelId` vient de l'appelant : le noyau ne tire rien au hasard. */
export function descriptionEnBlocTexte(paragraphes: readonly ParagrapheDescription[], nouvelId: () => string): TextBlockData {
  return {
    __v: 1,
    dropCap: false,
    segments: paragraphes
      .map((p) => ({ ...p, text: p.text.trim() }))
      .filter((p) => p.text !== "")
      .map((p) => ({
        id: nouvelId(),
        blockType: "paragraph" as const,
        visibility: { level: "public" as const, scopeId: null },
        content: [{ t: "text" as const, v: p.text }],
        align: "left" as const,
        ...(p.concealedDc !== null ? { concealed: { dc: p.concealedDc } } : {}),
      })),
  };
}

/** Il faut au moins un paragraphe que l'on voit : un personnage fait seulement de secrets n'a pas d'apparence à raconter. */
export function descriptionRemplie(paragraphes: readonly ParagrapheDescription[]): boolean {
  return paragraphes.some((p) => p.concealedDc === null && p.text.trim() !== "");
}
