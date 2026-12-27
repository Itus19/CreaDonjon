"use client";

import { useMemo } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { BotteEnPlus } from "@/src/core/rules/botteEnPlus";
import { optionsAuJet, type FicheAvecOptions } from "@/src/core/rules/optionsAuJet";
import { optionsDuPersonnage, type OptionsDuPersonnage } from "@/lib/ui/optionsAuJet";

/**
 * V4-211 (ADR 0188) — les pastilles qu'un personnage coche à ses jets, lues sur les fiches de SES règles
 * (bloc « Options au jet ») : une seule voie pour toutes les classes, le contenu personnel et les règles
 * maison. Partagé par la fiche, le solo et l'outil Initiative ; `choices` sont ses réponses, citées par la clé
 * de la fiche (`choixParRegle`). S'y ajoutent les bottes en plus que ses modificateurs permettent.
 */
export function useOptionsAuJet(
  fiches: readonly FicheAvecOptions[],
  choices: Readonly<Record<string, unknown>> | undefined,
  bottesEnPlus: readonly BotteEnPlus[] | undefined
): OptionsDuPersonnage {
  const t = useTranslations("initiative");
  const locale = useLocale();
  return useMemo(
    () =>
      optionsDuPersonnage({
        options: optionsAuJet(fiches, choices),
        bottesEnPlus,
        textes: {
          locale,
          transmute: (type) => t("metamagieTransmute", { type: t(`typeDegats.${type}`) }),
          botte: (b) => ({ libelle: t(`botteEnPlus.${b}`), detail: t("botteEnPlusDetail") }),
        },
      }),
    [fiches, choices, bottesEnPlus, locale, t]
  );
}
