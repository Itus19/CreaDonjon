"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import RangeeDAction, { PastilleDeChoix } from "@/components/shell/initiative/RangeeDAction";
import { LUMIERES_DES_CREATURES, lireMarqueDeLumiere, lumiereDeLObjet, marqueDeLumiere, sansMarquesDeLumiere } from "@/src/core/rules/lumieres";

/**
 * V4-187, sur la rangée commune depuis V4-206 — la lumière que tient une créature sans fiche (un gobelin, un garde
 * du bestiaire) : « Allumer ▸ » propose Torche, Lanterne à capuchon, Bougie, « Éteindre » la retire. Sans dépenser
 * d'action (le MJ corrige). La lumière est une marque `lumiere:<clé>` sur la ligne de combat : la vue la lit, la
 * Bourrasque souffle une flamme nue.
 */
export default function LumiereDeLaCreature({ conditions, occupe, permis, onChanger }: { conditions: readonly string[]; occupe: boolean; permis: boolean; onChanger: (conditions: string[]) => void }) {
  const t = useTranslations("voletCombat.lumiere");
  const [ouvert, setOuvert] = useState(false);
  const allumee = conditions.map((c) => lireMarqueDeLumiere(c)).find((m) => m !== null) ?? null;
  const sansLumiere = sansMarquesDeLumiere(conditions);
  const portees = (cle: (typeof LUMIERES_DES_CREATURES)[number]) => {
    const l = lumiereDeLObjet(cle);
    return l ? t("choix", { nom: t(`nom.${cle}`), vive: l.vive.toLocaleString("fr-FR"), faible: l.faible.toLocaleString("fr-FR") }) : null;
  };
  const inactif = occupe || !permis;

  return (
    <ul>
      <RangeeDAction
        nom={t("titre")}
        detail={allumee ? t(`nom.${allumee.lumiere.cle}`) : t("aucune")}
        boutons={[allumee ? { libelle: t("eteindre"), onClick: () => onChanger(sansLumiere), inactif } : { libelle: <>{t("allumer")} ▸</>, onClick: () => setOuvert((o) => !o), inactif, deplie: ouvert }]}
        titreDuChoix={t("laquelle")}
      >
        {ouvert && !allumee && (
          <div className="flex flex-wrap gap-1.5">
            {LUMIERES_DES_CREATURES.map((cle) => {
              const libelle = portees(cle);
              return (
                libelle && (
                  <PastilleDeChoix
                    key={cle}
                    inactif={inactif}
                    onClick={() => {
                      setOuvert(false);
                      onChanger([...sansLumiere, marqueDeLumiere(cle)]);
                    }}
                  >
                    {libelle}
                  </PastilleDeChoix>
                )
              );
            })}
          </div>
        )}
      </RangeeDAction>
    </ul>
  );
}
