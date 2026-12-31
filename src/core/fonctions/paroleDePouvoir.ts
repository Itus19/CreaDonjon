import { nomDeLEdit, POLITIQUES } from "../economie/politiques";
import { FAMILLES_DE_DENREES } from "../economie/familles";
import { normaliser } from "../nature/lexique";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import type { Loi } from "../worldgen/lois";
import { direLaCleDuGroupe, LOIS_A_POSER } from "../worldgen/politiqueEnVille";
import { TRACES } from "../worldgen/reponses";
import type { GenreDeFonction } from "./fonction";
import { CHARGES, type Charge } from "./gouvernement";

/**
 * V4-298 (`specs/societes.md` §12.5, §12.10) — ce que dit qui brigue, tient ou
 * quitte une charge. Une liste fermée : une loi se nomme par son nom, un
 * groupe par le sien. Chaque bouton de la carte écrit une de ces phrases.
 * Module PUR.
 */

/** Les guillemets nomment ici une loi : on les garde, là où les autres paroles les ignorent. */
const lire = (texte: string): string => normaliser(texte.replace(/[«»"]/g, " ")).replace(/\s+/g, " ").trim();

/** Le nom d'une loi qu'on peut prendre ou lever ; `null` : elle n'en a pas qu'on dise. */
export const nomDeLaLoi = (l: Loi): string | null => (l.sorte === "edict" ? nomDeLEdit({ policy: l.politique, family: l.famille }) : l.sorte === "trace" ? TRACES[l.trace].nom : null);
const LOIS: readonly (readonly [string, Loi])[] = [
  ...POLITIQUES.flatMap((politique) => FAMILLES_DE_DENREES.map((famille): Loi => ({ sorte: "edict", politique, famille }))),
  ...LOIS_A_POSER.map((trace): Loi => ({ sorte: "trace", trace })),
]
  .map((l) => [lire(nomDeLaLoi(l)!), l] as const)
  .sort((a, b) => b[0].length - a[0].length);

/** Le nom propre d'une foi ou d'un peuple d'ici ; les autres groupes n'en ont pas besoin. */
export function nomPropreDuGroupe(page: SettlementBlockData, cle: string): string | null {
  const h = page.history_present;
  const quoi = cle.slice(cle.indexOf(":") + 1);
  if (cle.startsWith("faith:")) return h?.faiths?.find((f) => f.id === quoi)?.name ?? null;
  return cle.startsWith("people:") ? (h?.species?.find((s) => s.people === quoi)?.name ?? null) : null;
}
/** « les gens qui travaillent », pour la page où il est. */
export const direLeGroupeDIci = (page: SettlementBlockData, cle: string): string => direLaCleDuGroupe(cle, nomPropreDuGroupe(page, cle));

const NOM_DE_CHARGE: Readonly<Record<Charge, RegExp>> = {
  council: /\bconseil\b/, judge: /\bjuge\b/, guard: /\b(?:garde|guet)\b/, collector: /\b(?:percept\w*|impots?)\b/, fief: /\bfief\b/, state: /\b(?:trone|couronne)\b/,
};

/** Les réglages d'une charge, comme on les dit : « Je fixe l'impôt de mon fief : bas. » */
export const REGLAGES: Partial<Record<GenreDeFonction, Readonly<Record<string, { mot: string; crans: Readonly<Record<string, string>> }>>>> = {
  // V4-299 : une compagnie et un corps se règlent comme une charge, sans en être une.
  company: {
    contracts: { mot: "les contrats de ma compagnie", crans: { usual: "à l'usage", safe: "sûrs", bold: "risqués" } },
    split: { mot: "le partage de ma compagnie", crans: { equal: "à parts égales", leader_double: "double part pour qui mène", wages: "à gages", common_chest: "au coffre commun" } },
  },
  master: {
    admission: { mot: "l'entrée de mes membres", crans: { usual: "à l'usage", open: "ouverte", closed: "fermée" } },
    dues: { mot: "les cotisations de mes membres", crans: { usual: "à l'usage", low: "basses", high: "hautes" } },
  },
  office: {
    hand: { mot: "la main de ma charge", crans: { fair: "juste", lenient: "douce", harsh: "dure" } },
    favours: { mot: "les faveurs de ma charge", crans: { refused: "refusées", taken: "acceptées" } },
  },
  lord: {
    local_tax: { mot: "l'impôt de mon fief", crans: { usual: "à l'usage", low: "bas", high: "lourd" } },
    labour_due: { mot: "les corvées de mon fief", crans: { usual: "à l'usage", none: "aucune", heavy: "lourdes" } },
    guard: { mot: "la garde de mon fief", crans: { usual: "à l'usage", few: "petite", many: "nombreuse" } },
  },
  ruler: {
    tax: { mot: "l'impôt de mon royaume", crans: { usual: "à l'usage", low: "bas", high: "lourd" } },
    spending: { mot: "les dépenses de mon royaume", crans: { usual: "à l'usage", spare: "serrées", generous: "larges" } },
  },
};

export type ParoleDePouvoir =
  | { geste: "briguer"; charge: Charge }
  | { geste: "usurper" }
  | { geste: "parler" | "offrir" }
  | { geste: "quitter" }
  | { geste: "promettre"; loi: Loi; posee: boolean }
  /** La phrase entière : c'est la ville qui dit quel groupe elle nomme. */
  | { geste: "appui"; dit: string }
  | { geste: "decider"; loi: Loi; posee: boolean }
  | { geste: "ceder" | "acheter" | "reprimer"; loi: Loi | null }
  | { geste: "regler"; genre: GenreDeFonction; levier: string; cran: string };

const CAMPAGNE = /\bcampagne\b/;
const BRIGUE = /\b(?:brigu\w+|me presente|candidat\w*)\b/;
const LOI = /\b(?:loi|edit|decret|reglement)\b/;
const COLERE = /\b(?:colere|meneurs|contestation|revolte|emeute)\b/;

/** `null` : la phrase ne parle ni de charge ni de loi. */
export function paroleDePouvoir(texte: string): ParoleDePouvoir | null {
  const t = lire(texte);
  if (!/\b(?:je|j'|nous)/.test(t)) return null;
  if (/\bfixe\b/.test(t)) {
    for (const [genre, leviers] of Object.entries(REGLAGES) as [GenreDeFonction, NonNullable<(typeof REGLAGES)[GenreDeFonction]>][])
      for (const [levier, { mot, crans }] of Object.entries(leviers)) {
        const apres = t.split(lire(mot))[1];
        const cran = apres === undefined ? undefined : Object.keys(crans).find((c) => apres.includes(lire(crans[c]!)));
        if (cran) return { geste: "regler", genre, levier, cran };
      }
    return null;
  }
  const loi = LOI.test(t) ? (LOIS.find(([nom]) => t.includes(nom))?.[1] ?? null) : null;
  if (CAMPAGNE.test(t)) {
    if (loi && /\bpromet\w*\b/.test(t)) return { geste: "promettre", loi, posee: !/\bfin de\b/.test(t) };
    if (/\bappui\b/.test(t)) return { geste: "appui", dit: t };
    if (/\b(?:parle|discours|harangue)\b/.test(t)) return { geste: "parler" };
    if (/\b(?:offre|paie|donne)\b/.test(t)) return { geste: "offrir" };
  }
  if (BRIGUE.test(t)) {
    const charge = CHARGES.find((c) => NOM_DE_CHARGE[c].test(t));
    return charge ? { geste: "briguer", charge } : null;
  }
  if (/\bempar\w+\b.{0,12}\b(?:trone|couronne)\b|\busurp\w+\b/.test(t)) return { geste: "usurper" };
  if (/\b(?:quitte|abdique|demissionne|rends?)\b.{0,12}\b(?:ma charge|mon siege|mon fief|mon trone|le trone)\b|\babdique\b/.test(t)) return { geste: "quitter" };
  if (COLERE.test(t)) {
    if (/\bcede\b/.test(t)) return { geste: "ceder", loi };
    if (/\bachete\b/.test(t)) return { geste: "acheter", loi };
    if (/\b(?:ecrase|reprime)\b/.test(t)) return { geste: "reprimer", loi };
  }
  if (!loi) return null;
  if (/\b(?:leve|abroge|retire|supprime)\b/.test(t)) return { geste: "decider", loi, posee: false };
  return /\b(?:prends|decrete|propose|promulgue|fais voter)\b/.test(t) ? { geste: "decider", loi, posee: true } : null;
}
/** Le groupe d'ici que la phrase nomme. */
export function groupeNomme(page: SettlementBlockData, cles: readonly string[], dit: string): string | null {
  // « des gens qui travaillent » : l'article change, pas la suite.
  return cles.find((c) => dit.includes(lire(direLeGroupeDIci(page, c)).replace(/^les /, ""))) ?? null;
}
