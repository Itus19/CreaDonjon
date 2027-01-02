"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import Link from "@/components/shared/Lien";
import { useCote } from "./Cote";
import RejoindreTable from "./RejoindreTable";

type Chemin = "choix" | "mener" | "rejoindre";

/**
 * Bouton « Nouveau monde » et son petit panneau « Que veux-tu faire ? »
 * (V3.1-35) : trois chemins, chacun avec « ◁ Retour ». Les formulaires de
 * création arrivent tout faits de la page (ils ont besoin des rulesets,
 * lus côté serveur) ; « Jouer en solo » mène à l'écran « Nouvelle partie »
 * (V3.2-91), et n'est pas proposé à un compte qui ne peut pas créer de solo.
 */
export default function NouveauMonde({
  menerPartie,
  jouerSolo,
  pleineLargeur = false,
  enCase = false,
}: {
  menerPartie: React.ReactNode;
  jouerSolo: boolean;
  pleineLargeur?: boolean;
  /**
   * AG-17 : une case de la bande du haut de l'accueil, de la hauteur des deux
   * autres ; le panneau s'ouvre par-dessus, sans changer cette hauteur.
   */
  enCase?: boolean;
}) {
  const t = useTranslations("accueil");
  const cote = useCote();
  const [ouvert, setOuvert] = useState(false);
  const [chemin, setChemin] = useState<Chemin>("choix");

  function basculer() {
    setOuvert((o) => !o);
    setChemin("choix");
  }

  const retour = (
    <button
      type="button"
      onClick={() => setChemin("choix")}
      className="mb-2 self-start text-xs text-ink-muted transition-colors hover:text-ink"
    >
      {t("retour")}
    </button>
  );
  // V5-72 : sur la machine, un seul chemin ; le bouton y mène tout droit.
  if (cote?.cote === "machine") {
    return (
      <Link
        href="/nouvelle-partie"
        className={`bg-accent text-accent-ink transition-colors hover:bg-accent-hover ${enCase ? "flex h-full w-full flex-col justify-center gap-1 rounded-lg px-5 py-3 text-left" : `rounded-full px-6 py-3 text-center text-base font-semibold ${pleineLargeur ? "w-full" : ""}`}`}
      >
        {enCase ? (
          <>
            <span className="text-base font-semibold">{t("nouvellePartie")}</span>
            <span className="text-sm">{t("nouvellePartieNote")}</span>
          </>
        ) : (
          t("nouvellePartie")
        )}
      </Link>
    );
  }

  const classeChoix =
    "rounded-lg border border-edge bg-panel-raised px-4 py-2.5 text-left text-sm text-ink transition-colors hover:border-accent";

  return (
    <div className={`flex flex-col gap-2 ${enCase ? "relative h-full" : pleineLargeur ? "w-full" : "items-start"}`}>
      {enCase ? (
        <button
          type="button"
          onClick={basculer}
          aria-expanded={ouvert}
          className="flex h-full w-full flex-col justify-center gap-1 rounded-lg bg-accent px-5 py-3 text-left text-accent-ink transition-colors hover:bg-accent-hover"
        >
          <span className="text-base font-semibold">{t("nouveauMonde")}</span>
          <span className="text-sm">{t("nouveauMondeSousTitre")}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={basculer}
          aria-expanded={ouvert}
          className={`rounded-full bg-accent px-6 py-3 text-base font-semibold text-accent-ink transition-colors hover:bg-accent-hover ${
            pleineLargeur ? "w-full" : ""
          }`}
        >
          {t("nouveauMonde")}
        </button>
      )}

      {ouvert && (
        <div
          className={`flex w-full max-w-xl flex-col rounded-lg border border-edge bg-panel p-3 ${
            enCase ? "absolute left-0 top-full z-30 mt-2 w-[min(36rem,80vw)] shadow-2xl" : ""
          }`}
        >
          {chemin === "choix" && (
            <>
              <p className="mb-2 text-sm font-medium text-ink">{t("queFaire")}</p>
              <div className="flex flex-col gap-2">
                <button type="button" onClick={() => setChemin("mener")} className={classeChoix}>
                  {t("menerPartie")}
                </button>
                {cote && (
                  <a href={`${cote.porte}?vers=/nouvelle-partie`} className={classeChoix}>
                    {t("jouerSoloIci")}
                    <span className="block text-xs text-ink-muted">{t("jouerSoloIciNote")}</span>
                  </a>
                )}
                {jouerSolo && (
                  <Link href="/nouvelle-partie" className={classeChoix}>
                    {t(cote ? "jouerSoloEnLigne" : "jouerSolo")}
                  </Link>
                )}
                <button type="button" onClick={() => setChemin("rejoindre")} className={classeChoix}>
                  {t("rejoindreTable")}
                </button>
              </div>
            </>
          )}
          {chemin === "mener" && (
            <>
              {retour}
              <div className="flex flex-wrap items-center gap-2">{menerPartie}</div>
            </>
          )}
          {chemin === "rejoindre" && (
            <>
              {retour}
              <RejoindreTable />
            </>
          )}
        </div>
      )}
    </div>
  );
}
