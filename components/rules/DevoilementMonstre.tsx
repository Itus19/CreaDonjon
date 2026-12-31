"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import Checkbox from "@/components/shared/Checkbox";
import { HISTOIRE_MAX, type Devoilement } from "@/src/core/rules/monstresDevoiles";

/**
 * V4-463 — sur la fiche d'un monstre, côté MJ : ce que la table en voit. Une
 * case cochée part tout de suite ; l'histoire part quand on quitte le champ.
 */
export default function DevoilementMonstre({ worldSlug, entryKey, initial }: { worldSlug: string; entryKey: string; initial: Devoilement }) {
  const t = useTranslations("regles.devoilement");
  const [valeur, setValeur] = useState(initial);
  const [envoye, setEnvoye] = useState(initial);
  const [etat, setEtat] = useState<"" | "enregistre" | "erreur">("");

  async function enregistrer(suivante: Devoilement) {
    setValeur(suivante);
    setEtat("");
    const res = await fetch(`/api/worlds/${worldSlug}/regles/${entryKey}/devoilement`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(suivante),
    }).catch(() => null);
    if (res?.ok) setEnvoye(suivante);
    // Un refus ne laisse jamais une case affichée autrement qu'elle n'est gardée.
    else setValeur({ ...envoye, texte: suivante.texte });
    setEtat(res?.ok ? "enregistre" : "erreur");
  }

  return (
    <section aria-label={t("titre")} className="flex flex-col gap-2 rounded-lg border border-edge p-3">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{t("titre")}</h2>
      <div className="flex flex-wrap gap-4 text-sm text-ink">
        <Checkbox label={t("histoire")} checked={valeur.histoire} onChange={() => void enregistrer({ ...valeur, histoire: !valeur.histoire })} />
        <Checkbox label={t("fiche")} checked={valeur.fiche} onChange={() => void enregistrer({ ...valeur, fiche: !valeur.fiche })} />
      </div>
      <textarea
        value={valeur.texte}
        maxLength={HISTOIRE_MAX}
        rows={4}
        aria-label={t("texte")}
        placeholder={t("texte")}
        onChange={(e) => setValeur({ ...valeur, texte: e.target.value })}
        onBlur={() => {
          if (valeur.texte !== envoye.texte) void enregistrer(valeur);
        }}
        className="w-full rounded-md border border-edge bg-transparent px-2.5 py-1.5 text-sm text-ink outline-none placeholder:text-ink-muted"
      />
      <p role="status" className={`text-xs ${etat === "erreur" ? "text-danger" : "text-ink-muted"}`}>
        {etat === "erreur" ? t("erreur") : etat === "enregistre" ? t("enregistre") : valeur.fiche || (valeur.histoire && valeur.texte.trim()) ? t("visible") : t("cache")}
      </p>
    </section>
  );
}
