"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { GesteDeGemme } from "@/src/core/butin/gemmes";
import { formatCpFr } from "@/src/i18n/fr";
import type { GemmesDeLAtelier as Vue } from "@/src/server/services/gestesDeGemme";

const BOUTON = "min-h-11 rounded-full border border-edge px-2.5 py-1 text-xs text-ink transition-colors hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-edge disabled:hover:text-ink md:min-h-0";
const signe = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);

/**
 * V4-430 (spec §17) — les gemmes du sac dans l'onglet Atelier : une pierre brute se taille, une pierre taillée se sertit dans
 * un objet à chaton du sac, une gemme sertie se retire. Ce qui ne se peut pas reste montré avec sa raison en mots. `onGeste`
 * reçoit le geste (la table l'envoie à la route) et sa phrase (le solo la joue).
 */
export default function GemmesDeLAtelier({ gemmes, occupe, onGeste }: { gemmes: Vue; occupe: boolean; onGeste: (geste: GesteDeGemme, phrase: string) => void }) {
  const t = useTranslations("fabrication.gemmes");
  // L'objet choisi pour chaque pierre.
  const [choix, setChoix] = useState<Record<string, string>>({});
  return (
    <section aria-label={t("titre")} className="flex flex-col gap-2">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{t("titre")}</h3>
      <ul className="flex flex-col gap-2">
        {gemmes.pierres.map((g) => {
          const objet = g.chatons.find((c) => c.itemId === choix[g.id]) ?? g.chatons.find((c) => c.refus === null) ?? g.chatons[0];
          const refus = g.taille ? g.taille.refus : (gemmes.refusDuChaton ?? (objet ? objet.refus : t("aucunChaton")));
          return (
            <li key={g.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-edge bg-panel-sunken px-2.5 py-1.5">
              <span className="flex min-w-0 flex-1 basis-48 flex-col">
                <b className="text-sm font-semibold text-ink">{g.nom}{g.qty > 1 ? ` × ${g.qty}` : ""}</b>
                <small className="text-xs text-ink-muted">{`${g.texte} · ${formatCpFr(g.valeurCp)}`}</small>
                {g.magie && <small className="text-xs" style={{ color: "var(--rarity-very-rare)" }}>{g.magie}</small>}
                {g.taille && !refus && <small className="text-xs text-ink-muted">{t("risque", { metier: signe(g.taille.metier) })}</small>}
                {refus && <small className="text-xs text-danger">{refus}</small>}
              </span>
              {g.taille ? (
                <button type="button" className={BOUTON} disabled={occupe || refus !== null} onClick={() => onGeste({ kind: "tailler", gemId: g.id }, g.taille!.phrase)}>
                  {t("tailler")}
                </button>
              ) : (
                objet && (
                  <span className="flex flex-wrap items-center gap-2">
                    <select aria-label={t("dans", { gemme: g.nom })} value={objet.itemId} onChange={(e) => setChoix((c) => ({ ...c, [g.id]: e.target.value }))} className="min-h-11 max-w-48 rounded-md border border-edge bg-panel px-2 py-1 text-xs text-ink md:min-h-0">
                      {g.chatons.map((c) => <option key={c.itemId} value={c.itemId}>{c.nom}</option>)}
                    </select>
                    <button type="button" className={BOUTON} disabled={occupe || refus !== null} onClick={() => onGeste({ kind: "sertir", gemId: g.id, itemId: objet.itemId }, objet.phrase)}>
                      {t("sertir")}
                    </button>
                  </span>
                )
              )}
            </li>
          );
        })}
        {gemmes.serties.map((s) => (
          <li key={s.itemId} className="flex flex-wrap items-center gap-2 rounded-xl border border-edge bg-panel-sunken px-2.5 py-1.5">
            <span className="flex min-w-0 flex-1 basis-48 flex-col">
              <b className="text-sm font-semibold text-ink">{s.nom}</b>
              <small className="text-xs text-ink-muted">{t("sertie", { gemme: s.gemme })}</small>
              {gemmes.refusDuChaton && <small className="text-xs text-danger">{gemmes.refusDuChaton}</small>}
            </span>
            <button type="button" className={BOUTON} disabled={occupe || gemmes.refusDuChaton !== null} onClick={() => onGeste({ kind: "dessertir", itemId: s.itemId }, s.phrase)}>
              {t("retirer")}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
