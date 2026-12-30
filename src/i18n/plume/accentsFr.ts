import type { RegleDAccent } from "@/src/core/plume/accents";
import type { SorteDeReplique } from "@/src/core/rules/conversation";

/**
 * V4-310 — Les mots des accents (`specs/plume-du-moteur.md` §9). Des données,
 * lues par `accents.ts`. `sons` : les débuts, voyelles ou fins de syllabe de la
 * langue de nommage qui rendent cette règle plus probable chez un peuple.
 */
export const REGLES_D_ACCENT_FR: readonly RegleDAccent[] = [
  { cle: "rolled_r", de: /(?<!r|[bcdfgptv])r(?=[aeiouyàâéèêîôû])/iu, vers: "rr", sons: ["r", "gr", "kr", "dr", "br", "rk", "rg", "rn", "tr"] },
  { cle: "tch", de: /ch/iu, vers: "tch", sons: ["ts", "ch", "dj", "j"] },
  { cle: "sh_for_j", de: /j|g(?=[eiéèê])/iu, vers: "ch", sons: ["sh", "sk", "ch"] },
  { cle: "sh_for_s", de: /^(?:s(?![ch])|c(?=[eiéèê'’]))/iu, vers: "ch", sons: ["sh", "s", "st", "sv", "ss"] },
  { cle: "w_for_v", de: /v/iu, vers: "w", sons: ["w", "gw", "v", "vr"] },
  { cle: "p_for_b", de: /^b/iu, vers: "p", sons: ["p", "pl", "pr"] },
  { cle: "t_for_d", de: /^d(?=\p{L}{3})/iu, vers: "t", sons: ["t", "th", "tl", "tt"] },
  { cle: "kh", de: /^(?:qu|c(?=[aouàâôû]))/iu, vers: "kh", sons: ["kh", "k", "q", "qu", "x"] },
  { cle: "h_breath", de: /^(?=[aeiouâéèê]\p{L}{3})/iu, vers: "h", sons: ["h", "hr", "f", "ld"] },
  { cle: "ou_for_u", de: /(?<![qgoaeœ])u(?![aeiouyàâéèêîôûnmœ])/iu, vers: "ou", sons: ["u", "ou", "ua"] },
  { cle: "oe_for_oi", de: /oi(?!n)/iu, vers: "oé", sons: ["o", "oi", "oe", "e"] },
  { cle: "ng_ends", de: /(?<=[oai]|ie)n$/iu, vers: "ng", sons: ["ng", "n", "nn", "nd", "nt"] },
  { cle: "dropped_e", de: /(?<=\p{L}{3}[tndlpr])e$/iu, vers: "'", sons: ["l", "d", "k", "rk", "lt", "ln"] },
];

/** L'incise d'une première réplique quand l'écriture ne montre pas l'accent. */
export const INCISE_ACCENT_FR = "L'accent n'est pas d'ici.";
export const INCISE_ACCENT_ET_VOIX_FR = "C'est dit {facon}, avec un accent qui n'est pas d'ici.";

/** Où un mot du pays se glisse sans qu'il faille le traduire, par sorte de réplique. */
export const MOTS_DU_PAYS_FR: Readonly<Partial<Record<SorteDeReplique, string>>> = {
  saluer: "{salut} !",
  se_presenter: "{salut}, {etranger}.",
  renseigner: "{oui}, {oui}.",
  nouvelle: "Ah, {etranger}…",
  refuser: "{juron} !",
  prendre_conge: "{juron} !",
};
