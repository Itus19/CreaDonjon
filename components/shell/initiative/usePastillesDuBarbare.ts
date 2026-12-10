"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import { choixDuBarbare } from "@/lib/ui/initiative";
import { PASTILLE_COUP_BRUTAL, PASTILLE_TEMERITE, PREFIXE_EFFET_BRUTAL } from "@/lib/ui/jetCibleOutil";
import type { PastilleDeJet } from "@/lib/ui/outilDes";

/**
 * V4-130 (esquisses A et B) — les pastilles du barbare dans l'outil de dés d'une attaque d'arme :
 * la Témérité et le Coup brutal au jet ; les effets du Coup brutal dans l'outil des dégâts qui suit
 * une touche. Partagé par l'outil Initiative du MJ et par la fiche. Rien sans niveau de barbare.
 */
export function usePastillesDuBarbare(classes: readonly { class: { kind: string; key?: string }; level: number }[]): {
  attaque: PastilleDeJet[];
  coupBrutal: PastilleDeJet[];
} {
  const t = useTranslations("initiative");
  return useMemo(() => {
    const choix = choixDuBarbare({ classes });
    return {
      attaque: [
        ...(choix.temerite ? [{ id: PASTILLE_TEMERITE, libelle: t("temerite"), detail: t("temeriteDetail") }] : []),
        ...(choix.coupBrutal ? [{ id: PASTILLE_COUP_BRUTAL, libelle: t("coupBrutal"), detail: t("coupBrutalDetail") }] : []),
      ],
      coupBrutal: choix.effets.map((e) => ({ id: `${PREFIXE_EFFET_BRUTAL}${e}`, libelle: t(`coupBrutalEffet.${e}`), detail: t("coupBrutalEffetDetail", { n: choix.maxEffets }) })),
    };
  }, [classes, t]);
}
