import type { ActiveDurableEffect } from "../core/rules/durableEffects";
import { EFFET_LUMIERE } from "../core/rules/lumieres";
import { chemin, descentesConnues, entreeAPortee, sallesAPortee } from "../core/worldgen/history/donjons/marche";
import type { Niveau } from "../core/worldgen/history/donjons/niveau";
import type { CranDeReglette } from "../core/worldgen/history/donjons/reglette";
import { nomDuNiveau } from "./donjonsFr";
import type { VueDEnigme } from "./enigmesFr";

/**
 * V4-359 (`specs/histoire-du-monde.md` §32.11, esquisse A) — ce que l'onglet
 * Plan montre d'un lieu profond : la réglette des niveaux, où l'on peut aller,
 * ce qui s'use, et le mécanisme devant soi. Tout arrive en mots, et seulement
 * ce que le personnage a vu (règle absolue 5) : jamais le nombre total de
 * niveaux, ni une salle derrière une porte fermée. Module PUR.
 */
export interface VueDuDonjon {
  lieu: string;
  niveaux: { rang: number; etat: CranDeReglette["etat"]; nom: string; detail: string }[];
  /** Où aller d'ici ; un bouton écrit sa phrase dans « Que fais-tu ? ». */
  gestes: { libelle: string; phrase: string }[];
  usure: string[];
  enigme: Omit<VueDEnigme, "salle"> | null;
}

const minuscule = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);

/** La réglette en mots. `nomsAu` : le nom des salles d'un niveau, dans l'ordre. */
export const regletteEnMots = (crans: readonly CranDeReglette[], nomsAu: (rang: number) => readonly string[]): VueDuDonjon["niveaux"] =>
  crans.map((c) => {
    const descentes = c.descentes.map((k) => minuscule(nomsAu(c.rang)[k]!));
    return {
      rang: c.rang,
      etat: c.etat,
      nom: nomDuNiveau(c.rang),
      detail:
        c.etat === "unknown" ? "Une descente y mène ; personne n'y est encore allé."
        : [`${c.salles} salle${c.salles > 1 ? "s" : ""} vue${c.salles > 1 ? "s" : ""}`, ...(descentes.length > 0 ? [`descente : ${descentes.join(", ")}`] : [])].join(" · "),
    };
  });

/** Où aller d'ici : les salles d'à côté d'abord, puis l'escalier et la sortie. `ici` nul : on est devant l'entrée. */
export function gestesDuNiveau(p: { niveau: Niveau; ici: number | null; visitees: ReadonlySet<string>; noms: readonly string[]; duMj: boolean }): VueDuDonjon["gestes"] {
  const { niveau, ici, visitees, noms } = p;
  const descendre = { libelle: "Descendre", phrase: "Je descends." };
  const remonter = niveau.rang > 1 ? [{ libelle: "Remonter", phrase: "Je remonte." }] : [];
  if (p.duMj) return [...(niveau.fond ? [] : [descendre]), ...remonter];
  if (ici === null) return [{ libelle: "Entrer", phrase: "J'avance." }];
  const voisines = sallesAPortee(niveau, ici, visitees).filter((k) => chemin(niveau, ici, k, visitees).length === 1);
  return [
    ...voisines.map((k) => ({ libelle: visitees.has(niveau.salles[k]!.id) ? noms[k]! : `${noms[k]!} (jamais vue)`, phrase: `Je vais dans ${minuscule(noms[k]!)}.` })),
    ...(descentesConnues(niveau, ici, visitees).length > 0 ? [descendre] : []),
    ...(entreeAPortee(niveau, ici, visitees) ? (remonter.length > 0 ? remonter : [{ libelle: "Sortir", phrase: "Je sors d'ici." }]) : []),
  ];
}

/** Ce qui s'use, lu là où ça existe déjà : rien n'est compté ici. */
export function usureEnMots(p: { effets: readonly ActiveDurableEffect[]; eclaire: boolean; rations: number; debout: number | null; sac: { porteKg: number; maxKg: number } }): string[] {
  const lumieres = p.effets.filter((e) => e.effectId === EFFET_LUMIERE).map((e) => (e.remainingRounds === null ? e.label : `${e.label} : ${Math.ceil(e.remainingRounds / 10)} min`));
  return [
    ...(lumieres.length > 0 ? lumieres : p.eclaire ? [] : ["Aucune lumière portée"]),
    `Rations : ${p.rations}`,
    ...(p.debout === null ? [] : [`Debout depuis ${p.debout} h`]),
    `Sac : ${Math.round(p.sac.porteKg)} kg sur ${Math.round(p.sac.maxKg)}`,
  ];
}
