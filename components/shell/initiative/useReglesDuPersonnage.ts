"use client";

import { useMemo } from "react";
import { useRuleEntryBlocks } from "@/components/blocks/useRuleEntryBlocks";
import type { ClasseLue } from "@/lib/ui/armesDAptitudeALaTable";
import { aptitudesDuPersonnage, donsChoisis, origines } from "@/lib/ui/reglesDuPersonnage";

/**
 * V4-211 — les aptitudes, traits et dons d'un personnage déplié à l'écran du MJ, et leurs blocs. Au plus trois
 * lectures groupées par monde et par fiche dépliée, gardées en cache ; la troisième seulement s'il a choisi un don.
 */
export function useReglesDuPersonnage(
  worldSlug: string,
  classes: readonly ClasseLue[],
  espece: { kind: string; key?: string } | null | undefined,
  choices: Readonly<Record<string, unknown>> | undefined
) {
  const blocsDesOrigines = useRuleEntryBlocks(worldSlug, useMemo(() => origines(classes, espece), [classes, espece]));
  const aptitudes = useMemo(() => aptitudesDuPersonnage(classes, espece, blocsDesOrigines), [classes, espece, blocsDesOrigines]);
  const blocsDesAptitudes = useRuleEntryBlocks(worldSlug, aptitudes);
  const dons = useMemo(() => donsChoisis(aptitudes, blocsDesAptitudes, choices), [aptitudes, blocsDesAptitudes, choices]);
  const blocsDesDons = useRuleEntryBlocks(worldSlug, dons);
  return useMemo(() => ({ regles: [...new Set([...aptitudes, ...dons])], blocs: { ...blocsDesAptitudes, ...blocsDesDons } }), [aptitudes, dons, blocsDesAptitudes, blocsDesDons]);
}
