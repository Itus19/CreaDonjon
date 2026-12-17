"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { VUE_AUCUN_COMBAT } from "@/lib/ui/combatJoueur";
import { envoyerVigilantTable, type GesteVigilantTable } from "@/lib/ui/vigilantApi";
import FenetreDeDemande from "./FenetreDeDemande";
import { useCombatJoueuse } from "./FournisseurCombatJoueuse";

const BOUTON = "min-h-11 rounded-full border px-4 py-1 text-sm transition-colors disabled:opacity-50";
const PRIMAIRE = `${BOUTON} border-accent text-accent hover:bg-panel-raised`;
const SECONDAIRE = `${BOUTON} border-edge text-ink hover:bg-panel-raised`;

/**
 * V4-191 (esquisse 2 et 3, version retenue le 17 décembre) — l'échange
 * d'Initiative du don Vigilant, chez la joueuse. Une fenêtre, dans la même
 * feuille que les demandes de la table (`FenetreDeDemande`) :
 * - `offre` : la joueuse qui a Vigilant choisit un allié (« Demander ») ou
 *   garde son rang ; une demande partie attend la réponse (« Annuler ») ;
 * - `demande` : un allié veut échanger avec elle (« Accepter » ou « Refuser »).
 * Montée UNE fois par la coquille joueuse : elle lit la vue partagée que le
 * canal temps réel existant tient à jour, ne charge rien et ne sonde rien. La
 * vue ne porte `vigilant` que dans la fenêtre (avant le premier tour) : la
 * fenêtre se ferme d'elle-même ensuite. Chaque geste est un appel ; la vue
 * est relue après (`relire`), le serveur est seul juge (règle 8).
 */
export default function FenetreVigilant() {
  const t = useTranslations("vigilant");
  const partage = useCombatJoueuse();
  const vue = partage?.vue ?? VUE_AUCUN_COMBAT;
  const vigilant = vue.kind === "ok" ? vue.vigilant : undefined;
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  /** « Plus tard » : la fenêtre ne revient que pour une autre demande ou une autre offre. */
  const [ecartee, setEcartee] = useState<string | null>(null);

  if (!partage || vue.kind !== "ok" || !vigilant) return null;
  const demande = vigilant.demande;
  const offre = vigilant.offre;
  const cle = demande ? `demande:${demande.de.id}` : offre ? `offre:${offre.ligneId}:${offre.attente?.id ?? ""}` : null;
  if (cle === null || cle === ecartee) return null;
  const combatId = vue.combat.id;

  async function envoyer(geste: GesteVigilantTable) {
    if (!partage) return;
    setOccupe(true);
    setErreur(null);
    try {
      await envoyerVigilantTable(partage.campaignId, combatId, geste, t("echec"));
      await partage.relire();
    } catch (e) {
      console.error("Échange de Vigilant en échec", e);
      setErreur(e instanceof Error ? e.message : t("echec"));
    } finally {
      setOccupe(false);
    }
  }

  const erreurUI = erreur && (
    <p role="alert" className="text-xs text-danger">
      {erreur}
    </p>
  );

  if (demande) {
    return (
      <FenetreDeDemande variante="feuille" titre={t("titreDemande", { nom: demande.de.label })} refus={null} onPlusTard={() => setEcartee(cle)}>
        <p className="text-sm text-ink">{t("demande", { nom: demande.de.label, moi: demande.monInitiative ?? "?", rang: demande.de.initiative ?? "?" })}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={occupe} onClick={() => void envoyer({ kind: "repondre", allieId: demande.allieId, accepte: true })} className={PRIMAIRE}>
            {t("accepter")}
          </button>
          <button type="button" disabled={occupe} onClick={() => void envoyer({ kind: "repondre", allieId: demande.allieId, accepte: false })} className={SECONDAIRE}>
            {t("refuser")}
          </button>
        </div>
        {erreurUI}
      </FenetreDeDemande>
    );
  }

  // `offre` est défini ici : `cle` n'est pas nul sans demande.
  if (!offre) return null;
  const titre = offre.monInitiative === null ? t("titreSansRang") : t("titre", { rang: offre.monInitiative });
  return (
    <FenetreDeDemande variante="feuille" titre={titre} refus={null} onPlusTard={() => setEcartee(cle)}>
      {offre.attente ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-ink" role="status">
            {t("attente", { nom: offre.attente.label })}
          </p>
          <div>
            <button type="button" disabled={occupe} onClick={() => void envoyer({ kind: "annuler", ligneId: offre.ligneId })} className={SECONDAIRE}>
              {t("annuler")}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <ul className="flex flex-col gap-1">
            {offre.partenaires.map((p) => (
              <li key={p.id} className={`flex items-center justify-between gap-2 rounded-lg border border-edge px-2 py-1 text-sm text-ink ${p.neutralise ? "opacity-50" : ""}`}>
                <span>
                  {t("partenaire", { nom: p.label, rang: p.initiative })}
                  {p.neutralise && ` · ${t("neutralise")}`}
                  {!p.neutralise && p.pnj && <span className="text-xs text-ink-muted"> · {t("leMjRepond")}</span>}
                </span>
                {!p.neutralise && (
                  <button type="button" disabled={occupe} onClick={() => void envoyer({ kind: "demander", ligneId: offre.ligneId, allieId: p.id })} className={PRIMAIRE}>
                    {t("demander")}
                  </button>
                )}
              </li>
            ))}
          </ul>
          <div>
            <button type="button" disabled={occupe} onClick={() => void envoyer({ kind: "garder", ligneId: offre.ligneId })} className={SECONDAIRE}>
              {t("garder")}
            </button>
          </div>
        </div>
      )}
      {erreurUI}
    </FenetreDeDemande>
  );
}
