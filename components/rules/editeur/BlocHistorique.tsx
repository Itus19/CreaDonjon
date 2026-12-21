"use client";

import { useTranslations } from "next-intl";
import RuleEntryAutocomplete from "@/components/blocks/RuleEntryAutocomplete";
import type { BackgroundBlockData, BackgroundEquipmentItem, BackgroundEquipmentOption } from "@/src/core/schemas/rule-blocks";
import { ABILITIES, ABILITY_LABELS, SKILLS } from "@/src/core/rules/sheet";
import { SKILL_LABELS_FR } from "@/src/i18n/fr";
import { useOpenRuleToolLink } from "@/components/shell/useOpenRuleToolLink";
import { useContexteEditeur, type PropsEditeurDeBloc } from "@/components/rules/editeur/contexte";
import { Pastille } from "@/components/rules/editeur/Pastilles";

const OBJETS = ["item", "weapon", "armor", "magic_item", "mount"] as const;
const DONS = ["feature"] as const;
const champ = "rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none";

/**
 * V4-63, PR 4 — un historique (`background`, ADR 0156) : trois
 * caractéristiques en pastilles, le don d'origine (une vraie fiche, cherchée
 * dans les règles du monde), les compétences, l'outil, puis l'équipement de
 * départ A / B, comme l'ancien formulaire (retiré). Un objet « au choix »
 * d'une catégorie du SRD se garde tel quel.
 */
export default function BlocHistorique({ data, onChange, onErreurs }: PropsEditeurDeBloc) {
  const t = useTranslations("regles.editeur.historique");
  const { regles, worldSlug } = useContexteEditeur();
  const creerDon = useOpenRuleToolLink(worldSlug, "nouveau-don");
  const d = data as BackgroundBlockData;
  const nomDe = (cle: string) => regles.find((r) => r.key === cle)?.name;

  function maj(suivant: BackgroundBlockData) {
    const erreurs: string[] = [];
    if (suivant.ability_scores.length !== 3) erreurs.push(t("troisCaracs"));
    if (!suivant.feat.key || !nomDe(suivant.feat.key)) erreurs.push(t("donInconnu"));
    if (suivant.equipment_options.length === 0) erreurs.push(t("uneOption"));
    onErreurs(erreurs);
    onChange(suivant);
  }
  const majOption = (i: number, o: BackgroundEquipmentOption) => maj({ ...d, equipment_options: d.equipment_options.map((x, k) => (k === i ? o : x)) });
  const majObjet = (i: number, j: number, it: BackgroundEquipmentItem) => {
    const o = d.equipment_options[i]!;
    majOption(i, { ...o, items: o.items.map((x, k) => (k === j ? it : x)) });
  };
  const objetChoisi = (it: BackgroundEquipmentItem, cle: string): BackgroundEquipmentItem => {
    const nom = nomDe(cle);
    return nom ? { label: nom, quantity: it.quantity, ref: { kind: "rule", key: cle } } : { label: cle.trim(), quantity: it.quantity };
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-ink-soft">{t("caracteristiques")}</span>
        <div className="flex flex-wrap gap-1.5">
          {ABILITIES.map((a) => {
            const active = d.ability_scores.includes(a);
            return (
              <Pastille key={a} active={active} onClick={() => maj({ ...d, ability_scores: active ? d.ability_scores.filter((x) => x !== a) : [...d.ability_scores, a].slice(-3) })}>
                {ABILITY_LABELS[a]}
              </Pastille>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-ink-soft">{t("don")}</span>
        <RuleEntryAutocomplete worldSlug={worldSlug} entryTypes={DONS} value={d.feat.key} onChange={(key) => maj({ ...d, feat: { kind: "rule", key } })} placeholder={t("chercherDon")} className={`${champ} w-full`} />
        <p className="text-xs text-ink-muted">
          {t("donAbsent")}{" "}
          <a href={creerDon.href} onClick={creerDon.onClick} className="text-link-rule underline-offset-2 hover:underline">
            {t("creerDon")}
          </a>
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-ink-soft">{t("competences")}</span>
        <div className="flex flex-wrap gap-1.5">
          {SKILLS.map((s) => {
            const active = d.skill_proficiencies.includes(s);
            return (
              <Pastille key={s} active={active} onClick={() => maj({ ...d, skill_proficiencies: active ? d.skill_proficiencies.filter((x) => x !== s) : [...d.skill_proficiencies, s] })}>
                {SKILL_LABELS_FR[s]}
              </Pastille>
            );
          })}
        </div>
      </div>

      <label className="flex flex-col gap-1 text-xs text-ink-soft">
        {t("outil")}
        <input
          value={d.tool_proficiency ?? ""}
          maxLength={120}
          onChange={(e) => {
            const suivant: BackgroundBlockData = { ...d, tool_proficiency: e.target.value };
            if (!e.target.value) delete suivant.tool_proficiency;
            maj(suivant);
          }}
          className={`${champ} w-full`}
        />
      </label>

      <div className="flex flex-col gap-2">
        <span className="text-xs text-ink-soft">{t("equipement")}</span>
        {d.equipment_options.map((o, i) => (
          <div key={i} className="flex flex-col gap-2 rounded-lg border border-edge/60 p-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-ink-muted">{t("option", { lettre: o.label })}</span>
              {d.equipment_options.length > 1 && (
                <button
                  type="button"
                  onClick={() => maj({ ...d, equipment_options: d.equipment_options.filter((_, k) => k !== i).map((x, k) => ({ ...x, label: String.fromCharCode(65 + k) })) })}
                  className="text-xs text-ink-muted hover:text-danger"
                >
                  {t("retirer")}
                </button>
              )}
            </div>
            {o.items.map((it, j) => (
              <div key={j} className="flex items-center gap-1.5">
                <div className="min-w-0 flex-1">
                  {it.category_options ? (
                    <span className="text-sm text-ink">
                      {it.label} <span className="text-xs text-ink-muted">({t("auChoix")})</span>
                    </span>
                  ) : (
                    <RuleEntryAutocomplete
                      worldSlug={worldSlug}
                      entryTypes={OBJETS}
                      value={it.ref?.key ?? it.label}
                      onChange={(cle) => majObjet(i, j, objetChoisi(it, cle))}
                      placeholder={t("chercherObjet")}
                      className={`${champ} w-full`}
                    />
                  )}
                </div>
                <input
                  type="number"
                  min={1}
                  value={it.quantity}
                  aria-label={t("quantite")}
                  onChange={(e) => majObjet(i, j, { ...it, quantity: Math.max(1, Math.round(e.target.valueAsNumber || 1)) })}
                  className={`${champ} w-16 shrink-0`}
                />
                <button type="button" onClick={() => majOption(i, { ...o, items: o.items.filter((_, k) => k !== j) })} className="shrink-0 text-xs text-ink-muted hover:text-danger">
                  {t("retirer")}
                </button>
              </div>
            ))}
            <div className="flex flex-wrap items-end gap-3">
              <button type="button" onClick={() => majOption(i, { ...o, items: [...o.items, { label: "", quantity: 1 }] })} className="w-fit rounded-full border border-edge px-3 py-1 text-xs text-ink hover:bg-panel-raised">
                {t("ajouterObjet")}
              </button>
              <label className="flex items-center gap-1.5 text-xs text-ink-soft">
                {t("or")}
                <input
                  type="number"
                  min={0}
                  value={o.gold?.value ?? ""}
                  onChange={(e) => {
                    const n = e.target.valueAsNumber;
                    const suivante: BackgroundEquipmentOption = { ...o, gold: { value: n, unit: o.gold?.unit ?? "gp" } };
                    if (!Number.isFinite(n)) delete suivante.gold;
                    majOption(i, suivante);
                  }}
                  className={`${champ} w-20`}
                />
                {t("po")}
              </label>
            </div>
          </div>
        ))}
        <button
          type="button"
          onClick={() => maj({ ...d, equipment_options: [...d.equipment_options, { label: String.fromCharCode(65 + d.equipment_options.length), items: [], gold: { value: 50, unit: "gp" } }] })}
          className="w-fit rounded-full border border-edge px-3 py-1 text-xs text-ink hover:bg-panel-raised"
        >
          {t("ajouterOption")}
        </button>
      </div>
    </div>
  );
}
