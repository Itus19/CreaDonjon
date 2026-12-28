"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import FenetreDeDemande from "@/components/shell/combat/FenetreDeDemande";
import { REPONSE, type ReponseChoisie, type VueDeDemande } from "@/lib/ui/demande";
import CarteDeDemande from "./CarteDeDemande";

/**
 * V4-202 (esquisse B) — les demandes de la table, empilées dans la même fenêtre (`FenetreDeDemande`) : la plus
 * ancienne ouverte, les suivantes repliées sur une ligne (le genre et la personne) qu'un clic ouvre à sa place.
 * L'appelant donne la liste dans l'ordre d'arrivée et retire une demande quand elle est répondue ; rien n'est lu
 * ni envoyé ici. « Plus tard » ne répond pas : `onPlusTard` reçoit la demande mise de côté.
 */
export default function PileDeDemandes({
  variante,
  demandes,
  onRepondre,
  onPlusTard,
  note,
  refus = null,
  occupe = false,
  erreur = null,
}: {
  variante: "modale" | "feuille";
  demandes: readonly VueDeDemande[];
  onRepondre: (demande: VueDeDemande, reponse: ReponseChoisie) => void;
  onPlusTard: (demande: VueDeDemande) => void;
  note?: string;
  refus?: string | null;
  occupe?: boolean;
  erreur?: string | null;
}) {
  const t = useTranslations("demande");
  const [choisie, setChoisie] = useState<string | null>(null);
  const courante = demandes.find((d) => d.id === choisie) ?? demandes[0];
  if (!courante) return null;
  const autres = demandes.filter((d) => d !== courante);
  const plusTard = () => onPlusTard(courante);
  const nom = (d: VueDeDemande) => (d.qui ? t("genreEtQui", { genre: t(`genres.${d.genre}`), qui: d.qui }) : t(`genres.${d.genre}`));

  return (
    <FenetreDeDemande variante={variante} titre={t("pile.titre", { n: demandes.length })} titreMasque sansPied={courante.renoncer?.cle === REPONSE.plusTard} note={note} refus={refus} onPlusTard={plusTard}>
      <CarteDeDemande key={courante.id} demande={courante} forme="fenetre" occupe={occupe} erreur={erreur} onRepondre={(r) => (r.cle === REPONSE.plusTard ? plusTard() : onRepondre(courante, r))} />
      {autres.length > 0 && (
        <div className="flex flex-col gap-1.5 border-t border-edge pt-3">
          <p className="text-xs text-ink-muted">{t("pile.suite", { n: autres.length })}</p>
          <ul className="flex flex-col gap-1.5">
            {autres.map((d) => (
              <li key={d.id}>
                <button
                  type="button"
                  disabled={occupe}
                  onClick={() => setChoisie(d.id)}
                  className="flex min-h-11 w-full min-w-0 items-center gap-2 rounded-full border border-edge px-4 py-1 text-left text-sm text-ink transition-colors hover:bg-panel-raised disabled:opacity-50"
                >
                  <span className="shrink-0">{nom(d)}</span>
                  <span className="min-w-0 truncate text-xs text-ink-muted">{d.phrase}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </FenetreDeDemande>
  );
}
