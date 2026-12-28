"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import RangeeDAction, { PASTILLE_DE_CHOIX } from "@/components/shell/initiative/RangeeDAction";
import { LUMIERES_DES_CREATURES, lireMarqueDeLumiere, lumiereDeLObjet, marqueDeLumiere, sansMarquesDeLumiere } from "@/src/core/rules/lumieres";

/**
 * V4-187 (esquisse A, choix de l'auteur) — la lumière que tient une créature
 * sans fiche (un gobelin, un garde du bestiaire) : une rangée « Lumière » dans
 * son panneau (V4-206). « Allumer ▸ » déplie Torche, Lanterne à capuchon, Bougie ; en
 * choisir une l'allume sans dépenser d'action (le MJ corrige), « Éteindre »
 * l'enlève. La lumière est une marque `lumiere:<clé>` sur la ligne de
 * combat : la vue la lit, la Bourrasque souffle une flamme nue.
 */
export default function LumiereDeLaCreature({ conditions, occupe, permis, onChanger }: { conditions: readonly string[]; occupe: boolean; permis: boolean; onChanger: (conditions: string[]) => void }) {
  const t = useTranslations("voletCombat.lumiere");
  const [menu, setMenu] = useState(false);
  const allumee = conditions.map((c) => lireMarqueDeLumiere(c)).find((m) => m !== null) ?? null;
  const sansLumiere = sansMarquesDeLumiere(conditions);
  const metres = (m: number) => m.toLocaleString("fr-FR");

  const decrire = (cle: (typeof LUMIERES_DES_CREATURES)[number]) => {
    const l = lumiereDeLObjet(cle);
    return l ? t("choix", { nom: t(`nom.${cle}`), vive: metres(l.vive), faible: metres(l.faible) }) : null;
  };

  return (
    <ul className="shrink-0">
      <RangeeDAction
        nom={t("titre")}
        detail={allumee ? t(`nom.${allumee.lumiere.cle}`) : t("aucune")}
        boutons={[
          allumee
            ? { libelle: t("eteindreVerbe"), onClick: () => onChanger(sansLumiere), inactif: occupe || !permis, aria: t("eteindre", { nom: t(`nom.${allumee.lumiere.cle}`) }) }
            : { libelle: <>{t("allumer")} ▸</>, onClick: () => setMenu((m) => !m), inactif: occupe || !permis, deplie: menu },
        ]}
        titreDuChoix={t("quelle")}
      >
        {menu && !allumee && (
          <div className="flex flex-wrap gap-1.5">
            {LUMIERES_DES_CREATURES.map((cle) => {
              const libelle = decrire(cle);
              return libelle === null ? null : (
                <button
                  key={cle}
                  type="button"
                  disabled={occupe}
                  onClick={() => {
                    setMenu(false);
                    onChanger([...sansLumiere, marqueDeLumiere(cle)]);
                  }}
                  className={PASTILLE_DE_CHOIX}
                >
                  {libelle}
                </button>
              );
            })}
          </div>
        )}
      </RangeeDAction>
    </ul>
  );
}
