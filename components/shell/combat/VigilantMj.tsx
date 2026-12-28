"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { turnUsageOf } from "@/src/core/rules/rollWindow";
import { CLE_DEMANDE_VIGILANT, CLE_OFFRE_VIGILANT, offreAMontrer, partenairesVigilant, type LigneVigilant } from "@/src/core/rules/vigilant";
import { envoyerVigilantTable, type GesteVigilantTable } from "@/lib/ui/vigilantApi";

const PUCE = "min-h-11 rounded-full border px-3 py-1 text-xs transition-colors disabled:opacity-50";

/** La ligne telle que le noyau la lit (même lecture que le serveur : `ligneVigilant`). */
function enLigneVigilant(l: CombatParticipantRow): LigneVigilant {
  return { id: l.id, label: l.label, initiative: l.initiative, isAlly: l.is_ally, conditions: Array.isArray(l.conditions) ? l.conditions.filter((c): c is string => typeof c === "string") : [], hidden: l.hidden_from_players };
}

/** Cette ligne a-t-elle quelque chose à dire de Vigilant (une offre qui a avec qui échanger, ou une demande reçue) ? */
export function aVigilant(l: CombatParticipantRow, lignes: readonly CombatParticipantRow[]): boolean {
  const once = turnUsageOf(l.turn_usage).once;
  return Boolean(once[CLE_DEMANDE_VIGILANT]) || (Boolean(once[CLE_OFFRE_VIGILANT]) && offreAMontrer(lignes.map(enLigneVigilant), l.id));
}

/**
 * V4-191 (esquisse 4, version retenue le 17 décembre) — Vigilant, côté MJ,
 * sous la ligne concernée dans le suivi d'initiative.
 * - offre : l'étiquette « Vigilant : échanger » ouvre le choix des alliés (le
 *   MJ a demandé à voix haute : le serveur échange sans demande d'accord) et
 *   « Garder » ;
 * - demande reçue (`once["vigilant:demande"]` = la ligne qui demande) : le MJ
 *   répond pour un PNJ allié, « Accepter » ou « Refuser ».
 * Le parent ne rend ceci que tant que la fenêtre est ouverte. Rien n'est lu
 * ici : `onFait` relit le combat, le serveur arbitre (règle 8).
 */
export default function VigilantMj({
  campaignId,
  combatId,
  ligne,
  lignes,
  onFait,
  nommer = false,
}: {
  campaignId: string;
  combatId: string;
  ligne: CombatParticipantRow;
  lignes: readonly CombatParticipantRow[];
  onFait: () => void;
  /** Hors de la liste (section « En attente ») : dit de qui il s'agit. */
  nommer?: boolean;
}) {
  const t = useTranslations("vigilant");
  const [ouvert, setOuvert] = useState(false);
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const once = turnUsageOf(ligne.turn_usage).once;
  const demandeur = once[CLE_DEMANDE_VIGILANT] ? lignes.find((l) => l.id === once[CLE_DEMANDE_VIGILANT]) : undefined;

  async function envoyer(geste: GesteVigilantTable) {
    setOccupe(true);
    setErreur(null);
    try {
      await envoyerVigilantTable(campaignId, combatId, geste, t("echec"));
      setOuvert(false);
      onFait();
    } catch (e) {
      console.error("Échange de Vigilant en échec", e);
      setErreur(e instanceof Error ? e.message : t("echec"));
    } finally {
      setOccupe(false);
    }
  }

  const partenaires = once[CLE_OFFRE_VIGILANT] && ouvert ? partenairesVigilant(lignes.map(enLigneVigilant), ligne.id) : [];

  return (
    <div className="flex flex-col gap-1.5" data-testid="vigilant-mj">
      {once[CLE_OFFRE_VIGILANT] && (
        <div className="flex flex-wrap items-center gap-1.5">
          {nommer && <span className="text-sm text-ink">{ligne.label}</span>}
          <button
            type="button"
            onClick={() => setOuvert((o) => !o)}
            aria-expanded={ouvert}
            aria-label={t("etiquetteAria", { nom: ligne.label })}
            className="rounded-full border border-accent px-2 text-xs text-accent transition-colors hover:bg-panel-raised"
          >
            {t("etiquette")}
          </button>
        </div>
      )}
      {ouvert && (
        <div role="group" aria-label={t("choixTitre", { nom: ligne.label })} className="flex flex-col gap-1 rounded-r-lg border-l-2 border-accent bg-panel-raised/60 px-2.5 py-2">
          <p className="text-sm text-ink">{t("choixTitre", { nom: ligne.label })}</p>
          {partenaires.map((p) => (
            <div key={p.id} className={`flex items-center justify-between gap-2 rounded-lg border border-edge px-2 py-1 text-sm text-ink ${p.neutralise ? "opacity-50" : ""}`}>
              <span>
                {t("partenaire", { nom: p.label, rang: p.initiative })}
                {p.neutralise && ` · ${t("neutralise")}`}
              </span>
              {!p.neutralise && (
                <button type="button" disabled={occupe} onClick={() => void envoyer({ kind: "demander", ligneId: ligne.id, allieId: p.id })} className={`${PUCE} border-accent text-accent hover:bg-panel`}>
                  {t("echanger")}
                </button>
              )}
            </div>
          ))}
          <div>
            <button type="button" disabled={occupe} onClick={() => void envoyer({ kind: "garder", ligneId: ligne.id })} className={`${PUCE} border-edge text-ink hover:bg-panel`}>
              {ligne.initiative === null ? t("garder") : t("garderRang", { rang: ligne.initiative })}
            </button>
          </div>
        </div>
      )}
      {demandeur && (
        <div role="group" aria-label={t("demandeMj", { nom: demandeur.label })} className="flex flex-col gap-1.5 rounded-r-lg border-l-2 border-accent bg-panel-raised/60 px-2.5 py-2">
          <p className="text-sm text-ink">{t("demandeMj", { nom: demandeur.label })}</p>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" disabled={occupe} onClick={() => void envoyer({ kind: "repondre", allieId: ligne.id, accepte: true })} className={`${PUCE} border-accent text-accent hover:bg-panel`}>
              {t("accepter")}
            </button>
            <button type="button" disabled={occupe} onClick={() => void envoyer({ kind: "repondre", allieId: ligne.id, accepte: false })} className={`${PUCE} border-edge text-ink hover:bg-panel`}>
              {t("refuser")}
            </button>
          </div>
        </div>
      )}
      {erreur && (
        <p role="alert" className="text-xs text-danger">
          {erreur}
        </p>
      )}
    </div>
  );
}
