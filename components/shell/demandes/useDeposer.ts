"use client";

import { useEffect } from "react";
import type { DemandeDeTable, PileDeLaTable, SourceDeDemandes } from "@/lib/ui/pileDeLaTable";

/** V4-203 — dépose les demandes d'un écran dans une pile, et les retire quand il s'en va. `demandes` : mémoïsées par l'appelant. */
export function useDeposer(pile: PileDeLaTable, source: SourceDeDemandes, demandes: readonly DemandeDeTable[]): void {
  useEffect(() => pile.deposer(source, demandes), [pile, source, demandes]);
  useEffect(() => () => pile.deposer(source, []), [pile, source]);
}
