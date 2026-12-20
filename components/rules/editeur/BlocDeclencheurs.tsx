"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import Dropdown from "@/components/shared/Dropdown";
import { TRIGGER_EVENTS, type Trigger } from "@/src/core/rules/triggers";
import { BUDGET_KINDS } from "@/src/core/rules/actionBudget";
import { draftToTrigger, emptyDraft, triggerToDraft, type ConditionKind, type EffectKind, type TriggerDraft } from "@/lib/triggers/draft";
import type { PropsEditeurDeBloc } from "@/components/rules/editeur/contexte";

interface Ligne {
  /** L'identifiant du déclencheur relu : il se garde (la trace du moteur le cite). Absent : nouveau. */
  id: string | null;
  draft: TriggerDraft;
}

/**
 * V4-63 — les déclencheurs d'une aptitude (bloc `triggers`, V3-A5), repris
 * tels quels de l'ancien formulaire de don : vocabulaires fermés en listes,
 * trois formes de condition, six effets. Un déclencheur que ce formulaire ne
 * sait pas représenter (composé au bac à sable) est gardé tel quel.
 */
export default function BlocDeclencheurs({ data, onChange }: PropsEditeurDeBloc) {
  const t = useTranslations("regles");
  const [etat, setEtat] = useState(() => {
    const lignes: Ligne[] = [];
    const gardes: Trigger[] = [];
    for (const tr of ((data as { triggers?: Trigger[] } | null)?.triggers ?? [])) {
      const draft = triggerToDraft(tr);
      if (draft) lignes.push({ id: tr.id, draft });
      else gardes.push(tr);
    }
    return { lignes, gardes };
  });
  const { lignes, gardes } = etat;

  function ecrire(suivantes: Ligne[]) {
    setEtat({ lignes: suivantes, gardes });
    const pris = new Set([...gardes.map((g) => g.id), ...suivantes.flatMap((l) => (l.id ? [l.id] : []))]);
    let n = 1;
    const neuf = () => {
      let id = `declencheur-${n++}`;
      while (pris.has(id)) id = `declencheur-${n++}`;
      pris.add(id);
      return id;
    };
    // Une ligne incomplète ne part pas : l'avertissement sous la ligne l'a dit.
    const triggers = [...suivantes.map((l) => draftToTrigger(l.draft, l.id ?? neuf())).filter((x): x is Trigger => x !== null), ...gardes];
    onChange(triggers.length > 0 ? { triggers } : null);
  }
  const majDraft = (index: number, patch: Partial<TriggerDraft>) => ecrire(lignes.map((l, i) => (i === index ? { ...l, draft: { ...l.draft, ...patch } } : l)));
  const retirer = (index: number) => ecrire(lignes.filter((_, i) => i !== index));

  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-ink-muted">{t("declencheursIntro")}</p>
        {lignes.map(({ draft: d }, index) => {
          const incomplet = draftToTrigger(d, "x") === null;
          const besoinTexte = ["narrate_hint", "apply_condition", "remove_condition"].includes(d.effectKind);
          const besoinMontant = ["heal", "deal_damage", "grant_budget"].includes(d.effectKind);
          return (
            <div key={index} className="flex flex-col gap-1.5 rounded-md border border-edge/40 p-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-ink-muted">{t("quand")}</span>
                <Dropdown
                  value={d.event}
                  options={TRIGGER_EVENTS.map((e) => ({ value: e, label: e }))}
                  onChange={(v) => majDraft(index, { event: v as TriggerDraft["event"] })}
                  aria-label={t("quand")}
                  triggerClassName="min-w-0 flex-1 rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none transition-colors hover:bg-panel-raised"
                />
                <button type="button" onClick={() => retirer(index)} className="shrink-0 text-xs text-danger hover:underline">
                  {t("retirerDeclencheur")}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-ink-muted">{t("siCondition")}</span>
                <Dropdown
                  value={d.conditionKind}
                  options={[
                    { value: "aucune", label: t("condAucune") },
                    { value: "etiquette", label: t("condEtiquette") },
                    { value: "condition", label: t("condCondition") },
                    { value: "donnee", label: t("condDonnee") },
                  ]}
                  onChange={(v) => majDraft(index, { conditionKind: v as ConditionKind })}
                  aria-label={t("siCondition")}
                  triggerClassName="min-w-0 flex-1 rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none transition-colors hover:bg-panel-raised"
                />
                {d.conditionKind !== "aucune" && (
                  <input
                    value={d.conditionKey}
                    onChange={(e) => majDraft(index, { conditionKey: e.target.value })}
                    placeholder={d.conditionKind === "etiquette" ? "skill:deception" : d.conditionKind === "condition" ? "concentrating" : "damage"}
                    className="w-40 shrink-0 rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none"
                  />
                )}
                {d.conditionKind === "donnee" && (
                  <input
                    type="number"
                    value={d.conditionMin}
                    onChange={(e) => majDraft(index, { conditionMin: e.target.value })}
                    className="w-16 shrink-0 rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none"
                  />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-ink-muted">{t("alors")}</span>
                <Dropdown
                  value={d.effectKind}
                  options={[
                    { value: "narrate_hint", label: t("effetSouffler") },
                    { value: "apply_condition", label: t("effetAppliquerCondition") },
                    { value: "remove_condition", label: t("effetRetirerCondition") },
                    { value: "heal", label: t("effetSoigner") },
                    { value: "deal_damage", label: t("effetDegats") },
                    { value: "grant_budget", label: t("effetBudget") },
                  ]}
                  onChange={(v) => majDraft(index, { effectKind: v as EffectKind })}
                  aria-label={t("alors")}
                  triggerClassName="min-w-0 flex-1 rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none transition-colors hover:bg-panel-raised"
                />
                {besoinTexte && (
                  <input
                    value={d.effectText}
                    onChange={(e) => majDraft(index, { effectText: e.target.value })}
                    className="min-w-0 flex-1 rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none"
                  />
                )}
                {d.effectKind === "grant_budget" && (
                  <Dropdown
                    value={d.budgetKind}
                    options={BUDGET_KINDS.map((k) => ({ value: k, label: k }))}
                    onChange={(v) => majDraft(index, { budgetKind: v as TriggerDraft["budgetKind"] })}
                    aria-label={t("effetBudget")}
                    triggerClassName="shrink-0 rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none transition-colors hover:bg-panel-raised"
                  />
                )}
                {besoinMontant && (
                  <input
                    type="number"
                    value={d.effectAmount}
                    onChange={(e) => majDraft(index, { effectAmount: e.target.value })}
                    className="w-16 shrink-0 rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none"
                  />
                )}
              </div>

              {/* Dit tout de suite qu'une ligne ne partira pas, plutot que de
                  la laisser disparaitre en silence a l'enregistrement. */}
              {incomplet && <p className="text-xs text-danger">{t("declencheurIncomplet")}</p>}
            </div>
          );
        })}

      {gardes.length > 0 && <p className="text-xs text-ink-muted">{t("declencheursConserves", { count: gardes.length })}</p>}
      <button
        type="button"
        onClick={() => ecrire([...lignes, { id: null, draft: emptyDraft() }])}
        className="self-start rounded-full border border-edge px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-panel"
      >
        {t("ajouterDeclencheur")}
      </button>
    </div>
  );
}
