"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import Dropdown from "@/components/shared/Dropdown";
import type { RollGesture, RollOption, RollOptionsBlockData } from "@/src/core/schemas/rule-blocks/rollOptions";
import { useContexteEditeur, type PropsEditeurDeBloc } from "@/components/rules/editeur/contexte";
import { ChampNombre, Pastille, Pastilles } from "@/components/rules/editeur/Pastilles";
import { GESTES, avecDemande, avecJet, avecNiveaux, erreursDesOptions, jetsPermis, optionNeuve, reponsesDeLaFiche, seulementAuxDegats, seulementAuxSorts, utilisationsDeLaFiche } from "@/lib/ui/optionsAuJetEditeur";

const CHAMP = "rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none";
const LISTE = "w-64 rounded-md border border-edge bg-transparent px-2 py-1.5 text-sm text-ink outline-none";

/**
 * V4-211 (brique A14, ADR 0188) — les options au jet d'une règle : ce qu'elle propose de cocher au moment
 * du jet. Une option joue une utilisation de la même fiche (une règle maison n'a besoin de rien d'autre), ou
 * un geste que le moteur connaît. Une école, des sorts nommés et la traduction n'ont pas de champ : gardés.
 */
export default function BlocOptionsAuJet({ data, onChange, onErreurs }: PropsEditeurDeBloc) {
  const t = useTranslations("regles.editeur.optionsAuJet");
  const { blocs } = useContexteEditeur();
  const utilisations = useMemo(() => utilisationsDeLaFiche(blocs), [blocs]);
  const reponses = useMemo(() => reponsesDeLaFiche(blocs), [blocs]);
  const options = ((data as RollOptionsBlockData | null) ?? { options: [] }).options;

  function maj(suivantes: RollOption[]) {
    onErreurs(suivantes.length === 0 ? [t("erreurs.aucune")] : erreursDesOptions(suivantes, utilisations).map((e) => t(`erreurs.${e}`)));
    onChange({ options: suivantes });
  }
  const majOption = (i: number, o: RollOption) => maj(options.map((x, k) => (k === i ? o : x)));

  function sansCle<K extends "detail" | "if_option" | "after">(o: RollOption, cle: K): RollOption {
    const reste = { ...o };
    delete reste[cle];
    return reste;
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-ink-muted">{t("aide")}</p>
      {options.map((o, i) => {
        const asks = o.asks;
        const gestesPossibles = GESTES.map((g) => ({ value: g, label: t(`gestes.${g}`) })).sort((a, b) => a.label.localeCompare(b.label, "fr"));
        return (
          <div key={o.id} className="flex flex-col gap-3 rounded-lg border border-edge/60 p-2">
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex min-w-40 flex-1 flex-col gap-1 text-xs text-ink-soft">
                {t("nom")}
                <input value={o.label.fr ?? ""} maxLength={80} onChange={(e) => majOption(i, { ...o, label: { ...o.label, fr: e.target.value } })} className={CHAMP} />
              </label>
              <label className="flex min-w-56 flex-[2] flex-col gap-1 text-xs text-ink-soft">
                {t("detail")}
                <input
                  value={o.detail?.fr ?? ""}
                  maxLength={200}
                  onChange={(e) => majOption(i, e.target.value === "" ? sansCle(o, "detail") : { ...o, detail: { ...o.detail, fr: e.target.value } })}
                  className={CHAMP}
                />
              </label>
              <button type="button" onClick={() => maj(options.filter((_, k) => k !== i))} className="pb-1 text-xs text-ink-muted hover:text-danger">
                {t("retirer")}
              </button>
            </div>

            <div className="flex flex-wrap items-end gap-3">
              <Pastilles<"activation" | "gesture">
                libelle={t("demande")}
                valeur={asks.kind}
                options={[
                  { value: "activation", label: t("utilisation") },
                  { value: "gesture", label: t("geste") },
                ]}
                onChange={(kind) => {
                  if (kind === asks.kind) return;
                  majOption(i, avecDemande(o, kind === "gesture" ? { kind, gesture: "reckless" } : { kind, activation: utilisations[0]?.id ?? "utilisation" }));
                }}
              />
              {asks.kind === "gesture" ? (
                <Dropdown value={asks.gesture} options={gestesPossibles} onChange={(g) => majOption(i, avecDemande(o, { kind: "gesture", gesture: g as RollGesture }))} aria-label={t("geste")} triggerClassName={LISTE} />
              ) : utilisations.length > 0 ? (
                <Dropdown
                  value={utilisations.some((a) => a.id === asks.activation) ? asks.activation : ""}
                  options={[...(utilisations.some((a) => a.id === asks.activation) ? [] : [{ value: "", label: t("choisir") }]), ...utilisations.map((a) => ({ value: a.id, label: a.label }))]}
                  onChange={(activation) => activation !== "" && majOption(i, avecDemande(o, { kind: "activation", activation }))}
                  aria-label={t("utilisation")}
                  triggerClassName={LISTE}
                />
              ) : (
                <p className="text-xs text-ink-muted">{t("sansUtilisation")}</p>
              )}
            </div>
            {asks.kind === "gesture" && <p className="text-xs text-ink-muted">{t("gesteAide")}</p>}

            <div className="flex flex-col gap-1">
              <span className="text-xs text-ink-soft">{t("auJet")}</span>
              <div className="flex flex-wrap gap-1.5">
                {jetsPermis(asks).map((r) => (
                  <Pastille key={r} active={o.rolls.includes(r)} onClick={() => majOption(i, avecJet(o, r))}>
                    {t(`jets.${r}`)}
                  </Pastille>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-end gap-3 empty:hidden">
              {seulementAuxSorts(o) && (
                <>
                  <ChampNombre libelle={t("niveauMin")} entier valeur={o.spell?.min_level} onChange={(n) => majOption(i, avecNiveaux(o, { min_level: n === undefined ? undefined : Math.min(9, n) }))} />
                  <ChampNombre libelle={t("niveauMax")} entier valeur={o.spell?.max_level} onChange={(n) => majOption(i, avecNiveaux(o, { max_level: n === undefined ? undefined : Math.min(9, n) }))} />
                </>
              )}
              {o.other_creature_m !== undefined && (
                <ChampNombre libelle={t("autreCreature")} suffixe="m" valeur={o.other_creature_m} onChange={(n) => n !== undefined && majOption(i, { ...o, other_creature_m: Math.min(100, n) })} />
              )}
              {seulementAuxDegats(o) && (
                <label className="flex flex-col gap-1 text-xs text-ink-soft">
                  {t("apres")}
                  <Dropdown
                    value={o.after ?? ""}
                    options={[{ value: "", label: t("toujours") }, ...gestesPossibles.filter((g) => g.value === "brutal_strike" || g.value === "flurry_of_blows" || g.value === "reckless" || g.value === "sacred_weapon" || g.value === "true_strike" || g.value === o.after)]}
                    onChange={(g) => majOption(i, g === "" ? sansCle(o, "after") : { ...o, after: g as RollGesture })}
                    aria-label={t("apres")}
                    triggerClassName={LISTE}
                  />
                </label>
              )}
              {(reponses.length > 0 || o.if_option !== undefined) && (
                <label className="flex flex-col gap-1 text-xs text-ink-soft">
                  {t("siChoix")}
                  <Dropdown
                    value={o.if_option ?? ""}
                    options={[
                      { value: "", label: t("toujours") },
                      ...reponses.map((r) => ({ value: r.id, label: r.label })),
                      ...(o.if_option !== undefined && !reponses.some((r) => r.id === o.if_option) ? [{ value: o.if_option, label: o.if_option }] : []),
                    ]}
                    onChange={(r) => majOption(i, r === "" ? sansCle(o, "if_option") : { ...o, if_option: r })}
                    aria-label={t("siChoix")}
                    triggerClassName={LISTE}
                  />
                </label>
              )}
            </div>
          </div>
        );
      })}
      <button type="button" onClick={() => maj([...options, optionNeuve(options, utilisations)])} disabled={options.length >= 20} className="w-fit rounded-full border border-edge px-3 py-1 text-xs text-ink hover:bg-panel-raised disabled:opacity-50">
        {t("ajouter")}
      </button>
    </div>
  );
}
