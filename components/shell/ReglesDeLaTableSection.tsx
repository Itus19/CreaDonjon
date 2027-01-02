"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { ReglesSurLaMachine } from "@/lib/ui/copieDesRegles";
import { useEnLigne } from "./Cote";

/** V5-73 — copier ses règles personnelles de la table vers cette machine. Un formulaire ordinaire : le navigateur passe par la table, puis revient ici. */
export default function ReglesDeLaTableSection({ regles }: { regles: ReglesSurLaMachine }) {
  const t = useTranslations("compte.reglesDeLaTable");
  const enLigne = useEnLigne();
  const [enCours, setEnCours] = useState(false);
  const { issue, jeux } = regles;
  return (
    <>
      <p className="text-sm text-ink-soft">{t("intro")}</p>
      <p className="text-sm text-ink">{jeux.length > 0 ? t("dejaLa", { noms: jeux.join(", ") }) : t("aucune")}</p>
      <form action="/auth/regles" method="post" onSubmit={() => setEnCours(true)} className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <button
          disabled={!enLigne || enCours}
          className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50 motion-reduce:transition-none"
        >
          {t(enCours ? "enCours" : jeux.length > 0 ? "recopier" : "copier")}
        </button>
        {!enLigne && <span className="text-xs text-ink-muted">{t("issues.hors-ligne")}</span>}
      </form>
      {issue && (
        <p role="status" className={`text-sm ${issue.sorte === "faite" ? "text-ink" : "text-danger"}`}>
          {issue.sorte === "faite" ? t(issue.nombre === 0 ? "rienDeNeuf" : "faite", { nombre: issue.nombre }) : t(`issues.${issue.sorte}`)}
          {issue.sorte === "faite" && issue.ecartes > 0 && ` ${t("ecartes", { nombre: issue.ecartes })}`}
        </p>
      )}
      <p className="text-xs text-ink-muted">{t("sensUnique")}</p>
    </>
  );
}
