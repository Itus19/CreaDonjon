import { DE_LA_FAMILLE, type FamilleDeDenree } from "@/src/core/economie/familles";
import type { DegreDeLOmbre, GenreDInterdit, TenantDeLOmbre } from "@/src/core/worldgen/envers";

/** V4-338 — les mots de l'envers des lois : la frise et le récit puisent ici. */

const CLE_FR: Readonly<Record<string, string>> = {
  "substance:drugs": "la drogue",
  "vice:gambling": "le jeu",
  "vice:brothels": "les maisons closes",
  "vice:pits": "les fosses de combat",
  "magic:practice": "la magie",
  "magic:public": "la magie en pleine rue",
  "union:second": "les secondes unions",
  "union:beyond_custom": "les unions hors de l'usage",
  "love:same_gender": "les amours entre gens du même genre",
  "dissent:power": "l'opposition au pouvoir",
  "flight:bondage": "la fuite des gens tenus",
  "flight:debt": "la fuite des gens endettés",
  "flight:sentence": "l'évasion",
  "custom:prevent_birth": "les remèdes qui empêchent les naissances",
  "custom:end_pregnancy": "les remèdes d'une femme qui ne garde pas l'enfant",
  "custom:entrust_child": "les enfants confiés à d'autres",
  "custom:abandon_child": "les enfants abandonnés",
  "custom:extra_child": "les enfants cachés",
};

/** Ce qui est interdit, avec son article : « le jeu », « le culte de la Flamme ». */
export function direLInterdit(cle: string, nom: string | null): string {
  const genre = cle.slice(0, cle.indexOf(":")) as GenreDInterdit;
  const quoi = cle.slice(cle.indexOf(":") + 1);
  if (genre === "goods") return `le commerce ${DE_LA_FAMILLE[quoi as FamilleDeDenree][1]}`;
  if (genre === "faith" || genre === "current") return nom ? `le culte interdit (${nom})` : "un culte interdit";
  if (genre === "people") return nom ? `le peuple mis au ban (${nom})` : "un peuple mis au ban";
  return CLE_FR[cle] ?? "une chose interdite";
}

export const DECLENCHEUR_FR = {
  denunciation: "Quelqu'un avait parlé.",
  new_master: "La ville venait de changer de maître, et le nouveau voulait se faire craindre.",
  edict: "La loi était toute fraîche, et l'on voulait un exemple.",
} as const;

export const TITRE_DE_LA_RAFLE = { raid: "Rafle", trial: "Procès" } as const;

export const DOU_CELA_REVIENT: Readonly<Record<DegreDeLOmbre, string>> = {
  open_secret: "au su de tout le monde",
  district: "dans un seul quartier",
  front: "dans des arrière-salles",
  network: "chez des gens, sans aucun lieu",
  inward: "en silence, sans que personne n'en parle",
};
export const POURQUOI_AU_JOUR = {
  law: "La loi est tombée.",
  new_master: "La ville a changé de maître, et la loi avec lui.",
  grip: "La loi est toujours là, mais la garde ne la tient plus.",
} as const;

export const TENANT_FR: Readonly<Record<TenantDeLOmbre, string>> = {
  themselves: "entre gens du même bord",
  shadow_company: "entre gens de la compagnie de l'ombre",
  smugglers: "entre contrebandiers",
  persons: "entre gens que rien ne lie",
};

/** Ce qu'une purge ou un massacre visait, quand la règle de l'envers le sait. */
export const violenceVisait = (cle: string): string => (cle === "dissent:power" ? "On y cherchait ceux qui s'opposaient tout bas." : "La loi désignait déjà ces gens.");

