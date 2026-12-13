"use client";

import { useSyncExternalStore } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  abonnerAllure,
  allureDe,
  CHOIX_PAR_DEFAUT,
  choisirAllure,
  elanParDefaut,
  porteeAffichee,
  type AllureChoisie,
  type GenreDeSaut,
} from "@/lib/ui/allureDuTour";

const PASTILLE =
  "rounded-full border px-2 py-0.5 transition-colors disabled:cursor-not-allowed disabled:opacity-40";
const ALLURES: readonly AllureChoisie[] = ["marche", "escalade", "nage", "vol"];
const VITESSE_DE: Record<
  Exclude<AllureChoisie, "marche">,
  "climb" | "swim" | "fly"
> = { escalade: "climb", nage: "swim", vol: "fly" };

/**
 * V4-182 (esquisse A) — sous la capsule du tour d'un PJ : Marcher, Grimper,
 * Nager, Voler, choisis avant de glisser le jeton, et « Sauter… » qui ouvre
 * une ligne (en longueur ou en hauteur, avec ou sans élan, portée affichée)
 * pour le prochain glissé. Voler est grisé sans vitesse de vol ; grimper ou
 * nager sans la vitesse qui va avec coûte double, ce que le survol dit.
 * Rien n'est lu ni écrit ici : le choix part avec le pas (`maniereDuPas`).
 */
export default function SelecteurDAllure({
  participantId,
  cle,
  vitesses,
  saut,
  dejaParcouru = 0,
}: {
  participantId: string;
  /** `cleDuTour` : le choix revient à « Marcher » au tour suivant. */
  cle: string;
  vitesses: { climb?: number; swim?: number; fly?: number };
  /** Le saut de la fiche, en pieds (`sheet.jump`) ; absent (un monstre), pas de « Sauter… ». */
  saut?: { long: number; high: number };
  /** Les mètres déjà parcourus ce tour : 3 m cochent l'élan d'office. */
  dejaParcouru?: number;
}) {
  const t = useTranslations("voletCombat.allure");
  const locale = useLocale();
  const choix = useSyncExternalStore(
    abonnerAllure,
    () => allureDe(participantId, cle),
    () => CHOIX_PAR_DEFAUT,
  );
  const nombre = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });

  const pastille = (allure: AllureChoisie) => {
    const vitesse =
      allure === "marche" ? undefined : vitesses[VITESSE_DE[allure]];
    const sansVitesse = allure !== "marche" && !vitesse;
    const desactivee = allure === "vol" && sansVitesse;
    const actif = choix.allure === allure;
    const aide =
      allure === "marche"
        ? undefined
        : vitesse
          ? t("avecVitesse", { m: nombre.format(vitesse) })
          : allure === "vol"
            ? t("sansVol")
            : t("double");
    return (
      <button
        key={allure}
        type="button"
        disabled={desactivee}
        aria-pressed={actif}
        title={aide}
        onClick={() => choisirAllure(participantId, cle, { allure })}
        className={`${PASTILLE} ${actif ? "border-accent bg-accent text-panel" : "border-edge text-ink hover:bg-panel-raised"}`}
      >
        {t(allure)}
      </button>
    );
  };

  const ouvrirSaut = () =>
    choisirAllure(participantId, cle, {
      saut: choix.saut
        ? null
        : { genre: "longueur", elan: elanParDefaut(dejaParcouru) },
    });
  const genre = (g: GenreDeSaut) => (
    <button
      key={g}
      type="button"
      aria-pressed={choix.saut?.genre === g}
      onClick={() =>
        choix.saut &&
        choisirAllure(participantId, cle, { saut: { ...choix.saut, genre: g } })
      }
      className={`${PASTILLE} ${choix.saut?.genre === g ? "border-accent text-accent" : "border-edge text-ink hover:bg-panel-raised"}`}
    >
      {t(g)}
    </button>
  );

  return (
    <section
      aria-label={t("aria")}
      data-testid="selecteur-allure"
      className="flex shrink-0 flex-col gap-1.5 rounded-2xl border border-edge bg-panel-sunken px-3 py-1.5 text-xs"
    >
      <div className="flex flex-wrap items-center gap-1">
        {ALLURES.map(pastille)}
        {saut && (
          <button
            type="button"
            aria-expanded={choix.saut !== null}
            onClick={ouvrirSaut}
            className={`${PASTILLE} ml-auto ${choix.saut ? "border-accent text-accent" : "border-edge text-ink hover:bg-panel-raised"}`}
          >
            {t("sauter")}
          </button>
        )}
      </div>
      {saut && choix.saut && (
        <div
          className="flex flex-wrap items-center gap-1.5"
          data-testid="ligne-saut"
        >
          {genre("longueur")}
          {genre("hauteur")}
          <label className="inline-flex items-center gap-1 text-ink">
            <input
              type="checkbox"
              checked={choix.saut.elan}
              onChange={(e) =>
                choix.saut &&
                choisirAllure(participantId, cle, {
                  saut: { ...choix.saut, elan: e.target.checked },
                })
              }
            />
            {t("elan")}
          </label>
          <span className="ml-auto tabular-nums text-ink-soft">
            {t(choix.saut.elan ? "porteeAvecElan" : "porteeSansElan", {
              m: nombre.format(
                porteeAffichee(saut, choix.saut.genre, choix.saut.elan),
              ),
            })}
          </span>
          <span className="basis-full text-ink-muted">{t("glisser")}</span>
        </div>
      )}
    </section>
  );
}
