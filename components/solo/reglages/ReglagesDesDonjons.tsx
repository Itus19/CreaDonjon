"use client";

import { useTranslations } from "next-intl";
import Choix from "./Choix";
import { REGLAGES_PAR_DEFAUT, type ReglagesDuMonde } from "@/src/core/worldgen/reglagesDuMonde";
import { PREREGLAGES_DES_DONJONS, prereglageDesDonjons, REGLAGES_DU_PREREGLAGE } from "@/src/core/worldgen/reglagesDesDonjons";
import { CRANS_DE_LETALITE, CRANS_DE_PROFONDEUR, CRANS_DE_REPEUPLEMENT, CRANS_DES_ENIGMES, CRANS_DES_LIEUX_PROFONDS, CRANS_DU_GRAND_DONJON } from "@/src/core/worldgen/world";

/** V4-359 — les donjons du monde : un choix à trois préréglages, et chaque réglage à part pour qui le veut. */
export default function ReglagesDesDonjons({ valeurs, onChange, occupe }: { valeurs: ReglagesDuMonde; onChange: (patch: ReglagesDuMonde) => void; occupe: boolean }) {
  const t = useTranslations("partie.histoire.donjons");
  const v = { ...REGLAGES_PAR_DEFAUT, ...valeurs };
  const actuel = prereglageDesDonjons(valeurs);
  const options = [...PREREGLAGES_DES_DONJONS, ...(actuel === "sur_mesure" ? (["sur_mesure"] as const) : [])];
  return (
    <>
      <Choix libelle={t("titre")} options={options.map((x) => ({ valeur: x, texte: t(x) }))} actuelle={actuel} aide={t(`${actuel}Aide`)} occupe={occupe} onChange={(p) => p !== "sur_mesure" && onChange(REGLAGES_DU_PREREGLAGE[p])} />
      <details className="rounded-lg border border-edge px-3 py-2">
        <summary className="cursor-pointer text-xs text-ink-muted transition-colors hover:text-ink">{t("detail")}</summary>
        <div className="flex flex-col gap-3 pt-3">
          <Choix libelle={t("profondeur.titre")} options={CRANS_DE_PROFONDEUR.map((x) => ({ valeur: x, texte: t(`profondeur.${x}`) }))} actuelle={v.profondeur} aide={t(`profondeur.${v.profondeur}Aide`)} occupe={occupe} onChange={(profondeur) => onChange({ profondeur })} />
          {v.profondeur !== "plats" && (
            <Choix libelle={t("lieuxProfonds.titre")} options={CRANS_DES_LIEUX_PROFONDS.map((x) => ({ valeur: x, texte: t(`lieuxProfonds.${x}`) }))} actuelle={v.lieuxProfonds} aide={t(`lieuxProfonds.${v.lieuxProfonds}Aide`)} occupe={occupe} onChange={(lieuxProfonds) => onChange({ lieuxProfonds })} />
          )}
          <Choix libelle={t("letalite.titre")} options={CRANS_DE_LETALITE.map((x) => ({ valeur: x, texte: t(`letalite.${x}`) }))} actuelle={v.letalite} aide={t(`letalite.${v.letalite}Aide`)} occupe={occupe} onChange={(letalite) => onChange({ letalite })} />
          <Choix libelle={t("enigmes.titre")} options={CRANS_DES_ENIGMES.map((x) => ({ valeur: x, texte: t(`enigmes.${x}`) }))} actuelle={v.enigmes} aide={t(`enigmes.${v.enigmes}Aide`)} occupe={occupe} onChange={(enigmes) => onChange({ enigmes })} />
          <Choix libelle={t("repeuplement.titre")} options={CRANS_DE_REPEUPLEMENT.map((x) => ({ valeur: x, texte: t(`repeuplement.${x}`) }))} actuelle={v.repeuplement} aide={t(`repeuplement.${v.repeuplement}Aide`)} occupe={occupe} onChange={(repeuplement) => onChange({ repeuplement })} />
          <Choix libelle={t("grandDonjon.titre")} options={CRANS_DU_GRAND_DONJON.map((x) => ({ valeur: x, texte: t(`grandDonjon.${x}`) }))} actuelle={v.grandDonjon} aide={t(`grandDonjon.${v.grandDonjon}Aide`)} occupe={occupe} onChange={(grandDonjon) => onChange({ grandDonjon })} />
        </div>
      </details>
    </>
  );
}
