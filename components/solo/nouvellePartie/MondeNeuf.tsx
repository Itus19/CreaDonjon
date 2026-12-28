"use client";

import { useTranslations } from "next-intl";
import CarteDuMonde from "@/components/carte/CarteDuMonde";
import type { CarteNeuve } from "@/lib/monde/useCarteNeuve";

/**
 * V4-245 — « Un monde neuf » sur l'écran « Nouvelle partie » : la carte tirée
 * de la graine, ses terres seulement (le reste se découvre en jeu), son
 * résumé, et de quoi en tirer une autre. Le cadre garde sa hauteur pendant
 * l'attente et l'échec : l'écran ne saute pas.
 */
const PASTILLE = "rounded-full border border-edge px-3 py-1.5 text-sm text-ink transition-colors hover:bg-panel-raised disabled:opacity-50";

export default function MondeNeuf({
  carte,
  graine,
  occupe,
  onGenerer,
  onAutre,
  onAnnuler,
  onImporter,
}: {
  carte: CarteNeuve;
  /** La graine du champ si elle est valable, sinon `null`. */
  graine: number | null;
  /** La partie se lance : on ne change plus de carte. */
  occupe: boolean;
  onGenerer: () => void;
  onAutre: () => void;
  onAnnuler: () => void;
  /** Le secours : passer à l'import d'un fichier. */
  onImporter: () => void;
}) {
  const t = useTranslations("partie.neuf");
  const attente = carte.phase === "attente";
  // La graine a changé à la main depuis le tirage : la carte montrée n'est plus la sienne.
  const autreGraine = carte.phase === "prete" && carte.graine !== graine;
  const prete = carte.phase === "prete" && !autreGraine ? carte.apercu : null;

  return (
    <div className="flex flex-col gap-2">
      <div className="relative flex h-64 items-center justify-center overflow-hidden rounded-lg border border-edge bg-panel-sunken" aria-busy={attente}>
        {prete?.terres && <CarteDuMonde fixe view={prete.terres} etiquette={t("dessin", { nom: prete.nom })} />}
        {!prete?.terres && (
          <p className={`max-w-sm px-6 text-center text-sm text-ink-soft ${attente ? "animate-pulse motion-reduce:animate-none" : ""}`}>
            {attente ? t("attente") : carte.phase === "echec" ? t("echec") : autreGraine ? t("autreGraine") : prete ? t("sansDessin") : t("rien")}
          </p>
        )}
      </div>
      <p aria-live="polite" className="text-xs text-ink-muted">
        {attente ? t("attenteCourte") : prete ? t("resume", { nom: prete.nom, villes: prete.villes, etats: prete.etats, peuples: prete.peuples }) : ""}
      </p>
      <div className="flex flex-wrap gap-2">
        {attente ? (
          <button type="button" onClick={onAnnuler} className={PASTILLE}>
            {t("annuler")}
          </button>
        ) : prete ? (
          <button type="button" onClick={onAutre} disabled={occupe} className={PASTILLE}>
            {t("autre")}
          </button>
        ) : (
          <button type="button" onClick={onGenerer} disabled={occupe || graine === null} className={PASTILLE}>
            {carte.phase === "echec" ? t("reessayer") : t("generer")}
          </button>
        )}
        {carte.phase === "echec" && (
          <button type="button" onClick={onImporter} className={PASTILLE}>
            {t("importer")}
          </button>
        )}
      </div>
    </div>
  );
}
