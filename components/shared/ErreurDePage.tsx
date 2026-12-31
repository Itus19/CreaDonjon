"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";

/**
 * V6-18 — le contenu commun des `error.tsx` : une page qui échoue le dit et
 * propose de réessayer, sans perdre la coquille autour d'elle.
 */
export default function ErreurDePage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations("erreurDePage");
  useEffect(() => {
    console.error("Page non affichée", error);
  }, [error]);
  return (
    <div role="alert" className="m-auto flex max-w-sm flex-col items-center gap-3 rounded-2xl border border-edge bg-panel p-6 text-center">
      <p className="text-sm font-semibold text-ink">{t("titre")}</p>
      <p className="text-sm text-ink-muted">{t("aide")}</p>
      <button type="button" onClick={reset} className="rounded-full bg-accent px-4 py-1.5 text-sm font-medium text-accent-ink transition-opacity hover:opacity-90">
        {t("reessayer")}
      </button>
    </div>
  );
}
