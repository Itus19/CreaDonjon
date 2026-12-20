import type { NpcSaveAction } from "./actionsDeSauvegarde";
import { abilityKey, abilityName } from "./creatureRecharge";
import type { ActiveDurableEffect } from "./durableEffects";
import { effetDEtatsDuSort } from "./npcSpells";

/**
 * V4-184 — l'effet qui tient l'état d'une capacité à sauvegarde de monstre sur qui l'a ratée, comme le tour solo
 * (`tenirSiRepetee`) : sauvegarde refaite à la fin de chacun de ses tours (Effroi, Visage troublant), état jusqu'à
 * la fin du prochain tour de la créature (Regard effroyable, Gémissement), ou pour tant de rounds. `null` : l'état
 * posé seul suffit (il dure jusqu'à ce qu'on le retire), ou rien n'est raté.
 */
export function tenueDeLaCapacite(
  cap: Pick<NpcSaveAction, "name" | "ability" | "dc" | "repetee" | "jusquAuProchainTour" | "aggrave" | "rounds" | "concentration">,
  p: { porteur: string; lanceurId: string; round: number | null; etats: readonly string[] },
): ActiveDurableEffect | null {
  if (p.etats.length === 0 || (!cap.repetee && !cap.jusquAuProchainTour && !cap.rounds)) return null;
  const commun = { sortKey: abilityKey(cap.name), nom: abilityName(cap.name), porteur: p.porteur, lanceurId: p.lanceurId, etats: p.etats, round: p.round };
  if (cap.jusquAuProchainTour) return effetDEtatsDuSort({ ...commun, concentration: false, repete: null, jusquAuProchainTourDe: p.lanceurId });
  if (!cap.repetee) return effetDEtatsDuSort({ ...commun, concentration: false, repete: null, rounds: cap.rounds! });
  return effetDEtatsDuSort({
    ...commun,
    concentration: cap.concentration === true,
    repete: { ability: cap.ability, dc: cap.dc },
    ...(cap.aggrave ? { aggrave: cap.aggrave } : {}),
    ...(cap.rounds ? { rounds: cap.rounds } : {}),
  });
}
