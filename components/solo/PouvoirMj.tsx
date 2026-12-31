"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import FenetreDuPouvoir from "@/components/solo/TableauDuPouvoir";

/** V4-300 — pour le MJ : qui règne ici, ses lois, ce qu'on lui demande et lui conteste. En lecture, lu au clic. */
export default function PouvoirMj({ campaignId }: { campaignId: string }) {
  const t = useTranslations("solo.tableau");
  const [ouvert, setOuvert] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{t("mj")}</span>
      <button type="button" onClick={() => setOuvert(true)} className="self-start rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised">{t("mjOuvrir")}</button>
      {ouvert && <FenetreDuPouvoir url={`/api/solo/pouvoir?campaignId=${encodeURIComponent(campaignId)}`} lecture onFermer={() => setOuvert(false)} />}
    </div>
  );
}
