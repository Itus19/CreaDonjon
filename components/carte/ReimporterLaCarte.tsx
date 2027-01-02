"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { GeneratedWorldBlockData } from "@/src/core/schemas/blocks/generatedWorld";
import type { MapGeometryBlockData } from "@/src/core/schemas/blocks/mapGeometry";
import type { RetoucheDuMonde } from "@/src/core/schemas/blocks/mapEdits";
import { annulerLeReimport, reimporterLaCarte, type CarteNouvelle, type Ecarts } from "@/src/core/worldgen/retouches/reimport";
import { annulerLeDernierReimport, reimporter } from "@/lib/carte/retouchesApi";
import { pastille } from "@/components/carte/ReglagesDuPinceau";

/** Les noms montrés par ligne ; au-delà, le nombre suffit. */
const NOMS_MONTRES = 12;

type Etat =
  | { type: "attente" }
  | { type: "lecture" }
  | { type: "message"; texte: string; echec?: true }
  | { type: "apercu"; nouvelle: CarteNouvelle; ecarts: Ecarts };

/**
 * V5-78 — une carte corrigée dans Azgaar revient sur ce monde. La forme est
 * l'outil du MJ hors combat (specs/grammaire-des-mecaniques.md) : une pastille,
 * un panneau, ce qui va changer, puis la confirmation. Le fichier se lit ici
 * (ADR 0109) et l'aperçu se calcule par la même fonction que le serveur, qui
 * recalcule tout ; rien n'est envoyé avant « Réimporter ».
 */
export default function ReimporterLaCarte({ worldSlug, tire, geometrie, edits, annulable, onCarte }: { worldSlug: string; tire: GeneratedWorldBlockData; geometrie: MapGeometryBlockData; edits: RetoucheDuMonde[]; annulable: boolean; onCarte: (c: { tire: GeneratedWorldBlockData; geometrie: MapGeometryBlockData; edits: RetoucheDuMonde[]; annulable: boolean }) => void }) {
  const t = useTranslations("retouches.reimport");
  const tr = useTranslations("retouches");
  const [ouvert, setOuvert] = useState(false);
  const [etat, setEtat] = useState<Etat>({ type: "attente" });
  const [envoi, setEnvoi] = useState<"reimport" | "annulation" | null>(null);
  const choix = useRef<HTMLInputElement>(null);

  const comparer = (nouvelle: CarteNouvelle) => reimporterLaCarte({ tire, geometrie, edits, nouvelle, jour: 0, annee: tire.world.presentYear });

  const lire = async (fichier: File) => {
    setEtat({ type: "lecture" });
    try {
      const { lireLaCarteNouvelle } = await import("@/src/core/worldgen/azgaar/carteNouvelle");
      const nouvelle = lireLaCarteNouvelle(JSON.parse(await fichier.text()));
      if (!nouvelle) return setEtat({ type: "message", texte: t("illisible"), echec: true });
      const r = comparer(nouvelle);
      if (!r.ok) return setEtat({ type: "message", texte: t("autreCarte", { reconnues: r.reconnues, villes: r.villes }), echec: true });
      setEtat(r.identique ? { type: "message", texte: t("rien") } : { type: "apercu", nouvelle, ecarts: r.ecarts });
    } catch (e) {
      console.error("Carte corrigée illisible", e);
      setEtat({ type: "message", texte: t("illisible"), echec: true });
    }
  };

  const confirmer = async (nouvelle: CarteNouvelle) => {
    setEnvoi("reimport");
    const r = await reimporter(worldSlug, nouvelle);
    setEnvoi(null);
    if (!r.ok) return setEtat({ type: "message", texte: r.message ?? tr("echec"), echec: true });
    const ici = comparer(nouvelle);
    if (ici.ok && !r.corps.identique) onCarte({ tire: ici.tire, geometrie: ici.geometrie, edits: r.corps.monde, annulable: true });
    setEtat({ type: "message", texte: t(r.corps.identique ? "rien" : "fait") });
  };

  const annuler = async () => {
    setEnvoi("annulation");
    const r = await annulerLeDernierReimport(worldSlug);
    setEnvoi(null);
    if (!r.ok) return setEtat({ type: "message", texte: r.message ?? tr("echec"), echec: true });
    const avant = annulerLeReimport({ tire, edits, avant: r.corps.avant });
    onCarte({ tire: avant.tire, geometrie: avant.geometrie, edits: r.corps.monde, annulable: false });
    setEtat({ type: "message", texte: t("annule") });
  };

  const bascule = (
    <button type="button" aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)} className={pastille(ouvert)}>
      {t("ouvrir")}
    </button>
  );
  if (!ouvert) return bascule;

  const occupe = envoi !== null || etat.type === "lecture";
  return (
    <>
      {bascule}
      <section aria-label={t("titre")} className="flex w-full flex-col gap-3 rounded-lg border border-edge bg-panel p-3">
        <div>
          <h3 className="text-sm font-medium text-ink">{t("titre")}</h3>
          <p className="text-xs text-ink-soft">{t("aide")}</p>
        </div>
        <input
          ref={choix}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const fichier = e.target.files?.[0];
            // Vidé : rechoisir le même fichier, corrigé entre-temps, le relit.
            e.target.value = "";
            if (fichier) void lire(fichier);
          }}
        />
        <div role="status" aria-live="polite" className="contents">
          {etat.type === "lecture" && <p className="text-sm text-ink-soft">{t("lecture")}</p>}
          {etat.type === "message" && <p className={`text-sm ${etat.echec ? "text-amber-500" : "text-ink"}`}>{etat.texte}</p>}
          {etat.type === "apercu" && <CeQuiChange ecarts={etat.ecarts} />}
        </div>
        <div className="flex flex-wrap gap-2">
          {etat.type === "apercu" && (
            <button type="button" disabled={occupe} onClick={() => void confirmer(etat.nouvelle)} className={pastille(true)}>
              {t(envoi === "reimport" ? "envoi" : "confirmer")}
            </button>
          )}
          <button type="button" disabled={occupe} onClick={() => choix.current?.click()} className={pastille(false)}>
            {t(etat.type === "apercu" ? "autreFichier" : "fichier")}
          </button>
          {annulable && etat.type !== "apercu" && (
            <button type="button" disabled={occupe} onClick={() => void annuler()} className={pastille(false)}>
              {t(envoi === "annulation" ? "annulation" : "annuler")}
            </button>
          )}
          <button
            type="button"
            disabled={envoi !== null}
            onClick={() => {
              setOuvert(false);
              setEtat({ type: "attente" });
            }}
            className={pastille(false)}
          >
            {t("fermer")}
          </button>
        </div>
      </section>
    </>
  );
}

function CeQuiChange({ ecarts }: { ecarts: Ecarts }) {
  const t = useTranslations("retouches.reimport");
  const lignes = [
    ["retirees", ecarts.retirees.map((v) => v.nom)],
    ["ajoutees", ecarts.ajoutees.map((v) => v.nom)],
    ["revenues", ecarts.revenues.map((v) => v.nom)],
    ["deplacees", ecarts.deplacees.map((v) => t("deplacee", { nom: v.nom, km: Math.round(v.km) }))],
    ["renommees", ecarts.renommees.map((v) => t("renommee", { avant: v.avant, nom: v.nom }))],
  ] as const;
  const quelqueChose = lignes.some(([, noms]) => noms.length > 0) || ecarts.terres > 0;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs font-medium text-ink-soft">{t("change")}</p>
      <ul className="flex flex-col gap-1.5">
        {lignes.map(
          ([cle, noms]) =>
            noms.length > 0 && (
              <li key={cle}>
                <p className="text-sm text-ink">{t(cle, { n: noms.length })}</p>
                <p className="text-xs text-ink-soft">
                  {noms.slice(0, NOMS_MONTRES).join(", ")}
                  {noms.length > NOMS_MONTRES && ` ${t("reste", { n: noms.length - NOMS_MONTRES })}`}
                </p>
              </li>
            )
        )}
        {ecarts.terres > 0 && <li className="text-sm text-ink">{t("terres", { n: ecarts.terres })}</li>}
        {!quelqueChose && <li className="text-sm text-ink">{t("dessin")}</li>}
      </ul>
      {ecarts.orphelines.length > 0 && <p className="text-sm text-amber-500">{t("orphelines", { n: ecarts.orphelines.length })}</p>}
      <p className="text-xs text-ink-soft">{t("garde")}</p>
    </div>
  );
}
