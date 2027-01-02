"use client";

import dynamic from "next/dynamic";
import { useFichesLiables } from "@/components/shared/fichesCreees";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import RelationsChips, { type OtherEntityOption, type RelationChip } from "@/components/entities/RelationsChips";
import EntityHistoryPanel from "@/components/entities/EntityHistoryPanel";
import PortraitUpload from "@/components/entities/PortraitUpload";
import EntityBlocks, { type BlockItem } from "@/components/blocks/EntityBlocks";
import PastillesDuLieu from "@/components/entities/PastillesDuLieu";
import { particularitesDesBlocs } from "@/src/core/schemas/blocks/placeTraits";
import type { ResultatEditeur } from "@/components/blocks/EditeurPleinEcran";
import CarteMapPanel from "@/components/entities/map/CarteMapPanel";
import Dropdown from "@/components/shared/Dropdown";
import EyeIcon from "@/components/shared/EyeIcon";
import { DEFAULT_ENTITY_NAME } from "@/lib/entities/schemas";
import { CUSTOM_KIND_OPTION, PJ_VALUE, PNJ_VALUE, optionsTypeFiche } from "@/components/entities/optionsTypeFiche";
import type { EntitySummary } from "@/src/server/repos/entities";
import type { EntityPortraitLayout } from "@/src/server/repos/entityPortraits";
import type { CharacterBlockData } from "@/src/core/schemas/blocks/character";
import type { InventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import type { SpellcastingBlockData } from "@/src/core/schemas/blocks/spellcasting";
import { lireLesReglesDeNaissance, type ReglesDeNaissance } from "@/lib/ui/naissanceApi";
import { useAmorcerFicheAvecPage, type FicheAvecPage } from "@/components/blocks/useAmorcerFicheAvecPage";

// V6-18 — l'assistant et l'éditeur ne s'ouvrent que sur un geste : ils se chargent à ce moment-là.
const RemplacerLePersonnage = dynamic(() => import("@/components/blocks/RemplacerLePersonnage"));
const EditeurPleinEcran = dynamic(() => import("@/components/blocks/EditeurPleinEcran"));

/** L'en-tete tel qu'enregistre, en une chaine comparable (les alias gardent leur ordre). */
function enTeteComparable(name: string, entityKind: string, aliases: readonly string[], isPublic: boolean): string {
  return JSON.stringify([name, entityKind, aliases, isPublic]);
}

/**
 * Toujours editable en place, comme l'ancienne application (master,
 * EntityDetail.tsx) : chaque champ sauvegarde tout seul (blur/changement),
 * jamais de bouton "Enregistrer" separe a chercher.
 */
export default function EditEntityForm({
  entity,
  worldSlug,
  initialBlocks,
  initialRelations,
  otherEntities: otherEntitiesInitiales,
  worldCustomKinds,
  campaignId,
  initialIsPc,
  campaignCharacterUserId,
  initialPortraitLayout,
  playerRestricted,
  ficheAvecPage = null,
  initialTableName = null,
}: {
  entity: EntitySummary;
  /** AG-12 : le nom que voit la table (MJ seul) ; `entity.name` est alors le vrai nom. */
  initialTableName?: string | null;
  worldSlug: string;
  initialBlocks: BlockItem[];
  initialRelations: RelationChip[];
  otherEntities: OtherEntityOption[];
  worldCustomKinds: string[];
  /** null si le monde n'a pas encore de campagne (ne devrait plus arriver, "un monde = une campagne") : le choix PJ/PNJ n'a alors pas de sens et n'ecrit rien. */
  campaignId: string | null;
  initialIsPc: boolean;
  /** Compte joueur deja attribue (panneau MJ) — jamais efface par un changement PJ/PNJ depuis la fiche. */
  campaignCharacterUserId: string | null;
  initialPortraitLayout: EntityPortraitLayout;
  /** Coquille joueur (retour utilisateur, V2-M7b) : masque l'assistant de creation et limite "Ajouter un bloc" au texte — "si les joueurs veulent ajouter des choses il faudra demander au MJ". `undefined`/`false` en contexte MJ, rien ne change. */
  playerRestricted?: boolean;
  /** Fiche de personnage calculee par la page en meme temps qu'elle (V3.1-62, ADR 0056) ; `null` sans fiche de personnage. */
  ficheAvecPage?: Promise<FicheAvecPage> | null;
}) {
  // AG-2 : une fiche créée depuis l'éditeur de texte devient liable tout de suite.
  const otherEntities = useFichesLiables(otherEntitiesInitiales);
  useAmorcerFicheAvecPage({ worldSlug, entityId: entity.id, blocks: initialBlocks, promesse: ficheAvecPage });
  const router = useRouter();
  const t = useTranslations("fiche");
  const [name, setName] = useState(entity.name);
  const [entityKind, setEntityKind] = useState(entity.entity_kind);
  const [isPublic, setIsPublic] = useState(entity.is_public);
  const [isPc, setIsPc] = useState(initialIsPc);
  const [aliases, setAliases] = useState<string[]>(entity.aliases);
  const [newAlias, setNewAlias] = useState("");
  // AG-12 : brouillon du champ et dernière valeur enregistrée.
  const [tableName, setTableName] = useState(initialTableName ?? "");
  const tableNameEnregistreRef = useRef(initialTableName ?? "");
  // Categorie personnalisee (V2-G7) : `null` hors edition, une chaine
  // (meme vide) pendant la composition du nom — rien n'est sauvegarde tant
  // que ce champ n'est pas confirme (Entree) ou abandonne (Echap/blur vide).
  const [customCategoryDraft, setCustomCategoryDraft] = useState<string | null>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const versionRef = useRef(entity.version);
  const saveChainRef = useRef<Promise<void>>(Promise.resolve());
  // Dernieres valeurs ecrites (V3.1-62, docs/CABLAGE.md C5) : quitter le
  // champ du nom sans l'avoir change n'ecrit rien et ne recharge pas la page.
  const enregistreRef = useRef(enTeteComparable(entity.name, entity.entity_kind, entity.aliases, entity.is_public));
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "conflict" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  // Assistant de creation lance depuis cette fiche (retour utilisateur) :
  // remplace TOUT le contenu de la fiche tant qu'il est ouvert (en-tete,
  // blocs, relations) — jamais un bloc de plus a cote des autres, l'ecran du
  // wizard "prend la place de la fiche" le temps de la composition.
  const [wizardOpen, setWizardOpen] = useState(false);
  const [reglesDeNaissance, setReglesDeNaissance] = useState<ReglesDeNaissance | "erreur" | null>(null);
  // Version capturee au lancement (pas versionRef.current directement : un
  // ref ne se lit jamais pendant le rendu, react-hooks/refs). Suffisant ici
  // car rien d'autre ne modifie la version pendant que le wizard est ouvert.
  const [wizardVersion, setWizardVersion] = useState(entity.version);
  // Retour utilisateur : les blocs genealogie/reseau chargent leur propre
  // graphe via `useEffect` (entityId, degre...) — une relation ajoutee ou
  // masquee ailleurs sur la page (cette liste, l'autre bloc) ne les fait
  // jamais rejouer cet effet, `router.refresh()` ne remonte pas ces
  // composants client. Ce compteur, partage entre RelationsChips et
  // EntityBlocks (qui le relaie aux deux blocs), force leur refetch a
  // chaque changement de relation, peu importe d'ou il vient.
  const [relationsReloadSignal, setRelationsReloadSignal] = useState(0);
  const bumpRelationsReloadSignal = () => setRelationsReloadSignal((n) => n + 1);
  // V3.1-31 — editeur plein ecran (telephone). `blocsDeDepart` + `cleBlocs` :
  // `EntityBlocks` garde son propre etat apres le premier rendu, donc apres un
  // enregistrement groupe (ou une fermeture apres creation de bloc) on le
  // REMONTE avec les blocs a jour plutot que de lui en passer de nouveaux.
  // `blocsCourantsRef` suit l'etat courant d'`EntityBlocks` (versions comprises)
  // pour que l'editeur parte de ce qui est en base, pas du chargement de la page.
  const [ouvertureEditeur, setOuvertureEditeur] = useState<{ blocs: BlockItem[]; version: number } | null>(null);
  const [blocsDeDepart, setBlocsDeDepart] = useState<BlockItem[]>(initialBlocks);
  const [cleBlocs, setCleBlocs] = useState(0);
  const blocsCourantsRef = useRef<BlockItem[]>(initialBlocks);

  useEffect(() => {
    // Fiche fraiche (V2-G8) : le nom par defaut est deja selectionne au
    // montage pour que la premiere frappe le remplace directement, sans
    // devoir le vider a la main — jamais reexecute au fil des re-rendus.
    if (entity.name === DEFAULT_ENTITY_NAME) {
      titleInputRef.current?.select();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * AG-24 : l'assistant vient d'écrire les blocs (fiche, sac, sorts).
   * `router.refresh()` ne suffit pas : `EntityBlocks` garde son propre état
   * après le premier rendu, et une fiche ouverte en volet ne passe pas par la
   * page. On relit donc les blocs (une lecture) et on remonte `EntityBlocks`
   * avec eux, comme après l'éditeur plein écran.
   */
  async function recevoirBlocsApresAssistant() {
    const res = await fetch(`/api/entities/${entity.id}/blocks`);
    if (!res.ok) {
      setStatus("error");
      setErrorMessage("La fiche est enregistrée, mais l'affichage n'a pas pu se mettre à jour : rouvre la fiche.");
      return;
    }
    const blocs = (await res.json()) as BlockItem[];
    setBlocsDeDepart(blocs);
    blocsCourantsRef.current = blocs;
    setCleBlocs((n) => n + 1);
  }

  if (wizardOpen) {
    const characterBlock = blocsDeDepart.find((b) => b.blockType === "character");
    const inventoryBlock = blocsDeDepart.find((b) => b.blockType === "inventory");
    const spellcastingBlock = blocsDeDepart.find((b) => b.blockType === "spellcasting");
    return (
      <RemplacerLePersonnage
        worldSlug={worldSlug}
        propose={reglesDeNaissance}
        entityMode={{
          entityId: entity.id,
          expectedVersion: wizardVersion,
          initialName: name,
          initialCharacter: characterBlock?.data as CharacterBlockData | undefined,
          initialInventory: inventoryBlock?.data as InventoryBlockData | undefined,
          initialSpellcasting: spellcastingBlock?.data as SpellcastingBlockData | undefined,
          onCancel: () => setWizardOpen(false),
          onDone: (result) => {
            setName(result.name);
            versionRef.current = result.version;
            enregistreRef.current = enTeteComparable(result.name, entityKind, aliases, isPublic);
            setWizardVersion(result.version);
            setWizardOpen(false);
            router.refresh();
            void recevoirBlocsApresAssistant();
          },
        }}
      />
    );
  }

  /**
   * LE rafraichissement de la page pour tout changement d'identite (nom, type,
   * alias, visibilite, role) : la liste laterale et les titres en dependent
   * (docs/CABLAGE.md C5 ; le cliquet compte les appels).
   */
  function rafraichirPage() {
    router.refresh();
  }

  /** Fermeture de l'editeur plein ecran : la fiche reprend l'identite et les blocs qu'il rend. */
  function fermerEditeur(resultat: ResultatEditeur) {
    setOuvertureEditeur(null);
    setBlocsDeDepart(resultat.blocks);
    blocsCourantsRef.current = resultat.blocks;
    setCleBlocs((n) => n + 1);
    const { identite, version } = resultat;
    setName(identite.name);
    setEntityKind(identite.entityKind);
    setAliases([...identite.aliases]);
    setIsPublic(identite.isPublic);
    setIsPc(identite.isPc);
    versionRef.current = version;
    const avant = enregistreRef.current;
    enregistreRef.current = enTeteComparable(identite.name, identite.entityKind, identite.aliases, identite.isPublic);
    // Les blocs, eux, sont remis a jour sur place (remontage ci-dessus) : la
    // page n'est rechargee que si l'identite a change (C5).
    if (enregistreRef.current !== avant || identite.isPc !== isPc) rafraichirPage();
  }

  type SaveOverrides = {
    name?: string;
    entityKind?: string;
    aliases?: string[];
    isPublic?: boolean;
  };

  /**
   * Deux declencheurs de sauvegarde peuvent se suivre a quelques
   * millisecondes d'intervalle (ex. changer le type puis quitter le champ
   * resume) : sans serialisation, le second part avec une version deja
   * perimee et echoue en 409, perdant silencieusement son changement. La
   * chaine garantit l'ordre et une version toujours a jour.
   */
  function save(overrides?: SaveOverrides, options?: { rafraichir: boolean }) {
    const run = () => doSave(overrides, options?.rafraichir ?? true);
    const next = saveChainRef.current.then(run, run);
    saveChainRef.current = next;
    return next;
  }

  async function doSave(overrides: SaveOverrides | undefined, rafraichir: boolean) {
    const valeurs = {
      name: overrides?.name ?? name,
      entityKind: overrides?.entityKind ?? entityKind,
      aliases: overrides?.aliases ?? aliases,
      isPublic: overrides?.isPublic ?? isPublic,
    };
    const comparable = enTeteComparable(valeurs.name, valeurs.entityKind, valeurs.aliases, valeurs.isPublic);
    if (comparable === enregistreRef.current) return;

    setStatus("saving");
    setErrorMessage(null);

    const res = await fetch(`/api/entities/${entity.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ version: versionRef.current, ...valeurs }),
    });

    if (res.status === 409) {
      setStatus("conflict");
      return;
    }
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      setErrorMessage(body?.error ?? "Erreur inattendue.");
      setStatus("error");
      return;
    }

    const updated = await res.json();
    versionRef.current = updated.version;
    enregistreRef.current = comparable;
    setStatus("saved");
    if (rafraichir) rafraichirPage();
  }

  /**
   * AG-12 (ADR 0105) — remplir, changer ou vider le nom pour la table. Passe
   * par la même chaîne que l'en-tête : la version suit, jamais de 409 entre
   * deux écritures rapprochées. Les liens qui affichaient l'ancien nom sont
   * renommés côté serveur ; la page se recharge pour les montrer.
   */
  function saveTableName() {
    const run = async () => {
      const valeur = tableName.trim();
      if (valeur === tableNameEnregistreRef.current) return;
      setStatus("saving");
      setErrorMessage(null);
      const res = await fetch(`/api/entities/${entity.id}/table-name`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version: versionRef.current, tableName: valeur === "" ? null : valeur }),
      });
      if (res.status === 409) {
        setStatus("conflict");
        return;
      }
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setErrorMessage(body?.error ?? "Erreur inattendue.");
        setStatus("error");
        return;
      }
      const result = (await res.json()) as { entity: EntitySummary; tableName: string | null; liensEnEchec: number };
      versionRef.current = result.entity.version;
      tableNameEnregistreRef.current = result.tableName ?? "";
      setTableName(result.tableName ?? "");
      setName(result.entity.name);
      setAliases(result.entity.aliases);
      enregistreRef.current = enTeteComparable(result.entity.name, entityKind, result.entity.aliases, isPublic);
      if (result.liensEnEchec > 0) {
        setErrorMessage(t("entete.nomTableLiensEnEchec", { n: result.liensEnEchec }));
        setStatus("error");
      } else setStatus("saved");
      rafraichirPage();
    };
    const next = saveChainRef.current.then(run, run);
    saveChainRef.current = next;
    return next;
  }

  function addAlias() {
    const value = newAlias.trim();
    if (value === "" || aliases.includes(value)) return;
    const next = [...aliases, value];
    setAliases(next);
    setNewAlias("");
    save({ aliases: next });
  }

  function removeAlias(alias: string) {
    const next = aliases.filter((a) => a !== alias);
    setAliases(next);
    save({ aliases: next });
  }

  /**
   * N'ecrit rien si le monde n'a pas de campagne (ne devrait plus arriver) :
   * is_pc n'a pas de sens hors campagne. Passe par la meme chaine que
   * `save`, apres l'eventuel changement de type : un seul rechargement de
   * la page pour les deux ecritures (V3.1-62, C5 ; il y en avait deux).
   */
  function assignCampaignRole(nextIsPc: boolean) {
    const run = async () => {
      if (campaignId) {
        const res = await fetch(`/api/campaigns/${campaignId}/characters`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ entityId: entity.id, userId: campaignCharacterUserId, isPc: nextIsPc }),
        });
        if (!res.ok) console.error(`Role PJ/PNJ non enregistre (HTTP ${res.status})`);
      }
      router.refresh();
    };
    const next = saveChainRef.current.then(run, run);
    saveChainRef.current = next;
    return next;
  }

  function handleKindChange(kind: string) {
    if (kind === CUSTOM_KIND_OPTION) {
      setCustomCategoryDraft("");
      return;
    }
    if (kind === PJ_VALUE || kind === PNJ_VALUE) {
      const nextIsPc = kind === PJ_VALUE;
      setIsPc(nextIsPc);
      if (entityKind !== "character") {
        setEntityKind("character");
        save({ entityKind: "character" }, { rafraichir: false });
      }
      void assignCampaignRole(nextIsPc);
      return;
    }
    setEntityKind(kind);
    save({ entityKind: kind });
  }

  /** Bouton oeil a cote du type de fiche (V2, retour utilisateur point 2) — bascule binaire, meme geste que RelationsChips.tsx. */
  function toggleEntityPublic() {
    const next = !isPublic;
    setIsPublic(next);
    save({ isPublic: next });
  }

  function confirmCustomCategory() {
    const value = (customCategoryDraft ?? "").trim();
    setCustomCategoryDraft(null);
    if (value === "" || value === entityKind) return;
    setEntityKind(value);
    save({ entityKind: value });
  }

  // Categories deja utilisees dans ce monde (fixes + personnelles) plus,
  // en dernier, l'option qui ouvre le champ de creation — jamais l'inverse
  // (V2-G7 : "en dernier choix"). La valeur courante est ajoutee si elle
  // n'y figure pas deja (categorie personnalisee saisie par une AUTRE
  // fiche de ce monde depuis, ou creee ailleurs entre deux chargements).
  //
  // "Personnage" n'apparait jamais tel quel (V2-G10) : PJ/PNJ a la place,
  // deux entrees qui persistent toutes les deux entityKind "character" —
  // jamais un entity_kind distinct (specs/arbitrage-modifications.md §3.1).
  const kindOptions = optionsTypeFiche(worldCustomKinds, entityKind);
  const kindDropdownValue = entityKind === "character" ? (isPc ? PJ_VALUE : PNJ_VALUE) : entityKind;

  // Fiche `carte` (Lot I, retour utilisateur : "une catégorie 'Cartes'...
  // une fiche fenêtre avec la carte en grand et les outils pour la
  // modifier en bas") : ni chrome habituel (portrait, alias, relations,
  // liste de blocs), ni bouton "Agrandir" a chercher — la carte EST le
  // contenu de la fenetre. Le nom, le type et la visibilite du bloc
  // restent accessibles (aucune autre porte d'entree dans l'appli pour
  // les modifier : le titre de la fenetre, lui, n'est qu'un affichage).
  // Le bloc `map` est cree automatiquement cote serveur des que le type
  // passe a "carte" (`updateEntity`, `src/server/services/entities.ts`) —
  // s'il manque encore ("Chargement…"), c'est cette creation server qui
  // n'a pas encore ete refletee par un `router.refresh()`.
  if (entityKind === "carte") {
    const mapBlock = initialBlocks.find((b) => b.blockType === "map");
    return (
      <div className="flex h-full min-h-0 flex-col gap-2">
        <div className="flex shrink-0 items-center gap-2">
          <input
            ref={titleInputRef}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => save()}
            placeholder="Nouvelle carte"
            className="entity-title flex-1 bg-transparent outline-none placeholder:text-ink-muted focus:border-b focus:border-accent"
          />
          <button
            type="button"
            onClick={toggleEntityPublic}
            className="shrink-0 text-ink-muted hover:text-ink"
            aria-label={isPublic ? "Masquer cette fiche au wiki public" : "Rendre cette fiche visible au wiki public"}
            title={isPublic ? "Visible au wiki public — cliquer pour masquer" : "Masquée au wiki public — cliquer pour rendre visible"}
          >
            <EyeIcon open={isPublic} className="h-4 w-4" />
          </button>
          {customCategoryDraft !== null ? (
            <input
              autoFocus
              value={customCategoryDraft}
              onChange={(e) => setCustomCategoryDraft(e.target.value)}
              onBlur={confirmCustomCategory}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  confirmCustomCategory();
                } else if (e.key === "Escape") {
                  setCustomCategoryDraft(null);
                }
              }}
              placeholder="Nom de la catégorie"
              maxLength={40}
              className="w-40 shrink-0 rounded-md border border-accent bg-transparent px-2 py-1 text-sm text-ink outline-none"
            />
          ) : (
            <Dropdown
              value={kindDropdownValue}
              options={kindOptions}
              onChange={handleKindChange}
              aria-label="Type de fiche"
              triggerClassName="inline-flex min-w-0 items-center gap-1 overflow-hidden bg-transparent px-1 py-1 text-sm font-medium text-ink-muted transition-colors hover:text-ink"
            />
          )}
        </div>
        {status === "conflict" && (
          <p className="text-sm text-danger">Cette fiche a été modifiée entre-temps. Rechargez la page avant de réessayer.</p>
        )}
        {status === "error" && errorMessage && <p className="text-sm text-danger">{errorMessage}</p>}
        <div className="min-h-0 flex-1">
          {mapBlock ? (
            <CarteMapPanel worldSlug={worldSlug} block={mapBlock} otherEntities={otherEntities} />
          ) : (
            <p className="text-sm italic text-ink-muted">Chargement…</p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="@container flex flex-col gap-5">
      {/* V3.1-30 (suite) — la fiche suit la largeur de SA fenetre (requete de
          conteneur, comme la fiche de personnage en V3.1-28) : sous 36rem, le
          portrait passe sous l'en-tete au lieu de lui disputer la largeur ;
          sous 28rem, le titre prend toute sa ligne et les boutons passent
          dessous. A 390 px, le titre etait reduit a « PJ d ». */}
      <div className="grid grid-cols-1 gap-6 @min-[36rem]:grid-cols-[1fr_auto]">
        <div className="flex min-w-0 flex-col">
          <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 @min-[28rem]:flex-nowrap">
            <input
              ref={titleInputRef}
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => save()}
              placeholder={t("entete.titrePlaceholder")}
              // Fiche vierge (V0-06g) : pas d'ecran de creation separe, on
              // arrive directement ici — le focus automatique invite a
              // nommer la fiche tout de suite, sans action supplementaire.
              autoFocus={entity.name === DEFAULT_ENTITY_NAME}
              className="entity-title min-w-0 flex-1 basis-full bg-transparent outline-none placeholder:text-ink-muted focus:border-b focus:border-accent @min-[28rem]:basis-0"
            />
            {/* Aligne avec le titre, comme dans l'ancienne application : le
                type de fiche se choisit en haut a droite, pas sous le titre.
                L'historique (icone ronde) vit juste a cote, dans le meme coin
                que les pastilles orange/rouge de la barre de fenetre au-dessus
                (V1-C4, specs/arbitrage-modifications.md §3.1). Le portrait
                (colonne "auto" a droite) garde toujours sa place : retour
                utilisateur, une categorie au nom long ne doit jamais le
                pousser ni faire apparaitre un ascenseur horizontal — c'est ce
                groupe de boutons qui retrecit, la categorie se tronquant en
                dernier recours (titre complet visible au survol). */}
            <div className="flex min-w-0 items-center gap-2">
              {entity.entity_kind === "session_prep" && (
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="shrink-0 rounded-full border border-edge px-2.5 py-1 text-xs text-ink-muted transition-colors hover:bg-panel hover:text-ink"
                  title="Imprimer cette fiche"
                >
                  Imprimer
                </button>
              )}
              {/* V3.1-31 : sous 768 px, le crayon ouvre l'editeur plein ecran. */}
              <button
                type="button"
                onClick={() => setOuvertureEditeur({ blocs: blocsCourantsRef.current, version: versionRef.current })}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-edge text-ink-muted transition-colors hover:bg-panel hover:text-ink md:hidden"
                aria-label="Modifier la fiche"
              >
                <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.5} className="h-4 w-4" aria-hidden>
                  <path d="M3 17l1-4 9.5-9.5a1.4 1.4 0 0 1 2 0l1 1a1.4 1.4 0 0 1 0 2L7 16l-4 1Z" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M12 5l3 3" strokeLinecap="round" />
                </svg>
              </button>
              <EntityHistoryPanel entityId={entity.id} />
              <button
                type="button"
                onClick={toggleEntityPublic}
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border bg-panel-sunken transition-colors hover:text-ink ${
                  isPublic ? "border-accent/60 text-accent" : "border-edge text-ink-muted"
                }`}
                aria-label={isPublic ? t("entete.publicMasquer") : t("entete.publicRendre")}
                aria-pressed={isPublic}
                title={isPublic ? t("entete.publicVisible") : t("entete.publicMasque")}
              >
                <EyeIcon open={isPublic} className="h-4 w-4" />
              </button>
              {customCategoryDraft !== null ? (
                <input
                  autoFocus
                  value={customCategoryDraft}
                  onChange={(e) => setCustomCategoryDraft(e.target.value)}
                  onBlur={confirmCustomCategory}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      confirmCustomCategory();
                    } else if (e.key === "Escape") {
                      setCustomCategoryDraft(null);
                    }
                  }}
                  placeholder="Nom de la catégorie"
                  maxLength={40}
                  className="w-40 shrink-0 rounded-md border border-accent bg-transparent px-2 py-1 text-sm text-ink outline-none"
                />
              ) : (
                <Dropdown
                  value={kindDropdownValue}
                  options={kindOptions}
                  onChange={handleKindChange}
                  aria-label={t("entete.typeDeFiche")}
                  className="min-w-0"
                />
              )}
            </div>
          </div>
          {/* Le slug (identifiant d'URL, sans accents ni ponctuation) vit
              sous le titre — utile comme reference technique, mais pas assez
              pour meriter la place a cote du titre. */}
          <div className="mt-0.5 flex items-center gap-3">
            <span className="font-mech text-xs text-ink-muted">{entity.slug}</span>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-1.5 text-xs">
            <span className="mr-1 w-20 shrink-0 text-xs uppercase tracking-wider text-ink-muted">
              {t("entete.alias")}
            </span>
            {aliases.map((alias) => (
              <span
                key={alias}
                className="flex items-center gap-1 rounded-full border border-edge py-1 pl-2.5 pr-1.5 text-ink-soft"
              >
                {alias}
                <button
                  type="button"
                  onClick={() => removeAlias(alias)}
                  className="text-ink-muted transition-colors hover:text-danger"
                  aria-label={t("entete.retirerAlias", { alias })}
                >
                  ×
                </button>
              </span>
            ))}
            <input
              value={newAlias}
              onChange={(e) => setNewAlias(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addAlias();
                }
              }}
              aria-label={t("entete.alias")}
              placeholder={t("entete.ajouterAlias")}
              className="w-24 rounded-full border border-dashed border-edge-strong bg-transparent px-2.5 py-1 text-accent outline-none placeholder:text-accent focus:border-accent"
            />
          </div>

          {/* V4-196 (esquisse 4 A) : sur une page de lieu, ce que le moteur doit savoir d'elle (un autre plan, un cercle permanent). */}
          {entityKind === "location" && !playerRestricted && (
            <PastillesDuLieu worldSlug={worldSlug} entityId={entity.id} initial={particularitesDesBlocs(initialBlocks)} />
          )}

          {!playerRestricted && (
            <label className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="mr-1 w-20 shrink-0 text-xs uppercase tracking-wider text-ink-muted" title={t("entete.nomTableAide")}>
                {t("entete.nomTable")}
              </span>
              <input
                value={tableName}
                onChange={(e) => setTableName(e.target.value)}
                onBlur={() => void saveTableName()}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void saveTableName();
                  }
                }}
                maxLength={200}
                placeholder={t("entete.nomTablePlaceholder")}
                className={`min-w-0 flex-1 rounded-full border bg-transparent px-2.5 py-1 text-ink outline-none placeholder:text-ink-muted focus:border-accent ${tableName.trim() ? "border-gm/55" : "border-dashed border-edge-strong"}`}
              />
              {tableName.trim() !== "" && <span className="text-xs text-gm">{t("entete.nomTableActif")}</span>}
            </label>
          )}

          <div className="mt-3 flex flex-col gap-1.5 text-xs">
            <span className="text-xs uppercase tracking-wider text-ink-muted">{t("entete.relations")}</span>
            <RelationsChips
              entityId={entity.id}
              worldSlug={worldSlug}
              relations={initialRelations}
              otherEntities={otherEntities}
              onRelationsChanged={bumpRelationsReloadSignal}
              relationsReloadSignal={relationsReloadSignal}
            />
          </div>

        </div>

        <PortraitUpload entityId={entity.id} initialLayout={initialPortraitLayout} />
      </div>

      {status === "conflict" && (
        <p className="text-sm text-danger">
          Cette fiche a été modifiée entre-temps. Rechargez la page avant de réessayer.
        </p>
      )}
      {status === "error" && errorMessage && <p className="text-sm text-danger">{errorMessage}</p>}

      <div className="border-t border-edge pt-3">
        <EntityBlocks
          key={cleBlocs}
          entityId={entity.id}
          worldId={entity.world_id}
          initialBlocks={blocsDeDepart}
          entityKind={entityKind}
          entityName={name}
          onBlocksChange={(blocs) => {
            blocsCourantsRef.current = blocs;
          }}
          worldSlug={worldSlug}
          campaignId={campaignId}
          otherEntities={otherEntities}
          relationsReloadSignal={relationsReloadSignal}
          onRelationsChanged={bumpRelationsReloadSignal}
          onLaunchWizard={
            playerRestricted
              ? undefined
              : () => {
                  setWizardVersion(versionRef.current);
                  setWizardOpen(true);
                  setReglesDeNaissance(null);
                  void lireLesReglesDeNaissance(worldSlug).then(setReglesDeNaissance);
                }
          }
          restrictAddableTypes={
            playerRestricted
              ? ["timeline", "relations_graph", "relationship", "map", "genealogy", "text", "image", "music", "personality", "worldview"]
              : undefined
          }
          hideAiAssist={playerRestricted}
        />
      </div>

      {ouvertureEditeur && (
        <EditeurPleinEcran
          entityId={entity.id}
          entityVersion={ouvertureEditeur.version}
          identiteInitiale={{ name, entityKind, aliases, isPublic, isPc }}
          worldSlug={worldSlug}
          worldId={entity.world_id}
          campaignId={campaignId}
          campaignCharacterUserId={campaignCharacterUserId}
          worldCustomKinds={worldCustomKinds}
          otherEntities={otherEntities}
          blocsInitiaux={ouvertureEditeur.blocs}
          restrictAddableTypes={
            playerRestricted
              ? ["timeline", "relations_graph", "relationship", "map", "genealogy", "text", "image", "music", "personality", "worldview"]
              : undefined
          }
          hideAiAssist={playerRestricted}
          onClose={fermerEditeur}
        />
      )}
    </div>
  );
}
