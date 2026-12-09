"use client";

import { parsePrerequisiteText } from "@/src/core/schemas/rule-blocks/featBlocks";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import Dropdown from "@/components/shared/Dropdown";
import DescriptionTextarea from "@/components/rules/DescriptionTextarea";
import { clearWorldRuleEntriesCache } from "@/components/blocks/useWorldRuleEntries";
import { MODIFIER_OP_LABELS_FR, modifierTargetLabel } from "@/src/i18n/fr";
import { MODIFIER_TARGET_OPTIONS, OPS_BY_TARGET_CATEGORY, modifierOpNeedsValue, modifierTargetOption } from "@/src/core/rules/modifierTargets";
import type { ModifierOp } from "@/src/core/rules/sheet";
import { isRollTarget } from "@/src/core/schemas/rule-blocks/primitives";
import { TRIGGER_EVENTS } from "@/src/core/rules/triggers";
import { BUDGET_KINDS } from "@/src/core/rules/actionBudget";
import type { Trigger } from "@/src/core/rules/triggers";
import { draftToTrigger, emptyDraft, triggerToDraft, type ConditionKind, type EffectKind, type TriggerDraft } from "@/lib/triggers/draft";
import { featureFormValues } from "@/src/core/rules/homebrewEdit";
import type { FormulaNode } from "@/src/core/formula";
import ChampFormule from "@/components/rules/briques/ChampFormule";
import { modificateursDeLaFiche, texteVersValeur } from "@/lib/ui/modificateursFiche";
import { useHomebrewEntryForEdit } from "@/components/rules/useHomebrewEntryForEdit";

interface SelectableRuleset {
  id: string;
  name: string;
  is_official_base: boolean;
}

interface ModifierDraft {
  target: string;
  op: ModifierOp;
  value: string;
}

const TARGET_DROPDOWN_OPTIONS = MODIFIER_TARGET_OPTIONS.map((o) => ({ value: o.target, label: modifierTargetLabel(o.target) }));

/**
 * Identifiant d'un declencheur, derive du nom de la fiche. Il doit etre
 * STABLE et lisible : c'est lui qui apparait dans la trace du moteur et
 * dans `failures` quand la regle echoue — « vigilant-1 » se retrouve,
 * un uuid non.
 */
function slugForTriggerId(name: string): string {
  const slug = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return slug === "" ? "declencheur" : slug;
}

function defaultOpForTarget(target: string): ModifierOp {
  const option = modifierTargetOption(target);
  return option ? OPS_BY_TARGET_CATEGORY[option.category][0] : "add";
}

/**
 * Formulaire dedie "Creer un don ou une aptitude" — meme famille que
 * `CreateHomebrewBackgroundForm.tsx`/`CreateHomebrewWeaponForm.tsx`, mais
 * pour `entry_type: "feature"` (categorie SRD "Feats", et plus largement
 * toute aptitude nommee independante d'une classe). Premiere brique de la
 * refonte des outils de regles (retour utilisateur) : c'est l'entree que
 * `CreateHomebrewBackgroundForm.tsx` recherche desormais via
 * `RuleEntryAutocomplete` pour son champ "don accorde", au lieu de creer
 * elle-meme une entree compagnon a la volee.
 *
 * "Effets chiffres" (optionnel) genere un bloc `modifiers`, lu par
 * `resolvedRuleset.ts`/`characterSheet()` (retour utilisateur : "generalise
 * les modificateurs d'abord" — le moteur ne se contentait avant que de
 * texte descriptif pour tout don, meme officiel). Cibles fermees
 * (`MODIFIER_TARGET_OPTIONS`) : seules celles reellement calculees par la
 * fiche derivee sont proposees — pas d'"Initiative" par exemple, jamais
 * suivie par `characterSheet()` aujourd'hui, qui serait une promesse non
 * tenue. Un don dont l'effet ne rentre dans aucune de ces cibles (la
 * plupart des dons reels — relances conditionnelles, avantages situationnels)
 * reste purement descriptif, comme "Chanceux"/"Indomptable" du SRD
 * aujourd'hui : `creerDonMaisonIntro` le dit explicitement.
 */
export default function CreateHomebrewFeatureForm({
  worldSlug,
  onDone,
  edit,
}: {
  worldSlug: string;
  /** Ouvert en fenetre flottante (retour utilisateur, V2) : ferme la fenetre au lieu de naviguer vers la fiche creee — jamais fourni depuis la route en plein cadre, qui garde la navigation habituelle. */
  onDone?: () => void;
  /** V3.1-2 : rouvre une fiche maison existante pour la modifier en place (meme cle). */
  edit?: { entryKey: string; onCancel: () => void };
}) {
  const t = useTranslations("regles");
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [currentRuleset, setCurrentRuleset] = useState<SelectableRuleset | null>(null);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [prerequisites, setPrerequisites] = useState<string[]>([]);
  const [modifiers, setModifiers] = useState<ModifierDraft[]>([]);
  const [triggers, setTriggers] = useState<TriggerDraft[]>([]);
  // V3.1-2 : les declencheurs que le formulaire ne sait pas representer
  // (composes au bac a sable, en JSON) sont gardes tels quels et renvoyes
  // a l'enregistrement — les rouvrir ici les detruirait.
  const [preservedTriggers, setPreservedTriggers] = useState<Trigger[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/worlds/${worldSlug}/ruleset`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error())))
      .then((body: { options: SelectableRuleset[]; current: string | null }) => {
        setCurrentRuleset(body.options.find((o) => o.id === body.current) ?? null);
      })
      .catch(() => setError(t("erreurChargementRulesets")))
      .finally(() => setLoading(false));
  }, [worldSlug, t]);

  // V3.1-2 : pre-remplir depuis la fiche relue, une seule fois.
  const { entry: editEntry, error: editError } = useHomebrewEntryForEdit(currentRuleset?.id ?? null, edit?.entryKey);
  // Ajuste l'etat pendant le rendu plutot que dans un effet (meme motif
  // que `EntityTree.tsx`) : le formulaire se remplit au premier rendu
  // qui dispose de la fiche, sans rendu intermediaire vide.
  const [prefilledFrom, setPrefilledFrom] = useState<typeof editEntry>(null);
  if (editEntry && editEntry !== prefilledFrom) {
    setPrefilledFrom(editEntry);
    const v = featureFormValues(editEntry.blocks);
    setName(editEntry.name);
    setDescription(v.description);
    setPrerequisites(v.prerequisites);
    // La valeur peut être une formule : `featureFormValues` la rendrait en « [object Object] », la lecture se fait donc à part.
    setModifiers(modificateursDeLaFiche(editEntry.blocks).map((m) => ({ target: m.target, op: m.op, value: m.value })));
    const drafts: TriggerDraft[] = [];
    const preserved: Trigger[] = [];
    for (const trigger of v.triggers) {
      const draft = triggerToDraft(trigger);
      if (draft) drafts.push(draft);
      else preserved.push(trigger);
    }
    setTriggers(drafts);
    setPreservedTriggers(preserved);
  }

  function updatePrerequisite(index: number, value: string) {
    setPrerequisites((prev) => prev.map((p, i) => (i === index ? value : p)));
  }

  function addPrerequisite() {
    setPrerequisites((prev) => [...prev, ""]);
  }

  function removePrerequisite(index: number) {
    setPrerequisites((prev) => prev.filter((_, i) => i !== index));
  }

  function addModifier() {
    const target = MODIFIER_TARGET_OPTIONS[0].target;
    setModifiers((prev) => [...prev, { target, op: defaultOpForTarget(target), value: "1" }]);
  }

  function updateModifierTarget(index: number, target: string) {
    setModifiers((prev) => prev.map((m, i) => (i === index ? { ...m, target, op: defaultOpForTarget(target) } : m)));
  }

  function updateModifierOp(index: number, op: ModifierOp) {
    setModifiers((prev) => prev.map((m, i) => (i === index ? { ...m, op } : m)));
  }

  function updateModifierValue(index: number, value: string) {
    setModifiers((prev) => prev.map((m, i) => (i === index ? { ...m, value } : m)));
  }

  function removeModifier(index: number) {
    setModifiers((prev) => prev.filter((_, i) => i !== index));
  }

  function addTrigger() {
    setTriggers((prev) => [...prev, emptyDraft()]);
  }

  function updateTrigger(index: number, patch: Partial<TriggerDraft>) {
    setTriggers((prev) => prev.map((d, i) => (i === index ? { ...d, ...patch } : d)));
  }

  function removeTrigger(index: number) {
    setTriggers((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!currentRuleset || !name.trim() || !description.trim()) return;

    setSubmitting(true);
    setError(null);

    const cleanPrerequisites = prerequisites.map((p) => p.trim()).filter((p) => p.length > 0);
    // Un brouillon incomplet est ECARTE plutot que d'emporter tout l'import
    // de la fiche : `draftToTrigger` rend `null`, et l'avertissement sous la
    // section a deja prevenu l'auteur.
    // Les identifiants des declencheurs conserves sont gardes ; un nouveau
    // numero saute ceux deja pris, pour ne jamais en dupliquer un.
    const takenIds = new Set(preservedTriggers.map((tr) => tr.id));
    let nextNumber = 1;
    function freshTriggerId(): string {
      let id = `${slugForTriggerId(name)}-${nextNumber++}`;
      while (takenIds.has(id)) id = `${slugForTriggerId(name)}-${nextNumber++}`;
      return id;
    }
    const cleanTriggers = [
      ...triggers.map((d) => draftToTrigger(d, freshTriggerId())).filter((tr): tr is NonNullable<typeof tr> => tr !== null),
      ...preservedTriggers,
    ];

    // La valeur est une formule (ADR 0074) : un nombre reste un nombre, un dé n'est permis que sur une cible de jet.
    const cleanModifiers: { target: string; op: ModifierOp; value?: number | FormulaNode }[] = [];
    for (const m of modifiers) {
      if (!modifierOpNeedsValue(m.op)) {
        cleanModifiers.push({ target: m.target, op: m.op });
        continue;
      }
      const valeur = texteVersValeur(m.value, m.target);
      if (!valeur.ok) {
        setError(`${modifierTargetLabel(m.target)} : ${valeur.erreur}`);
        setSubmitting(false);
        return;
      }
      cleanModifiers.push({ target: m.target, op: m.op, value: valeur.value });
    }

    const entry = {
      name: name.trim(),
      entry_type: "feature",
      blocks: [
        {
          block_type: "description",
          display: { label: "Description", layout: "prose" },
          data: { segments: [{ text: description.trim() }] },
        },
        ...(cleanPrerequisites.length > 0
          ? [
              {
                block_type: "prerequisites" as const,
                display: { label: "Prérequis", layout: "chips" },
                // V4-56 : la forme 2, des conditions lues par le moteur ; une ligne non reconnue reste en texte.
                data: { all: cleanPrerequisites.map(parsePrerequisiteText) },
              },
            ]
          : []),
        ...(cleanModifiers.length > 0
          ? [
              {
                block_type: "modifiers" as const,
                display: { label: "Effets chiffrés", layout: "key_values" },
                data: { modifiers: cleanModifiers },
              },
            ]
          : []),
        ...(cleanTriggers.length > 0
          ? [
              {
                block_type: "triggers" as const,
                display: { label: "Déclencheurs", layout: "key_values" },
                data: { triggers: cleanTriggers },
              },
            ]
          : []),
      ],
    };

    // V3.1-2 : en modification, la fiche est reecrite en place (meme cle) ;
    // sinon elle part par l'import, comme toute nouvelle fiche.
    const res = edit
      ? await fetch(`/api/rulesets/${currentRuleset.id}/entries/${edit.entryKey}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(entry),
        })
      : await fetch(`/api/rulesets/${currentRuleset.id}/import`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ entries: [entry] }),
        });

    setSubmitting(false);
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      setError(body?.error ?? t("erreurCreationDon"));
      return;
    }

    if (edit) {
      clearWorldRuleEntriesCache(worldSlug);
      onDone?.();
      return;
    }

    const body = (await res.json()) as { imported: { entryKey: string; name: string }[]; errors: { message: string }[] };
    if (body.errors.length > 0) {
      setError(body.errors[0].message);
      return;
    }
    clearWorldRuleEntriesCache(worldSlug);
    if (onDone) {
      onDone();
      return;
    }
    // La page de la nouvelle regle est dynamique : la navigation la demande
    // fraiche au serveur, et la liste laterale s'est rechargee sur
    // `clearWorldRuleEntriesCache`. Plus de `router.refresh()` en plus (C5).
    router.push(`/m/${worldSlug}/regles/${body.imported[0].entryKey}`);
  }

  if (loading) return <p className="text-sm text-ink-muted">{t("chargementRulesets")}</p>;

  if (!currentRuleset || currentRuleset.is_official_base) {
    return <p className="text-sm text-ink-muted">{t("donMaisonNeedsVariante")}</p>;
  }

  if (edit && editError) return <p className="text-sm text-danger">{editError}</p>;
  if (edit && !editEntry) return <p className="text-sm text-ink-muted">{t("lectureFiche")}</p>;

  return (
    <form onSubmit={handleSubmit} className="flex max-w-2xl flex-col gap-4">
      <h1 className="text-base font-semibold text-ink">{edit && editEntry ? t("modifierFicheMaison", { name: editEntry.name }) : t("creerDonMaison")}</h1>
      <p className="text-xs text-ink-muted">{edit ? t("modifierFicheIntro") : t("creerDonMaisonVariante", { name: currentRuleset.name })}</p>
      <p className="text-xs text-ink-muted">{t("creerDonMaisonIntro")}</p>

      <label className="flex flex-col gap-1 text-sm text-ink">
        {t("nomDuDon")}
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          className="rounded-md border border-edge bg-transparent px-2 py-1.5 text-sm text-ink outline-none"
        />
      </label>

      <div className="flex flex-col gap-1 text-sm text-ink">
        {t("descriptionDuDon")}
        <DescriptionTextarea value={description} onChange={setDescription} required rows={4} />
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-sm text-ink">{t("prerequis")}</span>
        {prerequisites.map((p, index) => (
          <div key={index} className="flex items-center gap-2">
            <input
              value={p}
              onChange={(e) => updatePrerequisite(index, e.target.value)}
              placeholder={t("prerequisExemple")}
              className="flex-1 rounded-md border border-edge bg-transparent px-2 py-1.5 text-sm text-ink outline-none"
            />
            <button type="button" onClick={() => removePrerequisite(index)} className="shrink-0 text-xs text-danger hover:underline">
              {t("retirerOption")}
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={addPrerequisite}
          className="self-start rounded-full border border-edge px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-panel"
        >
          {t("ajouterPrerequis")}
        </button>
      </div>

      <div className="flex flex-col gap-2 rounded-md border border-edge/60 bg-panel-sunken p-3">
        <span className="text-sm text-ink">{t("effetsChiffres")}</span>
        <p className="text-xs text-ink-muted">{t("effetsChiffresAide")}</p>
        {modifiers.map((modifier, index) => {
          const needsValue = modifierOpNeedsValue(modifier.op);
          const category = modifierTargetOption(modifier.target)?.category;
          const opOptions = (category ? OPS_BY_TARGET_CATEGORY[category] : (["add"] as const)).map((op) => ({
            value: op,
            label: MODIFIER_OP_LABELS_FR[op],
          }));
          return (
            <div key={index} className="flex flex-wrap items-center gap-1.5">
              <Dropdown
                value={modifier.target}
                options={TARGET_DROPDOWN_OPTIONS}
                onChange={(v) => updateModifierTarget(index, v)}
                aria-label={t("cibleDuModificateur")}
                triggerClassName="min-w-0 flex-1 rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none transition-colors hover:bg-panel-raised"
              />
              <Dropdown
                value={modifier.op}
                options={opOptions}
                onChange={(v) => updateModifierOp(index, v as ModifierOp)}
                aria-label={t("operationDuModificateur")}
                triggerClassName="shrink-0 rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none transition-colors hover:bg-panel-raised"
              />
              {needsValue && (
                <div className="w-full shrink-0 sm:w-56">
                  <ChampFormule
                    libelle={t("valeurDuModificateur")}
                    valeur={modifier.value}
                    onChange={(v) => updateModifierValue(index, v)}
                    sansDes={!isRollTarget(modifier.target)}
                  />
                </div>
              )}
              <button type="button" onClick={() => removeModifier(index)} className="shrink-0 text-xs text-danger hover:underline">
                {t("retirerOption")}
              </button>
            </div>
          );
        })}
        <button
          type="button"
          onClick={addModifier}
          className="self-start rounded-full border border-edge px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-panel"
        >
          {t("ajouterEffetChiffre")}
        </button>
      </div>

      {/* Declencheurs (V3-A5) — meme forme que « Effets chiffres » juste
          au-dessus : vocabulaires FERMES en listes deroulantes, jamais un
          champ libre pour un ensemble ferme. Trois formes de condition et
          six effets couvrent les regles maison ordinaires ; une regle
          complexe se compose dans le bac a sable, en JSON. */}
      <div className="flex flex-col gap-2 rounded-md border border-edge/50 bg-panel-sunken p-3">
        <span className="text-sm text-ink">{t("declencheursSection")}</span>
        <p className="text-xs text-ink-muted">{t("declencheursIntro")}</p>

        {triggers.map((d, index) => {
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
                  onChange={(v) => updateTrigger(index, { event: v as TriggerDraft["event"] })}
                  aria-label={t("quand")}
                  triggerClassName="min-w-0 flex-1 rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none transition-colors hover:bg-panel-raised"
                />
                <button type="button" onClick={() => removeTrigger(index)} className="shrink-0 text-xs text-danger hover:underline">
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
                  onChange={(v) => updateTrigger(index, { conditionKind: v as ConditionKind })}
                  aria-label={t("siCondition")}
                  triggerClassName="min-w-0 flex-1 rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none transition-colors hover:bg-panel-raised"
                />
                {d.conditionKind !== "aucune" && (
                  <input
                    value={d.conditionKey}
                    onChange={(e) => updateTrigger(index, { conditionKey: e.target.value })}
                    placeholder={d.conditionKind === "etiquette" ? "skill:deception" : d.conditionKind === "condition" ? "concentrating" : "damage"}
                    className="w-40 shrink-0 rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none"
                  />
                )}
                {d.conditionKind === "donnee" && (
                  <input
                    type="number"
                    value={d.conditionMin}
                    onChange={(e) => updateTrigger(index, { conditionMin: e.target.value })}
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
                  onChange={(v) => updateTrigger(index, { effectKind: v as EffectKind })}
                  aria-label={t("alors")}
                  triggerClassName="min-w-0 flex-1 rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none transition-colors hover:bg-panel-raised"
                />
                {besoinTexte && (
                  <input
                    value={d.effectText}
                    onChange={(e) => updateTrigger(index, { effectText: e.target.value })}
                    className="min-w-0 flex-1 rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none"
                  />
                )}
                {d.effectKind === "grant_budget" && (
                  <Dropdown
                    value={d.budgetKind}
                    options={BUDGET_KINDS.map((k) => ({ value: k, label: k }))}
                    onChange={(v) => updateTrigger(index, { budgetKind: v as TriggerDraft["budgetKind"] })}
                    aria-label={t("effetBudget")}
                    triggerClassName="shrink-0 rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none transition-colors hover:bg-panel-raised"
                  />
                )}
                {besoinMontant && (
                  <input
                    type="number"
                    value={d.effectAmount}
                    onChange={(e) => updateTrigger(index, { effectAmount: e.target.value })}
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

        {preservedTriggers.length > 0 && (
          <p className="text-xs text-ink-muted">{t("declencheursConserves", { count: preservedTriggers.length })}</p>
        )}

        <button
          type="button"
          onClick={addTrigger}
          className="self-start rounded-full border border-edge px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-panel"
        >
          {t("ajouterDeclencheur")}
        </button>
      </div>

      {error && <p className="text-sm text-danger">{error}</p>}

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={submitting || !name.trim() || !description.trim()}
          className="self-start rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50"
        >
          {submitting ? (edit ? t("enregistrementEnCours") : t("creationEnCours")) : edit ? t("enregistrerModifications") : t("creerDon")}
        </button>
        {edit && (
          <button type="button" onClick={edit.onCancel} className="text-sm text-ink-muted hover:text-ink">
            {t("annulerModification")}
          </button>
        )}
      </div>
    </form>
  );
}
