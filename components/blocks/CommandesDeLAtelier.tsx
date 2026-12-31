"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import ProgressionTable from "@/components/rules/layouts/ProgressionTable";
import TraitsVoulus from "@/components/blocks/TraitsVoulus";
import { lireDevis } from "@/lib/ui/atelierApi";
import { phraseDeCommande, PHRASE_DE_RETRAIT } from "@/lib/ui/atelierPhrases";
import type { CommandesVues, DevisVus } from "@/src/server/services/commandesDAtelier";
import { formatCpFr } from "@/src/i18n/fr";

const BOUTON = "rounded-full border border-edge px-2.5 py-1 text-xs text-ink transition-colors hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-edge disabled:hover:text-ink";

/**
 * V4-408 — « Commander à un atelier », dans l'onglet Atelier du solo : ce qui attend, puis un objet choisi et ce que les
 * ateliers d'ici en demandent dans chaque matière. Les gestes partent au fil en phrases, comme le reste de l'atelier.
 * Coût (docs/QUOTAS.md) : deux lectures quand on choisit un objet ; jamais en sondage.
 */
export default function CommandesDeLAtelier({ entityId, campaignId, commandes, occupe, envoyer }: { entityId: string; campaignId: string | null; commandes: CommandesVues; occupe: boolean; envoyer: (phrase: string) => void }) {
  const t = useTranslations("fabrication");
  const [base, setBase] = useState("");
  const [lu, setLu] = useState<{ cle: string; devis: DevisVus | null | "erreur" } | null>(null);
  const [traits, setTraits] = useState<string[]>([]);

  function choisir(cle: string) {
    setBase(cle);
    setTraits([]);
    if (cle === "") return;
    lireDevis(entityId, campaignId, cle, t("erreurLecture"))
      .then((devis) => setLu({ cle, devis }))
      .catch((e: unknown) => {
        console.error("Devis d'atelier non lu", cle, e);
        setLu({ cle, devis: "erreur" });
      });
  }

  // Un devis demandé pour un objet qu'on a quitté entre-temps ne se montre pas.
  const devis = base === "" ? null : lu?.cle === base ? lu.devis : "chargement";
  const nomDeLaBase = commandes.bases.find((b) => b.cle === base)?.nom ?? base;
  const nomsDesTraits = devis && typeof devis === "object" ? traits.map((k) => devis.traits.find((x) => x.cle === k)?.nom ?? k) : [];
  return (
    <section aria-label={t("commandes")} className="flex flex-col gap-2">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{t("commandes")}</h3>
      {commandes.enCours.length > 0 && (
        <ul className="flex flex-col gap-2">
          {commandes.enCours.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-edge bg-panel-sunken px-2.5 py-1.5">
              <span className="flex min-w-0 flex-1 flex-col">
                <b className="truncate text-sm font-semibold text-ink">{c.nom}</b>
                <small className="text-xs text-ink-muted">
                  {c.etat === "attente" ? t("commandeAttente", { jours: c.jours }) : c.etat === "prete" ? t("commandePrete") : c.ville ? t("commandeAilleurs", { ville: c.ville }) : t("commandeAilleursSansNom")}
                </small>
              </span>
              {c.etat === "prete" && (
                <button type="button" className={BOUTON} disabled={occupe} onClick={() => envoyer(PHRASE_DE_RETRAIT)}>
                  {t("retirer")}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {commandes.bases.length > 0 && (
        <select aria-label={t("commanderQuoi")} value={base} onChange={(e) => choisir(e.target.value)} className="w-fit max-w-full rounded-md border border-edge bg-panel-sunken px-2 py-1 text-xs text-ink">
          <option value="">{t("commanderQuoi")}</option>
          {commandes.bases.map((b) => (
            <option key={b.cle} value={b.cle}>{b.nom}</option>
          ))}
        </select>
      )}
      {devis === "chargement" && <p className="text-sm text-ink-muted">{t("devisEnCours")}</p>}
      {devis === "erreur" && <p role="alert" className="text-sm text-danger">{t("erreurLecture")}</p>}
      {base !== "" && devis === null && <p className="text-sm text-ink-muted">{t("aucunAtelier")}</p>}
      {devis && typeof devis === "object" && (
        <div className="flex flex-col gap-1">
          <p className="text-xs text-ink-muted">{`${t("factureDeLAtelier", { facture: devis.facture })} ${t("traitsDeLAtelier", { max: devis.traitsMax })}`}</p>
          <TraitsVoulus traits={devis.traits} voulus={traits} max={devis.traitsMax} changer={setTraits} />
          <ProgressionTable
            columns={[
              { key: "matiere", label: t("colMatiere") },
              { key: "prix", label: t("colPrix"), align: "center" },
              { key: "delai", label: t("colDelai"), align: "center" },
              { key: "geste", label: "", align: "center" },
            ]}
            rows={devis.matieres.map((m) => [
              {
                key: "matiere",
                value: (
                  <span className={`flex flex-col ${m.devis ? "" : "opacity-60"}`}>
                    <span>{m.nom}</span>
                    {m.raison && <small className="text-xs text-danger">{`${m.raison}.`.replace(/^./, (c) => c.toUpperCase())}</small>}
                  </span>
                ),
              },
              { key: "prix", value: m.devis ? formatCpFr(m.devis.prixCp) : "—" },
              { key: "delai", value: m.devis ? t("delai", { jours: m.devis.delai }) : "—" },
              {
                key: "geste",
                value: (
                  <button type="button" className={BOUTON} disabled={occupe || !m.devis} title={m.raison ?? undefined} onClick={() => envoyer(phraseDeCommande(nomDeLaBase, m.mots, nomsDesTraits))}>
                    {t("commander")}
                  </button>
                ),
              },
            ])}
          />
        </div>
      )}
    </section>
  );
}
