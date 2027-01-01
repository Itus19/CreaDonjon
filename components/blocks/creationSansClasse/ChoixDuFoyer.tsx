"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import Dropdown from "@/components/shared/Dropdown";
import type { Foyer } from "@/src/core/rules/foyers";
import { choixDeLOrigine, estUnSavoirAncien, type JeuDeNaissance, type OrigineDuJeu } from "@/src/core/rules/naitre";
import { foyersPossibles } from "@/src/core/rules/naissanceChoisie";
import { BOUTON, Champ, ETIQUETTE } from "./commun";

export interface FoyerEnCours {
  home: Foyer;
  origin: string | null;
  choices: string[];
  lore?: string;
}
const MILIEUX = ["country", "town", "margins", "heights"] as const;

/** Un foyer : qui a élevé, et dans quel milieu. Une origine que la ville n'a pas reste montrée, avec sa raison. */
export default function ChoixDuFoyer({ foyer, onChange, origines, jeu }: { foyer: FoyerEnCours; onChange: (f: FoyerEnCours) => void; origines: readonly { origine: OrigineDuJeu; refus: string | null }[]; jeu: JeuDeNaissance }) {
  const t = useTranslations("naissance");
  const [ouvert, setOuvert] = useState(false);
  const choisie = origines.find((o) => o.origine.key === foyer.origin);
  const homes = foyersPossibles(choisie?.origine ?? { raised_by: ["institution", "none"] });
  const savoirs = jeu.competences.filter((c) => estUnSavoirAncien(c, c.key));

  function prendre(o: OrigineDuJeu) {
    const possibles = foyersPossibles(o);
    // Une origine sans personne pour élever ne laisse pas le choix : c'est elle qui le dit.
    const home = o.raised_by?.includes("none") ? "none" : possibles.includes(foyer.home) && foyer.home !== "none" ? foyer.home : "two_parents";
    onChange({ home, origin: o.key, choices: choixDeLOrigine(o, jeu.competences).map(() => ""), ...(home === "grandparents" && foyer.lore ? { lore: foyer.lore } : {}) });
    setOuvert(false);
  }

  return (
    <div className="flex flex-col gap-3">
      {choisie && !ouvert ? (
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="font-medium text-ink">{choisie.origine.name}</span>
          <span className="text-xs text-ink-muted">{t(`milieux.${choisie.origine.milieu}`)}</span>
          <button type="button" className={BOUTON} onClick={() => setOuvert(true)}>
            {t("changer")}
          </button>
          {choisie.refus && <span className="w-full text-sm text-danger">{choisie.refus}</span>}
        </div>
      ) : (
        <div className="grid gap-3 @lg/naissance:grid-cols-2">
          {MILIEUX.map((m) => {
            const ici = origines.filter((o) => o.origine.milieu === m);
            return ici.length === 0 ? null : (
              <div key={m} className="flex flex-col gap-1">
                <h3 className={ETIQUETTE}>{t(`milieux.${m}`)}</h3>
                {ici.map(({ origine, refus }) => (
                  <button
                    key={origine.key}
                    type="button"
                    disabled={refus !== null}
                    aria-pressed={origine.key === foyer.origin}
                    onClick={() => prendre(origine)}
                    className={`flex flex-col rounded-md border px-2.5 py-1.5 text-left text-sm transition-colors ${origine.key === foyer.origin ? "border-accent text-accent" : "border-edge text-ink"} enabled:hover:border-accent disabled:cursor-not-allowed disabled:text-ink-muted`}
                  >
                    <span>{origine.name}</span>
                    {refus && <span className="text-xs text-ink-muted">{refus}</span>}
                  </button>
                ))}
              </div>
            );
          })}
        </div>
      )}
      <div className="grid gap-3 @lg/naissance:grid-cols-2">
        <Champ titre={t("quiEleve")}>
          <Dropdown
            size="md"
            className="w-full"
            aria-label={t("quiEleve")}
            value={foyer.home}
            options={homes.map((h) => ({ value: h, label: t(`foyers.${h}`) }))}
            onChange={(v) => {
              const { lore, ...reste } = foyer;
              onChange({ ...reste, home: v as Foyer, ...(v === "grandparents" && lore ? { lore } : {}) });
            }}
          />
        </Champ>
        {foyer.home === "grandparents" && savoirs.length > 0 && (
          <Champ titre={t("savoir")}>
            <Dropdown
              size="md"
              className="w-full"
              aria-label={t("savoir")}
              value={foyer.lore ?? ""}
              options={[{ value: "", label: t("aucun") }, ...savoirs.map((c) => ({ value: c.key, label: c.name }))]}
              onChange={(v) => onChange({ home: foyer.home, origin: foyer.origin, choices: foyer.choices, ...(v ? { lore: v } : {}) })}
            />
          </Champ>
        )}
        {choisie &&
          choixDeLOrigine(choisie.origine, jeu.competences).map((permises, i) =>
            permises.length === 0 ? null : (
              <Champ key={i} titre={t("choixDOrigine", { n: i + 1 })}>
                <Dropdown
                  size="md"
                  className="w-full"
                  aria-label={t("choixDOrigine", { n: i + 1 })}
                  value={foyer.choices[i] ?? ""}
                  options={[{ value: "", label: t("aChoisir") }, ...permises.map((c) => ({ value: c.key, label: c.name }))]}
                  onChange={(v) => onChange({ ...foyer, choices: foyer.choices.map((x, j) => (j === i ? v : x)) })}
                />
              </Champ>
            ),
          )}
      </div>
    </div>
  );
}
