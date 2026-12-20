"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import Dropdown from "@/components/shared/Dropdown";
import { ABILITIES, ABILITY_LABELS, type Ability } from "@/src/core/rules/abilities";
import { ARMOR_TRAININGS, PREREQUISITE_CAPABILITIES, type Prerequisite, type PrerequisitesBlockData } from "@/src/core/schemas/rule-blocks/featBlocks";
import { useContexteEditeur, type PropsEditeurDeBloc } from "@/components/rules/editeur/contexte";
import { ChampNombre, Pastille, Pastilles } from "@/components/rules/editeur/Pastilles";

const GENRES = ["level", "ability", "capability", "armor_training", "class_level", "feat", "text"] as const;
type Genre = (typeof GENRES)[number];

function prerequisNeuf(genre: Genre): Prerequisite {
  switch (genre) {
    case "level":
      return { kind: "level", min: 4 };
    case "ability":
      return { kind: "ability", any: [{ ability: "str", min: 13 }] };
    case "capability":
      return { kind: "capability", any: ["spellcasting"] };
    case "armor_training":
      return { kind: "armor_training", any: ["medium"] };
    case "class_level":
      return { kind: "class_level", class: "", min: 1 };
    case "feat":
      return { kind: "feat", key: "" };
    case "text":
      return { kind: "text", text: "" };
  }
}

/** Ajoute ou retire une valeur d'une liste « une seule suffit », sans jamais la vider. */
function basculer<T>(liste: readonly T[], v: T): T[] {
  if (!liste.includes(v)) return [...liste, v];
  const reste = liste.filter((x) => x !== v);
  return reste.length > 0 ? reste : [...liste];
}

/**
 * V4-63 — les prérequis d'un don (bloc `prerequisites` v2, V4-56) : une ligne
 * par condition, toutes exigées ; dans une ligne, plusieurs valeurs veulent
 * dire « une seule suffit » (Force ou Dextérité 13). Une condition que le
 * moteur ne sait pas lire s'écrit en texte : elle s'affiche, la table la vérifie.
 */
export default function BlocPrerequis({ data, onChange, onErreurs }: PropsEditeurDeBloc) {
  const t = useTranslations("regles.editeur.prerequis");
  const { regles } = useContexteEditeur();
  const all = (data as PrerequisitesBlockData | null)?.all ?? [];
  const classes = useMemo(() => regles.filter((r) => r.entryType === "class").map((r) => ({ value: r.key, label: r.name })), [regles]);
  const dons = useMemo(() => regles.filter((r) => r.entryType === "feature").map((r) => ({ value: r.key, label: r.name })), [regles]);

  function ecrire(suivant: Prerequisite[]) {
    const incomplets = suivant.filter((p) => (p.kind === "class_level" && p.class === "") || (p.kind === "feat" && p.key === "") || (p.kind === "text" && p.text.trim() === ""));
    onErreurs(incomplets.length > 0 ? [t("incomplet")] : []);
    onChange(suivant.length > 0 ? { all: suivant } : null);
  }
  const maj = (i: number, p: Prerequisite) => ecrire(all.map((x, k) => (k === i ? p : x)));

  return (
    <div className="flex flex-col gap-3">
      {all.map((p, i) => (
        <div key={i} className="flex flex-col gap-2 rounded-lg border border-edge/60 p-2">
          <div className="flex items-start justify-between gap-2">
            <Pastilles libelle={t("genre")} valeur={p.kind} options={GENRES.map((g) => ({ value: g, label: t(`genres.${g}`) }))} onChange={(g) => maj(i, prerequisNeuf(g))} />
            <button type="button" onClick={() => ecrire(all.filter((_, k) => k !== i))} className="shrink-0 text-xs text-ink-muted hover:text-danger">
              {t("retirer")}
            </button>
          </div>
          {p.kind === "level" && <ChampNombre libelle={t("niveauMin")} entier valeur={p.min} onChange={(n) => n !== undefined && maj(i, { ...p, min: Math.min(30, n) })} />}
          {p.kind === "ability" && (
            <div className="flex flex-col gap-2">
              {p.any.map((a, k) => (
                <div key={k} className="flex flex-wrap items-end gap-2">
                  <Dropdown
                    value={a.ability}
                    options={ABILITIES.map((x) => ({ value: x, label: ABILITY_LABELS[x] }))}
                    onChange={(v) => maj(i, { ...p, any: p.any.map((y, j) => (j === k ? { ...y, ability: v as Ability } : y)) })}
                    aria-label={t("caracteristique")}
                    triggerClassName="w-40 rounded-md border border-edge bg-transparent px-2 py-1.5 text-sm text-ink outline-none"
                  />
                  <ChampNombre libelle={t("valeurMin")} entier valeur={a.min} onChange={(n) => n !== undefined && maj(i, { ...p, any: p.any.map((y, j) => (j === k ? { ...y, min: Math.min(30, n) } : y)) })} />
                  {p.any.length > 1 && (
                    <button type="button" onClick={() => maj(i, { ...p, any: p.any.filter((_, j) => j !== k) })} className="pb-2 text-xs text-ink-muted hover:text-danger">
                      {t("retirer")}
                    </button>
                  )}
                </div>
              ))}
              <button type="button" onClick={() => maj(i, { ...p, any: [...p.any, { ability: "dex", min: p.any[0]?.min ?? 13 }] })} className="w-fit text-xs text-accent hover:underline">
                {t("ouUneAutre")}
              </button>
            </div>
          )}
          {p.kind === "capability" && (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("genres.capability")}>
              {PREREQUISITE_CAPABILITIES.map((c) => (
                <Pastille key={c} active={p.any.includes(c)} onClick={() => maj(i, { ...p, any: basculer(p.any, c) })}>
                  {t(`capacites.${c}`)}
                </Pastille>
              ))}
            </div>
          )}
          {p.kind === "armor_training" && (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("genres.armor_training")}>
              {ARMOR_TRAININGS.map((c) => (
                <Pastille key={c} active={p.any.includes(c)} onClick={() => maj(i, { ...p, any: basculer(p.any, c) })}>
                  {t(`armures.${c}`)}
                </Pastille>
              ))}
            </div>
          )}
          {p.kind === "class_level" && (
            <div className="flex flex-wrap items-end gap-2">
              <Dropdown
                value={p.class}
                options={[{ value: "", label: t("choisir") }, ...classes]}
                onChange={(v) => maj(i, { ...p, class: v, label: classes.find((c) => c.value === v)?.label })}
                aria-label={t("classe")}
                triggerClassName="w-48 rounded-md border border-edge bg-transparent px-2 py-1.5 text-sm text-ink outline-none"
              />
              <ChampNombre libelle={t("niveauMin")} entier valeur={p.min} onChange={(n) => n !== undefined && maj(i, { ...p, min: Math.min(20, n) })} />
            </div>
          )}
          {p.kind === "feat" && (
            <Dropdown
              value={p.key}
              options={[{ value: "", label: t("choisir") }, ...dons]}
              onChange={(v) => maj(i, { ...p, key: v, label: dons.find((d) => d.value === v)?.label })}
              aria-label={t("genres.feat")}
              triggerClassName="w-64 rounded-md border border-edge bg-transparent px-2 py-1.5 text-sm text-ink outline-none"
            />
          )}
          {p.kind === "text" && (
            <input
              value={p.text}
              maxLength={300}
              placeholder={t("texteExemple")}
              onChange={(e) => maj(i, { ...p, text: e.target.value })}
              className="w-full rounded-md border border-edge bg-transparent px-2 py-1.5 text-sm text-ink outline-none"
            />
          )}
        </div>
      ))}
      <button type="button" onClick={() => ecrire([...all, prerequisNeuf("level")])} className="w-fit rounded-full border border-edge px-3 py-1 text-xs text-ink hover:bg-panel-raised">
        {t("ajouter")}
      </button>
    </div>
  );
}
