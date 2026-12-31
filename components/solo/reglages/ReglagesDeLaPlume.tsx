"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import Interrupteur from "@/components/rules/Interrupteur";
import CausesDuDetail from "@/components/solo/CausesDuDetail";
import Choix from "./Choix";
import { RECIT_PERSONNES, REGISTRES_DU_RECIT, RICHESSES_DE_LA_PLUME, type RecitPatch, type RecitSettings } from "@/src/core/campaigns/recit";
import { VOIX_ECRITES } from "@/src/core/plume/voix";
import type { apercuDeLaPlume, ReglagesDeLaPlume as Reglages } from "@/src/core/plume/apercu";

/**
 * V4-316 (esquisse A) — Les réglages de la plume du moteur, sous un tour
 * d'exemple récrit à chaque geste. Ils valent à tous les crans du récit.
 */
export default function ReglagesDeLaPlume({ recit, occupe, onChange }: { recit: RecitSettings; occupe: boolean; onChange: (patch: RecitPatch) => void }) {
  const t = useTranslations("partie.plume");
  return (
    <>
      <Apercu recit={recit} />
      <Choix
        libelle={t("registre")}
        options={REGISTRES_DU_RECIT.map((v) => ({ valeur: v, texte: t(`registre_${v}`) }))}
        actuelle={recit.registre_plume}
        aide={t(`registreAide_${recit.registre_plume}`)}
        occupe={occupe}
        onChange={(v) => onChange({ registre_plume: v })}
      />
      <Choix
        libelle={t("richesse")}
        options={RICHESSES_DE_LA_PLUME.map((v) => ({ valeur: v, texte: t(`richesse_${v}`) }))}
        actuelle={recit.richesse_plume}
        aide={t(`richesseAide_${recit.richesse_plume}`)}
        occupe={occupe}
        onChange={(v) => onChange({ richesse_plume: v })}
      />
      <Choix
        libelle={t("personne")}
        options={RECIT_PERSONNES.map((v) => ({ valeur: v, texte: t(`personne_${v}`) }))}
        actuelle={recit.personne}
        aide={t("personneAide")}
        occupe={occupe}
        onChange={(v) => onChange({ personne: v })}
      />
      <Choix
        libelle={t("voix")}
        options={VOIX_ECRITES.map((v) => ({ valeur: v, texte: t(`voix_${v}`) }))}
        actuelle={recit.voix}
        aide={t(`voixAide_${recit.voix}`)}
        occupe={occupe}
        onChange={(v) => onChange({ voix: v })}
      />
      <Interrupteur actif={recit.causes_plume} disabled={occupe} onChange={() => onChange({ causes_plume: !recit.causes_plume })} titre={t("causes")} aide={t("causesAide")} />
    </>
  );
}

/**
 * Le tour d'exemple, écrit dans le navigateur par la vraie plume. Ses tournures
 * pèsent lourd : elles ne se chargent que quand l'exemple approche de l'écran
 * (docs/QUOTAS.md), en un fichier que le navigateur garde.
 */
function Apercu({ recit }: { recit: Reglages }) {
  const t = useTranslations("partie.plume");
  const [boite, setBoite] = useState<HTMLDivElement | null>(null);
  const [ecrire, setEcrire] = useState<{ fn: typeof apercuDeLaPlume } | "echec" | null>(null);

  useEffect(() => {
    if (!boite) return;
    let monte = true;
    const vigie = new IntersectionObserver(
      ([vu]) => {
        if (!vu?.isIntersecting) return;
        vigie.disconnect();
        import("@/src/core/plume/apercu")
          .then((m) => monte && setEcrire({ fn: m.apercuDeLaPlume }))
          .catch((erreur) => {
            console.error("Chargement du tour d'exemple impossible", erreur);
            if (monte) setEcrire("echec");
          });
      },
      { rootMargin: "200px" },
    );
    vigie.observe(boite);
    return () => {
      monte = false;
      vigie.disconnect();
    };
  }, [boite]);

  const { personne, registre_plume, richesse_plume, voix, causes_plume, violence_crue, ton_violence } = recit;
  const exemple = useMemo(
    () => (ecrire && ecrire !== "echec" ? ecrire.fn({ personne, registre_plume, richesse_plume, voix, causes_plume, violence_crue, ton_violence }) : null),
    [ecrire, personne, registre_plume, richesse_plume, voix, causes_plume, violence_crue, ton_violence],
  );

  return (
    <div ref={setBoite} className="flex min-h-32 flex-col gap-2 rounded-md bg-panel-sunken px-3 py-2" aria-live="polite">
      <span className="text-xs text-ink-muted">{t("apercu")}</span>
      {exemple ? (
        <>
          <div className="flex flex-col gap-0.5 border-l-2 border-accent pl-3">
            <p className="text-sm leading-relaxed text-ink">{exemple.scene}</p>
            {exemple.causes.length > 0 && <CausesDuDetail causes={exemple.causes} />}
          </div>
          <p className="text-sm leading-relaxed text-ink">{exemple.combat}</p>
          <p className="text-sm italic leading-relaxed text-ink-soft">
            {`${exemple.replique.qui} : «\u00a0${exemple.replique.texte}\u00a0»${exemple.replique.incise ? ` ${exemple.replique.incise}` : ""}`}
          </p>
        </>
      ) : (
        <p className="text-xs text-ink-muted">{t(ecrire === "echec" ? "apercuEchec" : "apercuAttente")}</p>
      )}
    </div>
  );
}
