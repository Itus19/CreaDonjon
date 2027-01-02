"use client";

import { EFFETS_POSES } from "@/lib/ui/activationApi";
import { activationsDeLaFiche } from "@/components/blocks/activationsDeLaFiche";
import BlocMourant from "@/components/blocks/BlocMourant";
import { etatMourant } from "@/lib/ui/etatMourant";
import { useJetsDeLaFiche } from "@/components/blocks/useJetsDeLaFiche";
import { useOptionsAuJet } from "@/components/shell/initiative/useOptionsAuJet";
import { SAVOIR_DU_CHASSEUR } from "@/src/core/rules/rodeur";
import { ciblesDuMot } from "@/src/core/rules/motsDePouvoir";
import { armesDAptitude } from "@/src/core/rules/armesDAptitude";
import type { ArmeFiche } from "@/lib/ui/ficheDes";
import type { BlockReference } from "@/src/core/schemas/blocks/reference";
import { useWorldCalendarContext } from "@/components/shared/WorldCalendarProvider";
import { ageWithDeath } from "@/src/core/genealogy/lifeDates";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { CharacterBlockData } from "@/src/core/schemas/blocks/character";
import type { InventoryBlockData, InventoryItem } from "@/src/core/schemas/blocks/inventory";
import type { SpellcastingBlockData } from "@/src/core/schemas/blocks/spellcasting";
import type { ResourcesBlockData } from "@/src/core/schemas/blocks/resources";
import { infoboxValueText, type InfoboxBlockData } from "@/src/core/schemas/blocks/infobox";
import { ABILITY_LABELS as ABILITY_NAMES, type DerivedSheet } from "@/src/core/rules/sheet";
import { SKILL_LABELS_FR } from "@/src/i18n/fr";
import type { RuntimeState } from "@/src/core/schemas/runtimeState";
import type { AdvantageState } from "@/src/core/rules/action";
import type { BlockItem } from "@/components/blocks/EntityBlocks";
import { useAmorcerFicheAvecPage, type FicheAvecPage } from "@/components/blocks/useAmorcerFicheAvecPage";
import { chargerFicheCalculee } from "@/components/blocks/ficheCalculee";
import { lumieresAllumees } from "@/lib/ui/lumieresDuSac";
import type { ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import { useCharacterSheetContext } from "@/components/blocks/useCharacterSheetContext";
import { useReferenceChips, refIdentity } from "@/components/blocks/useReferenceChips";
import { useDiceRoll } from "@/components/shell/DiceRollPanel";
import Tabs, { TabPanel } from "@/components/shared/Tabs";
import ActionsTab, { type PreparedSpellView } from "@/components/blocks/ActionsTab";
import { relireBlocIncantation } from "@/lib/ui/preparerSortsApi";
import { MEMORIZE_REFRESH_KEY, PREPARED_SPELLS_REFRESH_KEY } from "@/src/core/rules/spellbook";
import { feetToPlanMetres } from "@/src/core/rules/geometry";
import { avecLesPrieres } from "@/lib/ui/grimoireAuJeu";
import { useGrimoire } from "@/components/blocks/useGrimoire";
import MagieDuMonde from "@/components/blocks/MagieDuMonde";
import MagicTab, { type KnownSpellView } from "@/components/blocks/MagicTab";
import AtelierTab from "@/components/blocks/AtelierTab";
import TraitsTab from "@/components/blocks/TraitsTab";
import MasteriesTab from "@/components/blocks/MasteriesTab";
import { ABILITY_LABELS } from "@/components/blocks/sheetLabels";
import FicheJouableEnTete, { CaracteristiquesEtCompetences } from "./FicheJouableEnTete";
import { proposerUnePhrase } from "./phraseProposee";
import FicheJouableSac, { type LumieresDuSac } from "./FicheJouableSac";
import BandeFiche from "./BandeFiche";
import { useSoloContexte } from "./SoloContexte";
import { MEME_FOND, sommeDesNiveaux, type PratiqueVue } from "@/src/core/rules/fichePratique";
import CompetencesPratiquees from "@/components/blocks/CompetencesPratiquees";
import { ficheAAfficher, ficheDuJeu, jaugesBande } from "@/lib/ui/solo";
import { relireAuRetour } from "@/lib/ui/relireAuRetour";
import type { CommandesFiche } from "@/lib/ui/commandesFiche";
import type { JaugesBande } from "@/lib/ui/solo";
import type { ConversationVue } from "@/lib/solo/types";
import Link from "@/components/shared/Lien";
import { zTextBlockData } from "@/src/core/schemas/blocks/text";
import { segmentPlainText } from "@/src/core/rules/concealedMarks";
import { MOTS_FAIM, MOTS_SOIF, type JaugeFaim, type JaugeSoif } from "@/src/core/rules/survival";
import type { PreferenceDOrdre } from "@/src/core/rules/effetsSimultanes";
import OrdreDesEffets from "@/components/shell/combat/OrdreDesEffets";

/**
 * V3-D5 — La colonne droite de l'écran solo : la fiche jouable, au format
 * étroit.
 *
 * **Ce fichier se charge lui-même**, au lieu de recevoir ses blocs déjà
 * résolus du rendu serveur de la page (comme `EntityBlocks.tsx`) : même
 * motif que `ParticipantCharacterSheet.tsx` (dérouleur "Caractéristiques"
 * de l'écran Initiative), le seul autre endroit qui ouvre une fiche jouable
 * avec un `campaignId` RÉEL — les jets et changements de PV faits ici
 * doivent compter pour de vrai dans la campagne, pas rester des essais non
 * enregistrés comme depuis la fiche du wiki (`campaignId: null`).
 *
 * **Duplication assumée, et où elle s'arrête.** Le chargement des blocs et
 * `postAction` (attaque, dégâts, incantation, ressources) sont recopiés de
 * `ParticipantCharacterSheet.tsx`/`PlayableCharacterSheet.tsx` plutôt
 * qu'extraits en hook partagé : cette colonne est encore le DEUXIÈME
 * endroit à en avoir besoin, et « la règle des trois » (CLAUDE.md) dit de
 * généraliser au troisième cas concret, pas au deuxième — et le risque de
 * toucher `PlayableCharacterSheet.tsx`, la fiche réellement jouée
 * aujourd'hui, pour un refactor non demandé, l'emporte sur le confort d'un
 * hook. Ce que le ticket demande explicitement — « mêmes composants,
 * aucun code dupliqué » — porte sur la PRÉSENTATION (`ActionsTab`,
 * `MagicTab`, `TraitsTab`, `MasteriesTab`, et `ActionButton` qu'ils
 * importent) : ceux-là sont réutilisés tels quels, sans une ligne recopiée.
 *
 * **Ce qui n'est délibérément PAS repris de la fiche large** : l'édition du
 * personnage (score de base, choix de compétence, classes), le repos, et
 * les deltas manuels de PV/XP/épuisement/inspiration. Rien de tout ça
 * n'est demandé par ce ticket, et cette colonne sert une partie EN COURS —
 * la fiche complète (`/joueur/wiki/:slug`) reste l'endroit où construire
 * le personnage.
 */

interface SheetApiResponse {
  sheet: DerivedSheet;
  /** V5-27 : les compétences et leurs heures, dans un jeu de règles sans classes. */
  pratique?: PratiqueVue;
  hitDiceTotals: Record<string, number>;
  runtimeState: { state: RuntimeState; hpMax: number; hitDiceTotals: Record<string, number> };
  /** Les commandes que la route accorde à l'appelant (V3.1-109) ; V4-157 les relit pour le volet de combat. */
  controls?: CommandesFiche;
  /** V4-187 : les effets qui durent du personnage (déjà rendus par la route) ; la pastille de flamme du Sac y lit les lumières allumées. */
  effects?: ActiveDurableEffect[];
}

/**
 * Repli pour les fiches ecrites avant V3-Z1, dont l'age ne vit que dans une
 * entree d'infobox nommee « Âge ». Le champ type `character.age` passe
 * toujours devant : ce repli ne sert qu'a ne pas faire disparaitre un age
 * deja saisi, il n'est pas une seconde source a entretenir.
 */
function ageFromInfobox(infobox: InfoboxBlockData | undefined): string | null {
  const entry = infobox?.entries.find((e) => ["âge", "age"].includes(e.label.trim().toLowerCase()));
  return entry ? infoboxValueText(entry.value) : null;
}

/** Niveau total du personnage : la somme des niveaux de ses classes, au moins 1. */
function niveauTotal(character: CharacterBlockData): number {
  return Math.max(1, character.classes.reduce((sum, c) => sum + c.level, 0));
}

/**
 * V4-157 — ce que la fiche donne à un en-tête de remplacement (`enTete`) : les
 * données qu'elle a déjà chargées, pour que le volet de combat n'en recharge
 * aucune (docs/QUOTAS.md). `ecrire` passe par les routes EXISTANTES de la fiche
 * (`/api/entities/:id/actions/<chemin>`), puis la fiche se relit : rien de
 * dérivé n'est stocké (règle 16).
 */
export interface ContexteEnTete {
  name: string;
  identityLine: string;
  jauges: JaugesBande;
  /** PV temporaires, que `jauges` ne porte pas. */
  tempHp: number;
  exhaustion: number;
  inspiration: number;
  conditions: string[];
  /** Les commandes que le serveur accorde à CET appelant ; absentes tant que la fiche calculée n'est pas là. */
  controls: CommandesFiche | undefined;
  busy: boolean;
  /** Vitesse au sol de la fiche calculée, en mètres du plan (5 pieds = 1,5 m) ; pas de rechargement. */
  vitesseMetres: number;
  /** V4-182 : les vitesses d'escalade, de nage et de vol (en mètres du plan), absentes sans elles ; le saut de la fiche, en pieds. */
  vitesses: { climb?: number; swim?: number; fly?: number };
  saut: { long: number; high: number };
  ecrire: (chemin: "hp" | "exhaustion" | "inspiration" | "conditions" | "effect-order", corps: Record<string, unknown>) => Promise<boolean>;
  /** V4-160 : relit l'état de jeu après une écriture faite hors de la fiche (correction à la main du MJ). */
  relire: () => Promise<void>;
  /** V4-166 : le sort tenu en concentration (état de jeu), et la rompre (route de la fiche). */
  concentration: string | null;
  rompreConcentration: () => Promise<void>;
  /** V4-166 : à 0 PV, le bloc des jets contre la mort (dé lancé par le serveur) ; `null` sinon. */
  mourant: ReactNode;
  /** V4-183 : l'ordre des effets simultanés posé d'avance (absent : soins d'abord). */
  ordreDesEffets: PreferenceDOrdre | undefined;
}


export default function FicheJouableSolo({
  worldSlug,
  entityId,
  campaignId,
  entityName,
  relireAuRetourOnglet = true,
  survie = null,
  ficheAvecPage = null,
  blocsDeLaFiche = [],
  enTete,
  apresActions,
  jetsALaTable,
  champDuTour = false,
}: {
  worldSlug: string;
  entityId: string;
  campaignId: string;
  /** Le nom vient de l'entité, jamais du bloc `character` — qui ne porte pas ce champ. */
  entityName: string;
  /**
   * ADR 0103 : le jeu à distance n'a pas de demande en cours à suivre (ses
   * demandes de jet vivent dans le fil, en temps réel) ; il lit la fiche une
   * fois (QUOTAS Q2). Le solo la relit aussi au retour sur l'onglet (V3.2-245).
   */
  relireAuRetourOnglet?: boolean;
  /** V3.2-106 — la faim et la soif en mots ; `null` : la survie est coupée, rien ne s'affiche. */
  survie?: { faim: JaugeFaim; soif: JaugeSoif } | null;
  /** V3.2-275 : la fiche calculée et le ruleset résolu, partis avec la page en promesse (ADR 0056) ; la première lecture les attend. */
  ficheAvecPage?: Promise<FicheAvecPage> | null;
  /** Les blocs dont la page a tiré la fiche : la clé du ruleset se recalcule dessus, comme côté serveur. */
  blocsDeLaFiche?: readonly { blockType: string; data: unknown }[];
  /** V4-157 : remplace `FicheJouableEnTete` (le volet de combat y met son bandeau fusionné). Absent, le rendu ne change pas. */
  enTete?: (contexte: ContexteEnTete) => ReactNode;
  /** V4-157 : posé sous l'onglet Actions, après ses sections (les actions de base du volet de combat). */
  apresActions?: ReactNode;
  /**
   * V4-166 : à la table (écran de bataille, MJ ou joueuse), les attaques et les sorts passent par l'outil de dés
   * ciblé de la fiche de la table (cible, abri lu sur le plan, dé de la table), comme `PlayableCharacterSheet`.
   * Absent (le solo) : les gestes restent ceux du tour solo.
   */
  jetsALaTable?: {
    estMj: boolean;
    /** V4-166 : après un jet contre la mort, l'écran de bataille relit son journal. */
    apres?: () => void;
    /** V4-197 : la seconde lame d'une arme d'aptitude, ouverte d'après le budget du tour que l'écran de combat a déjà lu. */
    secondeLameOuverte?: boolean;
    /** V4-166 : ses PV et ses états sur sa ligne de combat (`cleDeLaLigne`) ; un changement venu d'ailleurs (une chute, un coup du MJ) relit la fiche. */
    ligne?: string;
  };
  /** V4-77 : l'écran a un champ « Que fais-tu ? » où le sac peut proposer une phrase (le solo seulement). */
  champDuTour?: boolean;
}) {
  const [blocks, setBlocks] = useState<BlockItem[] | "loading" | "error">("loading");
  // Avant tout effet des enfants : leurs lectures trouvent déjà la promesse de la page.
  useAmorcerFicheAvecPage({ worldSlug, entityId, campaignId, blocks: blocsDeLaFiche, promesse: ficheAvecPage });
  const [remote, setRemote] = useState<SheetApiResponse | null>(null);
  const [tab, setTab] = useState<"actions" | "inventaire" | "atelier" | "magie" | "traits" | "maitrise">("actions");
  const [advantage, setAdvantage] = useState<AdvantageState>("normal");
  const [pendingCrit, setPendingCrit] = useState<Record<string, boolean>>({});
  /** Combat à deux armes : la dernière attaque de cette arme était l'attaque en plus d'une arme Légère ; ses dégâts le savent. */
  const [pendingEnPlus, setPendingEnPlus] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [dernierD20, setDernierD20] = useState<number | null>(null);

  const worldCalendar = useWorldCalendarContext();
  const { rollAbility, rollSkill, rollSave, rollCompetence } = useDiceRoll();
  // V3.1-36 : repliée (ordinateur), la fiche devient une bande de jauges ; sur téléphone, le Jeu relit les mêmes jauges.
  const { replie, publier, definirDemande, inscrireRecharge, relireFil, envoyerAuJeu, definirConversation, repereFil } = useSoloContexte();

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/entities/${entityId}/blocks`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: BlockItem[] | null) => {
        if (!cancelled) setBlocks(data ?? "error");
      })
      .catch(() => {
        if (!cancelled) setBlocks("error");
      });
    return () => {
      cancelled = true;
    };
  }, [entityId]);

  async function reloadRemote() {
    const res = await fetch(`/api/entities/${entityId}/sheet?campaignId=${campaignId}`);
    if (res.ok) setRemote(await res.json());
  }

  /**
   * V3.2-245 — après un geste de CETTE fiche qui passe par le serveur (un jet,
   * une attaque, un sort, une ressource) : elle se relit, et le fil aussi, car
   * le jet s'y inscrit (colonne voisine). Avant, le fil l'apprenait par son
   * sondage de 4 s.
   */
  function apresGesteFiche() {
    void reloadRemote();
    relireFil();
  }

  /**
   * V3-B5 Phase 2 — constaté en vérification en direct (24 septembre) : un
   * seul chargement au montage laissait cette colonne ignorer toute demande
   * posée APRÈS coup par `IntentBar`, la colonne voisine. Un sondage de 4 s
   * refermait l'écart ; V3.2-245 l'a retiré : le Jeu demande la recharge après
   * chacun de ses gestes (`rechargerFiche`, plus bas), et revenir sur l'onglet
   * relit une fois (un geste fait ailleurs, QUOTAS Q2).
   */
  useEffect(() => {
    let cancelled = false;
    async function lire() {
      const res = await fetch(`/api/entities/${entityId}/sheet?campaignId=${campaignId}`);
      if (!cancelled && res.ok) setRemote(await res.json());
    }
    // V3.2-275 : la première lecture passe par le chargeur, qui adopte la fiche partie avec la page ; les relectures vont au serveur.
    chargerFicheCalculee(entityId, campaignId)
      .then((reponse) => {
        if (!cancelled && reponse) setRemote(reponse);
      })
      .catch((erreur: unknown) => console.error("Fiche non chargée", erreur));
    const arreter = relireAuRetourOnglet ? relireAuRetour(() => void lire()) : null;
    return () => {
      cancelled = true;
      arreter?.();
    };
  }, [entityId, campaignId, relireAuRetourOnglet]);

  // V4-166 : sans cela, le volet gardait les PV et les états d'avant quand un autre écran blessait le personnage.
  // Une lecture par changement de SA ligne, aucune au montage (QUOTAS Q2).
  const ligne = jetsALaTable?.ligne;
  const ligneLue = useRef(ligne);
  useEffect(() => {
    if (ligneLue.current === ligne) return;
    ligneLue.current = ligne;
    let cancelled = false;
    fetch(`/api/entities/${entityId}/sheet?campaignId=${campaignId}`)
      .then(async (res) => {
        if (!res.ok) console.error("Fiche non relue après un changement de sa ligne de combat", res.status);
        else if (!cancelled) setRemote(await res.json());
      })
      .catch((erreur: unknown) => console.error("Fiche non relue après un changement de sa ligne de combat", erreur));
    return () => {
      cancelled = true;
    };
  }, [ligne, entityId, campaignId]);

  // Le Jeu ne lit pas `/sheet` : il lit la demande en cours que CETTE fiche publie, et demande une recharge après un geste.
  useEffect(() => {
    if (remote) definirDemande(remote.runtimeState.state.pending_request ?? null);
  }, [remote, definirDemande]);

  useEffect(() => {
    inscrireRecharge(() => {
      fetch(`/api/entities/${entityId}/sheet?campaignId=${campaignId}`)
        .then(async (res) => {
          // V3.2-280 : un refus se dit par son statut, jamais par un corps HTML lu comme du JSON.
          if (res.ok) setRemote(await res.json());
          else console.error("Fiche non rechargée", res.status);
        })
        .catch((erreur: unknown) => console.error("Fiche non rechargée", erreur));
    });
    return () => inscrireRecharge(null);
  }, [entityId, campaignId, inscrireRecharge]);

  function patchBlock(id: string, data: unknown) {
    setBlocks((prev) => (Array.isArray(prev) ? prev.map((b) => (b.id === id ? { ...b, data } : b)) : prev));
  }

  async function saveBlock(id: string, data: unknown) {
    if (!Array.isArray(blocks)) return;
    const block = blocks.find((b) => b.id === id);
    if (!block) return;
    const res = await fetch(`/api/blocks/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        version: block.version,
        display: block.display,
        data,
        visibility: { level: block.visibilityLevel, scopeId: block.visibilityScopeId ?? null },
      }),
    });
    if (!res.ok) return;
    const updated = (await res.json()) as BlockItem;
    setBlocks((prev) => (Array.isArray(prev) ? prev.map((b) => (b.id === updated.id ? updated : b)) : prev));
  }

  async function createBlockWithData(blockType: string, label: string, data: unknown): Promise<BlockItem | null> {
    const res = await fetch(`/api/entities/${entityId}/blocks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entityId, blockType, label, visibility: { level: "public", scopeId: null } }),
    });
    if (!res.ok) return null;
    const block = (await res.json()) as BlockItem;
    const patchRes = await fetch(`/api/blocks/${block.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ version: block.version, display: block.display, data, visibility: { level: block.visibilityLevel, scopeId: block.visibilityScopeId ?? null } }),
    });
    return patchRes.ok ? ((await patchRes.json()) as BlockItem) : block;
  }

  const characterBlock = Array.isArray(blocks) ? blocks.find((b) => b.blockType === "character") : undefined;
  const inventoryBlock = Array.isArray(blocks) ? blocks.find((b) => b.blockType === "inventory") : undefined;
  const spellcastingBlock = Array.isArray(blocks) ? blocks.find((b) => b.blockType === "spellcasting") : undefined;
  const resourcesBlock = Array.isArray(blocks) ? blocks.find((b) => b.blockType === "resources") : undefined;
  const infoboxBlock = Array.isArray(blocks) ? blocks.find((b) => b.blockType === "infobox") : undefined;

  const character = characterBlock?.data as CharacterBlockData | undefined;
  const inventory = inventoryBlock?.data as InventoryBlockData | undefined;
  const sortsDeLaPage = spellcastingBlock?.data as SpellcastingBlockData | undefined;
  const resources = resourcesBlock?.data as ResourcesBlockData | undefined;
  const infobox = infoboxBlock?.data as InfoboxBlockData | undefined;
  // V3.2-104 : une fiche créée avant l'étape Description n'a pas d'apparence à raconter ; on le signale, sans bloquer.
  const sansDescription = Array.isArray(blocks) && !blocks.some((b) => b.blockType === "text" && zTextBlockData.safeParse(b.data).data?.segments.some((seg) => segmentPlainText(seg) !== ""));

  // V5-42 : ce que coûtent ses sorts quand la magie vient du monde, relu après chaque geste, tant qu'Actions est ouvert.
  const grimoire = useGrimoire({ entityId, campaignId, actif: remote?.sheet.magieDuMonde === true && tab === "actions", relireQuand: remote });
  // V5-34 : les prières s'y ajoutent, à l'affichage seulement ; ce qui s'enregistre part toujours de la page.
  const spellcasting = useMemo(() => avecLesPrieres(sortsDeLaPage, grimoire), [sortsDeLaPage, grimoire]);
  const {
    sheet: calculee,
    rulesetPret,
    rulesetEchec,
    traits,
    traitChips,
    traitSourceLabel,
    itemChips,
    equippedWeapons,
    buildChips,
    weaponMasteryChips,
    masteredWeaponKeys,
    proficiencies,
    weaponByKey,
    isMonk,
    remainingChoices,
    languageChoices,
    allLanguages,
    gameLanguages,
    spellLevels,
    fichesAuJet,
    choixDesFiches,
    currencySystem,
    objetsMagiques,
    weight,
    equipment,
    cost,
    equippedItems,
  } = useCharacterSheetContext(worldSlug, character, inventory, spellcasting, undefined, remote?.sheet.attunementSlots === null);
  const sheet = ficheDuJeu(calculee, remote?.sheet);
  const pratique = remote?.pratique;

  // V4-166 : les jets ciblés de la table (appelés toujours, règle des hooks ; utilisés seulement avec `jetsALaTable`).
  // V4-211 : ce que ses règles proposent de cocher à ses jets.
  const optionsAuJet = useOptionsAuJet(fichesAuJet, choixDesFiches, sheet.bottesEnPlus);
  const jetsDeTable = useJetsDeLaFiche({
    entityId,
    campaignId,
    estMj: jetsALaTable?.estMj ?? false,
    apresSort: () => void reloadRemote(),
    optionsAuJet,
    savoir: sheet.features.some((f) => f.key === SAVOIR_DU_CHASSEUR),
  });

  // V3.1-118 : les sorts accordés partent dans la même requête de noms que les sorts connus.
  const knownSpellRefs = useMemo(
    () => [...(spellcasting?.known ?? []).map((k) => k.ref), ...sheet.grantedSpells.map((g): BlockReference => ({ kind: "rule", key: g.key })), ...(sheet.sortsATenir ?? []).map((g): BlockReference => ({ kind: "rule", key: g.key }))],
    [spellcasting, sheet.grantedSpells, sheet.sortsATenir]
  );
  const spellChips = useReferenceChips(worldSlug, knownSpellRefs);

  const sortedKnownSpells: KnownSpellView[] = useMemo(() => {
    return (spellcasting?.known ?? [])
      .map((known) => {
        const chip = spellChips.get(refIdentity(known.ref));
        const label = chip?.found ? chip.name : known.ref.kind === "rule" ? known.ref.key : known.ref.id;
        const level = known.ref.kind === "rule" ? (spellLevels[known.ref.key] ?? 0) : 0;
        return { known, label, level };
      })
      .sort((a, b) => a.level - b.level || a.label.localeCompare(b.label));
  }, [spellcasting, spellChips, spellLevels]);

  const preparedSpells: PreparedSpellView[] = sortedKnownSpells
    .filter((s) => s.known.ref.kind === "rule" && (sheet.magieDuMonde || (spellcasting?.prepared ?? []).includes(s.known.ref.key)))
    .map((s) => ({ ref: s.known.ref, label: s.label, level: s.level }));

  // V3.2-281 : jamais la fiche calculée sur des règles vides (0/0 PV, aucune arme) ; celle du serveur en attendant, sinon « Chargement… ».
  const ficheBande = ficheAAfficher({ calculee: sheet, rulesetPret, rulesetEchec, serveur: remote?.sheet ?? null });
  const jauges = useMemo(() => {
    if (!character || !ficheBande) return null;
    const hpMaxBande = remote?.runtimeState.hpMax ?? ficheBande.hitPoints.max;
    return jaugesBande({
      ac: ficheBande.ac.value,
      hpCurrent: remote?.runtimeState.state.hp.current ?? hpMaxBande,
      hpMax: hpMaxBande,
      level: niveauTotal(character),
      exhaustion: remote?.runtimeState.state.exhaustion ?? 0,
      carriedLb: ficheBande.encumbrance.carried,
      capacityLb: ficheBande.encumbrance.capacity,
      encumbered: ficheBande.encumbrance.tier !== "none",
      xp: remote?.runtimeState.state.xp ?? 0,
      ...(ficheBande.competences ? { pratique: { somme: sommeDesNiveaux(ficheBande.competences), heures: remote?.pratique?.journee.hours ?? 0, max: remote?.pratique?.journee.max ?? 8 } } : {}),
      ...(remote ? { deathSaves: remote.runtimeState.state.death_saves } : {}),
      ...(remote?.runtimeState.state.table_choice ? { tirageAuChoix: remote.runtimeState.state.table_choice } : {}),
    });
  }, [character, ficheBande, remote]);

  useEffect(() => {
    publier(jauges);
  }, [jauges, publier]);

  function togglePrepared(key: string) {
    if (!sortsDeLaPage) return;
    const prepared = sortsDeLaPage.prepared.includes(key) ? sortsDeLaPage.prepared.filter((k) => k !== key) : [...sortsDeLaPage.prepared, key];
    saveCharDependent("spellcasting", spellcastingBlock, { ...sortsDeLaPage, prepared });
  }

  /** V3.2-219 — après une préparation du grimoire : l'état de jeu et le bloc `spellcasting` ont changé côté serveur. */
  async function apresPreparation() {
    await reloadRemote();
    const bloc = await relireBlocIncantation(entityId);
    // La version aussi : la prochaine sauvegarde du bloc se ferait sinon contre une version périmée.
    if (bloc) setBlocks((prev) => (Array.isArray(prev) ? prev.map((b) => (b.id === bloc.id ? { ...b, data: bloc.data, version: bloc.version } : b)) : prev));
  }

  /** Bootstrap-si-absent (même motif que `ParticipantCharacterSheet.tsx`) : l'onglet Sac/Magie s'affiche toujours, même sans bloc encore créé. */
  async function saveCharDependent(blockType: "inventory" | "spellcasting", block: BlockItem | undefined, data: unknown) {
    if (block) {
      patchBlock(block.id, data);
      await saveBlock(block.id, data);
      return;
    }
    const label = blockType === "inventory" ? "Inventaire" : "Incantation";
    const created = await createBlockWithData(blockType, label, data);
    if (created) setBlocks((prev) => (Array.isArray(prev) ? [...prev, created] : prev));
  }

  function updateInventory(data: InventoryBlockData) {
    saveCharDependent("inventory", inventoryBlock, data);
  }

  /** V4-187 (esquisse A) : allumer, éteindre une lumière du sac, ou baisser le capuchon ; rend le refus à afficher. */
  async function gesteDeLumiere(ligneId: string, geste: "allumer" | "eteindre" | "capuchon"): Promise<string | null> {
    setBusy(true);
    try {
      const res = await fetch(`/api/entities/${entityId}/actions/lumiere`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ campaignId, ligneId, geste }) });
      if (!res.ok) {
        const corps = (await res.json().catch(() => null)) as { error?: string } | null;
        return corps?.error ?? "La lumière n'a pas pu changer.";
      }
      apresGesteFiche();
      // V4-187 : le plan relit ses zones (une lanterne sourde allumée ou éteinte y gagne ou perd son bouton « Tourner »).
      window.dispatchEvent(new Event(EFFETS_POSES));
      return null;
    } finally {
      setBusy(false);
    }
  }
  /** V4-95 (esquisse A) : « Étudier » (un Repos court passé dessus) ou « Goûter » ; rend le fait, ou le refus. */
  async function identifierUnObjet(itemId: string, moyen: "short_rest" | "taste"): Promise<string> {
    setBusy(true);
    try {
      const res = await fetch(`/api/entities/${entityId}/actions/identify`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ campaignId, itemId, moyen }) });
      const corps = (await res.json().catch(() => null)) as { fait?: string; error?: string; block?: { id: string; version: number; data: unknown } } | null;
      if (!res.ok || !corps?.block) return corps?.error ?? "L'objet n'a pas pu être identifié.";
      const bloc = corps.block;
      // La version aussi : la prochaine sauvegarde du sac se ferait sinon contre une version périmée.
      setBlocks((prev) => (Array.isArray(prev) ? prev.map((b) => (b.id === bloc.id ? { ...b, data: bloc.data, version: bloc.version } : b)) : prev));
      apresGesteFiche();
      if (moyen === "short_rest") await reloadRemote();
      return corps.fait ?? "";
    } finally {
      setBusy(false);
    }
  }

  /** V5-51 : se lier, se délier (ou enfiler, dans une partie sans liens) ; rend le refus, ou la malédiction réveillée. */
  async function changerUnLien(itemId: string, geste: { attuned: boolean } | { equipped: boolean }): Promise<string | null> {
    setBusy(true);
    try {
      const res = await fetch(`/api/entities/${entityId}/actions/equip`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ campaignId, itemId, ...geste }) });
      const corps = (await res.json().catch(() => null)) as { error?: string; id?: string; version?: number; data?: unknown } | null;
      if (!res.ok || !corps?.id || corps.version === undefined) return corps?.error ?? "Le lien n'a pas pu changer.";
      const { id, version, data } = corps;
      setBlocks((prev) => (Array.isArray(prev) ? prev.map((b) => (b.id === id ? { ...b, data, version } : b)) : prev));
      apresGesteFiche();
      await reloadRemote();
      const malediction = res.headers.get("x-malediction");
      return malediction ? decodeURIComponent(malediction) : null;
    } finally {
      setBusy(false);
    }
  }

  /** V4-196 (esquisse A) : « Ranger » dans un Sac sans fond, « Sortir ». */
  async function rangerDansLeSac(itemId: string, contenantId: string | null, confirmer: boolean): Promise<{ fait?: string; aConfirmer?: string; erreur?: string }> {
    setBusy(true);
    try {
      const res = await fetch(`/api/entities/${entityId}/actions/ranger`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ campaignId, itemId, contenantId, confirmer }) });
      const corps = (await res.json().catch(() => null)) as { fait?: string; aConfirmer?: string; error?: string; block?: { id: string; version: number; data: unknown } } | null;
      if (corps?.aConfirmer) return { aConfirmer: corps.aConfirmer };
      if (!res.ok || !corps?.block) return { erreur: corps?.error ?? "Le sac n'a pas pu être rangé." };
      const bloc = corps.block;
      setBlocks((prev) => (Array.isArray(prev) ? prev.map((b) => (b.id === bloc.id ? { ...b, data: bloc.data, version: bloc.version } : b)) : prev));
      apresGesteFiche();
      return corps.fait ? { fait: corps.fait } : {};
    } finally {
      setBusy(false);
    }
  }

  const lumieresDuSac: LumieresDuSac = {
    allumees: lumieresAllumees(remote?.effects ?? []),
    onGeste: gesteDeLumiere,
    occupe: busy,
  };

  async function postAction<T>(path: string, body: unknown): Promise<T | null> {
    setBusy(true);
    try {
      const res = await fetch(`/api/entities/${entityId}/actions/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) return null;
      // V3.2-245 : le geste a pu changer l'état de jeu (munitions, emplacement) et s'inscrit au fil (jet, dégâts, sort).
      apresGesteFiche();
      if (res.status === 204) return {} as T;
      return (await res.json()) as T;
    } finally {
      setBusy(false);
    }
  }

  /**
   * V3-B5 Phase 2 — « un bouton de sa fiche répond à la demande en cours. »
   * `pending` vient de l'état de jeu (`entity_runtime_state.pending_request`,
   * déjà dans `remote` via `/api/entities/:id/sheet` — rien de plus à
   * charger) : quand il correspond au bouton cliqué, ce clic n'est plus un
   * jet immédiat mais un ENCAISSEMENT, avec un naturel tiré côté serveur.
   * Sans correspondance, le chemin d'avant ce ticket continue tel quel.
   */
  async function resolveFromFiche() {
    setBusy(true);
    try {
      const res = await fetch("/api/solo/tour/encaisser-fiche", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // V4-119 : avec l'Inspiration, le dé peut s'arrêter ; la pastille du fil propose alors « Relancer » ou « Garder ».
        body: JSON.stringify({ entityId, campaignId, worldSlug, offrirInspiration: true }),
      });
      if (res.ok) {
        // V4-230 : un jet d'Influence lancé d'ici fait aussi avancer la conversation.
        const tour = (await res.json().catch(() => null)) as { conversation?: ConversationVue } | null;
        if (tour?.conversation) definirConversation(tour.conversation);
        relireFil();
        await reloadRemote();
      }
    } finally {
      setBusy(false);
    }
  }

  async function attack(item: InventoryItem, enPlus = false) {
    if (pending?.kind === "weapon_attack" && pending.action_id === item.id) {
      await resolveFromFiche();
      return;
    }
    const result = await postAction<{ attack?: { isCritical: boolean } }>("attack", { campaignId, itemId: item.id, advantage });
    if (!result?.attack) return;
    setPendingCrit((prev) => ({ ...prev, [item.id]: result.attack!.isCritical }));
    setPendingEnPlus((prev) => ({ ...prev, [item.id]: enPlus }));
  }

  async function damage(item: InventoryItem, versatile: boolean) {
    if (pending?.kind === "weapon_damage" && pending.action_id === item.id) {
      await resolveFromFiche();
      return;
    }
    const critical = pendingCrit[item.id] ?? false;
    await postAction("damage", { campaignId, itemId: item.id, critical, versatile, lightExtra: pendingEnPlus[item.id] ?? false });
  }

  function spellCritKey(spellKey: string): string {
    return `spell:${spellKey}`;
  }

  async function castSpellAttack(spellKey: string) {
    const result = await postAction<{ attack?: { isCritical: boolean } }>("roll-spell-attack", { campaignId, spellKey, advantage });
    if (!result?.attack) return;
    setPendingCrit((prev) => ({ ...prev, [spellCritKey(spellKey)]: result.attack!.isCritical }));
  }

  async function cast(spellKey: string, slotLevel: number) {
    const critical = pendingCrit[spellCritKey(spellKey)] ?? false;
    await postAction("cast-spell", { campaignId, spellKey, slotLevel, critical });
  }

  async function changeResource(trackerId: string, delta: number) {
    await postAction("resource", { campaignId, trackerId, delta });
  }

  if (replie) return <BandeFiche jauges={jauges} variante="colonne" />;
  // V3.2-281 : le corps de la fiche (armes, jets, sorts) se calcule sur les règles ; il attend qu'elles arrivent.
  if (blocks === "loading" || jauges === null || !rulesetPret) return <p className="truncate text-sm text-ink-muted">Chargement…</p>;
  if (blocks === "error" || !character) {
    return <p className="text-sm text-ink-muted">Aucune fiche de personnage — ouvre l&apos;onglet Personnage pour la créer.</p>;
  }

  const runtimeState = remote?.runtimeState.state;
  // V3-B5 Phase 2 — deja dans `remote` (RuntimeState porte `pending_request`
  // depuis la Phase 1) : rien de plus a charger pour que cette colonne sache
  // qu'une demande attend.
  const pending = runtimeState?.pending_request ?? null;
  const inspiration = runtimeState?.inspiration ?? 0;
  const conditions = runtimeState?.conditions ?? [];

  const speciesName = character.species ? (buildChips.get(refIdentity(character.species))?.name ?? null) : null;
  // V4-34 : l'autre espèce d'une personne de deux espèces.
  const ancestryNames = (character.ancestries ?? []).flatMap((a) => buildChips.get(refIdentity(a))?.name ?? []);
  const backgroundName = character.background ? (buildChips.get(refIdentity(character.background))?.name ?? null) : null;
  const classSummary = character.classes
    .map((c) => `${buildChips.get(refIdentity(c.class))?.name ?? "?"} ${c.level}`)
    .join(" / ");
  // Age DERIVE de la naissance et de la date du jour du monde (V3.1-48) ; l'ancien champ `age`, puis l'infobox, ne servent que de repli.
  const todayInGame = worldCalendar.currentDate;
  // V3.1-74 : l'âge s'arrête à la mort.
  const derivedAge = ageWithDeath(character.birth, todayInGame, character.death);
  const age =
    derivedAge !== undefined
      ? String(derivedAge)
      : character.age !== undefined
        ? String(character.age)
        : ageFromInfobox(infobox);
  const identityLine = [speciesName, ancestryNames.length > 0 ? `ascendance : ${ancestryNames.join(", ")}` : null, classSummary || null, backgroundName, age ? `${age} ans` : null].filter(Boolean).join(" · ");

  const weaponMasteryChoices = remainingChoices.filter((c) => c.kind === "weapon_mastery");

  function patchCharacter(fields: Partial<CharacterBlockData>) {
    if (!characterBlock) return;
    const data = { ...character, ...fields };
    patchBlock(characterBlock.id, data);
    saveBlock(characterBlock.id, data);
  }

  // V4-166 : à la table, un PJ à 0 PV lance ses jets contre la mort depuis le volet ; le serveur tire le d20, ou reçoit celui jeté à la table.
  const etatDuMourant = runtimeState ? etatMourant({ current: runtimeState.hp.current }, runtimeState.death_saves) : "vivant";
  const blocMourant =
    jetsALaTable && runtimeState && etatDuMourant !== "vivant" ? (
      <BlocMourant
        etat={etatDuMourant}
        deathSaves={runtimeState.death_saves}
        desactive={busy}
        dernierD20={dernierD20}
        onJetDeMort={() =>
          void (async () => {
            const r = await postAction<{ natural: number }>("death-save", { campaignId, natural: null });
            if (r) setDernierD20(r.natural);
            await reloadRemote();
            jetsALaTable.apres?.();
          })()
        }
        onDeDeLaTable={(natural) =>
          void (async () => {
            const r = await postAction<{ natural: number }>("death-save", { campaignId, natural });
            if (r) setDernierD20(r.natural);
            await reloadRemote();
            jetsALaTable.apres?.();
          })()
        }
      />
    ) : null;

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      {enTete ? (
        enTete({
          name: entityName,
          identityLine,
          jauges,
          tempHp: runtimeState?.hp.temp ?? 0,
          exhaustion: runtimeState?.exhaustion ?? 0,
          inspiration,
          conditions,
          controls: remote?.controls,
          busy,
          vitesseMetres: feetToPlanMetres(sheet.speed.value),
          vitesses: Object.fromEntries((["climb", "swim", "fly"] as const).flatMap((k) => ((sheet.speeds[k]?.value ?? 0) > 0 ? [[k, feetToPlanMetres(sheet.speeds[k]!.value)]] : []))),
          saut: sheet.jump,
          ordreDesEffets: runtimeState?.ordre_des_effets,
          ecrire: async (chemin, corps) => (await postAction(chemin, { campaignId, ...corps })) !== null,
          relire: reloadRemote,
          concentration: runtimeState?.concentration?.label ?? null,
          rompreConcentration: async () => {
            if ((await postAction("concentration", { campaignId })) !== null) await reloadRemote();
          },
          mourant: blocMourant,
        })
      ) : (
        <FicheJouableEnTete
          name={entityName}
          identityLine={identityLine}
          conditions={conditions}
          jauges={jauges}
          speed={`${sheet.speed.value} m`}
          proficiencyBonus={sheet.competences ? null : `${sheet.proficiencyBonus >= 0 ? "+" : ""}${sheet.proficiencyBonus}`}
          inspiration={inspiration}
        />
      )}
      {/* V4-183 (esquisse A) : l'ordre des effets simultanés, posé d'avance ; en solo, sous l'en-tête. */}
      {!enTete && (
        <OrdreDesEffets valeur={runtimeState?.ordre_des_effets} occupe={busy} permis onChoisir={(preference) => void postAction("effect-order", { campaignId, preference })} />
      )}

      {survie && <JaugesSurvie faim={survie.faim} soif={survie.soif} />}

      {/* V4-166 : pas dans le volet de l'écran de bataille, où aucune IA ne raconte. */}
      {sansDescription && !jetsALaTable && (
        <Link href={`/m/${worldSlug}/joueur/fiche`} className="w-fit rounded-full border border-edge px-2.5 py-1 text-xs text-ink-muted transition-colors hover:bg-panel-raised hover:text-ink">
          Décris ton personnage : l&apos;IA ne connaît pas encore son apparence.
        </Link>
      )}

      {pending && (
        <div className="flex items-center gap-2 rounded-full border border-accent px-2.5 py-1 text-xs text-accent">
          <span className="font-medium">Jet demandé</span>
          <span className="truncate text-ink">{pending.what}</span>
        </div>
      )}

      {pratique ? (
        <div className="zone-defilante max-h-[45%] shrink-0">
          <CompetencesPratiquees
            worldSlug={worldSlug}
            vue={pratique}
            onLancer={(jet, nom, valeur) => {
              const apercu = { label: `Test : ${nom}`, modifier: jet.kind === "skill" ? sheet.skills[jet.skill].mod : valeur, inspiration, apresRelance: apresGesteFiche, apresJet: apresGesteFiche };
              const demande = (jet.kind === "skill" && pending?.kind === "skill_check" && pending.action_id === jet.skill) || (jet.kind === "ability" && pending?.kind === "ability_check" && sheet.abilities[jet.ability].mod === valeur && MEME_FOND[jet.ability].some((a) => a === pending.action_id));
              if (demande) resolveFromFiche();
              else if (jet.kind === "skill") rollSkill(entityId, jet.skill, advantage, apercu);
              else if (jet.kind === "ability") rollAbility(entityId, jet.ability, advantage, apercu);
              else rollCompetence(entityId, jet.key, advantage, apercu);
            }}
            onSauvegarde={(ability, nom, valeur) => {
              if (pending?.kind === "saving_throw" && MEME_FOND[ability].some((a) => a === pending.action_id)) resolveFromFiche();
              else rollSave(entityId, ability, advantage, { label: `Sauvegarde : ${nom}`, modifier: valeur, inspiration, apresRelance: apresGesteFiche, apresJet: apresGesteFiche });
            }}
          />
        </div>
      ) : (
      <CaracteristiquesEtCompetences
        sheet={sheet}
        onRollAbility={(ability) =>
          pending?.kind === "ability_check" && pending.action_id === ability
            ? resolveFromFiche()
            : rollAbility(entityId, ability, advantage, {
                label: `Test de ${ABILITY_NAMES[ability]}`,
                modifier: sheet.abilities[ability].mod,
                inspiration,
                apresRelance: apresGesteFiche,
                apresJet: apresGesteFiche,
              })
        }
        onRollSave={(ability) =>
          pending?.kind === "saving_throw" && pending.action_id === ability
            ? resolveFromFiche()
            : rollSave(entityId, ability, advantage, {
                label: `Sauvegarde de ${ABILITY_NAMES[ability]}`,
                modifier: sheet.savingThrows[ability].mod,
                inspiration,
                apresRelance: apresGesteFiche,
                apresJet: apresGesteFiche,
              })
        }
        onRollSkill={(skill) =>
          pending?.kind === "skill_check" && pending.action_id === skill
            ? resolveFromFiche()
            : rollSkill(entityId, skill, advantage, {
                label: `${SKILL_LABELS_FR[skill]} — test`,
                modifier: sheet.skills[skill].mod,
                inspiration,
                apresRelance: apresGesteFiche,
                apresJet: apresGesteFiche,
              })
        }
      />
      )}

      <div className="flex min-h-0 flex-1 flex-col">
        <Tabs
          idPrefix="fiche-solo"
          aria-label="Sections de la fiche"
          value={tab}
          onChange={setTab}
          items={(["actions", "inventaire", "atelier", "magie", "traits", "maitrise"] as const)
            // V4-212 : l'atelier n'a pas sa place dans le volet de combat (la fabrication y est refusée).
            .filter((t) => (t !== "magie" || spellcasting || sheet.magieDuMonde) && (t !== "atelier" || !jetsALaTable))
            .map((t) => ({
              value: t,
              label: { actions: "Actions", inventaire: "Sac", atelier: "Atelier", magie: "Magie", traits: "Traits", maitrise: "Maîtrises" }[t],
            }))}
        />
        <TabPanel idPrefix="fiche-solo" value={tab} className="mt-2 min-h-0 flex-1 overflow-y-auto rounded-lg border border-edge bg-panel p-3">
          {tab === "actions" && (
            <ActionsTab
              {...(sheet.magieDuMonde ? { grimoire, sortsAccordes: sheet.grantedSpells.map((g) => g.key) } : {})}
              worldSlug={worldSlug}
              busy={busy}
              advantage={advantage}
              setAdvantage={setAdvantage}
              equippedWeapons={equippedWeapons}
              itemChips={itemChips}
              weaponByKey={weaponByKey}
              masteredWeaponKeys={masteredWeaponKeys}
              strMod={sheet.abilities.str.mod}
              chaMod={sheet.abilities.cha.mod}
              dexMod={sheet.abilities.dex.mod}
              proficiencyBonus={sheet.proficiencyBonus}
              isMonk={isMonk}
              onAttack={(item, arme) => (jetsALaTable ? jetsDeTable.attaquerArme(arme, advantage) : attack(item))}
              onDamage={(item, versatile, arme) => (jetsALaTable ? jetsDeTable.degatsArme(arme, versatile) : damage(item, versatile))}
              onExtraAttack={(item, arme) => (jetsALaTable ? jetsDeTable.attaquerArme(arme, advantage, { enPlus: true }) : attack(item, true))}
              mainsNues={jetsALaTable ? { de: sheet.martialArtsDie ?? null, renforcee: sheet.empoweredStrikes === true } : null}
              {...(jetsALaTable ? { onUnarmed: (arme: ArmeFiche, quoi: "attaque" | "degats") => (quoi === "attaque" ? jetsDeTable.attaquerArme(arme, advantage) : jetsDeTable.degatsArme(arme, false)) } : {})}
              {...(jetsALaTable
                ? {
                    // V4-197 (esquisse A) : la Lame psychique à la table, comme sur la fiche ; la seconde lame grisée tant que la première n'a pas frappé ce tour.
                    armesDAptitude: armesDAptitude(sheet.features),
                    onArmeDAptitude: (arme: ArmeFiche, quoi: "attaque" | "degats", enPlus: boolean) => (quoi === "attaque" ? jetsDeTable.attaquerArme(arme, advantage, { enPlus }) : jetsDeTable.degatsArme(arme, false)),
                    secondeLameFermee: jetsALaTable.secondeLameOuverte !== true,
                  }
                : {})}
              spellcasting={spellcasting}
              preparedSpells={preparedSpells}
              spellSlots={sheet.spellcasting?.slots ?? {}}
              spellSlotsUsed={runtimeState?.spell_slots_used ?? {}}
              niveauDuPersonnage={sheet.prerequisiteFacts.level}
              spellAttackBonus={sheet.spellcasting?.attackBonus ?? 0}
              spellMod={sheet.spellcasting ? sheet.abilities[sheet.spellcasting.ability].mod : 0}
              spellSaveDc={sheet.spellcasting?.saveDc ?? 0}
              spellAbilityLabel={sheet.spellcasting ? ABILITY_LABELS[sheet.spellcasting.ability] : ""}
              onCast={(spellKey, slotLevel, sort) => (jetsALaTable ? jetsDeTable.lancerSort({ ...sort, ciblesMax: ciblesDuMot({ features: sheet.features.map((f) => f.key), spellKey: sort.spellKey }) }) : cast(spellKey, slotLevel))}
              onCastAttack={(spellKey, sort) => (jetsALaTable ? jetsDeTable.attaquerSort(sort, advantage) : castSpellAttack(spellKey))}
              resources={resources}
              resourcesUsed={runtimeState?.resources ?? {}}
              onChangeResource={changeResource}
              pact={sheet.spellcasting?.pactSlots ?? null}
              pactUsed={runtimeState?.pact_slots_used ?? 0}
              classKeys={[]}
              onGesteEmplacement={() => {}}
              emplacementsDesactives={true}
              {...(jetsALaTable
                ? {
                    // V4-166 : à la table, les aptitudes et les sorts qui convoquent, posent une zone ou téléportent passent par leurs activations, comme sur la fiche de la table.
                    activations: activationsDeLaFiche({
                      remote,
                      entityId,
                      campaignId,
                      estMj: jetsALaTable.estMj,
                      niveauTotal: Math.max(1, (character?.classes ?? []).reduce((n, c) => n + c.level, 0)),
                      nomDuSort: (cle) => sortedKnownSpells.find((k) => k.known.ref.kind === "rule" && k.known.ref.key === cle)?.label ?? sheet.grantedSpells.find((g) => g.key === cle)?.label ?? cle,
                      apresActivation: () => {
                        void reloadRemote();
                        jetsALaTable.apres?.();
                      },
                      busy,
                    }),
                  }
                : {})}
            />
          )}
          {tab === "actions" && apresActions}

          {tab === "inventaire" && (
            <FicheJouableSac onPhrase={champDuTour ? proposerUnePhrase : undefined} worldSlug={worldSlug} objetsMagiques={objetsMagiques} inventory={inventory} onUpdateInventory={updateInventory} itemChips={itemChips} encumbrance={sheet.encumbrance} currencySystem={currencySystem} lumieres={lumieresDuSac} identification={{ occupe: busy, onGeste: identifierUnObjet }} donnees={{ armes: weaponByKey, armures: equipment, prix: cost, poids: weight }} force={sheet.abilities.str.score} rangement={{ poidsParCle: weight, onGeste: rangerDansLeSac, occupe: busy }} liens={remote ? { limite: remote.sheet.attunementSlots, temps: remote.sheet.attunementBond ?? "short_rest", objets: new Set(equippedItems.filter((e) => e.requiresAttunement).map((e) => e.key)), occupe: busy, onGeste: changerUnLien } : undefined} />
          )}

          {tab === "atelier" && !jetsALaTable && (
            <AtelierTab entityId={entityId} campaignId={campaignId} apres={() => void reloadRemote()} {...(envoyerAuJeu ? { envoyerAuJeu, relireQuand: repereFil } : {})} />
          )}

          {tab === "magie" && sheet.magieDuMonde && (
            <MagieDuMonde
              worldSlug={worldSlug}
              entityId={entityId}
              campaignId={campaignId}
              relireQuand={remote}
              enSolo={!jetsALaTable}
              noms={new Map(sortedKnownSpells.flatMap((s) => (s.known.ref.kind === "rule" ? [[s.known.ref.key, s.label] as const] : [])))}
              apres={() => void reloadRemote()}
            />
          )}
          {tab === "magie" && !sheet.magieDuMonde && spellcasting && (
            <MagicTab
              worldSlug={worldSlug}
              sortedKnownSpells={sortedKnownSpells}
              spellChips={spellChips}
              spellcasting={spellcasting}
              grantedSpells={sheet.grantedSpells}
              sortsATenir={sheet.sortsATenir ?? []}
              onTogglePrepared={togglePrepared}
              preparation={{
                entityId,
                campaignId,
                ouverte: (remote?.runtimeState.state.choices_to_refresh ?? []).includes(PREPARED_SPELLS_REFRESH_KEY),
                memorisation: (remote?.runtimeState.state.choices_to_refresh ?? []).includes(MEMORIZE_REFRESH_KEY),
                character,
                onApres: apresPreparation,
              }}
            />
          )}

          {tab === "traits" && <TraitsTab worldSlug={worldSlug} traits={traits} traitChips={traitChips} traitSourceLabel={traitSourceLabel} />}

          {tab === "maitrise" && (
            <MasteriesTab
              proficiencies={proficiencies}
              masteryChoices={weaponMasteryChoices}
              masteryChips={weaponMasteryChips}
              languageChoices={languageChoices}
              allLanguages={allLanguages}
              gameLanguages={gameLanguages}
              character={character}
              patchCharacter={patchCharacter}
            />
          )}
        </TabPanel>
      </div>
    </div>
  );
}

/**
 * V3.2-106 — Les deux jauges de la survie, en mots plutôt qu'en chiffres :
 * les adjectifs s'accordent à la faim et à la soif, jamais à la personne.
 * « Pressante » prend le ton d'alerte, comme l'épuisement qu'elle annonce.
 */
function JaugesSurvie({ faim, soif }: { faim: JaugeFaim; soif: JaugeSoif }) {
  const pastille = (libelle: string, mot: string, alerte: boolean) => (
    <span className={`rounded-full border px-2 py-0.5 ${alerte ? "border-danger text-danger" : "border-edge text-ink-muted"}`}>
      {libelle} <span className={alerte ? "" : "text-ink"}>{mot}</span>
    </span>
  );
  return (
    <div className="flex flex-wrap gap-1.5 text-xs" aria-label="Faim et soif">
      {pastille("Faim", MOTS_FAIM[faim], faim === "pressante")}
      {pastille("Soif", MOTS_SOIF[soif], soif === "pressante")}
    </div>
  );
}
