"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import FenetreDeDemande from "@/components/shell/combat/FenetreDeDemande";
import { DECOMPTE_VALIDATION_S } from "@/lib/ui/combatJoueur";
import { REPONSE } from "@/lib/ui/demande";
import type { PileDeLaTable, SuiteDeReponse } from "@/lib/ui/pileDeLaTable";
import CarteDeDemande from "./CarteDeDemande";
import ListeDeDemandes from "./ListeDeDemandes";

const PASTILLE = "min-h-11 rounded-full border border-accent bg-panel px-4 py-1 text-sm text-accent shadow-lg transition-colors hover:bg-panel-raised";

/**
 * V4-202 (esquisse B), branchée par V4-203 — les demandes de la table, empilées dans la même fenêtre
 * (`FenetreDeDemande`) : la première ouverte, les suivantes repliées sur une ligne qu'un clic ouvre à sa place.
 * L'état et les envois vivent dans la pile (`lib/ui/pileDeLaTable.ts`) ; rien n'est lu ni envoyé ici.
 * - `feuille` : ce qui s'ouvre de soi-même, sans voile. « Plus tard » range la demande ; un bouton la rouvre.
 * - `modale` : ce que le MJ ouvre d'un clic. « Plus tard » ferme la fenêtre (`onFermer`), la liste garde la demande.
 * Ce qu'une réponse a donné reste quelques secondes au-dessus de la demande suivante.
 */
export default function PileDeDemandes({ variante, pile, onFermer }: { variante: "modale" | "feuille"; pile: PileDeLaTable; onFermer?: () => void }) {
  const t = useTranslations("demande");
  const { ouvertes, courante, ecartees, occupe, erreur, suite } = useSyncExternalStore(pile.abonner, pile.lire, pile.lire);

  if (!courante && !suite) {
    if (variante === "modale" || ecartees.length === 0) return null;
    return (
      <div className="fixed inset-x-3 bottom-[calc(96px+env(safe-area-inset-bottom))] z-[97] flex justify-center md:inset-x-auto md:bottom-4 md:left-1/2 md:-translate-x-1/2 print:hidden">
        <button type="button" onClick={pile.rouvrir} className={PASTILLE} data-testid="demandes-ecartees">
          {t("pile.ecartees", { n: ecartees.length })}
        </button>
      </div>
    );
  }
  const plusTard = () => {
    if (!courante) pile.fermerLaSuite();
    if (onFermer) onFermer();
    else if (courante) pile.plusTard(courante.vue.id);
  };

  return (
    <FenetreDeDemande
      variante={variante}
      titre={courante ? t("pile.titre", { n: ouvertes.length }) : suite!.titre}
      titreMasque
      // La carte porte déjà « Plus tard », ou la suite porte déjà « Fermer ».
      sansPied={!courante || (!courante.enLecture && courante.vue.renoncer?.cle === REPONSE.plusTard)}
      note={courante?.note}
      onPlusTard={plusTard}
    >
      {suite && <Suite key={suite.n} suite={suite} onFini={pile.fermerLaSuite} />}
      {/* Une demande qui passe derrière reste montée, cachée : un dé à moitié saisi ne se perd pas. */}
      {ouvertes.map((d) => (
        <div key={d.vue.id} hidden={d !== courante}>
          {d.enLecture ? (
            <p role="status" className="text-sm text-ink-muted">
              {t("pile.lecture")}
            </p>
          ) : (
            <CarteDeDemande demande={d.vue} forme="fenetre" occupe={occupe} erreur={d === courante ? erreur : null} onRepondre={(r) => (r.cle === REPONSE.plusTard ? plusTard() : void pile.repondre(d.vue.id, r))} />
          )}
        </div>
      ))}
      {ouvertes.length > 1 && (
        <div className="flex flex-col gap-1.5 border-t border-edge pt-3">
          <p className="text-xs text-ink-muted">{t("pile.suite", { n: ouvertes.length - 1 })}</p>
          <ListeDeDemandes demandes={ouvertes.filter((d) => d !== courante)} desactive={occupe} onOuvrir={pile.choisir} />
        </div>
      )}
    </FenetreDeDemande>
  );
}

/** Le résultat, quelques secondes ; un résultat nouveau relance le décompte (`key`). */
function Suite({ suite, onFini }: { suite: SuiteDeReponse; onFini: () => void }) {
  const t = useTranslations("demande.pile");
  const [reste, setReste] = useState(DECOMPTE_VALIDATION_S);
  useEffect(() => {
    const minuteur = setInterval(() => setReste((r) => Math.max(0, r - 1)), 1000);
    return () => clearInterval(minuteur);
  }, []);
  useEffect(() => {
    if (reste === 0) onFini();
  }, [reste, onFini]);
  const ton = suite.ton === "reussite" ? "text-success" : suite.ton === "echec" ? "text-danger" : "text-ink";
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-edge bg-panel-sunken p-3" data-testid="suite-demande">
      <div role="status">
        <p className={`text-sm font-semibold ${ton}`}>{suite.titre}</p>
        {suite.contenu}
        {suite.lignes && suite.lignes.length > 0 && (
          <ul className="text-xs text-ink-soft">
            {suite.lignes.map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
        <span>{t("seReferme", { secondes: reste })}</span>
        <button type="button" onClick={onFini} className="min-h-9 rounded-full border border-edge px-3 text-ink transition-colors hover:bg-panel-raised">
          {t("fermer")}
        </button>
      </div>
    </div>
  );
}
