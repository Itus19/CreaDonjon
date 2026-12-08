"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { FilItem, SceneView } from "@/lib/solo/types";
import { enDeuxPromesses } from "@/lib/solo/tourEnDeuxTemps";

type Offre = Extract<FilItem, { kind: "quest_offer" }>;

/** Ce qu'il faut pour jouer la réponse comme un tour (`POST /api/solo/tour`). */
export interface ContexteReponseQuete {
  worldSlug: string;
  campaignId: string;
  entityId: string;
}

/**
 * V3.2-94 (ADR 0128) — la carte d'une quête qu'un PNJ confie, dans le fil :
 * son titre, son donneur, ses étapes et ce que le moteur a chiffré (l'XP).
 * « Accepter » et « Refuser » jouent un tour, comme si la personne avait
 * écrit la phrase : la réponse entre au journal, la narration la raconte, et
 * « Annuler ce tour » la défait. Écrire « j'accepte » fait la même chose.
 * Une fois répondue, la carte garde sa réponse en pastille.
 */
export default function CarteQuete({ item, reponse, onRepondu }: { item: Offre; reponse: ContexteReponseQuete | null; onRepondu: (scene: SceneView | null) => void }) {
  const t = useTranslations("solo.offreQuete");
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function repondre(decision: "accept" | "refuse") {
    if (!reponse) return;
    setBusy(true);
    setErreur(null);
    try {
      const res = await fetch("/api/solo/tour", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entityId: reponse.entityId,
          campaignId: reponse.campaignId,
          worldSlug: reponse.worldSlug,
          text: decision === "accept" ? t("phraseAccepter", { titre: item.title }) : t("phraseRefuser", { titre: item.title }),
          // La personne a déjà décidé : aucun classement de la phrase, aucun jet.
          corrected: true,
          choice: { kind: "free" },
          questAnswer: { blockId: item.blockId, decision },
        }),
      });
      if (!res.ok) {
        const corps: unknown = await res.json().catch(() => null);
        setErreur(corps && typeof corps === "object" && typeof (corps as { error?: unknown }).error === "string" ? (corps as { error: string }).error : t("erreur"));
        return;
      }
      // Acceptée, la réponse porte la scène : l'écran relit la colonne Quêtes par le même chemin qu'un changement de scène (docs/CABLAGE.md C5).
      // V3.2-273 (ADR 0146) : la réponse jouée d'abord, puis le récit ; le fil est relu à chacun des deux temps.
      const { tour, recit } = await enDeuxPromesses<{ scene?: SceneView }>(res);
      onRepondu(tour.scene ?? null);
      const suite = await recit;
      if (suite !== null) onRepondu(suite.scene ?? null);
    } catch (e) {
      console.error("Réponse à l'offre de quête en échec", e);
      setErreur(t("erreur"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label={t("aria", { titre: item.title })} className="flex flex-col gap-2 rounded-md border border-accent bg-panel-raised px-3 py-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex flex-col">
          <span className="text-xs font-semibold uppercase tracking-wide text-accent">{t("titre")}</span>
          <span className="text-sm font-medium text-ink">{item.title}</span>
        </div>
        {item.etat !== "en_attente" && (
          <span className="rounded-full border border-edge bg-panel-sunken px-2 py-0.5 text-xs text-ink-soft">{item.etat === "acceptee" ? t("acceptee") : t("refusee")}</span>
        )}
      </div>
      {item.giverName && <p className="text-xs text-ink-muted">{t("donneePar", { nom: item.giverName })}</p>}
      {item.objectives.length > 0 && (
        <div className="flex flex-col gap-0.5">
          <span className="text-xs text-ink-muted">{t("etapes")}</span>
          <ol className="ml-4 list-decimal text-sm text-ink-soft">
            {item.objectives.map((o, i) => (
              <li key={i}>{o}</li>
            ))}
          </ol>
        </div>
      )}
      {item.rewardText && <p className="text-xs text-ink-soft">{t("recompense", { texte: item.rewardText })}</p>}
      {item.etat === "en_attente" && reponse && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void repondre("accept")}
            disabled={busy}
            className="min-h-11 rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50 sm:min-h-0"
          >
            {t("accepter")}
          </button>
          <button
            type="button"
            onClick={() => void repondre("refuse")}
            disabled={busy}
            className="min-h-11 rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised disabled:opacity-50 sm:min-h-0"
          >
            {t("refuser")}
          </button>
        </div>
      )}
      {erreur && (
        <span role="alert" className="text-xs text-danger">
          {erreur}
        </span>
      )}
    </section>
  );
}
