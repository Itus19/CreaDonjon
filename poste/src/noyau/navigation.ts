/**
 * V4-5 (spec app-sur-le-poste P5) — la fenêtre n'est pas un navigateur : elle
 * n'affiche que l'app locale, du côté de la table ou de la machine (ADR 0238).
 * Une autre adresse du web s'ouvre dans le navigateur de la personne ; le reste
 * (`file:`, `javascript:`, programmes…) est refusé.
 */
export type Destination = "app" | "navigateur" | "refus";

export function destination(adresse: string, origines: readonly string[]): Destination {
  if (!URL.canParse(adresse)) return "refus";
  const url = new URL(adresse);
  if (origines.includes(url.origin)) return "app";
  return url.protocol === "https:" || url.protocol === "http:" || url.protocol === "mailto:" ? "navigateur" : "refus";
}

/** Ce qu'une page peut demander à l'ordinateur : copier un texte, passer en plein écran. Ni caméra, ni micro, ni position, ni notification. */
export function permissionAccordee(permission: string): boolean {
  return permission === "clipboard-sanitized-write" || permission === "fullscreen";
}

/** L'autre adresse du même serveur : celle des parties de la machine (ADR 0238, `lib/poste/cote.ts`). */
export const origineDeLaMachine = (origine: string): string => `http://solo.localhost:${new URL(origine).port}`;
