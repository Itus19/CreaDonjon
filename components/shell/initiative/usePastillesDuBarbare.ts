"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import { armeSacreeOfferte, choixDuBarbare } from "@/lib/ui/initiative";
import { PASTILLE_ARME_SACREE, PASTILLE_COUP_AU_BUT, PASTILLE_COUP_AU_BUT_RADIANT, PASTILLE_COUP_BRUTAL, PASTILLE_CROSSE_FORCE, PASTILLE_TEMERITE, PREFIXE_BOTTE_EN_PLUS, PREFIXE_EFFET_BRUTAL } from "@/lib/ui/jetCibleOutil";
import type { BotteEnPlus } from "@/src/core/rules/botteEnPlus";
import type { PastilleDeJet } from "@/lib/ui/outilDes";

/**
 * V4-130 (esquisses A et B) — les pastilles du barbare dans l'outil de dés d'une attaque d'arme :
 * la Témérité et le Coup brutal au jet ; les effets du Coup brutal dans l'outil des dégâts qui suit
 * une touche. Partagé par l'outil Initiative du MJ et par la fiche. Rien sans niveau de barbare.
 * V4-146 (esquisse A) : l'Arme sacrée du paladin de dévotion rejoint les pastilles d'attaque.
 * V4-195 (Coup au but, l'option au jet) : le sort connu (`coupAuBut`) rejoint aussi l'attaque d'arme, et ses dégâts radiants.
 * V4-197 (Rossée de racines) : les bottes en plus que permet la fiche (`bottesEnPlus`), une pastille chacune ; le serveur
 * vérifie l'arme (lourde ou polyvalente, au corps à corps) et le tour.
 * V4-195 (Crosse des druides) : le sort connu (`crosse`) offre « Dégâts de force », au choix à chaque coup ; le serveur
 * vérifie que l'arme frappe sous le sort.
 */
const SANS_BOTTES: readonly BotteEnPlus[] = [];

export function usePastillesDuBarbare(classes: readonly { class: { kind: string; key?: string }; level: number; subclass?: { kind: string; key?: string } | null }[], coupAuBut = false, bottesEnPlus: readonly BotteEnPlus[] = SANS_BOTTES, crosse = false): {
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
        ...(armeSacreeOfferte({ classes }) ? [{ id: PASTILLE_ARME_SACREE, libelle: t("armeSacree"), detail: t("armeSacreeDetail") }] : []),
        ...(coupAuBut
          ? [
              { id: PASTILLE_COUP_AU_BUT, libelle: t("coupAuBut"), detail: t("coupAuButDetail") },
              { id: PASTILLE_COUP_AU_BUT_RADIANT, libelle: t("coupAuButRadiant"), detail: t("coupAuButRadiantDetail") },
            ]
          : []),
        ...(crosse ? [{ id: PASTILLE_CROSSE_FORCE, libelle: t("crosseForce"), detail: t("crosseForceDetail") }] : []),
        ...bottesEnPlus.map((b) => ({ id: `${PREFIXE_BOTTE_EN_PLUS}${b}`, libelle: t(`botteEnPlus.${b}`), detail: t("botteEnPlusDetail") })),
      ],
      coupBrutal: choix.effets.map((e) => ({ id: `${PREFIXE_EFFET_BRUTAL}${e}`, libelle: t(`coupBrutalEffet.${e}`), detail: t("coupBrutalEffetDetail", { n: choix.maxEffets }) })),
    };
  }, [classes, coupAuBut, bottesEnPlus, crosse, t]);
}
