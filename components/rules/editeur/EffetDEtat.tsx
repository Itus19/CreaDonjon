"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { ABILITIES, ABILITY_LABELS, type Ability } from "@/src/core/rules/abilities";
import { ACTION_RESTRICTIONS, ATTACK_RANGES, type DurableEffect, type RollsBrick, type SourceLinkBrick } from "@/src/core/schemas/rule-blocks/effectVocabulary";
import { basculerDans, modificateursEcrits, modificateursVersBrouillons, nouveauModificateur } from "@/lib/ui/briquesRegle";
import { champsGardes, effetDEtatMaj } from "@/lib/ui/effetDEtat";
import { EditeurModificateurs } from "@/components/rules/briques/BriqueEffet";
import { BoutonPetit } from "@/components/rules/briques/ContexteBriques";
import { Pastille, Pastilles } from "@/components/rules/editeur/Pastilles";
import { useContexteEditeur } from "@/components/rules/editeur/contexte";

const LIENS = ["no_approach", "no_harm", "others_attack_disadvantage", "source_attack_disadvantage", "source_social_advantage", "revealed_to_source"] as const;
type CaseDuLien = (typeof LIENS)[number];

function Section({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-ink-soft">{titre}</span>
      {children}
    </div>
  );
}

/**
 * V4-63 (PR 2, « Compléter d'abord ») — ce que le moteur joue d'un état
 * (`condition_effects.effect`, briques D8, D9, D10 de V4-105) : les états
 * qu'il inclut, ses interdits, les jets subis, le lien à sa source et ses
 * modificateurs, en pastilles. Les champs sans éditeur (niveaux de
 * l'Épuisement…) se gardent tels quels, et l'écran le dit.
 */
export default function EffetDEtat({ effet, onChange, onErreurs }: { effet: DurableEffect; onChange: (e: DurableEffect) => void; onErreurs: (erreurs: string[]) => void }) {
  const t = useTranslations("regles.editeur.etat");
  const tb = useTranslations("regles.briques");
  const { regles } = useContexteEditeur();
  const etats = regles.filter((r) => r.entryType === "condition");
  const [modificateurs, setModificateurs] = useState(() => modificateursVersBrouillons(effet.modifiers));
  const maj = (changes: Parameters<typeof effetDEtatMaj>[1]) => onChange(effetDEtatMaj(effet, changes));
  const jets: RollsBrick = effet.rolls ?? {};
  const majJets = (r: Partial<RollsBrick>) => maj({ rolls: { ...jets, ...r } as RollsBrick });
  const lien: Partial<SourceLinkBrick> = effet.source_link ?? {};
  const majLien = (l: Partial<SourceLinkBrick>) => maj({ source_link: { ...lien, ...l } as SourceLinkBrick });
  const attaques = jets.attacks_against ?? [];
  const sauvegardes = jets.saves ?? [];
  const gardes = champsGardes(effet);

  function majModificateurs(suivante: typeof modificateurs) {
    setModificateurs(suivante);
    const r = modificateursEcrits(suivante);
    onErreurs(r.erreurs);
    if (r.erreurs.length === 0) maj({ modifiers: r.modifiers });
  }

  return (
    <div className="flex flex-col gap-4 rounded-lg border border-edge/60 p-3">
      <Section titre={t("inclus")}>
        <div className="flex flex-wrap gap-1.5">
          {etats.map((e) => (
            <Pastille key={e.key} active={effet.conditions.includes(e.key)} onClick={() => maj({ conditions: basculerDans(effet.conditions, e.key) })}>
              {e.name}
            </Pastille>
          ))}
        </div>
      </Section>

      <Section titre={t("interdits")}>
        <div className="flex flex-wrap gap-1.5">
          {ACTION_RESTRICTIONS.map((r) => (
            <Pastille key={r} active={effet.restrictions?.includes(r) ?? false} onClick={() => maj({ restrictions: basculerDans(effet.restrictions ?? [], r) })}>
              {t(`restrictions.${r}`)}
            </Pastille>
          ))}
        </div>
      </Section>

      <Section titre={t("attaquesContre")}>
        {attaques.map((a, i) => (
          <div key={i} className="flex flex-wrap items-end gap-3">
            <Pastilles
              libelle={t("jet")}
              valeur={a.roll}
              options={[
                { value: "advantage", label: t("avantage") },
                { value: "disadvantage", label: t("desavantage") },
              ]}
              onChange={(roll) => majJets({ attacks_against: attaques.map((x, k) => (k === i ? { ...x, roll } : x)) })}
            />
            <Pastilles
              libelle={t("assaillant")}
              valeur={a.range}
              options={ATTACK_RANGES.map((r) => ({ value: r, label: t(`portees.${r}`) }))}
              onChange={(range) => majJets({ attacks_against: attaques.map((x, k) => (k === i ? { ...x, range } : x)) })}
            />
            <button type="button" onClick={() => majJets({ attacks_against: attaques.filter((_, k) => k !== i) })} className="pb-0.5 text-xs text-ink-muted hover:text-danger">
              {t("retirer")}
            </button>
          </div>
        ))}
        <div className="w-fit">
          <BoutonPetit onClick={() => majJets({ attacks_against: [...attaques, { roll: "advantage", range: "any" }] })}>{t("ajouterAttaque")}</BoutonPetit>
        </div>
        <Pastilles
          libelle={t("critique")}
          valeur={jets.critical_against ?? "aucun"}
          options={[
            { value: "aucun", label: t("critiques.aucun") },
            { value: "auto_on_contact", label: t("critiques.auto_on_contact") },
            { value: "never", label: t("critiques.never") },
          ]}
          onChange={(c) => majJets({ critical_against: c === "aucun" ? undefined : c })}
        />
      </Section>

      <Section titre={t("sauvegardes")}>
        {sauvegardes.map((s, i) => (
          <div key={i} className="flex flex-wrap items-end gap-3">
            <div className="flex flex-wrap gap-1.5">
              {ABILITIES.map((ab) => (
                <Pastille
                  key={ab}
                  active={s.abilities.includes(ab)}
                  onClick={() => majJets({ saves: sauvegardes.map((x, k) => (k === i ? { ...x, abilities: basculerDans<Ability>(x.abilities as Ability[], ab) } : x)) })}
                >
                  {ABILITY_LABELS[ab]}
                </Pastille>
              ))}
            </div>
            <Pastilles
              libelle={t("issue")}
              valeur={s.outcome}
              options={[
                { value: "fail", label: t("issues.fail") },
                { value: "disadvantage", label: t("issues.disadvantage") },
              ]}
              onChange={(outcome) => majJets({ saves: sauvegardes.map((x, k) => (k === i ? { ...x, outcome } : x)) })}
            />
            <button type="button" onClick={() => majJets({ saves: sauvegardes.filter((_, k) => k !== i) })} className="pb-0.5 text-xs text-ink-muted hover:text-danger">
              {t("retirer")}
            </button>
          </div>
        ))}
        <div className="w-fit">
          <BoutonPetit onClick={() => majJets({ saves: [...sauvegardes, { abilities: ["str"], outcome: "fail" }] })}>{t("ajouterSauvegarde")}</BoutonPetit>
        </div>
      </Section>

      <Section titre={t("lien")}>
        <div className="flex flex-wrap gap-1.5">
          {LIENS.map((c: CaseDuLien) => (
            <Pastille key={c} active={lien[c] === true} onClick={() => majLien({ [c]: !lien[c] })}>
              {t(`liens.${c}`)}
            </Pastille>
          ))}
          {(["attack", "check"] as const).map((j) => (
            <Pastille
              key={j}
              active={lien.disadvantage_in_sight?.includes(j) ?? false}
              onClick={() => majLien({ disadvantage_in_sight: basculerDans(lien.disadvantage_in_sight ?? [], j) })}
            >
              {t(`enVue.${j}`)}
            </Pastille>
          ))}
        </div>
      </Section>

      <Section titre={t("modificateurs")}>
        <EditeurModificateurs modificateurs={modificateurs} onChange={majModificateurs} />
        <div className="w-fit">
          <BoutonPetit onClick={() => majModificateurs([...modificateurs, nouveauModificateur("attack", "disadvantage", "")])}>{tb("ajouterModificateur")}</BoutonPetit>
        </div>
      </Section>

      {gardes.length > 0 && <p className="text-xs text-ink-muted">{t("champsGardes")}</p>}
    </div>
  );
}
