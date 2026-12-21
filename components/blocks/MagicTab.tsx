"use client";

import { formatArea, formatCastingTime, formatComponents, formatDuration, formatRange } from "@/src/core/rules/spellText";
import { useState } from "react";
import { useTranslations } from "next-intl";
import type { GrantedSpell } from "@/src/core/rules/sheet";
import type { SpellcastingBlockData } from "@/src/core/schemas/blocks/spellcasting";
import type { BlockReference } from "@/src/core/schemas/blocks/reference";
import type { SpellCastingBlockData } from "@/src/core/schemas/rule-blocks";
import { MAGIC_SCHOOL_LABELS_FR, MAGIC_SCHOOL_COLOR_VAR } from "@/src/i18n/fr";
import { renderBlockData } from "@/components/rules/blockContentRenderer";
import NomDeRegle from "./NomDeRegle";
import SourceDeMagie from "./SourceDeMagie";
import type { CharacterBlockData } from "@/src/core/schemas/blocks/character";
import { budgetDeSortsDeClasse } from "@/src/core/rules/budgetSorts";
import { SPELLBOOK_CLASSES, checkMemorisation, hasSpellbook, spellbookKeys } from "@/src/core/rules/spellbook";
import { preparerSorts } from "@/lib/ui/preparerSortsApi";
import RemplacerSortMineur, { BandeauMemorisation, BandeauPreparation } from "./PreparationGrimoire";
import { refIdentity, type ResolvedChipView } from "./useReferenceChips";
import { useRuleEntryBlocks, type RuleEntryBlockData } from "./useRuleEntryBlocks";

export interface KnownSpellView {
  known: { ref: BlockReference };
  label: string;
  level: number;
}

function findBlock<T>(blocks: RuleEntryBlockData[] | undefined, blockType: string): T | null {
  const found = blocks?.find((b) => b.blockType === blockType);
  return found ? (found.data as T) : null;
}

/**
 * Encadre d'un sort connu (retour utilisateur, ajout de l'onglet Magie en
 * cartes) : meme langage visuel qu'`ItemCard` (InventoryPanel.tsx), demande
 * explicitement plutot qu'un style invente — bandeau vertical a gauche
 * ("Préparé"/"Préparer" au lieu d'"Équipé"/"Équiper"), titre+badges a droite,
 * bandeau de pliage en tete pour la description complete. Pas le meme
 * composant (les donnees n'ont rien en commun — poids/valeur d'un objet
 * contre ecole/temps d'incantation d'un sort), mais le meme squelette.
 *
 * `casting`/`descriptionBlocks` viennent du bloc de regle `spell_casting` du
 * sort (V1-D3), recupere en lot par `useRuleEntryBlocks` — jamais stockes
 * sur le personnage, seulement lus a l'affichage, meme motif que les
 * proprietes d'arme dans `ItemCard`.
 */
function SpellCard({
  worldSlug,
  spell,
  chip,
  blocks,
  isPrepared,
  onTogglePrepared,
  verrouille = false,
}: {
  worldSlug: string;
  spell: KnownSpellView;
  chip: ResolvedChipView | undefined;
  blocks: RuleEntryBlockData[] | undefined;
  isPrepared: boolean;
  onTogglePrepared: () => void;
  /** V3.2-219 : un sort du grimoire ne se (dé)prépare qu'après un repos long. */
  verrouille?: boolean;
}) {
  const t = useTranslations("creation.magie");
  const [collapsed, setCollapsed] = useState(true);
  const title = chip?.found ? chip.name : spell.label;
  const casting = findBlock<SpellCastingBlockData>(blocks, "spell_casting");
  const descriptionBlocks = blocks?.filter((b) => b.blockType === "description") ?? [];
  const hasCollapsibleContent = descriptionBlocks.length > 0;

  const school = casting
    ? { label: MAGIC_SCHOOL_LABELS_FR[casting.school] ?? casting.school, colorVar: MAGIC_SCHOOL_COLOR_VAR[casting.school] ?? "--link-rule" }
    : null;

  // Memes etiquettes que le bloc `spell_casting` generique
  // (blockContentRenderer.tsx, composant SpellCasting) — mais en pastilles
  // courtes façon proprietes d'arme, jamais une deuxieme liste key/value.
  const tags = casting
    ? [
        // V4-55 : des valeurs typées, dites en français par `spellText.ts`.
        formatCastingTime(casting.casting_time),
        formatRange(casting.range),
        ...(casting.area ? [formatArea(casting.area)] : []),
        formatDuration(casting.duration, casting.concentration),
        formatComponents(casting.components, casting.material),
        ...(casting.ritual ? ["Rituel"] : []),
      ]
    : [];

  return (
    <div className="flex flex-col overflow-hidden rounded-md border border-edge/60 bg-panel-raised">
      {hasCollapsibleContent && (
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          title={collapsed ? "Déplier" : "Replier"}
          aria-label={collapsed ? "Déplier" : "Replier"}
          className="flex w-full items-center justify-center border-b border-edge/60 bg-panel py-px text-xs leading-none text-ink-muted transition-colors hover:bg-panel-raised hover:text-accent"
        >
          {collapsed ? "▾" : "▴"}
        </button>
      )}
      <div className="flex">
        <button
          type="button"
          onClick={verrouille ? undefined : onTogglePrepared}
          aria-disabled={verrouille}
          title={verrouille ? t("verrouille") : isPrepared ? "Cliquer pour ne plus préparer" : "Cliquer pour préparer"}
          className={`w-7 shrink-0 border-r text-[10px] font-semibold uppercase tracking-widest transition-colors ${verrouille ? "cursor-not-allowed opacity-70" : ""} ${
            isPrepared ? "border-accent/50 bg-accent/20 text-accent" : "border-edge/60 bg-panel text-ink-muted hover:bg-panel-raised"
          }`}
          style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}
        >
          {isPrepared ? "Préparé" : "Préparer"}
        </button>
        <div className={`flex min-w-0 flex-1 flex-col gap-1.5 px-2.5 pb-2.5 ${hasCollapsibleContent ? "pt-1.5" : "pt-2.5"}`}>
          <div className="flex items-center gap-2">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
              {chip?.found && chip.kind === "rule" ? (
                <NomDeRegle worldSlug={worldSlug} ruleKey={chip.key} className="truncate text-sm font-semibold">
                  {title}
                </NomDeRegle>
              ) : (
                <span className="truncate text-sm font-semibold text-ink">{title}</span>
              )}
              {school && (
                <span
                  className="shrink-0 rounded-full border px-1.5 py-0 text-[10px]"
                  style={{ borderColor: `var(${school.colorVar})`, color: `var(${school.colorVar})` }}
                >
                  {school.label}
                </span>
              )}
            </div>
            <span className="mech w-12 shrink-0 text-right text-ink-muted" style={{ fontSize: "0.625rem" }}>
              {spell.level === 0 ? "Tour" : `Niv. ${spell.level}`}
            </span>
          </div>

          {tags.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {tags.map((tag, i) => (
                <span key={i} className="rounded-full border border-edge px-1.5 py-0 text-[10px] text-ink-muted">
                  {tag}
                </span>
              ))}
            </div>
          )}

          {!collapsed && descriptionBlocks.length > 0 && (
            <div className="text-xs leading-relaxed text-ink-muted">
              {descriptionBlocks.map((b, i) => (
                <div key={i}>{renderBlockData("description", b.data, worldSlug)}</div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Onglet Magie de la fiche jouable (V1-B5, extrait de
 * `PlayableCharacterSheet.tsx` par V2-G5 — pur decoupage, aucun changement de
 * comportement) : sorts connus tries par niveau, bascule « Prepare ».
 * Cartes `SpellCard` (retour utilisateur suite) plutot que la liste a case a
 * cocher d'origine — meme langage visuel que l'onglet Inventaire.
 */
export default function MagicTab({
  worldSlug,
  sortedKnownSpells,
  spellChips,
  spellcasting,
  grantedSpells = [],
  sortsATenir = [],
  onTogglePrepared,
  preparation,
  sourceDeMagie,
}: {
  worldSlug: string;
  sortedKnownSpells: KnownSpellView[];
  spellChips: Map<string, ResolvedChipView>;
  spellcasting: SpellcastingBlockData;
  /** V3.1-118 : les sorts accordés par les aptitudes, tels que la fiche du moteur les donne. */
  grantedSpells?: readonly GrantedSpell[];
  /** V4-197 (Carte stellaire) : les sorts retenus faute de tenir l'objet en main, montrés grisés. */
  sortsATenir?: readonly { key: string; featureKey: string; label: string }[];
  onTogglePrepared: (key: string) => void;
  /**
   * V3.2-219 : ce qu'il faut pour préparer le grimoire du magicien. Absent
   * (aperçu, fiche sans entité) : la bascule libre d'avant.
   */
  preparation?: {
    entityId: string;
    campaignId: string | null;
    /** `choices_to_refresh` contient la clé des sorts préparés : un repos long vient de rouvrir la préparation. */
    ouverte: boolean;
    /** V4-129 : la clé de la Mémorisation de sort (repos court) : un seul échange, validé d'un coup. */
    memorisation?: boolean;
    character: CharacterBlockData;
    /** Relit la fiche et le bloc `spellcasting` après un enregistrement. */
    onApres: () => Promise<void>;
  };
  /** V4-134 (esquisse 3A) : la Source de magie de l'ensorceleur, sous les emplacements ; absente sans l'aptitude. */
  sourceDeMagie?: React.ComponentProps<typeof SourceDeMagie>;
}) {
  const t = useTranslations("creation.magie");
  const [erreurPrep, setErreurPrep] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  /** V4-129 : le brouillon de l'échange de la Mémorisation, envoyé par « Valider ». */
  const [brouillon, setBrouillon] = useState<string[] | null>(null);
  const knownRuleKeys = sortedKnownSpells
    .map((s) => (s.known.ref.kind === "rule" ? s.known.ref.key : null))
    .filter((k): k is string => k !== null);
  const grimoire = spellbookKeys(spellcasting);
  const avecGrimoire = preparation !== undefined && hasSpellbook(spellcasting);
  const classeGrimoire = avecGrimoire ? preparation.character.classes.find((c) => c.class.kind === "rule" && SPELLBOOK_CLASSES.has(c.class.key)) : undefined;
  const classeCle = classeGrimoire?.class.kind === "rule" ? classeGrimoire.class.key : null;
  const blocksByKey = useRuleEntryBlocks(worldSlug, classeCle ? [...knownRuleKeys, classeCle] : knownRuleKeys);
  const budget = classeCle && classeGrimoire ? budgetDeSortsDeClasse(classeCle, classeCle, classeGrimoire.level, preparation!.character.abilities.base, blocksByKey[classeCle])?.spellsAllowed ?? null : null;
  const preparesDuGrimoire = spellcasting.prepared.filter((k) => grimoire.includes(k));
  const memorisation = avecGrimoire && !preparation.ouverte && preparation.memorisation === true;
  const ouverte = avecGrimoire && (preparation.ouverte || memorisation);
  const preparesAffiches = memorisation && brouillon ? brouillon : preparesDuGrimoire;

  /** Envoie la liste complète (et, une fois, un sort mineur remplacé), puis relit la fiche. */
  async function envoyer(prepared: string[], cantripSwap: { from: string; to: string } | null): Promise<string | null> {
    if (!preparation) return null;
    setEnvoi(true);
    setErreurPrep(null);
    try {
      const erreur = await preparerSorts(preparation.entityId, { campaignId: preparation.campaignId, prepared, cantripSwap });
      if (erreur !== null) {
        const message = erreur || t("erreur");
        setErreurPrep(message);
        return message;
      }
      await preparation.onApres();
      return null;
    } catch (e) {
      console.error("Préparation des sorts non enregistrée", e);
      const message = t("erreur");
      setErreurPrep(message);
      return message;
    } finally {
      setEnvoi(false);
    }
  }

  function basculerDuGrimoire(cle: string) {
    if (envoi || budget === null) return;
    if (memorisation) {
      // V4-129 : un seul sort retiré, un seul ajouté ; rien n'est envoyé avant « Valider ».
      const avant = brouillon ?? preparesDuGrimoire;
      const suivant = avant.includes(cle) ? avant.filter((k) => k !== cle) : [...avant, cle];
      if (suivant.length > preparesDuGrimoire.length) {
        setErreurPrep(t("memorisationRetirerDabord"));
        return;
      }
      if (!checkMemorisation({ spellcasting, prepared: suivant })) {
        setErreurPrep(t("memorisationUnSeul"));
        return;
      }
      setErreurPrep(null);
      setBrouillon(suivant);
      return;
    }
    if (preparesDuGrimoire.includes(cle)) {
      void envoyer(preparesDuGrimoire.filter((k) => k !== cle), null);
      return;
    }
    if (preparesDuGrimoire.length >= budget) {
      setErreurPrep(t("depasse", { budget }));
      return;
    }
    void envoyer([...preparesDuGrimoire, cle], null);
  }

  const mineursConnus = sortedKnownSpells
    .filter((s) => s.level === 0 && s.known.ref.kind === "rule" && !grimoire.includes(s.known.ref.key))
    .map((s) => ({ cle: (s.known.ref as { key: string }).key, nom: s.label }));
  // Un sort accordé déjà connu est affiché une fois, comme sort connu.
  const accordesSeuls = grantedSpells.filter((g) => !knownRuleKeys.includes(g.key));

  return (
    <div className="flex flex-col gap-2 pt-3">
      {sourceDeMagie && <SourceDeMagie {...sourceDeMagie} />}
      <p className="text-[10px] italic text-ink-muted">
        Sorts connus, triés par niveau. Préparez-les pour les retrouver dans l&apos;onglet Actions.
      </p>
      {avecGrimoire && !ouverte && <p className="text-[10px] italic text-ink-muted">{t("verrouille")}</p>}
      {ouverte && !memorisation && budget !== null && <BandeauPreparation prepares={preparesDuGrimoire.length} budget={budget} erreur={erreurPrep} />}
      {memorisation && (
        <BandeauMemorisation
          change={brouillon !== null && brouillon.join("|") !== preparesDuGrimoire.join("|")}
          occupe={envoi}
          erreur={erreurPrep}
          onValider={() => {
            if (!brouillon) return;
            void envoyer(brouillon, null).then((erreur) => {
              if (erreur === null) setBrouillon(null);
            });
          }}
          onGarder={() => {
            setBrouillon(null);
            setErreurPrep(null);
          }}
        />
      )}
      {ouverte && !memorisation && classeCle && (
        <RemplacerSortMineur
          worldSlug={worldSlug}
          spellList={classeCle}
          mineursConnus={mineursConnus}
          connus={new Set(knownRuleKeys)}
          occupe={envoi}
          onEchanger={(de, vers) => envoyer(preparesDuGrimoire, { from: de, to: vers })}
        />
      )}
      {sortedKnownSpells.map((spell) => {
        const ruleKey = spell.known.ref.kind === "rule" ? spell.known.ref.key : null;
        return (
          <SpellCard
            key={refIdentity(spell.known.ref)}
            worldSlug={worldSlug}
            spell={spell}
            chip={spellChips.get(refIdentity(spell.known.ref))}
            blocks={ruleKey ? blocksByKey[ruleKey] : undefined}
            isPrepared={ruleKey !== null && (memorisation && grimoire.includes(ruleKey) ? preparesAffiches.includes(ruleKey) : spellcasting.prepared.includes(ruleKey))}
            onTogglePrepared={() => {
              if (!ruleKey) return;
              if (avecGrimoire && grimoire.includes(ruleKey)) basculerDuGrimoire(ruleKey);
              else onTogglePrepared(ruleKey);
            }}
            verrouille={avecGrimoire && !!ruleKey && grimoire.includes(ruleKey) && !ouverte}
          />
        );
      })}
      {sortedKnownSpells.length === 0 && accordesSeuls.length === 0 && <p className="text-sm text-ink-muted">Aucun sort connu.</p>}
      {(accordesSeuls.length > 0 || sortsATenir.length > 0) && (
        <section aria-label={t("accordes")} className="flex flex-col gap-2">
          <h3 className="text-xs font-bold uppercase tracking-widest text-ink-muted">{t("accordes")}</h3>
          {accordesSeuls.map((g) => {
            const chip = spellChips.get(`rule:${g.key}`);
            const nom = chip?.found ? chip.name : g.key;
            return (
              <div key={`${g.featureKey}:${g.key}`} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 rounded-md border border-edge/60 bg-panel-raised px-2.5 py-2">
                {chip?.found && chip.kind === "rule" ? (
                  <NomDeRegle worldSlug={worldSlug} ruleKey={chip.key} className="text-sm font-semibold">
                    {nom}
                  </NomDeRegle>
                ) : (
                  <span className="text-sm font-semibold text-ink">{nom}</span>
                )}
                {g.alwaysPrepared && <span className="rounded-full border border-accent/50 px-1.5 text-[10px] text-accent">{t("toujoursPrepare")}</span>}
                <span className="text-xs text-ink-muted">{t("source", { source: g.label })}</span>
              </div>
            );
          })}
          {/* V4-197 (Carte stellaire, esquisse A) : grisé tant que l'objet qui l'accorde n'est pas en main. */}
          {sortsATenir.map((g) => {
            const chip = spellChips.get(`rule:${g.key}`);
            return (
              <div key={`a-tenir:${g.featureKey}:${g.key}`} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 rounded-md border border-edge/60 bg-panel-raised px-2.5 py-2 opacity-60">
                <span className="text-sm font-semibold text-ink-soft">{chip?.found ? chip.name : g.key}</span>
                <span className="text-xs italic text-ink-muted">{t("aTenir")}</span>
                <span className="text-xs text-ink-muted">{t("source", { source: g.label })}</span>
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}
