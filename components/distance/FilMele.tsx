"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { LigneDuJournal } from "@/components/shell/combat/JournalDuCombat";
import type { EntreeJournal } from "@/lib/ui/ecranBataille";
import { melerFil } from "@/lib/ui/filMele";
import { Bulle } from "./FilADistance";
import { useTableADistanceContexte } from "./TableADistanceContexte";

/**
 * V4-165 — le « Fil » de l'écran de bataille à distance : UNE liste qui mêle,
 * dans l'ordre, les messages de la table (le fil du jeu à distance, déjà lu et
 * tenu à jour par le temps réel) et les événements du combat (le fil que
 * l'écran de bataille lit déjà). Viennent ensuite les demandes qui attendent
 * une réponse (`cartes`, le même contenu que l'onglet « En attente »), puis, en
 * dernière ligne, la saisie : elle n'existe que dans cet onglet.
 *
 * Il ne charge rien lui-même : ni sondage, ni requête. Les secrets ont déjà été
 * retirés côté serveur (RLS sur `session_events`) avant d'arriver ici.
 */
export default function FilMele({
  entrees,
  erreur,
  cartes,
  saisie,
  estMj,
}: {
  entrees: readonly EntreeJournal[];
  erreur: string | null;
  /** Les demandes de réaction ou de sauvegarde sans réponse. */
  cartes?: ReactNode;
  saisie: ReactNode;
  estMj: boolean;
}) {
  const t = useTranslations("distance");
  const tb = useTranslations("bataille.journal");
  const { view, envoyer } = useTableADistanceContexte();
  const bas = useRef<HTMLDivElement | null>(null);
  const elements = melerFil(view.feed, entrees);
  const demandes = new Map(view.requests.map((r) => [r.id, r]));

  // Chaque ligne neuve fait descendre le fil, comme le fil du récit.
  useEffect(() => {
    bas.current?.scrollIntoView({ block: "end" });
  }, [elements.length]);

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-1">
        {erreur && (
          <p role="alert" className="text-xs text-danger">
            {erreur}
          </p>
        )}
        {elements.length === 0 && <p className="px-1 py-2 text-xs italic text-ink-muted">{tb("vide")}</p>}
        {elements.map((el) =>
          el.kind === "message" ? (
            <Bulle
              key={el.id}
              message={el.message}
              demande={el.message.rollRequestId ? (demandes.get(el.message.rollRequestId) ?? null) : null}
              viewerId={view.viewerId}
              estMj={estMj}
              onRepondre={(id, corps) => (estMj ? Promise.resolve(null) : envoyer(`demandes/${id}/reponse`, corps))}
              onAnnuler={(id) => (estMj ? envoyer(`demandes/${id}/annuler`, {}) : Promise.resolve(null))}
            />
          ) : (
            <ol key={el.id} className="rounded-md bg-panel-sunken/50">
              <LigneDuJournal entree={el.entree} />
            </ol>
          )
        )}
        {cartes && (
          <section className="flex flex-col gap-1.5" aria-label={t("cartesEnAttente")}>
            <h3 className="text-xs font-bold uppercase tracking-wide text-ink-muted">{t("cartesEnAttente")}</h3>
            {cartes}
          </section>
        )}
        <div ref={bas} />
      </div>
      {saisie}
    </div>
  );
}
