"use client";

import { useEffect, useState } from "react";
import type { CombatsDuVolet } from "@/src/server/services/soloCombatVolet";
import type { RoundDeCombat } from "@/src/core/rules/derouleCombat";
import type { WoundState } from "@/src/core/rules/combatPlayerView";

/** ADR 0120 : un mot et une pastille de couleur, jamais les PV (mêmes couleurs que le volet d'une personne). */
const BLESSURE: Record<WoundState, { mot: string; couleur: string }> = {
  unhurt: { mot: "Indemne", couleur: "var(--success)" },
  hurt: { mot: "Blessé·e", couleur: "oklch(0.80 0.14 95)" },
  bloodied: { mot: "En sang", couleur: "var(--danger)" },
  down: { mot: "À terre", couleur: "var(--ink-muted)" },
};

type Etat = { statut: "chargement" } | { statut: "erreur" } | { statut: "pret"; donnees: CombatsDuVolet };
type Deroule = { statut: "chargement" } | { statut: "erreur" } | { statut: "pret"; rounds: RoundDeCombat[] | null };

const dateCourte = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });

/** Le déroulé d'un combat, round par round, lu au clic (une route, rien en sondage). */
function DerouleDuCombat({ campaignId, combatId }: { campaignId: string; combatId: string }) {
  const [etat, setEtat] = useState<Deroule>({ statut: "chargement" });
  useEffect(() => {
    let annule = false;
    fetch(`/api/campaigns/${campaignId}/solo/combats/${combatId}`)
      .then(async (res) => {
        if (!res.ok) throw new Error(`Réponse ${res.status}`);
        const corps = (await res.json()) as { deroule: RoundDeCombat[] | null };
        if (!annule) setEtat({ statut: "pret", rounds: corps.deroule });
      })
      .catch((erreur: unknown) => {
        console.error("Déroulé du combat illisible", erreur);
        if (!annule) setEtat({ statut: "erreur" });
      });
    return () => {
      annule = true;
    };
  }, [campaignId, combatId]);

  if (etat.statut === "chargement") return <p className="text-xs text-ink-muted">Chargement…</p>;
  if (etat.statut === "erreur") return <p className="text-xs text-ink-muted">Le déroulé ne peut pas s&apos;afficher.</p>;
  if (etat.rounds === null) return <p className="text-xs text-ink-muted">Ce combat a eu lieu avant que les rounds soient notés : pas de déroulé.</p>;
  if (etat.rounds.length === 0) return <p className="text-xs text-ink-muted">Rien de noté pour l&apos;instant.</p>;
  return (
    <ol className="flex flex-col gap-2">
      {etat.rounds.map((r) => (
        <li key={r.round} className="flex flex-col gap-0.5">
          <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Round {r.round} · 6 s</span>
          <ul className="flex flex-col gap-0.5 text-sm text-ink-soft">
            {r.faits.map((f, i) => (
              <li key={i}>{f}</li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

/**
 * V3.2-67 (ADR 0120 §3) — Le volet Combat du solo : le combat en cours
 * (round, ordre d'initiative, qui joue, camps, blessure en un mot,
 * distances en mètres ; jamais les PV), puis l'historique des combats de la
 * partie, chacun dépliable en son déroulé round par round.
 *
 * Lu quand on ouvre l'entrée (un geste, docs/CABLAGE.md C1), et relu quand
 * un combat commence ou finit (`combatActif` change) et, pendant un combat,
 * quand le fil s'allonge (`repere`) : un tour de plus, jamais un sondage.
 */
export default function VoletCombat({ campaignId, combatActif, repere }: { campaignId: string; combatActif: string | null; repere: number | null }) {
  const [etat, setEtat] = useState<Etat>({ statut: "chargement" });
  const [ouvert, setOuvert] = useState<string | null>(null);

  useEffect(() => {
    let annule = false;
    fetch(`/api/campaigns/${campaignId}/solo/combats`)
      .then(async (res) => {
        if (!res.ok) throw new Error(`Réponse ${res.status}`);
        const donnees = (await res.json()) as CombatsDuVolet;
        if (!annule) setEtat({ statut: "pret", donnees });
      })
      .catch((erreur: unknown) => {
        console.error("Volet Combat illisible", erreur);
        if (!annule) setEtat({ statut: "erreur" });
      });
    return () => {
      annule = true;
    };
  }, [campaignId, combatActif, repere]);

  if (etat.statut === "chargement") return <p className="text-sm text-ink-muted">Chargement…</p>;
  if (etat.statut === "erreur") return <p className="text-sm text-ink-muted">Le combat ne peut pas s&apos;afficher.</p>;
  const { actif, passes } = etat.donnees;

  return (
    <div className="flex flex-col gap-4">
      {actif ? (
        <section className="flex flex-col gap-2 rounded-xl border border-danger/60 bg-danger/10 p-3" aria-label="Combat en cours">
          <h3 className="flex items-baseline justify-between gap-2 text-xs font-semibold uppercase tracking-wide text-danger">
            Combat en cours <span className="font-normal normal-case tracking-normal text-ink-soft">Round {actif.round} · 6 s</span>
          </h3>
          {/* V3.2-68 : tant que le personnage n'a pas lancé, aucun rang ne se voit. */}
          {!actif.initiativeLancee && <p className="text-xs text-ink-soft">Lance ton initiative dans le récit : l&apos;ordre s&apos;affichera ensuite.</p>}
          <ol className="flex flex-col gap-1">
            {actif.participants.map((p) => (
              <li
                key={p.id}
                aria-current={p.enCours ? "step" : undefined}
                className={`flex flex-col gap-0.5 rounded-lg border px-2.5 py-1.5 ${p.enCours ? "border-danger bg-panel" : "border-edge bg-panel/60"}`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-medium text-ink">
                    {p.label}
                    {p.soi ? " (toi)" : ""}
                  </span>
                  <span className={`shrink-0 text-xs ${p.camp === "allie" ? "text-ink-muted" : "text-danger"}`}>{p.camp === "allie" ? "ton camp" : "en face"}</span>
                </span>
                <span className="flex flex-wrap items-center gap-1.5 text-xs text-ink-soft">
                  <span className="inline-flex items-center gap-1">
                    <span className="size-2 rounded-full" style={{ background: BLESSURE[p.blessure].couleur }} aria-hidden="true" />
                    {BLESSURE[p.blessure].mot}
                  </span>
                  {p.conditions.map((c) => (
                    <span key={c} className="rounded-full border border-edge-strong px-1.5">
                      {c}
                    </span>
                  ))}
                  {p.distance && <span className="text-ink-muted">· {p.distance}</span>}
                  {p.enCours && <span className="font-medium text-danger">· joue</span>}
                </span>
                {/* V3.2-68 : ce qui reste du tour du personnage (ADR 0059), en pastilles. */}
                {p.soi && actif.initiativeLancee && (
                  <span className="mt-0.5 flex flex-wrap gap-1" aria-label="Ton économie d'action">
                    {actif.economie.map((e) => (
                      <span key={e.libelle} className={`rounded-full border px-1.5 text-xs ${e.epuisee ? "border-edge text-ink-muted line-through" : "border-edge-strong text-ink"}`}>
                        {e.libelle}
                      </span>
                    ))}
                  </span>
                )}
              </li>
            ))}
          </ol>
          <details className="text-sm" onToggle={(e) => setOuvert((e.target as HTMLDetailsElement).open ? actif.id : null)}>
            <summary className="cursor-pointer text-xs text-ink-muted hover:text-ink">Déroulé de ce combat</summary>
            <div className="mt-2">{ouvert === actif.id && <DerouleDuCombat campaignId={campaignId} combatId={actif.id} />}</div>
          </details>
        </section>
      ) : (
        <p className="text-sm text-ink-muted">Aucun combat en cours.</p>
      )}

      <section className="flex flex-col gap-1.5">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Combats passés</h3>
        {passes.length === 0 ? (
          <p className="text-sm text-ink-muted">Aucun pour l&apos;instant.</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {passes.map((c) => (
              <li key={c.id}>
                <details className="rounded-lg border border-edge px-2.5 py-1.5" onToggle={(e) => setOuvert((e.target as HTMLDetailsElement).open ? c.id : null)} open={ouvert === c.id}>
                  <summary className="cursor-pointer text-sm text-ink">
                    {c.nom ?? "Combat"} · {dateCourte(c.date)} <span className="text-xs text-ink-muted">· {c.rounds} round{c.rounds > 1 ? "s" : ""}</span>
                  </summary>
                  <div className="mt-2">{ouvert === c.id && <DerouleDuCombat campaignId={campaignId} combatId={c.id} />}</div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
