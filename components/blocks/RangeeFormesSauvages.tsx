"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { posterActionFiche } from "@/lib/ui/ficheDesApi";
import { ErreurLancer } from "@/lib/ui/outilDes";
import type { VueFormeSauvage } from "@/src/server/services/formesSauvagesALaTable";

const ETIQUETTE = "text-xs font-bold uppercase tracking-widest text-ink-muted";

/** « 1/4 », « 1/2 », « 1 » : le FP comme l'écrit le SRD. */
function fp(n: number): string {
  return n === 0.25 ? "1/4" : n === 0.5 ? "1/2" : n === 0.125 ? "1/8" : String(n);
}

/**
 * V4-167 (esquisse 1A) — la rangée des formes connues, sur la carte de Forme
 * sauvage : une pastille par forme (allumée : celle que « Se transformer »
 * prendra), une croix pour l'échanger (permise après un repos long), et
 * « + Ajouter une forme » qui lit, au toucher seulement, les Bêtes permises.
 * Coût : une lecture à l'affichage de la carte (formes connues), une au
 * toucher de l'ajout (le catalogue des Bêtes), une écriture par changement.
 */
export default function RangeeFormesSauvages(p: {
  entityId: string;
  campaignId: string;
  choisie: string | null;
  onChoisir: (cle: string | null) => void;
  /** Les formes connues relues : le panneau allume la première tant qu'aucune n'est choisie. */
  onConnues: (cles: string[]) => void;
}) {
  const t = useTranslations("fiche.activation");
  const [vue, setVue] = useState<VueFormeSauvage | "chargement" | null>("chargement");
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const { entityId, campaignId, onConnues, onChoisir } = p;

  async function lire(permises: boolean) {
    try {
      const v = await posterActionFiche<VueFormeSauvage>(entityId, "wild-shape", { geste: "lire", campaignId, permises }, t("erreur"));
      setVue(v);
      onConnues(v.connues.map((f) => f.key));
      return v;
    } catch (e) {
      setErreur(e instanceof ErreurLancer ? e.message : t("erreur"));
      if (!(e instanceof ErreurLancer)) console.error("Formes connues non lues", e);
      setVue(null);
      return null;
    }
  }

  // Une lecture par carte affichée : la campagne ou la fiche qui change la relancent.
  useEffect(() => {
    let annule = false;
    posterActionFiche<VueFormeSauvage>(entityId, "wild-shape", { geste: "lire", campaignId, permises: false }, t("erreur"))
      .then((v) => {
        if (annule) return;
        setVue(v);
        onConnues(v.connues.map((f) => f.key));
      })
      .catch((e: unknown) => {
        if (annule) return;
        setErreur(e instanceof ErreurLancer ? e.message : t("erreur"));
        if (!(e instanceof ErreurLancer)) console.error("Formes connues non lues", e);
        setVue(null);
      });
    return () => {
      annule = true;
    };
    // `onConnues` change à chaque rendu du panneau : il ne doit pas relancer la lecture.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entityId, campaignId, t]);

  async function changer(geste: "ajouter" | "retirer", cle: string) {
    setEnvoi(true);
    setErreur(null);
    try {
      await posterActionFiche(entityId, "wild-shape", { geste, campaignId, cle }, t("erreur"));
      if (geste === "retirer" && p.choisie === cle) onChoisir(null);
      await lire(false);
    } catch (e) {
      setErreur(e instanceof ErreurLancer ? e.message : t("erreur"));
      if (!(e instanceof ErreurLancer)) console.error("Forme connue non changée", e);
    } finally {
      setEnvoi(false);
    }
  }

  if (vue === "chargement") return <p className="text-xs text-ink-muted">{t("chargementFormes")}</p>;
  if (vue === null) return erreur ? <p className="text-xs text-danger">{erreur}</p> : null;

  const allumee = p.choisie ?? vue.connues[0]?.key ?? null;
  return (
    <div className="flex flex-col gap-1">
      <span className={ETIQUETTE}>{t("formesConnues", { n: vue.connues.length, max: vue.max, fp: fp(vue.frMax), vol: vue.vol ? "oui" : "non" })}</span>
      {vue.connues.length === 0 && <p className="text-xs text-ink-muted">{t("aucuneFormeConnue")}</p>}
      <div className="flex flex-wrap items-center gap-1" role="group" aria-label={t("formesConnues", { n: vue.connues.length, max: vue.max, fp: fp(vue.frMax), vol: vue.vol ? "oui" : "non" })}>
        {vue.connues.map((f) => (
          <span key={f.key} className={`inline-flex min-h-11 items-center rounded-full border text-xs ${allumee === f.key ? "border-accent text-accent" : "border-edge text-ink-muted"}`}>
            <button type="button" aria-pressed={allumee === f.key} onClick={() => onChoisir(f.key)} className="py-1 pl-3 pr-1">
              {f.name}
            </button>
            <button
              type="button"
              disabled={!vue.retraitPermis || envoi}
              title={vue.retraitPermis ? undefined : t("retraitApresRepos")}
              aria-label={t("retirerForme", { nom: f.name })}
              onClick={() => void changer("retirer", f.key)}
              className="px-2 py-1 disabled:opacity-40"
            >
              ×
            </button>
          </span>
        ))}
        {vue.connues.length < vue.max &&
          (vue.permises === null ? (
            <button
              type="button"
              disabled={envoi}
              onClick={() => void lire(true)}
              className="min-h-11 rounded-full border border-dashed border-edge px-3 py-1 text-xs text-ink-muted hover:bg-panel-raised disabled:opacity-50"
            >
              {t("ajouterForme")}
            </button>
          ) : vue.permises.length === 0 ? (
            <span className="text-xs text-ink-muted">{t("aucuneBete")}</span>
          ) : (
            <select
              aria-label={t("choisirBete")}
              value=""
              disabled={envoi}
              onChange={(e) => e.target.value !== "" && void changer("ajouter", e.target.value)}
              className="min-h-11 rounded-full border border-dashed border-edge bg-panel px-3 py-1 text-xs text-ink-muted"
            >
              <option value="">{t("choisirBete")}</option>
              {vue.permises.map((b) => (
                <option key={b.key} value={b.key}>
                  {b.name}
                </option>
              ))}
            </select>
          ))}
      </div>
      {erreur && <p className="text-xs text-danger">{erreur}</p>}
    </div>
  );
}
