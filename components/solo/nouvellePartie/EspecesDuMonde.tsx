"use client";

import { useTranslations } from "next-intl";
import Dropdown from "@/components/shared/Dropdown";
import Choix from "@/components/solo/reglages/Choix";
import { Section } from "@/components/solo/reglages/ReglagesPartie";
import { ESPECE_ORDINAIRE, PRESENCES, quelquUnPeutNaitre, SANS_AGE, VIE_MINIMALE, type Presence } from "@/src/core/worldgen/azgaar/especesDesPeuples";
import type { EspeceDePeuple } from "@/src/core/worldgen/longevite";

const BOUTON = "rounded-full border px-3 py-1 text-xs transition-colors disabled:opacity-50";
const NEUTRE = "border-edge text-ink hover:bg-panel-raised";

/** Ce que la personne a réglé : qui peuple le monde, et combien vit chaque espèce. Rien de touché : le monde d'avant V4-419. */
export interface EspecesVoulues {
  /** `carte` : chaque peuple a l'espèce que dit sa langue. `parts` : elle se tire selon les présences. */
  mode: "carte" | "parts";
  presences: Readonly<Record<string, Presence>>;
  vies: Readonly<Record<string, number>>;
}
export const ESPECES_D_OFFICE: EspecesVoulues = { mode: "carte", presences: {}, vies: {} };

const vieValable = (vie: number | undefined) => vie === undefined || vie >= VIE_MINIMALE;

/** L'écran peut-il lancer avec ces choix ? Un monde sans personne et une vie trop courte sont refusés ici. */
export function especesValables(voulues: EspecesVoulues, especes: readonly EspeceDePeuple[]): boolean {
  return (
    especes.length === 0 ||
    (especes.every((e) => vieValable(voulues.vies[e.key])) &&
      (voulues.mode === "carte" ||
        quelquUnPeutNaitre(
          especes.map((e) => e.key),
          voulues.presences
        )))
  );
}

/**
 * V4-419 — toutes les espèces du jeu de règles, chacune avec sa présence dans
 * ce monde et sa longévité. Les peuples naissent de la carte : on règle des
 * parts, pas une espèce par peuple.
 */
export default function EspecesDuMonde({ especes, voulues, occupe, onChange, children }: { especes: EspeceDePeuple[] | null; voulues: EspecesVoulues; occupe: boolean; onChange: (v: EspecesVoulues) => void; children?: React.ReactNode }) {
  const t = useTranslations("partie.especes");
  const parts = voulues.mode === "parts";
  const poserLaVie = (cle: string, vie: number | undefined) => {
    const vies = { ...voulues.vies };
    if (vie === undefined) delete vies[cle];
    else vies[cle] = vie;
    onChange({ ...voulues, vies });
  };
  return (
    <Section titre={t("titre")} aide={t("aide")}>
      {especes === null && <p className="text-xs text-ink-muted">{t("lecture")}</p>}
      {especes?.length === 0 && <p className="text-xs text-ink-muted">{t("illisibles")}</p>}
      {especes !== null && especes.length > 0 && (
        <>
          <Choix
            libelle={t("mode.titre")}
            options={(["carte", "parts"] as const).map((m) => ({ valeur: m, texte: t(`mode.${m}`) }))}
            actuelle={voulues.mode}
            aide={t(`mode.${voulues.mode}Aide`)}
            occupe={occupe}
            onChange={(mode) => onChange({ ...voulues, mode })}
          />
          {parts && (
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={occupe} onClick={() => onChange({ ...voulues, presences: {} })} className={`${BOUTON} ${NEUTRE}`}>
                {t("toutAuHasard")}
              </button>
              {especes.some((e) => e.key === ESPECE_ORDINAIRE) && (
                <button
                  type="button"
                  disabled={occupe}
                  onClick={() => onChange({ ...voulues, presences: Object.fromEntries(especes.flatMap((e) => (e.key === ESPECE_ORDINAIRE ? [] : [[e.key, "absent" as const]]))) })}
                  className={`${BOUTON} ${NEUTRE}`}
                >
                  {t("humainsSeulement")}
                </button>
              )}
            </div>
          )}
          <ul className="flex flex-col divide-y divide-edge">
            {especes.map((e) => {
              const vie = voulues.vies[e.key];
              const sansAge = vie === SANS_AGE;
              return (
                <li key={e.key} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2">
                  <span className="min-w-32 flex-1 text-sm text-ink">{e.name}</span>
                  {parts && (
                    <Dropdown
                      value={voulues.presences[e.key] ?? "random"}
                      onChange={(v) => onChange({ ...voulues, presences: { ...voulues.presences, [e.key]: v as Presence } })}
                      options={PRESENCES.map((p) => ({ value: p, label: t(`presence.${p}`) }))}
                      aria-label={t("presenceDe", { espece: e.name })}
                    />
                  )}
                  <span className="flex items-center gap-2">
                    <input
                      value={sansAge ? "" : (vie ?? "")}
                      placeholder={sansAge ? "∞" : String(e.lifespan)}
                      inputMode="numeric"
                      disabled={occupe || sansAge}
                      onChange={(ev) => {
                        const chiffres = ev.target.value.replace(/\D/g, "").slice(0, 5);
                        poserLaVie(e.key, chiffres === "" ? undefined : Math.min(SANS_AGE - 1, Number(chiffres)));
                      }}
                      aria-label={t("vieDe", { espece: e.name })}
                      aria-invalid={!vieValable(vie)}
                      className={`w-20 rounded-md border bg-transparent px-2.5 py-1.5 text-right text-sm tabular-nums text-ink outline-none disabled:opacity-50 ${vieValable(vie) ? "border-edge" : "border-danger"}`}
                    />
                    <span className="text-xs text-ink-muted">{t("ans")}</span>
                    <button
                      type="button"
                      aria-pressed={sansAge}
                      aria-label={t("sansAgeDe", { espece: e.name })}
                      disabled={occupe}
                      onClick={() => poserLaVie(e.key, sansAge ? undefined : SANS_AGE)}
                      className={`${BOUTON} ${sansAge ? "border-accent bg-accent/10 text-accent" : NEUTRE}`}
                    >
                      {t("sansAge")}
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-ink-muted">{t("vieAide", { min: VIE_MINIMALE })}</p>
          {!especesValables(voulues, especes) && (
            <p role="alert" className="text-xs text-danger">
              {especes.every((e) => vieValable(voulues.vies[e.key])) ? t("personne") : t("tropCourte", { min: VIE_MINIMALE })}
            </p>
          )}
          {children}
        </>
      )}
    </Section>
  );
}
