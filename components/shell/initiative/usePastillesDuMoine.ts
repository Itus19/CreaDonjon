"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import { choixDuMoine } from "@/lib/ui/initiative";
import { PASTILLE_DELUGE, PASTILLE_FRAPPE_BONUS, PREFIXE_TECHNIQUE } from "@/lib/ui/jetCibleOutil";
import type { PastilleDeJet } from "@/lib/ui/outilDes";
import type { TechniqueDuMoine } from "@/src/core/schemas/techniquesDuMoine";

/**
 * V4-172 (esquisses 1A et 2A) — les pastilles du moine : sur la rangée « Mains nues », la frappe d'action
 * Bonus et le Déluge de coups au jet ; aux dégâts qui suivent une touche, ses techniques (filtrées selon la
 * frappe par `techniquesPourLaFrappe`). Partagé par l'outil Initiative du MJ et par la fiche. Rien sans
 * niveau de moine.
 */
export function usePastillesDuMoine(classes: readonly { class: { kind: string; key?: string }; level: number; subclass?: { kind: string; key?: string } | null }[]): {
  mainsNues: boolean;
  vibratoire: boolean;
  frappe: PastilleDeJet[];
  techniques: PastilleDeJet[];
} {
  const t = useTranslations("initiative");
  return useMemo(() => {
    const c = choixDuMoine({ classes });
    const techniques: TechniqueDuMoine[] = [...(c.etourdir ? (["stunning"] as const) : []), ...(c.paume ? (["addle", "push", "topple"] as const) : []), ...(c.vibratoire ? (["quivering"] as const) : [])];
    return {
      mainsNues: c.mainsNues,
      vibratoire: c.vibratoire,
      frappe: [
        ...(c.mainsNues ? [{ id: PASTILLE_FRAPPE_BONUS, libelle: t("frappeBonus"), detail: t("frappeBonusDetail") }] : []),
        ...(c.deluge ? [{ id: PASTILLE_DELUGE, libelle: t("deluge"), detail: t("delugeDetail") }] : []),
      ],
      techniques: techniques.map((x) => ({ id: `${PREFIXE_TECHNIQUE}${x}`, libelle: t(`techniqueMoine.${x}`), detail: t(`techniqueMoineDetail.${x}`) })),
    };
  }, [classes, t]);
}
