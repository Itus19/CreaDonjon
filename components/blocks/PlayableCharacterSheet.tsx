"use client";

import { armesDAptitude } from "@/src/core/rules/armesDAptitude";
import { aLaManifestation } from "@/lib/ui/pacteDeLaChaine";
import { PERCEPTION_TRANSFEREE } from "@/src/core/rules/pacteDeLaChaine";
import { ciblesDuMot } from "@/src/core/rules/motsDePouvoir";
import { useEffect, useId, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { useOptionsAuJet } from "@/components/shell/initiative/useOptionsAuJet";
import { SAVOIR_DU_CHASSEUR } from "@/src/core/rules/rodeur";
import { FONT_OF_MAGIC, SORCERY_POINTS } from "@/src/core/rules/ensorceleur";
import { choixOuverts } from "@/lib/ui/cheminCreation";
import type { CharacterBlockData } from "@/src/core/schemas/blocks/character";
import type { InventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import type { SpellcastingBlockData } from "@/src/core/schemas/blocks/spellcasting";
import type { ResourcesBlockData } from "@/src/core/schemas/blocks/resources";
import { ABILITY_LABELS as ABILITY_NAMES, PASSIVE_SKILLS, SKILL_ABILITIES, type Ability } from "@/src/core/rules/sheet";
import { hasReachedNextLevel } from "@/src/core/rules/experience";
import { applyDamageToHp } from "@/src/core/rules/tempHp";
import { pvSousUnTiers } from "@/lib/ui/commandeE";
import { etatMourant } from "@/lib/ui/etatMourant";
import { resumerCompetences } from "@/lib/ui/resumeCompetences";
import type { RuntimeState } from "@/src/core/schemas/runtimeState";
import type { AdvantageState } from "@/src/core/rules/action";
import { useCharacterSheetContext } from "./useCharacterSheetContext";
import { useReferenceChips, refIdentity } from "./useReferenceChips";
import Dropdown from "@/components/shared/Dropdown";
import Tabs, { TabPanel } from "@/components/shared/Tabs";
import { SKILL_LABELS_FR } from "@/src/i18n/fr";
import CharacterSheetHeader from "./CharacterSheetHeader";
import ActionsTab, { type PreparedSpellView } from "./ActionsTab";
import { activationsDeLaFiche } from "./activationsDeLaFiche";
import { avecLesPrieres } from "@/lib/ui/grimoireAuJeu";
import { useGrimoire } from "@/components/blocks/useGrimoire";
import MagieDuMonde from "./MagieDuMonde";
import MagicTab, { type KnownSpellView } from "./MagicTab";
import type { BlockReference } from "@/src/core/schemas/blocks/reference";
import InventoryTab from "./InventoryTab";
import AtelierTab from "./AtelierTab";
import TraitsTab from "./TraitsTab";
import MasteriesTab from "./MasteriesTab";
import { toggleChoice } from "./characterChoiceUtils";
import { useDiceRoll } from "@/components/shell/DiceRollPanel";
import { chargerFicheCalculee, type SheetApiResponse } from "./ficheCalculee";
import { ABILITY_LABELS, PASSIVES_COURTS, SORTED_SKILLS } from "./sheetLabels";
import TuileCaracteristique from "./TuileCaracteristique";
import CompetencesPratiquees from "./CompetencesPratiquees";
import { ficheDuJeu } from "@/lib/ui/solo";
import { commandesDeLaFiche, TOUTES_LES_COMMANDES, type CommandesFiche } from "@/lib/ui/commandesFiche";
import { useJetsDeLaFiche } from "./useJetsDeLaFiche";
import { suiteApresSort } from "@/lib/ui/apresSort";
import FenetreTirageAuChoix from "@/components/blocks/FenetreTirageAuChoix";
import { TAB_LABELS, type Tab } from "./ongletsFiche";
import ChoixRouverts from "./ChoixRouverts";
import { relireBloc, repondreChoixRouvert } from "@/lib/ui/choixRouvertsApi";
import { relireBlocIncantation } from "@/lib/ui/preparerSortsApi";
import { MEMORIZE_REFRESH_KEY, PREPARED_SPELLS_REFRESH_KEY } from "@/src/core/rules/spellbook";
import { activeEffectsForSheet } from "@/src/core/rules/durableEffects";
import { bonusAvecDes, complementDes, titreAvecDes } from "@/lib/ui/valeursCalculees";
import type { SortFiche } from "@/lib/ui/ficheDes";
import { typesDeConversion } from "@/src/core/rules/sortsPsychiques";



/**
 * Fiche de personnage jouable (V1-B5, specs/fiche-personnage-interactive.md).
 * Remplace `CharacterSheetPreview` (V1-B4) : le calcul d'affichage en direct
 * (CA/PV max/aptitudes/choix restants) reste le meme, cote client, pour la
 * reactivite immediate (§B4 "se recalcule a chaque modification"). Tout ce
 * qui touche au jeu (attaque, sort, repos, PV courants) passe par
 * `/api/entities/[id]/actions/*` et `/api/entities/[id]/sheet` — le serveur
 * relance ses propres calculs, jamais confiance dans un nombre envoye par
 * ce composant (CLAUDE.md regle 6 : les des sont lances par le serveur).
 *
 * `campaignId` : `null` depuis la fiche du wiki (rien ne lie une page
 * d'entite a une campagne dans l'URL) — les jets y sont des essais non
 * enregistres (specs §A1). Une vraie campagne (V1-E4 suite, ecran
 * Initiative, retour utilisateur : "utiliser le bloc qu'on vient de
 * construire... ouvre leur fiche de personnage") passe l'id reel : mêmes
 * routes `/api/entities/[id]/actions/*`, deja prevues pour les deux
 * (`campaignId` accepte `null`, cf. `resolveCharacterActionContext`) —
 * aucun branchement supplementaire cote serveur.
 *
 * Mise en page (V1-C4 suite, sur retour utilisateur avec captures d'ecran de
 * reference) : colonne gauche persistante (caracteristiques + competences,
 * visible quel que soit l'onglet actif) + fenetre a onglets a droite
 * (Actions/Inventaire/Magie/Traits — ordre revu sur retour utilisateur, la
 * Magie place naturellement apres l'Inventaire), au lieu d'un seul bloc qui remplacait
 * tout son contenu par onglet. Empile en une colonne sous `md` pour
 * preserver la lisibilite a 375px (critere deja acquis en V1-B5).
 *
 * V2-G5 : decoupe en en-tete (`CharacterSheetHeader.tsx`) + un composant par
 * onglet (`ActionsTab`/`MagicTab`/`InventoryTab`/`TraitsTab.tsx`) — pur
 * decoupage, aucun changement de comportement. Ce fichier reste
 * l'orchestrateur : tout l'etat et les appels serveur restent ici, les
 * enfants ne recoivent que des props deja pretes a afficher.
 */
export default function PlayableCharacterSheet({
  worldSlug,
  entityId,
  campaignId,
  character,
  inventory,
  spellcasting: sortsDeLaPage,
  resources,
  characterBlockId,
  onUpdateCharacter,
  onUpdateInventory,
  onUpdateSpellcasting,
  onBlockRefreshed,
  isWorldAdmin = false,
  commandesImposees,
  apercu = false,
  onMonterDeNiveau,
}: {
  worldSlug: string;
  entityId: string;
  campaignId: string | null;
  character: CharacterBlockData;
  inventory: InventoryBlockData | undefined;
  spellcasting: SpellcastingBlockData | undefined;
  resources: ResourcesBlockData | undefined;
  /** Bloc `character` (id/version) — V2-G1, requis pour lancer une montee de niveau (sauvegarde chirurgicale avec verification de version). */
  characterBlockId: string;
  characterBlockVersion: number;
  onUpdateCharacter: (data: CharacterBlockData) => void;
  onUpdateInventory: (data: InventoryBlockData) => void;
  onUpdateSpellcasting: (data: SpellcastingBlockData) => void;
  /** Un bloc a ete ecrit par une autre voie que la sauvegarde normale de ce composant (V2-G1, montee de niveau) — synchronise la version locale sans redeclencher une sauvegarde (meme motif que `BlockDataEditor`/`EntityBlocks.handleBlockRefreshed`). */
  onBlockRefreshed: (fresh: { id: string; data: unknown; version: number }) => void;
  /** MJ du monde (V3.1-115) : peut passer outre un prerequis de multiclassage a la montee de niveau. Indication d'interface seulement, le serveur le re-verifie. */
  isWorldAdmin?: boolean;
  /** V3.1-57 : l'aperçu de l'écran Règles actives impose les commandes que montrerait la fiche d'une joueuse ; remplace celles du serveur. */
  commandesImposees?: CommandesFiche;
  /**
   * V3.1-177 : l'aperçu de l'assistant de création — la même fiche, en
   * lecture. Le personnage n'existe pas encore : rien n'est chargé ni envoyé
   * au serveur (aucune commande de jeu), les champs de build, repos et
   * export disparaissent, et tout ce qui agit (jets, attaques, inventaire)
   * reste visible mais éteint (`fieldset disabled`). Les onglets et les
   * liens de règle restent utilisables pour lire.
   */
  apercu?: boolean;
  /** V3.1-177 : ouvre l'assistant de montée de niveau (`FicheAvecMontee`). Absent : pas de montée depuis cette fiche. */
  onMonterDeNiveau?: () => void;
}) {
  const [tab, setTab] = useState<Tab>("actions");
  const [advantage, setAdvantage] = useState<AdvantageState>("normal");
  const [remote, setRemote] = useState<SheetApiResponse | null>(null);
  // V3.1-131 : les effets que porte le personnage (lus par le serveur) entrent dans la fiche calculée ici, en couche 7.
  const effetsPortes = useMemo(() => activeEffectsForSheet(remote?.effects ?? [], entityId), [remote?.effects, entityId]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Montée de niveau (V2-G1) : l'assistant remplace la fiche le temps de la montée ; depuis V3.1-177, c'est `FicheAvecMontee` qui l'ouvre (`onMonterDeNiveau`), pour que la fiche n'importe pas l'assistant (qui l'importe pour son aperçu).
  // V3.1-29 : sous 40rem de fiche, les competences sont une ligne repliable, fermee par defaut.
  const [competencesOuvertes, setCompetencesOuvertes] = useState(false);
  // V3.1-32 : le d20 du dernier jet contre la mort lance depuis cette fiche (montre a cote du bouton).
  const [dernierD20, setDernierD20] = useState<number | null>(null);
  const idCompetences = useId();

  /** V2-M11 : jets de test/competence/sauvegarde/initiative depuis cette fiche — alimentent le volet, jamais un second affichage local (voir CLAUDE.md, "resultats de des uniquement dans ce volet"). */
  const { rollAbility, rollSkill, rollSave, rollCompetence, rollInitiative } = useDiceRoll();

  /** Onglet Traits (V1-C4 suite) : meme bloc `character` que le reste de la fiche, une seule donnee, plusieurs vues — meme motif que `onUpdateInventory`. */
  function patchCharacter(fields: Partial<CharacterBlockData>) {
    onUpdateCharacter({ ...character, ...fields });
  }

  function updateClass(index: number, patchFields: Partial<CharacterBlockData["classes"][number]>) {
    patchCharacter({ classes: character.classes.map((c, i) => (i === index ? { ...c, ...patchFields } : c)) });
  }

  function removeClass(index: number) {
    patchCharacter({ classes: character.classes.filter((_, i) => i !== index) });
  }

  function addClass() {
    patchCharacter({ classes: [...character.classes, { class: { kind: "rule", key: "" }, level: 1, subclass: null, hp_rolls: [] }] });
  }

  /**
   * Fiche derivee + ruleset resolu (V1-C18) : extrait dans un hook partage
   * (`useCharacterSheetContext.ts`) — `InventoryBlockEditor` en a besoin pour
   * afficher le meme onglet Inventaire quand l'entite a aussi un bloc
   * `character`, sans dupliquer le moteur `characterSheet` (7 couches de
   * modificateurs — une deuxieme implementation, meme approximative,
   * diverge tot ou tard).
   */
  // V5-42 : ce que coûtent ses sorts quand la magie vient du monde, relu après chaque geste, tant qu'Actions est ouvert.
  const grimoire = useGrimoire({ entityId, campaignId, actif: remote?.sheet.magieDuMonde === true && tab === "actions", relireQuand: remote });
  // V5-34 : les prières s'y ajoutent, à l'affichage seulement ; ce qui s'enregistre part toujours de la page.
  const spellcasting = useMemo(() => avecLesPrieres(sortsDeLaPage, grimoire), [sortsDeLaPage, grimoire]);
  const {
    rulesetPret,
    remainingChoices,
    proficiencies,
    equipment,
    weaponByKey,
    weight,
    cost,
    spellLevels,
    fichesAuJet,
    choixDesFiches,
    isMonk,
    sheet: calculee,
    traits,
    traitChips,
    traitSourceLabel,
    skillChoices,
    languageChoices,
    allLanguages,
    gameLanguages,
    itemChips,
    equippedWeapons,
    buildChips,
    weaponMasteryChips,
    masteredWeaponKeys,
    openChoices,
    currencySystem,
    equippedItems,
    objetsMagiques,
  } = useCharacterSheetContext(worldSlug, character, inventory, spellcasting, effetsPortes, remote?.sheet.attunementSlots === null);
  const sheet = ficheDuJeu(calculee, remote?.sheet);
  const t = useTranslations("creation");
  const aRappeler = rulesetPret ? choixOuverts(remainingChoices, openChoices, character.choices) : [];

  const weaponMasteryChoices = remainingChoices.filter((c) => c.kind === "weapon_mastery");

  // Les sorts accordés (V3.1-118) partent dans la même requête de noms que les sorts connus.
  const knownSpellRefs = useMemo(
    () => [
      ...(spellcasting?.known ?? []).map((k) => k.ref),
      ...sheet.grantedSpells.map((g): BlockReference => ({ kind: "rule", key: g.key })),
      ...(sheet.sortsATenir ?? []).map((g): BlockReference => ({ kind: "rule", key: g.key })),
    ],
    [spellcasting, sheet.grantedSpells, sheet.sortsATenir]
  );
  const spellChips = useReferenceChips(worldSlug, knownSpellRefs);

  /** Tri par niveau puis ordre alphabetique (V1-C6) — niveau resolu via `spellLevels` (0 par defaut si non resolu, ex. reference cassee). */
  const sortedKnownSpells: KnownSpellView[] = useMemo(() => {
    return (spellcasting?.known ?? [])
      .map((known) => {
        const chip = spellChips.get(refIdentity(known.ref));
        const label = chip?.found ? chip.name : known.ref.kind === "rule" ? known.ref.key : known.ref.id;
        const level = known.ref.kind === "rule" ? spellLevels[known.ref.key] ?? 0 : 0;
        return { known, label, level };
      })
      .sort((a, b) => a.level - b.level || a.label.localeCompare(b.label));
  }, [spellcasting, spellChips, spellLevels]);

  const preparedConnus: PreparedSpellView[] = sortedKnownSpells
    .filter((s) => s.known.ref.kind === "rule" && (sheet.magieDuMonde || (spellcasting?.prepared ?? []).includes(s.known.ref.key)))
    .map((s) => ({ ref: s.known.ref, label: s.label, level: s.level }));
  // Les sorts toujours préparés d'une aptitude (sous-classe) se lancent aussi depuis l'onglet Actions.
  const preparedAccordes: PreparedSpellView[] = sheet.grantedSpells
    .filter((g) => g.alwaysPrepared && !preparedConnus.some((p) => p.ref.kind === "rule" && p.ref.key === g.key))
    .filter((g, i, tous) => tous.findIndex((x) => x.key === g.key) === i)
    .map((g) => {
      const chip = spellChips.get(refIdentity({ kind: "rule", key: g.key }));
      return { ref: { kind: "rule", key: g.key }, label: chip?.found ? chip.name : g.key, level: spellLevels[g.key] ?? 0 };
    });
  const preparedSpells: PreparedSpellView[] = [...preparedConnus, ...preparedAccordes].sort((a, b) => a.level - b.level || a.label.localeCompare(b.label));

  function togglePrepared(key: string) {
    if (!sortsDeLaPage) return;
    const prepared = sortsDeLaPage.prepared.includes(key)
      ? sortsDeLaPage.prepared.filter((k) => k !== key)
      : [...sortsDeLaPage.prepared, key];
    onUpdateSpellcasting({ ...sortsDeLaPage, prepared });
  }

  async function reloadRemote() {
    const res = await fetch(`/api/entities/${entityId}/sheet?campaignId=${campaignId ?? ""}`);
    if (res.ok) setRemote(await res.json());
  }

  // Chargement initial en ligne (pas d'appel a reloadRemote ici) : le rendu
  // d'effet ne doit jamais appeler une fonction qui pourrait mettre a jour
  // l'etat de facon synchrone du point de vue de l'analyse statique — meme
  // motif que useReferenceChips.ts/useWorldRuleEntries.ts.
  useEffect(() => {
    // V3.1-177 : l'aperçu n'a pas d'entité à charger.
    if (apercu) return;
    let cancelled = false;
    chargerFicheCalculee(entityId, campaignId)
      .then((body) => {
        if (!cancelled && body) setRemote(body);
      })
      .catch((erreur: unknown) => {
        // Jamais muet : l'erreur se voit, dans la console et sur la fiche. L'en-tete
        // reste en squelette (pas de chiffre faux), le reste se calcule en local.
        console.error("Fiche calculee non chargee", erreur);
        if (!cancelled) setError("La fiche calculée n'a pas pu être chargée.");
      });
    return () => {
      cancelled = true;
    };
  }, [entityId, campaignId, apercu]);

  // V3.1-106 : attaque, dégâts et sorts ouvrent l'outil de dés pré-rempli ; le MJ peut y cibler un participant du combat en cours.
  const tApres = useTranslations("fiche.activation.apresSort");
  const tIdentification = useTranslations("identification");
  // V4-211 : ce que ses règles proposent de cocher à ses jets.
  const optionsAuJet = useOptionsAuJet(fichesAuJet, choixDesFiches, sheet.bottesEnPlus);
  const jets = useJetsDeLaFiche({
    entityId,
    campaignId,
    estMj: isWorldAdmin,
    apresSort: reloadRemote,
    optionsAuJet,
    savoir: sheet.features.some((f) => f.key === SAVOIR_DU_CHASSEUR),
    perception: aLaManifestation(character.choices, PERCEPTION_TRANSFEREE),
    suiteDuSort: (sort, cibles) =>
      suiteApresSort({
        ...(cibles ? { cibles } : {}),
        features: sheet.features,
        sort: { school: sort.ecole, slotLevel: sort.niveauLance, classLists: sort.listes ?? [], spellKey: sort.spellKey, ...(sort.parAction !== undefined ? { castByAction: sort.parAction } : {}), ...(sort.typesDegats ? { damageTypes: sort.typesDegats } : {}), ...(sort.genre === "heal" ? { heals: true } : {}) },
        entityId,
        campaignId,
        textes: {
          libelle: (action, aptitude) => tApres("libelle", { action, aptitude }),
          passer: tApres("passer"),
          passe: tApres("passe"),
          utilisee: tApres("utilisee"),
          erreur: tApres("erreur"),
          moi: tApres("moi"),
        },
        apres: reloadRemote,
      }),
  });
  /** V4-197 (Sorts psychiques) : les types que les dégâts du sort peuvent prendre par une aptitude (une pastille chacun). */
  const avecConversions = (sort: SortFiche): SortFiche => {
    if (!sheet) return sort;
    const conversions = typesDeConversion(sheet.features, { classLists: sort.listes ?? [], inflige: sort.formuleDegats !== null || (sort.typesDegats?.length ?? 0) > 0 });
    return conversions.length > 0 ? { ...sort, conversions } : sort;
  };


  async function postAction<T>(path: string, body: unknown): Promise<T | null> {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/entities/${entityId}/actions/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        setError(err?.error ?? "Action impossible.");
        return null;
      }
      if (res.status === 204) return {} as T;
      return (await res.json()) as T;
    } finally {
      setBusy(false);
    }
  }

  async function rest(kind: "short" | "long") {
    if (kind === "long") {
      await postAction("long-rest", { campaignId });
    } else {
      await postAction("short-rest", { campaignId, hitDiceSpent: {} });
    }
    reloadRemote();
  }

  /** Reflete le delta immediatement (§4.5 recalcul client) avant meme la reponse serveur — les boutons +/- semblaient lents car rien ne s'affichait avant le second aller-retour (`postAction` puis `reloadRemote`). Le serveur reste la verite : `reloadRemote()` corrige ensuite si besoin. */
  function patchRuntimeState(mutate: (state: RuntimeState) => RuntimeState) {
    setRemote((prev) => (prev ? { ...prev, runtimeState: { ...prev.runtimeState, state: mutate(prev.runtimeState.state) } } : prev));
  }

  async function changeHp(delta: number) {
    // Meme regle que le serveur (V3.1-24) : les degats entament les PV temporaires d'abord, un soin plafonne au maximum.
    patchRuntimeState((state) => {
      if (delta < 0) {
        const { hp } = applyDamageToHp({ current: state.hp.current, max: hpMax, temp: state.hp.temp }, -delta);
        return { ...state, hp: { ...state.hp, current: hp.current, temp: hp.temp } };
      }
      return { ...state, hp: { ...state.hp, current: Math.max(state.hp.current, Math.min(hpMax, state.hp.current + delta)) } };
    });
    await postAction("hp", { campaignId, delta });
    reloadRemote();
  }

  /**
   * V3.1-32 — jet contre la mort : le SERVEUR lance le d20 (`natural: null`), la fiche
   * n'envoie jamais de resultat. La reponse met l'etat de jeu a jour tout de suite
   * (PV et jets), puis le rechargement habituel confirme.
   */
  async function jetDeMort() {
    const result = await postAction<{
      natural: number;
      deathSaves: { success: number; fail: number };
      hpCurrent: number;
    }>("death-save", { campaignId, natural: null });
    if (!result) return;
    setDernierD20(result.natural);
    patchRuntimeState((state) => ({ ...state, hp: { ...state.hp, current: result.hpCurrent }, death_saves: result.deathSaves }));
    reloadRemote();
  }

  async function changeXp(delta: number) {
    patchRuntimeState((state) => ({ ...state, xp: Math.max(0, state.xp + delta) }));
    await postAction("xp", { campaignId, delta });
    reloadRemote();
  }

  async function changeExhaustion(delta: number) {
    patchRuntimeState((state) => ({ ...state, exhaustion: Math.max(0, Math.min(6, state.exhaustion + delta)) }));
    await postAction("exhaustion", { campaignId, delta });
    reloadRemote();
  }

  /** V2.1-26 — meme geste que l'epuisement : le client reflete la borne pour l'affichage, le serveur la fait respecter. */
  async function changeInspiration(delta: number) {
    patchRuntimeState((state) => ({ ...state, inspiration: Math.max(0, Math.min(5, state.inspiration + delta)) }));
    await postAction("inspiration", { campaignId, delta });
    reloadRemote();
  }

  /** V3.1-119 — répond à un choix rouvert par un repos ; le serveur écrit le bloc `character`, on relit sa donnée et sa version (sinon la prochaine sauvegarde ferait un 409). */
  async function repondreChoixRouvertFiche(key: string, values: string[] | null): Promise<string | null> {
    const erreur = await repondreChoixRouvert(entityId, { campaignId, key, values });
    if (erreur !== null) return erreur;
    reloadRemote();
    const bloc = await relireBloc(entityId, characterBlockId);
    if (bloc) onBlockRefreshed(bloc);
    return null;
  }

  /** V3.2-219 — après une préparation du grimoire : l'état de jeu et le bloc `spellcasting` ont changé côté serveur. */
  async function apresPreparation() {
    reloadRemote();
    const bloc = await relireBlocIncantation(entityId);
    if (bloc) onBlockRefreshed(bloc);
  }

  function exportJson() {
    const a = document.createElement("a");
    a.href = `/api/entities/${entityId}/export`;
    a.download = "";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async function changeResource(trackerId: string, delta: number) {
    await postAction("resource", { campaignId, trackerId, delta });
    reloadRemote();
  }

  /**
   * V3.1-114 — un geste de l'égaliseur sur un emplacement ou la réserve de pacte (+1 dépense, -1 rend).
   * Comme `changeExhaustion` : le client reflète la borne tout de suite, le serveur la fait respecter.
   */
  async function changeEmplacement(geste: { pool: "slots"; level: number } | { pool: "pact" }, delta: number) {
    patchRuntimeState((state) => {
      if (geste.pool === "pact") {
        const total = sheet.spellcasting?.pactSlots?.count ?? 0;
        return { ...state, pact_slots_used: Math.max(0, Math.min(total, (state.pact_slots_used ?? 0) + delta)) };
      }
      const cle = String(geste.level);
      const total = sheet.spellcasting?.slots[geste.level] ?? 0;
      return { ...state, spell_slots_used: { ...state.spell_slots_used, [cle]: Math.max(0, Math.min(total, (state.spell_slots_used[cle] ?? 0) + delta)) } };
    });
    const corps = geste.pool === "pact" ? { campaignId, pool: "pact", delta } : { campaignId, pool: "slots", level: geste.level, delta };
    await postAction("spell-slot", corps);
    reloadRemote();
  }

  // V3.1-114 : les classes et sous-classes (clés de règle) — une ressource qui en vient va au groupe « Classe » de l'égaliseur.
  const classKeys = character.classes.flatMap((c) => [c.class, c.subclass].flatMap((r) => (r?.kind === "rule" ? [r.key] : [])));
  const runtimeState = remote?.runtimeState.state;
  // V3.1-109 : tant que la fiche calculee n'est pas la, aucune commande (jamais un geste que le serveur refusera).
  // V3.1-177 : l'aperçu se montre comme une fiche où tout est permis — éteinte par son `fieldset`, jamais « le MJ s'en charge ».
  const commandes = commandesImposees ?? (apercu ? TOUTES_LES_COMMANDES : commandesDeLaFiche(remote?.controls));
  const hpMax = remote?.runtimeState.hpMax ?? sheet.hitPoints.max;

  const exhaustion = runtimeState?.exhaustion ?? 0;
  // V3.1-119 : les choix que le dernier repos a rouverts et que la fiche sait proposer.
  const choixRouverts = openChoices.filter((c) => (runtimeState?.choices_to_refresh ?? []).includes(c.key));
  // V2.1-26 : `?? 0` et `?? []` comme partout ici — l'etat de jeu n'est pas
  // encore charge au premier rendu, et une fiche sans campagne n'en a pas.
  const inspiration = runtimeState?.inspiration ?? 0;
  const conditions = runtimeState?.conditions ?? [];
  const hpCurrent = runtimeState?.hp.current ?? hpMax;
  const hpTemp = runtimeState?.hp.temp ?? 0;
  const hpLow = pvSousUnTiers(hpCurrent, hpMax);
  const deathSaves = runtimeState?.death_saves ?? { success: 0, fail: 0 };
  const etat = etatMourant({ current: hpCurrent }, deathSaves);
  // V3.1-26 : l'en-tete n'affiche un chiffre que quand tout ce qui le fonde est la — les regles
  // resolues (CA, PV max, vitesse) ET l'etat de jeu. Avant, valeurs de depart fausses (CA 11, PV 0/0).
  const pret = rulesetPret && (apercu || remote !== null);

  const totalLevel = Math.max(1, character.classes.reduce((sum, c) => sum + c.level, 0));
  // V3.1-131 : ressources calculées, capacités jouables et effets viennent de la fiche calculée par le serveur (déjà chargée) ; rien de plus à l'ouverture.
  /** Le nom d'un sort pour sa carte : celui du sort connu, sinon l'aptitude qui l'accorde, sinon sa clé. */
  const nomDuSort = (cle: string): string =>
    sortedKnownSpells.find((k) => k.known.ref.kind === "rule" && k.known.ref.key === cle)?.label ??
    sheet.grantedSpells.find((g) => g.key === cle)?.label ??
    cle;
  const activations = activationsDeLaFiche({ remote, entityId, campaignId, estMj: isWorldAdmin, niveauTotal: totalLevel, nomDuSort, apresActivation: reloadRemote, busy });
  const xpCurrent = runtimeState?.xp ?? 0;
  // V5-52 : sans classe, rien ne monte de niveau ; les compétences progressent par la pratique.
  const canLevelUp = character.classes.length > 0 && hasReachedNextLevel(totalLevel, xpCurrent);
  const resume = resumerCompetences(
    SORTED_SKILLS.map((skill) => ({ nom: SKILL_LABELS_FR[skill], mod: sheet.skills[skill].mod, proficiency: sheet.skills[skill].proficiency }))
  );

  return (
    <div className="@container mb-4 flex flex-col gap-3 rounded-md border border-edge/60 bg-panel-raised p-3">
      <fieldset disabled={apercu} className="contents">
      <CharacterSheetHeader
        worldSlug={worldSlug}
        character={character}
        patchCharacter={patchCharacter}
        updateClass={updateClass}
        removeClass={removeClass}
        addClass={addClass}
        buildChips={buildChips}
        refIdentity={refIdentity}
        sheet={sheet}
        busy={busy}
        exhaustion={exhaustion}
        onChangeExhaustion={changeExhaustion}
        inspiration={inspiration}
        onChangeInspiration={changeInspiration}
        conditions={conditions}
        pret={pret}
        hpCurrent={hpCurrent}
        hpTemp={hpTemp}
        hpMax={hpMax}
        hpLow={hpLow}
        onChangeHp={changeHp}
        xpCurrent={xpCurrent}
        totalLevel={totalLevel}
        onChangeXp={changeXp}
        canLevelUp={canLevelUp}
        onLevelUp={() => onMonterDeNiveau?.()}
        onRest={rest}
        onExportJson={exportJson}
        onRollInitiative={() => rollInitiative(entityId, advantage, { label: "Initiative", modifier: sheet.abilities.dex.mod })}
        error={error}
        etatMourant={etat}
        deathSaves={deathSaves}
        dernierD20={dernierD20}
        onJetDeMort={jetDeMort}
        concentration={runtimeState?.concentration ?? null}
        commandes={commandes}
        lecture={apercu}
      />
      </fieldset>
      <ChoixRouverts worldSlug={worldSlug} choix={choixRouverts} onRepondre={repondreChoixRouvertFiche} />
      {/* V4-197 (Chaos maîtrisé, esquisse A) : un double tirage attend qu'on garde l'un des deux dés. */}
      {!apercu && campaignId && runtimeState?.table_choice && (
        <FenetreTirageAuChoix entityId={entityId} campaignId={campaignId} choix={runtimeState.table_choice} estMj={isWorldAdmin} onGarde={() => void reloadRemote()} />
      )}
      {/* V3.1-49 : un personnage créé avec des choix ouverts les retrouve ici (la création ne les impose pas). L'aperçu les montre déjà, sous la fiche. */}
      {!apercu && aRappeler.length > 0 && (
        <p className="rounded-md border border-accent/50 bg-accent/10 px-3 py-1.5 text-xs text-ink">
          {t("choixOuvertsFiche", { n: aRappeler.length, liste: aRappeler.map((c) => c.libelle).join(", ") })}
        </p>
      )}

      {/*
        V3.1-28 — la fiche suit la largeur de SA fenêtre, pas celle de l'écran :
        une requête de conteneur (`@container`, posé sur la fiche entière), car la même fiche vit dans une
        page pleine, un volet partagé ou une tablette. Sous 40rem (640 px) de
        fenêtre, la disposition du téléphone : les six caractéristiques en ligne
        au-dessus des onglets ; au-delà, la colonne de gauche.
      */}
      <div className="flex flex-col gap-4 @min-[40rem]:flex-row">
        <fieldset disabled={apercu} className="contents">
        {remote?.pratique ? (
          <aside className="flex flex-col gap-3 @min-[40rem]:w-72 @min-[40rem]:shrink-0">
            <CompetencesPratiquees
              worldSlug={worldSlug}
              vue={remote.pratique}
              onLancer={(jet, nom, valeur) => {
                const apercuDuJet = { label: `Test : ${nom}`, modifier: jet.kind === "skill" ? sheet.skills[jet.skill].mod : valeur, inspiration, apresRelance: reloadRemote, apresJet: reloadRemote };
                if (jet.kind === "skill") rollSkill(entityId, jet.skill, advantage, apercuDuJet);
                else if (jet.kind === "ability") rollAbility(entityId, jet.ability, advantage, apercuDuJet);
                else rollCompetence(entityId, jet.key, advantage, apercuDuJet);
              }}
              onSauvegarde={(ability, nom, valeur) => rollSave(entityId, ability, advantage, { label: `Sauvegarde : ${nom}`, modifier: valeur, inspiration, apresRelance: reloadRemote, apresJet: reloadRemote })}
            />
          </aside>
        ) : (
        <aside className="flex flex-col gap-3 @min-[40rem]:w-48 @min-[40rem]:shrink-0">
          <div className="flex flex-col gap-2">
            <span className="text-[10px] font-bold uppercase tracking-widest text-ink-muted">Caractéristiques</span>
            <div className="grid grid-cols-3 gap-1.5 @min-[40rem]:grid-cols-2 @min-[40rem]:gap-2">
              {(Object.keys(ABILITY_LABELS) as Ability[]).map((ability) => {
                const save = sheet.savingThrows[ability];
                const test = sheet.abilityChecks[ability];
                return (
                  <TuileCaracteristique
                    key={ability}
                    abreviation={ABILITY_LABELS[ability]}
                    modificateur={`${sheet.abilities[ability].mod >= 0 ? "+" : ""}${sheet.abilities[ability].mod}`}
                    titreTest={titreAvecDes(`Lancer un test de ${ABILITY_NAMES[ability]}`, test.dice)}
                    desTest={test.dice.length > 0 ? complementDes(test.dice) : undefined}
                    libelleTest={`Test de ${ABILITY_NAMES[ability]}`}
                    onTest={() =>
                      rollAbility(entityId, ability, advantage, {
                        label: `Test de ${ABILITY_NAMES[ability]}`,
                        modifier: sheet.abilities[ability].mod,
                        inspiration,
                        apresRelance: reloadRemote,
                      })
                    }
                    milieu={
                      <input
                        type="number"
                        value={character.abilities.base[ability]}
                        onChange={(e) =>
                          patchCharacter({
                            abilities: {
                              ...character.abilities,
                              base: { ...character.abilities.base, [ability]: Number(e.target.value) || 0 },
                            },
                          })
                        }
                        className="w-10 rounded-full border border-edge bg-panel-sunken px-1 py-0.5 text-center text-xs text-ink-muted outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                      />
                    }
                    sauvegarde={`Sauv. ${bonusAvecDes(save.mod, save.dice)}`}
                    sauvegardeEtroite={save.dice.length > 0 ? bonusAvecDes(save.mod, save.dice) : undefined}
                    titreSauvegarde={titreAvecDes(`Lancer une sauvegarde de ${ABILITY_NAMES[ability]}`, save.dice)}
                    libelleSauvegarde={`Sauvegarde de ${ABILITY_NAMES[ability]}`}
                    maitrise={save.proficient}
                    onSauvegarde={() =>
                      rollSave(entityId, ability, advantage, {
                        label: `Sauvegarde de ${ABILITY_NAMES[ability]}`,
                        modifier: save.mod,
                        inspiration,
                        apresRelance: reloadRemote,
                      })
                    }
                  />
                );
              })}
            </div>
          </div>

          {/* V3.1-178 (esquisse, solution A) : les trois valeurs passives sous les caractéristiques, avant les compétences. */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-bold uppercase tracking-widest text-ink-muted">Valeurs passives</span>
            <div className="grid grid-cols-3 gap-1.5">
              {PASSIVE_SKILLS.map((p) => (
                <div
                  key={p}
                  title={`${SKILL_LABELS_FR[p]} passive : ${sheet.passives[p].value}`}
                  aria-label={`${SKILL_LABELS_FR[p]} passive : ${sheet.passives[p].value}`}
                  className="flex flex-col items-center gap-0.5 rounded-lg border border-edge/60 bg-panel-raised px-1 py-2 text-center"
                >
                  <span aria-hidden="true" className="text-lg font-bold leading-none text-ink">{sheet.passives[p].value}</span>
                  <span aria-hidden="true" className="text-xs text-ink-muted">{PASSIVES_COURTS[p]}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            {/*
              V3.1-29 — étroit (moins de 40rem de FICHE) : une ligne « Compétences »
              repliable, fermée par défaut, avec son résumé à droite. Large : le
              titre et la liste d'avant, toujours visibles, bouton masqué.
            */}
            <button
              type="button"
              onClick={() => setCompetencesOuvertes((v) => !v)}
              aria-expanded={competencesOuvertes}
              aria-controls={idCompetences}
              className="flex w-full items-center justify-between gap-2 rounded-lg border border-edge/60 bg-panel-raised px-3 py-2.5 text-left @min-[40rem]:hidden"
            >
              <span className="text-sm font-semibold text-ink">Compétences</span>
              <span className="min-w-0 truncate text-xs text-ink-muted">
                {competencesOuvertes
                  ? "replier ▴"
                  : `${resume.maitrisees} ${resume.maitrisees > 1 ? "maîtrisées" : "maîtrisée"}${
                      resume.meilleure ? ` · ${resume.meilleure.nom} ${resume.meilleure.mod >= 0 ? "+" : ""}${resume.meilleure.mod}` : ""
                    } ▾`}
              </span>
            </button>
            <span className="hidden text-[10px] font-bold uppercase tracking-widest text-ink-muted @min-[40rem]:block">
              Compétences · maîtrise {sheet.proficiencyBonus >= 0 ? "+" : ""}
              {sheet.proficiencyBonus}
            </span>
            <div
              id={idCompetences}
              className={`flex-col gap-1.5 @min-[40rem]:flex ${competencesOuvertes ? "flex" : "hidden"}`}
            >
              {!apercu && remainingChoices.some((c) => c.kind === "skill") && (
                <div className="flex flex-col gap-0.5">
                  {remainingChoices
                    .filter((c) => c.kind === "skill")
                    .map((choice) => {
                      const chosen = (character.choices[choice.id] as string[] | undefined) ?? [];
                      return (
                        <p key={choice.id} className="text-xs text-ink-muted">
                          {choice.label} : {chosen.length}/{choice.count} choisie(s) — cliquez les ronds clairs ci-dessous
                        </p>
                      );
                    })}
                </div>
              )}
              <div className="flex flex-col gap-1">
                {SORTED_SKILLS.map((skill) => {
                  const result = sheet.skills[skill];
                  const choice = skillChoices.get(skill);
                  const chosenForChoice = choice ? ((character.choices[choice.id] as string[] | undefined) ?? []) : [];
                  const isChosen = choice ? chosenForChoice.includes(skill) : false;
                  // Deja maitrisee par une autre source (retour utilisateur,
                  // V2-G1) : voir le commentaire jumeau dans
                  // `RemainingChoicesStep.tsx` (assistant de creation), meme
                  // logique ici pour un choix de competence encore ouvert sur
                  // la fiche jouable (montee de niveau future).
                  // `half` (Touche-à-tout, V3.1-46) n'est pas une maîtrise accordée ailleurs.
                  const alreadyGrantedElsewhere = choice ? !isChosen && (result.proficiency === "proficient" || result.proficiency === "expertise") : false;
                  const canPick = choice ? isChosen || (chosenForChoice.length < choice.count && !alreadyGrantedElsewhere) : false;

                  function toggle() {
                    if (!choice) return;
                    patchCharacter({ choices: { ...character.choices, [choice.id]: toggleChoice(chosenForChoice, skill, choice.count) } });
                  }

                  const dotClass = choice
                    ? isChosen
                      ? "bg-accent"
                      : alreadyGrantedElsewhere
                        ? "border border-accent bg-accent/40"
                        : canPick
                          ? "border-2 border-ink bg-transparent"
                          : "border border-edge bg-transparent opacity-40"
                    : result.proficiency === "expertise"
                      ? "bg-accent"
                      : result.proficiency === "proficient"
                        ? "border border-accent bg-accent/40"
                        : "border border-edge bg-transparent";

                  const dotTitle = choice
                    ? isChosen
                      ? `${choice.label} — choisie, cliquer pour retirer`
                      : alreadyGrantedElsewhere
                        ? "Déjà maîtrisée par une autre source — choisissez une compétence différente"
                        : canPick
                          ? `${choice.label} — cliquer pour choisir (${chosenForChoice.length}/${choice.count})`
                          : `${choice.label} — choix déjà complet (${choice.count}/${choice.count})`
                    : result.proficiency === "expertise"
                      ? "Expertise"
                      : result.proficiency === "proficient"
                        ? "Maîtrisée"
                        : "Non maîtrisée";

                  return (
                    <div key={skill} className="flex items-center gap-2 text-sm">
                      {choice ? (
                        <button
                          type="button"
                          onClick={toggle}
                          disabled={!canPick}
                          title={dotTitle}
                          className="flex h-4 w-4 shrink-0 items-center justify-center disabled:cursor-not-allowed"
                        >
                          <span className={`h-2 w-2 rounded-full ${dotClass}`} />
                        </button>
                      ) : (
                        <span className="flex h-4 w-4 shrink-0 items-center justify-center" title={dotTitle}>
                          <span className={`h-2 w-2 rounded-full ${dotClass}`} />
                        </span>
                      )}
                      <button
                        type="button"
                        title={titreAvecDes(`Lancer ${SKILL_LABELS_FR[skill]}`, result.dice)}
                        onClick={() =>
                          rollSkill(entityId, skill, advantage, {
                            label: `${SKILL_LABELS_FR[skill]} — test`,
                            modifier: result.mod,
                            inspiration,
                            apresRelance: reloadRemote,
                          })
                        }
                        className="flex flex-1 items-center gap-2 text-left hover:text-accent"
                      >
                        <span className="flex-1 text-ink">{SKILL_LABELS_FR[skill]}</span>
                        <span className="text-[10px] uppercase text-ink-muted">{ABILITY_LABELS[SKILL_ABILITIES[skill]]}</span>
                        <span className="min-w-8 shrink-0 whitespace-nowrap text-right font-medium text-ink">{bonusAvecDes(result.mod, result.dice)}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
              {/* Légende de la liste : seulement dans le bloc replié du téléphone. */}
              <p className="text-xs text-ink-muted @min-[40rem]:hidden">● expertise · ◐ maîtrise</p>
              {/* Le sélecteur vit DANS ce bloc (choix de l'auteur) : replié avec lui sur fiche étroite, comme avant au-delà. */}
              <div className="flex items-center gap-2 @min-[40rem]:mt-1.5">
                <span className="text-xs text-ink-muted">Points de vie</span>
                <Dropdown
                  value={character.hp_method}
                  options={[
                    { value: "fixed", label: "Valeur fixe" },
                    { value: "rolled", label: "Jetés" },
                  ]}
                  onChange={(v) => patchCharacter({ hp_method: v as CharacterBlockData["hp_method"] })}
                  aria-label="Méthode de points de vie"
                />
              </div>
            </div>
          </div>
        </aside>
        )}
        </fieldset>

        <div className="min-w-0 flex-1">
          {/*
            Onglets en pilule glissante — le dessin et sa mecanique
            vivent dans `components/shared/Tabs.tsx` (ADR 0034), avec le clavier que cette rangee
            n'avait pas. Ne restent ici que la liste et son filtre.

            Plus de condition sur "maitrise" : l'onglet ne portait que les
            bottes d'arme et disparaissait sans elles ; il porte maintenant
            les maitrises et les langues, que tout personnage possede.
          */}
          {/* V3.1-32 : sous 40rem de fiche, la pilule reste collee en haut de la fenetre
              qui defile (`sticky top-0`, fond opaque) ; au-dela, rien ne change. */}
          <div className="sticky top-0 z-10 -mx-1 bg-panel-raised px-1 py-1 @min-[40rem]:static @min-[40rem]:mx-0 @min-[40rem]:bg-transparent @min-[40rem]:p-0">
            <Tabs
              idPrefix="fiche"
              value={tab}
              onChange={setTab}
              aria-label="Sections de la fiche"
              items={(["actions", "inventaire", "atelier", "magie", "traits", "maitrise"] as Tab[])
                .filter((t) => (t !== "magie" || spellcasting || sheet.magieDuMonde) && (t !== "atelier" || !apercu))
                .map((t) => ({ value: t, label: TAB_LABELS[t] }))}
            />
          </div>

          <TabPanel idPrefix="fiche" value={tab} className="mt-2 rounded-lg border border-edge bg-panel p-3">
            <fieldset disabled={apercu} className="contents">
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
                accordees={sheet.grantedProficiencies}
              />
            )}

            {tab === "actions" && (
              <ActionsTab
                {...(sheet.magieDuMonde ? { grimoire, sortsAccordes: sheet.grantedSpells.map((g) => g.key), ...(campaignId ? { rituel: { entityId, campaignId, apres: () => void reloadRemote() } } : {}) } : {})}
                worldSlug={worldSlug}
                busy={busy}
                advantage={advantage}
                setAdvantage={setAdvantage}
                equippedWeapons={equippedWeapons}
                inventaire={inventory?.items ?? []}
                itemChips={itemChips}
                weaponByKey={weaponByKey}
                masteredWeaponKeys={masteredWeaponKeys}
                strMod={sheet.abilities.str.mod}
                chaMod={sheet.abilities.cha.mod}
                dexMod={sheet.abilities.dex.mod}
                proficiencyBonus={sheet.proficiencyBonus}
                rollModifiers={sheet.rollModifiers}
                isMonk={isMonk}
                onAttack={(_item, arme) => jets.attaquerArme(arme, advantage)}
                onDamage={(_item, versatile, arme) => jets.degatsArme(arme, versatile)}
                onExtraAttack={(_item, arme) => jets.attaquerArme(arme, advantage, { enPlus: true })}
                mainsNues={{ de: sheet.martialArtsDie ?? null, renforcee: sheet.empoweredStrikes === true }}
                onUnarmed={(arme, quoi) => (quoi === "attaque" ? jets.attaquerArme(arme, advantage) : jets.degatsArme(arme, false))}
                armesDAptitude={armesDAptitude(sheet.features)}
                onArmeDAptitude={(arme, quoi, enPlus) => (quoi === "attaque" ? jets.attaquerArme(arme, advantage, { enPlus }) : jets.degatsArme(arme, false))}
                spellcasting={spellcasting}
                preparedSpells={preparedSpells}
                spellSlots={sheet.spellcasting?.slots ?? {}}
                spellSlotsUsed={runtimeState?.spell_slots_used ?? {}}
                niveauDuPersonnage={sheet.prerequisiteFacts.level}
                spellAttackBonus={sheet.spellcasting?.attackBonus ?? 0}
                spellMod={sheet.spellcasting ? sheet.abilities[sheet.spellcasting.ability].mod : 0}
                spellSaveDc={sheet.spellcasting?.saveDc ?? 0}
                spellAbilityLabel={sheet.spellcasting ? ABILITY_LABELS[sheet.spellcasting.ability] : ""}
                onCast={(_spellKey, _slotLevel, sort) => jets.lancerSort({ ...avecConversions(sort), ciblesMax: ciblesDuMot({ features: sheet.features.map((f) => f.key), spellKey: sort.spellKey }) })}
                onCastAttack={(_spellKey, sort) => jets.attaquerSort(avecConversions(sort), advantage)}
                resources={resources}
                resourcesUsed={runtimeState?.resources ?? {}}
                onChangeResource={changeResource}
                pact={sheet.spellcasting?.pactSlots ?? null}
                pactUsed={runtimeState?.pact_slots_used ?? 0}
                classKeys={classKeys}
                onGesteEmplacement={changeEmplacement}
                emplacementsDesactives={!commandes.spell_slots}
                activations={activations}
              />
            )}

            {tab === "magie" && sheet.magieDuMonde && (
            <MagieDuMonde
              worldSlug={worldSlug}
              entityId={entityId}
              campaignId={campaignId}
              relireQuand={remote}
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
                preparation={
                  apercu
                    ? undefined
                    : {
                        entityId,
                        campaignId,
                        ouverte: (runtimeState?.choices_to_refresh ?? []).includes(PREPARED_SPELLS_REFRESH_KEY),
                        memorisation: (runtimeState?.choices_to_refresh ?? []).includes(MEMORIZE_REFRESH_KEY),
                        character,
                        onApres: apresPreparation,
                      }
                }
                sourceDeMagie={
                  !apercu && sheet.features.some((f) => f.key === FONT_OF_MAGIC)
                    ? {
                        entityId,
                        campaignId,
                        slots: sheet.spellcasting?.slots ?? {},
                        depenses: runtimeState?.spell_slots_used ?? {},
                        pointsMax: sheet.resources.find((r) => r.key === SORCERY_POINTS)?.max ?? 0,
                        pointsUtilises: runtimeState?.resources[SORCERY_POINTS] ?? 0,
                        niveauEnsorceleur: character.classes.find((c) => c.class.kind === "rule" && c.class.key === "sorcerer")?.level ?? 0,
                        onApres: reloadRemote,
                      }
                    : undefined
                }
              />
            )}

            {tab === "inventaire" && (
              <InventoryTab
                worldSlug={worldSlug}
                inventory={inventory}
                onUpdateInventory={onUpdateInventory}
                force={sheet.abilities.str.score}
                strMod={sheet.abilities.str.mod}
                dexMod={sheet.abilities.dex.mod}
                proficiencyBonus={sheet.proficiencyBonus}
                isMonk={isMonk}
                weaponByKey={weaponByKey}
                equipment={equipment}
                weight={weight}
                cost={cost}
                encumbrance={sheet.encumbrance}
                server={{ entityId, campaignId, onBlockRefreshed }}
                monnaieLectureSeule={!commandes.currency}
                currencySystem={currencySystem}
                harmonisables={remote?.sheet.attunementSlots === null ? undefined : new Set(equippedItems.filter((e) => e.requiresAttunement).map((e) => e.key))}
                liens={remote ? { limite: remote.sheet.attunementSlots, temps: remote.sheet.attunementBond ?? "short_rest" } : undefined}
                objetsMagiques={objetsMagiques}
                mjDe={isWorldAdmin && !apercu ? (character.given_name?.trim() || tIdentification("cePersonnage")) : undefined}
              />
            )}

            {tab === "atelier" && !apercu && <AtelierTab entityId={entityId} campaignId={campaignId} apres={reloadRemote} />}

            {tab === "traits" && (
              <TraitsTab worldSlug={worldSlug} traits={traits} traitChips={traitChips} traitSourceLabel={traitSourceLabel} />
            )}
            </fieldset>
          </TabPanel>
        </div>
      </div>
    </div>
  );
}
