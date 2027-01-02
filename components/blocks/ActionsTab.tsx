"use client";

import { useState } from "react";
import { armeDuSac } from "@/src/core/butin/objetAssemble";
import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";
import type { SpellcastingBlockData } from "@/src/core/schemas/blocks/spellcasting";
import type { ResourcesBlockData } from "@/src/core/schemas/blocks/resources";
import type { BlockReference } from "@/src/core/schemas/blocks/reference";
import type { AdvantageState } from "@/src/core/rules/action";
import { evaluate } from "@/src/core/formula/evaluate";
import { formatFormulaNode } from "@/src/core/formula/format";
import { chiffrerLeTexteDeFormule } from "@/src/core/formula/inspect";
import { niveauDeMontee, resolveScaledFormulaText } from "@/src/core/rules/scaling";
import type { DescriptionBlockData, EffectsBlockData, ScalingBlockData } from "@/src/core/schemas/rule-blocks";
import { itemRef, nomDeLigne } from "./inventoryItem";
import { munitionsDuSac } from "@/lib/ui/armeDuJet";
import { armeFiche, type ArmeFiche, type SortFiche } from "@/lib/ui/ficheDes";
import { artsMartiauxPermis, frappeDuMoine, frappeSansArtsMartiaux, sousArtsMartiaux } from "@/src/core/rules/moine";
import { classerSort, zoneDuSort } from "@/lib/ui/initiative";
import { spellSummary } from "@/src/core/rules/spellCast";
import { ActionButton, ItemCard, withModifier } from "./InventoryPanel";
import type { ReglePourFiche } from "@/components/rules/FicheCourte";
import type { GrimoireAuJeu, SortEnPoints } from "@/lib/ui/grimoireAuJeu";
import RituelALaTable from "./RituelALaTable";
import NomDeRegle from "./NomDeRegle";
import { refIdentity, type ResolvedChipView } from "./useReferenceChips";
import { useRuleEntryBlocks, type RuleEntryBlockData } from "./useRuleEntryBlocks";
import Dropdown from "@/components/shared/Dropdown";
import Egaliseur from "./Egaliseur";
import { colonnesEgaliseur, emplacementsPourUnSort, type GesteColonne } from "@/lib/ui/egaliseur";
import { SPELL_MOD_REF, type WeaponData } from "@/src/core/rules/srdMapping";
import ActivationsPanel, { type ActivationsPanelProps } from "./ActivationsPanel";
import { rollBonus, type Modifier } from "@/src/core/rules/sheet";
import { complementDes, plageCritique, sourcesDesTexte } from "@/lib/ui/valeursCalculees";
import type { ArmeDAptitudeJouable } from "@/src/core/rules/armesDAptitude";
import { useTranslations } from "next-intl";
import { armeDePacteLiee, avecLePacte } from "@/src/core/rules/pacteDeLaLame";

function findBlock<T>(blocks: RuleEntryBlockData[] | undefined, blockType: string): T | null {
  const found = blocks?.find((b) => b.blockType === blockType);
  return found ? (found.data as T) : null;
}

/** Meme troncature que `SpellSelectionStep.tsx` (assistant de creation) — un seul apercu court, jamais deux styles de resume pour le meme sort selon l'ecran. */
function descriptionPreview(blocks: RuleEntryBlockData[] | undefined): string {
  const data = findBlock<DescriptionBlockData>(blocks, "description");
  const text = data?.segments.map((s) => s.text).join(" ") ?? "";
  return text.length > 130 ? `${text.slice(0, 130)}…` : text;
}

function resourceMax(tracker: { max: { formula: import("@/src/core/formula/ast").FormulaNode } }): number {
  const neverRolls = { nextInt: () => { throw new Error("le mode max n'appelle jamais le RNG"); } };
  try {
    return evaluate(tracker.max.formula, {}, neverRolls, "max").value;
  } catch (erreur) {
    console.error("Formule de maximum de ressource illisible", erreur);
    return 0;
  }
}

/** Qui mène un rituel, et la relecture de sa fiche après. */
interface RituelDeLaFiche {
  entityId: string;
  campaignId: string;
  apres: () => void;
}

export interface PreparedSpellView {
  ref: BlockReference;
  label: string;
  /** 0 = sort mineur (retour utilisateur, V2-G1 suite) — jamais d'emplacement, distinct des niveaux 1-9. */
  level: number;
}

/**
 * Un sort prepare, en carte (retour utilisateur, V2-G1 suite : "même
 * esthétique que pour l'action des objets équipés") — meme squelette que
 * `ItemCard` en mode non repliable (titre+tags a gauche, boutons `ActionButton`
 * a droite), sans reutiliser le composant lui-meme : un sort n'a ni poids ni
 * arme a resoudre, seulement un niveau, une eventuelle attaque/sauvegarde et
 * des emplacements.
 *
 * Deux boutons comme une arme equipee (retour utilisateur, suite) :
 * "Attaquer" (1d20+bonus d'incantation, uniquement si le sort porte un jet
 * d'attaque — `effects.attack`, jamais fabrique pour un sort a sauvegarde)
 * puis un bouton de degats/lancer qui S'ADAPTE :
 *  - sort mineur : niveau fixe (0), pas de selecteur, juste le bouton ;
 *  - sort avec niveau : un `Dropdown` choisit l'emplacement a depenser (au
 *    moins le niveau du sort, surclassement possible vers un niveau
 *    superieur — jamais un niveau inferieur, meme filtre que la V1 de ce
 *    bouton) ; la formule affichee est recalculee pour le niveau choisi via
 *    `resolveScaledFormulaText` (src/core/rules/scaling.ts), LA MEME fonction
 *    pure que le serveur (`castSpell`) — jamais un second calcul qui
 *    pourrait diverger du jet reellement effectue au clic.
 * Un sort a sauvegarde affiche son DD en etiquette (informatif : c'est la
 * CIBLE qui sauvegarde, jamais le lanceur qui la lance a sa place).
 * Sans formule de degats (sort utilitaire, ex. Detection de la magie) le
 * bouton de lancer reste seul, sans ligne de degats — rien a adapter.
 */
function PreparedSpellCard({
  worldSlug,
  spell,
  blocks,
  spellSlots,
  spellSlotsUsed,
  spellAttackBonus,
  spellMod,
  spellSaveDc,
  spellAbilityLabel,
  busy,
  onCast,
  onCastAttack,
  rollModifiers,
  niveauDuPersonnage,
  enPoints,
  rituel,
}: {
  worldSlug: string;
  spell: PreparedSpellView;
  blocks: RuleEntryBlockData[] | undefined;
  spellSlots: Record<string, number>;
  spellSlotsUsed: Record<string, number>;
  spellAttackBonus: number;
  /** V4-166 : le modificateur d'incantation, que les soins ajoutent à leurs dés. */
  spellMod: number;
  spellSaveDc: number;
  spellAbilityLabel: string;
  busy: boolean;
  onCast: (spellKey: string, slotLevel: number, sort: SortFiche) => void;
  onCastAttack: (spellKey: string, sort: SortFiche) => void;
  /** V3.1-157 : `sheet.rollModifiers` (bonus, dés et plage de critique que les règles ajoutent à l'attaque et aux dégâts du sort). */
  rollModifiers: readonly Modifier[];
  /** V4-166 : le niveau du personnage, qui fait monter un sort mineur (axe `character_level`). */
  niveauDuPersonnage: number;
  /** V5-42 : la magie du monde — son prix, son attaque et son DD ; `null` : le prix n'est pas encore lu. Absent : les emplacements. */
  enPoints?: SortEnPoints | null | undefined;
  /** V5-42 : à la table, le sort se lance aussi en rituel. */
  rituel?: (RituelDeLaFiche & { reste: number }) | undefined;
}) {
  const tm = useTranslations("atelierMagie");
  const tv = useTranslations("valeursCalculees");
  const { ref, label, level } = spell;
  const parPoints = enPoints !== undefined;
  const bonusDAttaque = enPoints?.attaque ?? spellAttackBonus;
  const dd = enPoints?.dd ?? spellSaveDc;
  const isCantrip = level === 0;
  const validSlotLevels = isCantrip
    ? []
    : Object.keys(spellSlots)
        .map(Number)
        .filter((slotLevel) => slotLevel >= level)
        .sort((a, b) => a - b);
  const [selectedLevel, setSelectedLevel] = useState(isCantrip ? 0 : (validSlotLevels[0] ?? level));
  const castLevel = isCantrip ? 0 : parPoints ? level : selectedLevel;

  const effectsData = findBlock<EffectsBlockData>(blocks, "effects");
  const scalingData = findBlock<ScalingBlockData>(blocks, "scaling");
  // V4-55 : la charge d'effets v2, lue d'un coup (genre, sauvegarde, formule principale).
  const resume = spellSummary(effectsData ?? undefined);
  const hasAttack = resume.genre === "attack";
  const hasSave = resume.save !== null;
  const formuleBrute = resume.formula
    ? scalingData
      ? resolveScaledFormulaText(scalingData, niveauDeMontee(scalingData, castLevel, niveauDuPersonnage), effectsData ?? undefined, resume.formula)
      : formatFormulaNode(resume.formula)
    : null;
  // V4-166 : « 2d8 + {spell_mod} » (Soins) se lit et se prépare avec le nombre du lanceur, comme le serveur le joue.
  const resolvedDamage = formuleBrute === null ? null : chiffrerLeTexteDeFormule(formuleBrute, { [SPELL_MOD_REF]: spellMod, spell_ability_mod: spellMod, "slot.level": castLevel });

  // V3.1-157 : même calcul que le serveur (`rollBonus`) pour l'attaque et les dégâts du sort.
  const sheetRolls = { rollModifiers: [...rollModifiers] };
  const bonusAttaque = rollBonus(sheetRolls, { roll: "attack", kind: "spell" });
  const typeDegats = resume.damageType;
  const bonusDegats = rollBonus(sheetRolls, { roll: "damage", kind: "spell", ...(typeDegats ? { damageType: typeDegats } : {}) });
  const critique = plageCritique(bonusAttaque.critRange);
  const attackResolved = withModifier("1d20", bonusDAttaque + bonusAttaque.value);
  const attackDetail = `${parPoints ? tm("selonCompetences") : `1d20+${spellAbilityLabel}+maîtrise`}${critique ? ` · ${tv("critique", { plage: critique })}` : ""}`;
  const preview = descriptionPreview(blocks);
  /** V4-164 : la fiche courte du sort, lue à l'ouverture dans la fiche de règle de la table. */
  const regleSort: ReglePourFiche | undefined = ref.kind === "rule" ? { worldSlug, nom: label, cle: ref.key } : undefined;

  const available = !isCantrip ? Math.max(0, (spellSlots[String(castLevel)] ?? 0) - (spellSlotsUsed[String(castLevel)] ?? 0)) : Infinity;

  /** V3.1-106 : ce que l'outil de dés doit savoir du sort pour s'ouvrir pré-rempli. */
  const classe = classerSort(blocks);
  const sortFiche = (spellKey: string): SortFiche => ({
    spellKey,
    nom: label,
    niveauLance: castLevel,
    formuleDegats: resolvedDamage,
    genre: classe.genre,
    ...(classe.geste ? { geste: classe.geste } : {}),
    ...(classe.delaiMinutes !== undefined ? { delaiMinutes: classe.delaiMinutes } : {}),
    modificateurAttaque: bonusDAttaque,
    ecole: findBlock<{ school?: string }>(blocks, "spell_casting")?.school ?? null,
    listes: findBlock<{ classes?: string[] }>(blocks, "spell_casting")?.classes ?? [],
    parAction: (findBlock<{ casting_time?: { unit?: string } }>(blocks, "spell_casting")?.casting_time?.unit ?? "action") === "action",
    zone: zoneDuSort(blocks),
    ...(typeDegats ? { typesDegats: [typeDegats] } : {}),
  });

  return (
    <div className="flex flex-col gap-2 rounded-md border border-edge/60 bg-panel-raised px-2.5 py-2.5">
      {/* Nom et badges sur toute la largeur, boutons dessous — et non plus le
          nom a gauche, une colonne de boutons a droite : sur telephone, cette
          colonne de droite ecrasait le nom du sort. Meme disposition que la
          carte d'arme (`ItemCard`), qui empile deja de cette facon. */}
      <div className="flex min-w-0 flex-col gap-1.5">
        {ref.kind === "rule" ? (
          <NomDeRegle worldSlug={worldSlug} ruleKey={ref.key} className="truncate text-sm font-semibold">
            {label}
          </NomDeRegle>
        ) : (
          <span className="truncate text-sm font-semibold text-ink">{label}</span>
        )}
        <div className="flex flex-wrap gap-1">
          <span className="w-fit rounded-full border border-edge px-1.5 py-0 text-[10px] text-ink-muted">
            {parPoints ? (enPoints ? tm("points", { n: enPoints.points }) : "…") : isCantrip ? "Sort mineur" : `Niv. ${level}`}
          </span>
          {enPoints?.force !== undefined && <span className="w-fit rounded-full border border-accent/60 px-1.5 py-0 text-[10px] text-accent">{tm("aForcer", { dd: enPoints.force })}</span>}
          {hasSave && resume.save && (
            <span className="w-fit rounded-full border border-edge px-1.5 py-0 text-[10px] text-ink-muted">
              DD {dd} ({resume.save.ability.toUpperCase()})
            </span>
          )}
        </div>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(15rem,1fr))] gap-2">
        {hasAttack && (
          <ActionButton
            label="Attaquer"
            resolvedFormula={attackResolved}
            complement={complementDes(bonusAttaque.dice)}
            titre={sourcesDesTexte(bonusAttaque.dice) || undefined}
            detailFormula={attackDetail}
            busy={busy || enPoints === null || enPoints?.bloque !== undefined}
            primary
            onClick={() => ref.kind === "rule" && onCastAttack(ref.key, sortFiche(ref.key))}
            regle={regleSort}
          />
        )}
        {!parPoints && !isCantrip && validSlotLevels.length === 0 && <span className="text-xs text-ink-muted">Aucun emplacement de ce niveau.</span>}
        {(parPoints || isCantrip || validSlotLevels.length > 0) && (
          <div className="flex flex-col gap-1">
            {!parPoints && !isCantrip && (
              <Dropdown
                value={String(selectedLevel)}
                options={validSlotLevels.map((l) => ({ value: String(l), label: `Niv. ${l}` }))}
                onChange={(v) => setSelectedLevel(Number(v))}
                aria-label={`Emplacement pour ${label}`}
                triggerClassName="w-fit rounded-md border border-edge px-2 py-0.5 text-xs text-ink outline-none transition-colors hover:bg-panel"
              />
            )}
            <ActionButton
              label={resolvedDamage ? "Dégâts" : "Lancer"}
              resolvedFormula={resolvedDamage ? withModifier(resolvedDamage, bonusDegats.value) : parPoints ? (enPoints ? tm("points", { n: enPoints.points }) : "…") : isCantrip ? "Sort mineur" : `${available}/${spellSlots[String(castLevel)] ?? 0}`}
              complement={resolvedDamage ? complementDes(bonusDegats.dice) : undefined}
              titre={resolvedDamage ? sourcesDesTexte(bonusDegats.dice) || undefined : undefined}
              detailFormula={parPoints ? tm("payeEnPoints") : resolvedDamage ? "au niveau choisi" : isCantrip ? "sans emplacement" : "emplacements"}
              busy={busy || (parPoints ? !enPoints || enPoints.bloque !== undefined : !isCantrip && available === 0)}
              onClick={() => ref.kind === "rule" && onCast(ref.key, castLevel, sortFiche(ref.key))}
              regle={regleSort}
            />
          </div>
        )}
      </div>
      {enPoints?.bloque && <p className="text-xs text-danger">{tm(enPoints.bloque === "sans_points" ? "plusDePoints" : enPoints.bloque === "sans_faveur" ? "plusDeFaveur" : enPoints.bloque === "sans_credit" ? "plusDeCredit" : "horsDAtteinte")}</p>}
      {rituel && enPoints && ref.kind === "rule" && <RituelALaTable entityId={rituel.entityId} campaignId={rituel.campaignId} sort={{ key: ref.key, niveau: level, prix: enPoints }} reste={rituel.reste} apres={rituel.apres} />}
      {preview && <p className="text-xs leading-relaxed text-ink-muted">{preview}</p>}
    </div>
  );
}

/**
 * Onglet Actions de la fiche jouable (V1-B5, extrait de
 * `PlayableCharacterSheet.tsx` par V2-G5 — pur découpage, aucun changement de
 * comportement) : attaques d'arme équipée, sorts préparés à lancer,
 * ressources, journal des jets.
 */
export default function ActionsTab({
  worldSlug,
  busy,
  advantage,
  setAdvantage,
  equippedWeapons,
  itemChips,
  weaponByKey,
  masteredWeaponKeys,
  strMod,
  chaMod,
  dexMod,
  proficiencyBonus,
  rollModifiers = [],
  niveauDuPersonnage = 1,
  isMonk,
  onAttack,
  onDamage,
  onExtraAttack,
  mainsNues = null,
  onUnarmed,
  armesDAptitude = [],
  onArmeDAptitude,
  secondeLameFermee,
  spellcasting,
  preparedSpells,
  spellSlots,
  spellSlotsUsed,
  spellAttackBonus,
  spellMod,
  spellSaveDc,
  spellAbilityLabel,
  onCast,
  onCastAttack,
  resources,
  resourcesUsed,
  onChangeResource,
  pact,
  pactUsed,
  classKeys,
  onGesteEmplacement,
  emplacementsDesactives,
  activations,
  inventaire = [],
  grimoire,
  sortsAccordes = [],
  rituel,
}: {
  worldSlug: string;
  busy: boolean;
  advantage: AdvantageState;
  setAdvantage: (a: AdvantageState) => void;
  equippedWeapons: InventoryItem[];
  /** V4-189 (esquisse A) : tout le sac, pour compter les munitions au jet ciblé. Absent : pas de compte affiché. */
  inventaire?: readonly InventoryItem[];
  itemChips: Map<string, ResolvedChipView>;
  weaponByKey: Record<string, WeaponData | null>;
  /** Armes actuellement maitrisees (V2-G1, retour utilisateur) — choix vit dans l'onglet dedie "Maîtrise d'armes", ici seulement pour savoir quelle botte afficher comme disponible. */
  masteredWeaponKeys: Set<string>;
  strMod: number;
  dexMod: number;
  /** V4-137 : le Charisme, pour l'arme de pacte (au Charisme s'il est meilleur). Absent : 0, jamais choisi. */
  chaMod?: number;
  proficiencyBonus: number;
  /** V3.1-157 : `sheet.rollModifiers`, pour montrer bonus, dés de bonus et plage de critique sur les attaques. Absent : rien de plus qu'avant. */
  rollModifiers?: readonly Modifier[];
  /** V4-166 : le niveau du personnage (toutes classes), qui fait monter les sorts mineurs. */
  niveauDuPersonnage?: number;
  isMonk: boolean;
  /** `arme` : la description pour l'outil de dés (V3.1-106) ; l'écran du solo, qui a son propre circuit, l'ignore. */
  onAttack: (item: InventoryItem, arme: ArmeFiche) => void;
  onDamage: (item: InventoryItem, versatile: boolean, arme: ArmeFiche) => void;
  /** Propriété Légère : l'attaque en plus (action Bonus) avec une arme Légère, quand deux sont en main. Absent : pas de bouton. */
  onExtraAttack?: (item: InventoryItem, arme: ArmeFiche) => void;
  /** V4-172 (esquisse 1A) : présent, une carte « Mains nues » précède les armes ; `de` : le dé d'Arts martiaux du moine, `null` hors moine (1 + Force). */
  mainsNues?: { de: number | null; renforcee: boolean } | null;
  onUnarmed?: (arme: ArmeFiche, quoi: "attaque" | "degats") => void;
  /** V4-197 (esquisse A) : les armes que donnent les règles (Lames psychiques), une carte chacune avant les armes du sac ; l'attaque en plus (seconde lame) en bouton de la même carte. */
  armesDAptitude?: readonly ArmeDAptitudeJouable[];
  onArmeDAptitude?: (arme: ArmeFiche, quoi: "attaque" | "degats", enPlus: boolean) => void;
  /** V4-197 : la seconde lame grisée tant qu'aucune attaque avec la première n'a eu lieu ce tour (écran de combat, qui a le budget) ; absente : ouverte, le serveur tranche. */
  secondeLameFermee?: boolean;
  spellcasting: SpellcastingBlockData | undefined;
  preparedSpells: PreparedSpellView[];
  spellSlots: Record<string, number>;
  spellSlotsUsed: Record<string, number>;
  spellAttackBonus: number;
  /** V4-166 : le modificateur d'incantation, que les soins ajoutent à leurs dés. */
  spellMod: number;
  spellSaveDc: number;
  spellAbilityLabel: string;
  onCast: (spellKey: string, slotLevel: number, sort: SortFiche) => void;
  onCastAttack: (spellKey: string, sort: SortFiche) => void;
  resources: ResourcesBlockData | undefined;
  resourcesUsed: Record<string, number>;
  onChangeResource: (trackerId: string, delta: number) => void;
  /** V3.1-114 : la réserve de pacte (`sheet.spellcasting.pactSlots`), montrée à part dans l'égaliseur. */
  pact: { count: number; slotLevel: number } | null;
  pactUsed: number;
  /** Classes et sous-classes du personnage (clés de règle) : une ressource d'une de ces sources va au groupe « Classe ». */
  classKeys: readonly string[];
  /** Dépenser (+1) ou rendre (-1) un emplacement ou une utilisation de pacte. */
  onGesteEmplacement: (geste: { pool: "slots"; level: number } | { pool: "pact" }, delta: number) => void;
  /** Sans la commande `spell_slots` (V3.1-109), ou sans écriture possible : les colonnes d'emplacement ne se touchent pas. */
  emplacementsDesactives: boolean;
  /** V3.1-131 : ressources calculées, capacités jouables et effets du personnage. `null` tant que la fiche calculée n'est pas arrivée. */
  activations?: ActivationsPanelProps | null;
  /** V5-42 : la magie vient du monde, les sorts se paient en points ; `null` tant que les prix ne sont pas lus. Absent : la magie des règles. */
  grimoire?: GrimoireAuJeu | null;
  /** Les sorts qu'une aptitude accorde (`sheet.grantedSpells`) : ils ne se paient pas en points. */
  sortsAccordes?: readonly string[];
  /** V5-42 : présent sur la fiche de la table ; en solo, un rituel se dit dans la phrase. */
  rituel?: RituelDeLaFiche | undefined;
}) {
  const tMagie = useTranslations("atelierMagie");
  const accordes = new Set(sortsAccordes);
  const prixDe = (cle: string): SortEnPoints | null | undefined => (grimoire === undefined || accordes.has(cle) ? undefined : (grimoire?.sorts[cle] ?? null));
  const tPacte = useTranslations("fiche.activation.pacte");
  const tMoine = useTranslations("initiative");
  const tAptitude = useTranslations("fiche.armeDAptitude");
  const cantripSpells = preparedSpells.filter((s) => s.level === 0);
  const leveledSpells = preparedSpells.filter((s) => s.level > 0);
  const preparedSpellKeys = preparedSpells.map((s) => (s.ref.kind === "rule" ? s.ref.key : null)).filter((k): k is string => k !== null);
  const spellBlocksByKey = useRuleEntryBlocks(worldSlug, preparedSpellKeys);
  const emplacements = emplacementsPourUnSort({ total: spellSlots, depenses: spellSlotsUsed, pacte: pact, pacteDepenses: pactUsed });
  const groupes = colonnesEgaliseur({
    slots: Object.fromEntries(Object.entries(spellSlots).map(([niveau, total]) => [Number(niveau), total])),
    slotsUsed: spellSlotsUsed,
    pact,
    pactUsed,
    trackers: (resources?.trackers ?? []).map((tracker) => ({
      id: tracker.id,
      label: tracker.label,
      max: resourceMax(tracker),
      recharge: tracker.recharge,
      sourceKey: tracker.source?.kind === "rule" ? tracker.source.key : null,
    })),
    resourcesUsed,
    classKeys,
  });

  const armesTenues = equippedWeapons.flatMap((item) => {
    const weapon = armeDuSac(weaponByKey, item);
    return weapon ? [weapon] : [];
  });
  const deDuMoine = mainsNues && artsMartiauxPermis(armesTenues) ? mainsNues.de : null;
  const legeres = equippedWeapons.filter((item) => armeDuSac(weaponByKey, item)?.properties.includes("light") === true).length;

  function geste(g: GesteColonne, delta: number) {
    if ("tracker" in g) onChangeResource(g.tracker, delta);
    else onGesteEmplacement(g, delta);
  }

  return (
    <div className="flex flex-col gap-3 pt-3">
      <div className="flex flex-wrap items-center gap-1 text-xs">
        <span className="text-ink-muted">Prochain jet :</span>
        {(["disadvantage", "normal", "advantage"] as AdvantageState[]).map((a) => (
          <button
            key={a}
            type="button"
            onClick={() => setAdvantage(a)}
            className={`rounded-full border px-2 py-0.5 ${advantage === a ? "border-accent text-accent" : "border-edge text-ink-muted"}`}
          >
            {a === "normal" ? "normal" : a === "advantage" ? "avantage" : "désavantage"}
          </button>
        ))}
      </div>

      {activations && (
        <ActivationsPanel
          {...activations}
          armesTenues={equippedWeapons.map((item) => {
            const ref = itemRef(item);
            const chip = ref ? itemChips.get(refIdentity(ref)) : undefined;
            const weapon = armeDuSac(weaponByKey, item);
            return { id: item.id, nom: nomDeLigne(item, chip), distance: weapon?.isRanged ?? true };
          })}
          armesDuSac={inventaire.flatMap((item) => {
            const ref = itemRef(item);
            if (ref?.kind !== "rule" || !weaponByKey[ref.key]) return [];
            const chip = itemChips.get(refIdentity(ref));
            return [{ id: item.id, nom: nomDeLigne(item, chip), enMain: item.equipped === true, ...(item.bonded_to ? { lieeA: item.bonded_to } : {}) }];
          })}
        />
      )}

      <Egaliseur groupes={groupes} onGeste={geste} desactive={busy} emplacementsDesactives={emplacementsDesactives} />

      {mainsNues && onUnarmed && (() => {
        // V4-172 : la frappe à mains nues du moine, une arme sans objet (ADR 0170) ; la frappe d'action Bonus et le Déluge se cochent dans l'outil de dés.
        const arme = armeFiche({ itemId: "unarmed", nom: tMoine("mainsNues"), weapon: mainsNues.de !== null ? frappeDuMoine(mainsNues.de, mainsNues.renforcee) : frappeSansArtsMartiaux(), strMod, dexMod, proficiencyBonus });
        return (
          <div className="flex flex-col gap-1.5 rounded-lg border border-edge bg-panel p-3">
            <span className="text-sm font-semibold text-ink">{arme.nom}</span>
            <div className="flex flex-wrap gap-1.5">
              <ActionButton label="Attaquer" resolvedFormula={withModifier("1d20", arme.modificateurAttaque)} detailFormula={tMoine(mainsNues.de !== null ? "mainsNuesDetail" : "mainsNuesCommun")} busy={busy} primary onClick={() => onUnarmed(arme, "attaque")} />
              <ActionButton label="Dégâts" resolvedFormula={arme.formuleDegats} detailFormula={arme.formuleDegats} busy={busy} onClick={() => onUnarmed(arme, "degats")} />
            </div>
          </div>
        );
      })()}

      {onArmeDAptitude &&
        armesDAptitude
          .filter((a) => !a.bonus)
          .map((a) => {
            // V4-197 (esquisse A) : une arme sans objet, comme les mains nues ; la seconde lame se paie en action Bonus, après une attaque avec elle (le serveur le vérifie).
            const arme = armeFiche({ itemId: a.id, nom: a.label, weapon: a.weapon, strMod, dexMod, proficiencyBonus });
            const enPlus = armesDAptitude.find((b) => b.bonus?.de === a.id);
            const armeEnPlus = enPlus ? armeFiche({ itemId: enPlus.id, nom: enPlus.label, weapon: enPlus.weapon, strMod, dexMod, proficiencyBonus }) : null;
            const proprietes = [...a.weapon.properties.map((p) => (tAptitude.has(`proprietes.${p}`) ? tAptitude(`proprietes.${p}`) : p)), ...(a.weapon.masteryKey ? [tAptitude("botte", { botte: tAptitude.has(`bottes.${a.weapon.masteryKey}`) ? tAptitude(`bottes.${a.weapon.masteryKey}`) : a.weapon.masteryKey })] : []), ...(a.weapon.range ? [tAptitude("portee", { normale: Math.round((a.weapon.range.normalFt * 3) / 10), longue: Math.round(((a.weapon.range.longFt ?? a.weapon.range.normalFt) * 3) / 10) })] : [])];
            return (
              <div key={a.id} className="flex flex-col gap-1.5 rounded-lg border border-edge bg-panel p-3">
                <span className="text-sm font-semibold text-ink">{arme.nom}</span>
                <div className="flex flex-wrap gap-1.5">
                  <ActionButton label="Attaquer" resolvedFormula={withModifier("1d20", arme.modificateurAttaque)} detailFormula={proprietes.join(" · ")} busy={busy} primary onClick={() => onArmeDAptitude(arme, "attaque", false)} />
                  <ActionButton label="Dégâts" resolvedFormula={arme.formuleDegats} detailFormula={arme.formuleDegats} busy={busy} onClick={() => onArmeDAptitude(arme, "degats", false)} />
                </div>
                {armeEnPlus && enPlus && (
                  <div className="flex flex-wrap gap-1.5">
                    <ActionButton label={tAptitude("enPlus", { nom: enPlus.label })} resolvedFormula={withModifier("1d20", armeEnPlus.modificateurAttaque)} detailFormula={tAptitude("enPlusDetail")} busy={busy || secondeLameFermee === true} titre={secondeLameFermee ? tAptitude("enPlusDetail") : undefined} onClick={() => onArmeDAptitude(armeEnPlus, "attaque", true)} />
                    <ActionButton label="Dégâts" resolvedFormula={armeEnPlus.formuleDegats} detailFormula={armeEnPlus.formuleDegats} busy={busy || secondeLameFermee === true} onClick={() => onArmeDAptitude(armeEnPlus, "degats", true)} />
                  </div>
                )}
              </div>
            );
          })}

      {equippedWeapons.length === 0 && <p className="text-sm text-ink-muted">Aucune arme équipée.</p>}
      {/* L'attaque en plus de la propriété Légère se fait avec une AUTRE arme Légère : il en faut deux en main. */}
      {equippedWeapons.map((item) => {
        const ref = itemRef(item);
        const weapon = armeDuSac(weaponByKey, item);
        // Botte disponible (V2-G1, retour utilisateur) : purement informatif —
        // annonce que la botte de cette arme est debloquee tant qu'elle reste
        // maitrisee, mais son EFFET (jet, poussee, chute...) reste a resoudre
        // a la main, comme le reste des regles non encore simulees. L'arbitrage
        // reste ici : seul cet onglet connait les choix de maitrise du
        // personnage ; `ItemCard` ne sait qu'afficher la pastille et son
        // explication, au meme titre que les proprietes de l'arme.
        const masteryKey =
          ref?.kind === "rule" && weapon?.masteryKey && (weapon.masteryFree || masteredWeaponKeys.has(ref.key)) ? weapon.masteryKey : null;
        // V3.1-106 : l'outil de dés s'ouvre pré-rempli avec cette arme (nom, touche, formule de dégâts).
        const chip = ref ? itemChips.get(refIdentity(ref)) : undefined;
        // V4-137 : l'arme liée par le pacte porte la propriété `pact` et son type, comme le serveur la lit (même fonction).
        const lienDePacte = activations ? armeDePacteLiee(activations.effets, item.id) : null;
        // V4-166 : sous Arts martiaux, une arme de Moine montre le dé et la Dextérité que le serveur joue (`armeDuPersonnage`).
        const liee = weapon ? avecLePacte(weapon, lienDePacte) : null;
        const armeTenue = liee && deDuMoine !== null ? sousArtsMartiaux(liee, deDuMoine) : liee;
        const arme = armeTenue
          ? {
              ...armeFiche({ itemId: item.id, nom: nomDeLigne(item, chip), weapon: armeTenue, strMod, dexMod, chaMod: chaMod ?? 0, proficiencyBonus }),
              tir: { donnees: armeTenue, munitions: ref?.kind === "rule" ? munitionsDuSac(ref.key, armeTenue, inventaire) : null },
            }
          : null;
        return (
          <div key={item.id} className="flex flex-col gap-1">
            <ItemCard
              worldSlug={worldSlug}
              item={item}
              chip={chip}
              weapon={armeTenue}
              armor={null}
              weightLb={null}
              cost={null}
              strMod={strMod}
              dexMod={dexMod}
              chaMod={chaMod ?? 0}
              proficiencyBonus={proficiencyBonus}
              isMonk={isMonk}
              rollModifiers={rollModifiers}
              masteryKey={masteryKey}
              etiquette={lienDePacte ? tPacte("etiquette") : undefined}
              showAttackInfo={true}
              collapsible={false}
              busy={busy}
              onAttack={() => arme && onAttack(item, arme)}
              onDamage={(versatile) => arme && onDamage(item, versatile, arme)}
              onExtraAttack={onExtraAttack && arme && weapon?.properties.includes("light") && legeres >= 2 ? () => onExtraAttack(item, arme) : undefined}
            />
          </div>
        );
      })}

      {(spellcasting || preparedSpells.length > 0) && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-widest text-ink-muted">{grimoire !== undefined ? tMagie("sortsConnus") : "Sorts préparés"}</span>
            {grimoire && <span className="text-xs text-ink-muted">{grimoire.reserve ? tMagie("reserve", { reste: grimoire.reserve.reste, max: grimoire.reserve.max }) : tMagie("sansReserve")}</span>}
          </div>
          {preparedSpells.length === 0 && (
            <p className="text-sm text-ink-muted">{grimoire !== undefined ? tMagie("grimoireVide") : "Aucun sort préparé — sélectionnez-les dans l'onglet Magie."}</p>
          )}
          {cantripSpells.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-ink-muted">{grimoire !== undefined ? tMagie("petitsSorts") : "Sorts mineurs — sans emplacement"}</span>
              {cantripSpells.map((spell) => (
                <PreparedSpellCard
                  key={refIdentity(spell.ref)}
                  worldSlug={worldSlug}
                  spell={spell}
                  blocks={spell.ref.kind === "rule" ? spellBlocksByKey[spell.ref.key] : undefined}
                  spellSlots={emplacements.total}
                  spellSlotsUsed={emplacements.depenses}
                  spellAttackBonus={spellAttackBonus}
                  spellMod={spellMod}
                  spellSaveDc={spellSaveDc}
                  spellAbilityLabel={spellAbilityLabel}
                  enPoints={spell.ref.kind === "rule" ? prixDe(spell.ref.key) : undefined}
                  rituel={rituel && grimoire ? { ...rituel, reste: grimoire.reserve?.reste ?? 0 } : undefined}
                  busy={busy}
                  onCast={onCast}
                  onCastAttack={onCastAttack}
                  rollModifiers={rollModifiers}
                  niveauDuPersonnage={niveauDuPersonnage}
                />
              ))}
            </div>
          )}
          {leveledSpells.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-ink-muted">{grimoire !== undefined ? tMagie("grandsSorts") : "Sorts avec emplacement"}</span>
              {leveledSpells.map((spell) => (
                <PreparedSpellCard
                  key={refIdentity(spell.ref)}
                  worldSlug={worldSlug}
                  spell={spell}
                  blocks={spell.ref.kind === "rule" ? spellBlocksByKey[spell.ref.key] : undefined}
                  spellSlots={emplacements.total}
                  spellSlotsUsed={emplacements.depenses}
                  spellAttackBonus={spellAttackBonus}
                  spellMod={spellMod}
                  spellSaveDc={spellSaveDc}
                  spellAbilityLabel={spellAbilityLabel}
                  enPoints={spell.ref.kind === "rule" ? prixDe(spell.ref.key) : undefined}
                  rituel={rituel && grimoire ? { ...rituel, reste: grimoire.reserve?.reste ?? 0 } : undefined}
                  busy={busy}
                  onCast={onCast}
                  onCastAttack={onCastAttack}
                  rollModifiers={rollModifiers}
                  niveauDuPersonnage={niveauDuPersonnage}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
