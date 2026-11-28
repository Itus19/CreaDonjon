"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import Dropdown from "@/components/shared/Dropdown";
import { commencerPartieAction } from "./actions";

type Moment = "accroche" | "matin" | "midi" | "soir" | "nuit";
const HASARD = "";

/**
 * V3.2-93 — Le lieu, l'heure et l'accroche de la scène d'ouverture. Laissés
 * « au hasard », c'est le moteur qui tire, côté serveur (règle 8) ; l'écran
 * n'envoie que des choix, jamais un résultat.
 */
export default function ChoixOuverture({
  worldSlug,
  lieux,
  accroches,
  accrocheDeLaGraine,
}: {
  worldSlug: string;
  lieux: { id: string; name: string }[];
  accroches: { id: string; titre: string; heure: number }[];
  /** Le titre de l'accroche que la graine désigne ; `null` : partie sans graine, l'accroche se tire au dé. */
  accrocheDeLaGraine: string | null;
}) {
  const t = useTranslations("partie.ouverture");
  const [lieuId, setLieuId] = useState(HASARD);
  const [accrocheId, setAccrocheId] = useState(HASARD);
  const [moment, setMoment] = useState<Moment>("accroche");
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function commencer() {
    setEnvoi(true);
    setErreur(null);
    const res = await commencerPartieAction(worldSlug, { lieuId: lieuId || null, moment, accrocheId: accrocheId || null });
    // Une redirection ne rend rien : seul un refus revient ici.
    if (res?.error) {
      setErreur(res.error);
      setEnvoi(false);
    }
  }

  const hasardAccroche = accrocheDeLaGraine ? t("accrocheGraine", { titre: accrocheDeLaGraine }) : t("hasard");
  return (
    <section className="flex flex-col gap-4 rounded-lg border border-edge bg-panel p-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-base font-semibold text-ink">{t("titre")}</h1>
        <p className="text-sm text-ink-soft">{t("intro")}</p>
      </div>

      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium text-ink">{t("lieu")}</span>
        <Dropdown
          value={lieuId}
          onChange={setLieuId}
          options={[{ value: HASARD, label: lieux.length > 0 ? t("hasard") : t("lieuNeuf") }, ...lieux.map((l) => ({ value: l.id, label: l.name }))]}
          aria-label={t("lieu")}
          size="md"
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium text-ink">{t("accroche")}</span>
        <Dropdown
          value={accrocheId}
          onChange={setAccrocheId}
          options={[{ value: HASARD, label: hasardAccroche }, ...accroches.map((a) => ({ value: a.id, label: a.titre }))]}
          aria-label={t("accroche")}
          size="md"
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium text-ink">{t("moment")}</span>
        <Dropdown
          value={moment}
          onChange={(v) => setMoment(v as Moment)}
          options={(["accroche", "matin", "midi", "soir", "nuit"] as const).map((m) => ({ value: m, label: t(`moments.${m}`) }))}
          aria-label={t("moment")}
          size="md"
        />
      </label>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => void commencer()}
          disabled={envoi}
          className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50"
        >
          {envoi ? t("enCours") : t("commencer")}
        </button>
        {envoi && <span className="text-xs text-ink-muted">{t("attente")}</span>}
      </div>
      {erreur && <p className="text-sm text-danger">{erreur}</p>}
    </section>
  );
}
