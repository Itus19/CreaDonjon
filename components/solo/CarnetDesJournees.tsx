"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

/** Redéclaré ici : `PageDuCarnet` (src/server/services/recapitulatif.ts) est 'server-only'. */
interface PageDuCarnet {
  journees: { jour: number; date: string | null; texte: string }[];
  avant: number | null;
}

async function lirePage(campaignId: string, avant: number | null): Promise<PageDuCarnet> {
  const res = await fetch(`/api/campaigns/${campaignId}/solo/carnet${avant === null ? "" : `?avant=${avant}`}`);
  if (!res.ok) throw new Error(`Réponse ${res.status}`);
  return (await res.json()) as PageDuCarnet;
}

/**
 * V4-322 — Les journées du personnage, au-dessus de ses notes : chaque journée
 * finie, racontée par le moteur, la plus récente d'abord. Rien n'est écrit dans
 * le cahier : ces pages se relisent du journal. Lu à l'ouverture du volet et à
 * chaque « plus ancien » (des gestes, docs/CABLAGE.md C1) ; aucun sondage.
 */
export default function CarnetDesJournees({ campaignId }: { campaignId: string }) {
  const t = useTranslations("solo.carnet");
  const [page, setPage] = useState<PageDuCarnet | null>(null);
  const [erreur, setErreur] = useState(false);
  const [enCours, setEnCours] = useState(false);

  useEffect(() => {
    let annule = false;
    lirePage(campaignId, null)
      .then((lue) => {
        if (!annule) setPage(lue);
      })
      .catch((e: unknown) => {
        console.error("Journées du personnage illisibles", e);
        if (!annule) setErreur(true);
      });
    return () => {
      annule = true;
    };
  }, [campaignId]);

  async function plusAncien() {
    if (!page || page.avant === null) return;
    setEnCours(true);
    try {
      const suite = await lirePage(campaignId, page.avant);
      setPage({ journees: [...page.journees, ...suite.journees], avant: suite.avant });
      setErreur(false);
    } catch (e) {
      console.error("Journées plus anciennes illisibles", e);
      setErreur(true);
    } finally {
      setEnCours(false);
    }
  }

  return (
    <details open className="mb-4 rounded-xl border border-edge bg-panel p-3">
      <summary className="cursor-pointer text-sm font-semibold text-ink">{t("titre")}</summary>
      <div className="mt-3 zone-defilante flex max-h-80 flex-col gap-3 overflow-y-auto">
        {!page && !erreur && <p className="text-sm text-ink-muted">{t("chargement")}</p>}
        {page && page.journees.length === 0 && page.avant === null && <p className="text-sm text-ink-muted">{t("vide")}</p>}
        {page?.journees.map((j) => (
          <section key={j.jour} className="flex flex-col gap-1">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{j.date ?? t("jour", { jour: j.jour })}</h3>
            <p className="border-l-2 border-gm pl-3 text-sm leading-relaxed text-ink">{j.texte}</p>
          </section>
        ))}
        {erreur && <p className="text-sm text-ink-muted">{t("erreur")}</p>}
        {page && page.avant !== null && (
          <button
            type="button"
            className="min-h-11 self-start rounded-full border border-edge px-3 text-xs text-ink transition-colors hover:bg-panel-raised disabled:opacity-50 md:min-h-0 md:py-1"
            disabled={enCours}
            onClick={() => void plusAncien()}
          >
            {enCours ? t("chargement") : t("plusAncien")}
          </button>
        )}
      </div>
    </details>
  );
}
