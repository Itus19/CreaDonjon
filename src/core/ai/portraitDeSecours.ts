import { VALEURS_DES_TRAITS, type TraitsLus } from "../worldgen/traits";

/**
 * V4-26, V4-31 (ADR 0148) — Le portrait d'un PNJ sans modèle, ou quand le sien
 * ne vaut rien : les traits rangés sur sa page, assemblés par gabarit. La page
 * n'est jamais vide. Module PUR.
 */
const enListe = (mots: readonly string[]): string => (mots.length < 2 ? mots.join("") : `${mots.slice(0, -1).join(", ")} et ${mots.at(-1)}`);
const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

export function portraitDeSecours({ mots, worn, ressemblances = [] }: { mots: TraitsLus["mots"]; worn: readonly string[]; ressemblances?: readonly string[] }): string {
  const allure = [mots.stature, mots.build, mots.skin].filter((m): m is string => Boolean(m));
  const cheveux = [mots.hair_color, mots.hair_texture, mots.hair_style].filter(Boolean).join(", ");
  const visage = [...(cheveux ? [`cheveux ${cheveux}`] : []), ...(mots.eyes ? [`yeux ${mots.eyes}`] : [])];
  // Une bouche ordinaire ne se remarque pas : la taire, c'est le dire.
  const tete = [mots.face, mots.nose, ...(["jaw", "brows", "mouth"] as const).map((t) => (mots[t] === VALEURS_DES_TRAITS[t].average ? undefined : mots[t]))].filter((m): m is string => Boolean(m));
  const phrases = [
    ...(allure.length > 0 ? [majuscule(allure.join(", "))] : []),
    ...(visage.length > 0 ? [majuscule(visage.join(" ; "))] : []),
    ...(tete.length > 0 ? [majuscule(enListe(tete))] : []),
    ...(mots.ancestry || mots.family_mark || mots.sign ? [`On remarque ${enListe([mots.ancestry, mots.family_mark, mots.sign].filter((m): m is string => Boolean(m)))}`] : []),
    ...(mots.bearing ? [`Une personne qui ${mots.bearing}`] : []),
    ...(ressemblances.length > 0 ? [`On lui reconnaît ${enListe(ressemblances)}`] : []),
    ...(worn.length > 0 ? [`À la vue de tous : ${enListe(worn)}`] : []),
  ];
  // Une page qui dit déjà tout, sans rien porter de visible : une phrase vraie plutôt qu'un bloc vide.
  return phrases.length > 0 ? `${phrases.join(". ")}.` : "Rien d'autre ne se remarque au premier regard.";
}
