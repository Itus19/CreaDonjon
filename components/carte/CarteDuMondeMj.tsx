"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import type { GeneratedWorldBlockData } from "@/src/core/schemas/blocks/generatedWorld";
import type { MapGeometryBlockData } from "@/src/core/schemas/blocks/mapGeometry";
import { mapViewOf } from "@/src/core/worldgen/mapView";
import { etatDuMondeEn } from "@/src/core/worldgen/history/carteADate";
import { mapViewALaDate } from "@/src/core/worldgen/history/mapViewALaDate";
import { couleurDEtat } from "@/lib/carte/dessinCarte";
import type { RetoucheDuMonde } from "@/src/core/schemas/blocks/mapEdits";
import { auGenreDeLHistoire } from "@/src/core/worldgen/cheminsDeLaCarte";
import { retoucherLaGeometrie, retoucherLeMonde } from "@/src/core/worldgen/retouches/monde";
import AtelierDeLaCarte from "@/components/carte/AtelierDeLaCarte";
import { pastille } from "@/components/carte/ReglagesDuPinceau";
import { natDUneCarte } from "@/src/core/worldgen/retouches/reimport";
import ReimporterLaCarte from "@/components/carte/ReimporterLaCarte";
import CarteDuMonde from "@/components/carte/CarteDuMonde";

/**
 * V3.2-142 — toute la carte, pour le MJ, sur la fiche de la frise. Les deux
 * blocs arrivent déjà avec la fiche, réservés au MJ par la RLS : aucune
 * requête de plus.
 *
 * V3.2-198 (esquisse A, choisie le 7 décembre) — la carte à une date : un
 * curseur d'année sous la carte, « Lire » fait défiler les siècles, « Présent »
 * revient à aujourd'hui. Les terres prennent le maître de l'époque de leur
 * ville la plus proche (approximation voulue : la carte ne connaît que les
 * frontières du présent), lu dans le résumé de l'histoire déjà chargé.
 *
 * V5-14 (esquisse R1) — « Carte » ouvre l'atelier du MJ (`AtelierDeLaCarte`) :
 * retoucher le monde, une contrée, une ville.
 *
 * V5-78 — « Carte corrigée » réimporte le fichier d'Azgaar sur ce monde.
 */

/** Les années entre deux images de « Lire », et le temps entre deux images. */
const PAS_DE_LECTURE = 10;
const IMAGE_MS = 160;
/** Les royaumes tombés nommés sous la carte, les plus récents d'abord. */
const TOMBES_MONTRES = 10;

/** `edits` : les retouches rangées avec la carte ; `worldSlug` absent, la carte se regarde sans se retoucher. */
export default function CarteDuMondeMj({ geometry: geometrieRangee, generated: mondeRange, edits: rangees = [], annulable = false, worldSlug }: { geometry: MapGeometryBlockData; generated: GeneratedWorldBlockData; edits?: RetoucheDuMonde[]; /** V5-78 : un réimport peut s'annuler. */ annulable?: boolean; worldSlug?: string }) {
  // V5-14 : la carte se redessine ici, par les mêmes fonctions que le serveur, sans la redemander.
  const [edits, setEdits] = useState(rangees);
  // V5-78 : la carte corrigée que ce MJ vient de réimporter, tant que la page n'est pas rechargée.
  const [corrigee, setCorrigee] = useState<{ tire: GeneratedWorldBlockData; geometrie: MapGeometryBlockData } | null>(null);
  const tire = corrigee?.tire ?? mondeRange;
  const tiree = corrigee?.geometrie ?? geometrieRangee;
  const [peutAnnuler, setPeutAnnuler] = useState(annulable);
  const [outil, setOutil] = useState(false);
  const { carte: generated, orphelines: duMonde, retirees } = useMemo(() => retoucherLeMonde(tire, edits), [tire, edits]);
  const { geometrie: geometry, orphelines: duDessin } = useMemo(() => retoucherLaGeometrie(auGenreDeLHistoire(tiree, tire.world), tire.world, edits), [tiree, tire, edits]);
  const orphelines = useMemo(() => [...new Set([...duMonde, ...duDessin])], [duMonde, duDessin]);
  const t = useTranslations("carteADate");
  const tr = useTranslations("retouches");
  const histoire = generated.history;
  const present = histoire?.presentYear ?? 0;
  const debut = histoire?.startYear ?? present;
  const [annee, setAnnee] = useState(present);
  const [lecture, setLecture] = useState(false);
  // Le dessin suit le curseur sans le freiner : le recalcul de la vue passe après la saisie.
  const anneeDessinee = useDeferredValue(annee);

  const base = useMemo(() => mapViewOf(geometry, generated.world, { kind: "all" }, new Map(generated.places.map((p) => [p.siteId, p.entity.id])), retirees), [geometry, generated, retirees]);
  // V4-266 : au présent libre, une année passée se dessine sur la carte d'origine, où toutes les villes ont leur place.
  const fond = useMemo(() => (generated.world.presentLibre ? mapViewOf(geometry, { ...generated.world, presentLibre: undefined }, { kind: "all" }, new Map(generated.places.map((p) => [p.siteId, p.entity.id]))) : base), [base, geometry, generated]);
  const monde = useMemo(() => (histoire ? etatDuMondeEn(histoire, anneeDessinee) : null), [histoire, anneeDessinee]);
  const view = useMemo(() => {
    if (!histoire || !monde) return base;
    // Au présent, les vraies frontières de la carte, teintées comme les autres années.
    return anneeDessinee >= present ? { ...base, teintes: true } : mapViewALaDate(fond, monde);
  }, [base, fond, histoire, monde, anneeDessinee, present]);

  useEffect(() => {
    if (!lecture) return;
    const id = setInterval(() => {
      setAnnee((a) => {
        const suite = Math.min(present, a + PAS_DE_LECTURE);
        if (suite >= present) setLecture(false);
        return suite;
      });
    }, IMAGE_MS);
    return () => clearInterval(id);
  }, [lecture, present]);

  const lire = () => {
    if (lecture) return setLecture(false);
    if (annee >= present) setAnnee(debut);
    setLecture(true);
  };

  const tombes = monde ? [...monde.tombes].sort((a, b) => b.endYear - a.endYear).slice(0, TOMBES_MONTRES) : [];
  const BOUTON = "min-h-8 rounded-full border border-edge px-3 py-1 text-xs font-medium text-ink-soft transition-colors hover:bg-panel-raised";

  const bascule = worldSlug && (
    <div className="flex flex-wrap items-start gap-2">
      <button type="button" aria-pressed={outil} onClick={() => setOutil(!outil)} className={pastille(outil)}>
        {tr("outil")}
        {edits.length > 0 && ` · ${edits.length}`}
      </button>
      {natDUneCarte(tire.world) && (
        <ReimporterLaCarte
          worldSlug={worldSlug}
          tire={tire}
          geometrie={tiree}
          edits={edits}
          annulable={peutAnnuler}
          onCarte={(c) => {
            setCorrigee({ tire: c.tire, geometrie: c.geometrie });
            setEdits(c.edits);
            setPeutAnnuler(c.annulable);
          }}
        />
      )}
    </div>
  );
  if (worldSlug && outil) {
    return (
      <div className="flex flex-col gap-2">
        {bascule}
        <AtelierDeLaCarte worldSlug={worldSlug} geometry={geometry} view={base} tire={tire} edits={edits} orphelines={orphelines} onEdits={setEdits} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {bascule}
      <div className="h-[28rem]">
        <CarteDuMonde view={view} />
      </div>
      {histoire && monde && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="range"
              min={debut}
              max={present}
              step={1}
              value={annee}
              onChange={(e) => {
                setLecture(false);
                setAnnee(Number(e.target.value));
              }}
              aria-label={t("curseur")}
              aria-valuetext={t("an", { annee })}
              className="min-w-40 flex-1 accent-accent"
            />
            <span className="min-w-[7ch] font-mono text-sm text-ink">{t("an", { annee })}</span>
            <button type="button" onClick={lire} className={BOUTON}>
              {lecture ? t("pause") : t("lire")}
            </button>
            <button
              type="button"
              onClick={() => {
                setLecture(false);
                setAnnee(present);
              }}
              disabled={annee >= present}
              className={`${BOUTON} disabled:opacity-50`}
            >
              {t("present")}
            </button>
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-soft">
            {monde.etats.map((e) => (
              <span key={e.stateId} className="inline-flex items-center gap-1.5">
                <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: couleurDEtat(e.stateId) }} />
                {e.name}
              </span>
            ))}
            {tombes.map((e) => (
              <span key={e.stateId} className="text-ink-muted line-through">
                {t("tombe", { nom: e.name, annee: e.endYear })}
              </span>
            ))}
          </div>
          {annee < present && <p className="text-xs text-ink-muted">{t("approximation")}</p>}
        </>
      )}
    </div>
  );
}
