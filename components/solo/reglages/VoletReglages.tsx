"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import ReglagesDuMonde from "./ReglagesDuMonde";
import type { ReglagesDuMonde as Reglages } from "@/src/core/worldgen/reglagesDuMonde";
import ReglagesPartie, { Section, type ValeursReglagesPartie } from "./ReglagesPartie";
import { enregistrerReglagesTable } from "@/lib/ui/reglesActives";
import { useSoloContexte } from "@/components/solo/SoloContexte";
import { iaPropose, mergeRecit } from "@/src/core/campaigns/recit";
import type { CampaignTableSettingsPatch } from "@/src/core/campaigns/tableSettings";

/** Ce que le volet lit sans le changer : la graine et le monde de départ (V3.2-89, 90). */
export interface LectureReglages {
  graine: number;
  copie: boolean;
  /** V4-277 : ce que l'histoire du monde simule ; `null` pour un monde sans carte. */
  histoire: Reglages | null;
  /** V5-28 : des règles sans classes, où l'âge peut user le corps. */
  sansClasses: boolean;
}

/**
 * V3.2-105 — Le volet « Réglages » de l'écran solo : le même composant que
 * l'écran « Nouvelle partie », chaque geste enregistré par la route des
 * réglages de table (Zod, aucune migration). La consigne de narration se
 * relit à chaque tour : un changement vaut dès le tour suivant. Un échec
 * remet la valeur d'avant et le dit.
 */
export default function VoletReglages({ campaignId, worldSlug, initial, lecture }: { campaignId: string; worldSlug: string; initial: ValeursReglagesPartie; lecture: LectureReglages }) {
  const t = useTranslations("partie");
  const [valeurs, setValeurs] = useState(initial);
  const [occupe, setOccupe] = useState(false);
  const [etat, setEtat] = useState<"rien" | "enregistre" | string>("rien");
  const [histoire, setHistoire] = useState(lecture.histoire);
  const [copiee, setCopiee] = useState(false);
  const { definirIaClasse } = useSoloContexte();

  async function changer(patch: CampaignTableSettingsPatch) {
    const avant = valeurs;
    setValeurs({
      recit: mergeRecit(valeurs.recit, patch.recit),
      solo_show_outcome: patch.solo_show_outcome ?? valeurs.solo_show_outcome,
      solo_permadeath: patch.solo_permadeath ?? valeurs.solo_permadeath,
      solo_hunger_thirst: patch.solo_hunger_thirst ?? valeurs.solo_hunger_thirst,
      solo_lifestyle: patch.solo_lifestyle !== undefined ? patch.solo_lifestyle : valeurs.solo_lifestyle,
      solo_costly_components: patch.solo_costly_components ?? valeurs.solo_costly_components,
      solo_intrigue_density: patch.solo_intrigue_density ?? valeurs.solo_intrigue_density,
      solo_destiny: patch.solo_destiny ?? valeurs.solo_destiny,
      solo_road_danger: patch.solo_road_danger ?? valeurs.solo_road_danger,
      harmonisation: patch.harmonisation !== undefined ? patch.harmonisation : valeurs.harmonisation,
      aging: patch.aging ?? valeurs.aging,
      gods: patch.gods ?? valeurs.gods,
    });
    setOccupe(true);
    const echec = await enregistrerReglagesTable(campaignId, patch, t("volet.erreur"));
    setOccupe(false);
    if (echec) {
      setValeurs(avant);
      setEtat(echec);
      return;
    }
    setEtat("enregistre");
    // V4-25 : la barre d'intention demande elle-même le test dès que l'IA ne fait plus que conter.
    if (patch.recit) definirIaClasse(iaPropose(mergeRecit(avant.recit, patch.recit)));
  }

  /** V4-277 : vaut dès l'année suivante de l'histoire ; un échec remet la valeur d'avant et le dit. */
  async function changerLHistoire(patch: Reglages) {
    const avant = histoire;
    setHistoire({ ...avant, ...patch });
    setOccupe(true);
    let echec: string | null = null;
    try {
      const res = await fetch(`/api/worlds/${worldSlug}/reglages-du-monde`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) });
      if (!res.ok) echec = ((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? t("volet.erreur");
    } catch (e) {
      console.error("Enregistrement des réglages du monde impossible", e);
      echec = t("volet.erreur");
    }
    setOccupe(false);
    if (echec) setHistoire(avant);
    setEtat(echec ?? "enregistre");
  }

  async function copierGraine() {
    try {
      await navigator.clipboard.writeText(String(lecture.graine));
      setCopiee(true);
    } catch (e) {
      console.error("Copie de la graine impossible", e);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold text-ink">{t("volet.titre")}</h2>
        {etat === "enregistre" && <span className="text-xs text-ink-muted">{t("volet.enregistre")}</span>}
      </div>
      {etat !== "rien" && etat !== "enregistre" && (
        <p role="alert" className="text-xs text-danger">
          {etat}
        </p>
      )}
      <ReglagesPartie
        valeurs={valeurs}
        onChange={(p) => void changer(p)}
        occupe={occupe}
        sansClasses={lecture.sansClasses}
        avant={
          histoire && (
            <Section titre={t("histoire.titre")} aide={t("histoire.aideEnCours")}>
              <ReglagesDuMonde valeurs={histoire} occupe={occupe} onChange={(p) => void changerLHistoire(p)} />
            </Section>
          )
        }
        lectureSeule={
          <dl className="flex flex-col gap-2 text-sm">
            <div className="flex flex-col">
              <dt className="text-xs text-ink-muted">{t("monde.source")}</dt>
              <dd className="text-ink">{lecture.copie ? t("monde.sourceCopie") : t("monde.sourceVierge")}</dd>
            </div>
            {lecture.graine > 0 && (
              <div className="flex flex-col">
                <dt className="text-xs text-ink-muted">{t("monde.graine")}</dt>
                <dd className="flex items-center gap-2">
                  <span className="tabular-nums text-ink">{lecture.graine}</span>
                  <button type="button" onClick={() => void copierGraine()} className="rounded-full border border-edge px-2 py-0.5 text-xs text-ink transition-colors hover:bg-panel-raised">
                    {copiee ? t("monde.copie") : t("monde.copier")}
                  </button>
                </dd>
              </div>
            )}
          </dl>
        }
      />
    </div>
  );
}
