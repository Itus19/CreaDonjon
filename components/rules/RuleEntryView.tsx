"use client";

import { origineDesLiens } from "@/lib/poste/origineDesLiens";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import type { RuleEntryDetail } from "@/src/server/services/rules";
import type { ActionsBlockData, LegendaryActionsBlockData, StatBlockBlockData, TraitsBlockData } from "@/src/core/schemas/rule-blocks";
import RuleBlockRenderer from "@/components/rules/RuleBlockRenderer";
import { MonsterCard } from "@/components/rules/blockContentRenderer";
import CarteFormesAuChoix from "@/components/rules/CarteFormesAuChoix";
import CarteCreatureConvoquee, { ProfilEnFormules } from "@/components/rules/CarteCreatureConvoquee";
import MissingBlocksBanner from "@/components/rules/MissingBlocksBanner";
import RuleRefsPanel from "@/components/rules/RuleRefsPanel";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import { clearWorldRuleEntriesCache } from "@/components/blocks/useWorldRuleEntries";
import { isEditableHomebrewType } from "@/src/core/rules/houseVersion";
import PlayableBricksEditor from "@/components/rules/PlayableBricksEditor";
import EditeurDeFiche from "@/components/rules/editeur/EditeurDeFiche";
import { typeBranche } from "@/lib/ui/editeurDeFiche";
import CurrencySystemEditor from "@/components/rules/CurrencySystemEditor";
import BadgeCouverture from "@/components/rules/BadgeCouverture";
import PucesIdentite, { BLOCS_EN_PUCES } from "@/components/rules/PucesIdentite";
import { FournirNomsCites } from "@/components/rules/FicheSansClasse";
import { texteDuGabarit } from "@/src/i18n/fichesSansClasseFr";
import CeQuIlLance from "@/components/rules/CeQuIlLance";
import DevoilementMonstre from "@/components/rules/DevoilementMonstre";
import { proprietesHorsPuces } from "@/components/rules/blockContentRenderer";

/** V4-59 : le nombre d'activations d'un bloc, pour ne remplacer sa lecture que si chacune lance un sort. */
function activationCount(data: unknown): number {
  const a = (data as { activations?: unknown[] } | null)?.activations;
  return Array.isArray(a) ? a.length : 0;
}
import { COVERAGE_ENTRY_TYPES } from "@/src/core/rules/activationEditor";
import { aDesBriques } from "@/lib/ui/briquesRegle";
import ActionsMenu, { type ActionsMenuItem } from "@/components/shared/ActionsMenu";
import { RAW_DATA_BLOCK_TYPES } from "@/src/core/rules/ruleForReader";
import { creerVersionMaison, epinglerRegle } from "@/lib/ui/regleApi";
import { entreesMenuRegle, estModifieeDansVariante, lienRegleWiki } from "@/lib/ui/regleEcran";

// Les blocs de donnees brutes sont deja retires par le serveur pour un joueur
// (V3.1-95, `ruleEntryForPlayer`) ; ce filtre reste en ceinture pour les fiches
// jouables et n'est jamais la barriere de securite.

/**
 * Contenu d'une fiche de regle, partage entre le rendu serveur de la
 * fenetre primaire (`regles/[cle]/page.tsx`) et la recuperation client
 * d'une fenetre secondaire `?avec=` (ADR-0011) — meme motif que
 * `EditEntityForm` pour les entites. Traductions via le hook client
 * (`useTranslations`), la variante serveur de la page utilisant
 * `getTranslations` produit le meme resultat.
 */
/** V4-58 : un bloc `choices` qui n'ouvre aucun choix (ses réponses imposées sont montrées ailleurs). */
function choixVide(data: unknown): boolean {
  const grants = (data as { grants?: unknown } | null)?.grants;
  return Array.isArray(grants) && grants.length === 0;
}

export default function RuleEntryView({
  entry,
  worldSlug,
  playerRestricted,
  apercu,
}: {
  entry: RuleEntryDetail;
  worldSlug: string;
  /** Coquille joueur : ni ⋮, ni bascule, ni données brutes ; badge « Règle de la table ». */
  playerRestricted?: boolean;
  /** V4-63 : l'aperçu de l'éditeur de fiche ; la fiche telle qu'elle sera, sans ⋮ ni bascule. */
  apercu?: boolean;
}) {
  const t = useTranslations("regles");
  const router = useRouter();
  const entryTypeLabels = t.raw("entryTypes") as Record<string, string>;
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  // V3.1-2 : la fiche maison se modifie EN PLACE, dans son formulaire de
  // creation rouvert ici meme (meme fenetre, meme page) — pas de nouvelle
  // route ni de nouvelle cle de fenetre.
  const [editing, setEditing] = useState(false);
  // V3.1-132 : l'éditeur de briques s'ouvre lui aussi dans la fiche, jamais dans une autre page.
  // V3.1-202 : « Rendre jouable » une aptitude de sous-classe arrive ici avec `?briques=1` : l'éditeur s'ouvre d'emblée.
  const searchParams = useSearchParams();
  const [editingBriques, setEditingBriques] = useState(() => !playerRestricted && !entry.isOfficialBase && searchParams.get("briques") === "1");
  // V3.1-220 : le formulaire du système monétaire, dans la fiche comme les briques.
  const [editingMonnaie, setEditingMonnaie] = useState(false);
  // Message du dernier geste du menu (confirmation ou erreur du serveur).
  const [geste, setGeste] = useState<{ texte: string; erreur: boolean } | null>(null);
  const typeModifiable = isEditableHomebrewType(entry.entryType);
  const modifieeDansVariante = estModifieeDansVariante(entry.modifiedBlockTypes, entry.houseVersion);

  // V4-63 : une famille branchée sur l'éditeur de fiche unique s'y modifie toute, fiche maison comme fiche héritée.
  const editeurUnique = typeBranche(entry.entryType);
  const entrees = entreesMenuRegle({
    playerRestricted: !!playerRestricted || !!apercu,
    editeurUnique,
    isHomebrew: entry.isHomebrew,
    houseVersion: entry.houseVersion,
    isOfficialBase: entry.isOfficialBase,
    typeModifiable,
    typeJouable: (COVERAGE_ENTRY_TYPES as readonly string[]).includes(entry.entryType),
    aSystemeMonetaire: entry.blocks.some((b) => b.blockType === "currency_system"),
  });

  async function epingler() {
    const r = await epinglerRegle(worldSlug, entry.entryKey);
    if (!r.ok) setGeste({ texte: r.message, erreur: true });
    else setGeste({ texte: r.valeur.alreadyPinned ? t("dejaDansBlocNotes") : t("epingleBlocNotes"), erreur: false });
  }

  async function copierLien() {
    try {
      await navigator.clipboard.writeText(lienRegleWiki(origineDesLiens(), worldSlug, entry.entryKey));
      setGeste({ texte: t("lienCopie"), erreur: false });
    } catch (erreur) {
      console.error("copie du lien de règle", erreur);
      setGeste({ texte: t("copieImpossible"), erreur: true });
    }
  }

  async function creerMaison() {
    const r = await creerVersionMaison(worldSlug, entry.entryKey);
    if (!r.ok) {
      setGeste({ texte: r.message, erreur: true });
      return;
    }
    setGeste(null);
    // Les listes laterales vivent dans un cache du navigateur ; la fiche est relue par le serveur.
    clearWorldRuleEntriesCache(worldSlug);
    relireFiche();
  }

  // Un seul point de rechargement de la fiche (cliquet du cablage, docs/CABLAGE.md §6).
  function relireFiche() {
    router.refresh();
  }

  const libellesEntrees: Record<(typeof entrees)[number], ActionsMenuItem> = {
    epingler: { label: t("epinglerBlocNotes"), onSelect: () => void epingler() },
    copierLien: { label: t("copierLienWiki"), onSelect: () => void copierLien() },
    versionMaison: { label: t("creerVersionMaison"), onSelect: () => void creerMaison() },
    modifier: { label: t("modifier"), onSelect: () => setEditing(true) },
    briques: {
      label: aDesBriques(entry.blocks) ? t("briques.modifierBriques") : t("briques.rendreJouable"),
      onSelect: () => setEditingBriques(true),
    },
    monnaie: { label: t("monnaie.modifierSysteme"), onSelect: () => setEditingMonnaie(true) },
    supprimer: { label: t("supprimer"), onSelect: () => setConfirmingDelete(true), danger: true },
  };

  async function handleDelete() {
    setDeleting(true);
    setDeleteError(null);
    const res = await fetch(`/api/worlds/${worldSlug}/regles/${entry.entryKey}/disable`, { method: "POST" });
    setDeleting(false);
    setConfirmingDelete(false);
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      setDeleteError(body?.error ?? "Impossible de supprimer cette fiche.");
      return;
    }
    // La liste laterale vit dans un cache du navigateur, que `router.refresh()`
    // ne touchait pas : elle montrait encore la regle supprimee. La page
    // `/regles`, dynamique, est demandee fraiche par la navigation (C5).
    clearWorldRuleEntriesCache(worldSlug);
    router.push(`/m/${worldSlug}/regles`);
  }

  // V5-49 : les textes d'un gabarit de créature citent ses nombres par leur nom (« {souffle} ») : ils se lisent en mots.
  const gabarit = entry.blocks.find((b) => b.blockType === "creature_template");
  const statBlockEntry = entry.blocks.find((b) => b.blockType === "stat_block");
  const traitsEntry = entry.blocks.find((b) => b.blockType === "traits");
  const actionsEntry = entry.blocks.find((b) => b.blockType === "actions");
  const legendaryActionsEntry = entry.blocks.find((b) => b.blockType === "legendary_actions");
  const mergedIds = statBlockEntry
    ? new Set([traitsEntry?.id, actionsEntry?.id, legendaryActionsEntry?.id].filter((id): id is string => !!id))
    : null;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h1 className="entity-title">{entry.name}</h1>
          {/* V3.1-132 : les badges passent à la ligne au téléphone (le badge de couverture allonge la rangée). */}
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
            {entry.personalReference && (
              <span
                className="whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-medium"
                style={{ borderColor: "var(--danger)", color: "var(--danger)" }}
                title={t("referencePersonnelleFicheTitre")}
              >
                {t("referencePersonnelle")}
              </span>
            )}
            {playerRestricted && entry.tableRule && (
              <span className="whitespace-nowrap rounded-full border border-accent/60 px-2 py-0.5 text-[10px] font-medium text-accent">
                {t("regleDeLaTable")}
              </span>
            )}
            {!playerRestricted && modifieeDansVariante && (
              <span className="whitespace-nowrap rounded-full border border-accent/60 px-2 py-0.5 text-[10px] font-medium text-accent">
                {t("modifieeDansTaVariante")}
              </span>
            )}
            {entry.coverage && <BadgeCouverture coverage={entry.coverage} />}
            {entrees.length > 0 && !editing && !editingBriques && !editingMonnaie && (
              <ActionsMenu items={entrees.map((e) => libellesEntrees[e])} aria-label={t("actionsRegle")} />
            )}
          </div>
        </div>
        <span className="mt-0.5 text-sm font-medium text-ink-muted">{entryTypeLabels[entry.entryType] ?? entry.entryType}</span>
        {/* V4-56 (esquisse A) : catégorie, prérequis, reprise, états inclus. */}
        <PucesIdentite blocks={entry.blocks} worldSlug={worldSlug} />
        {entry.sourceAttribution && (
          <span className="mt-0.5 font-mech text-xs text-ink-muted">{entry.sourceAttribution}</span>
        )}
        {geste && (
          <p role="status" className={`mt-1 text-xs ${geste.erreur ? "text-danger" : "text-ink-muted"}`}>
            {geste.texte}
          </p>
        )}
        {deleteError && <p className="mt-0.5 text-xs text-danger">{deleteError}</p>}
      </div>

      {editing && editeurUnique && (
        <EditeurDeFiche
          worldSlug={worldSlug}
          entryType={entry.entryType}
          entryKey={entry.entryKey}
          apercu={(e) => <RuleEntryView entry={e} worldSlug={worldSlug} apercu />}
          onDone={(cle) => {
            setEditing(false);
            if (cle !== entry.entryKey) router.push(`/m/${worldSlug}/regles/${cle}`);
            else relireFiche();
          }}
          onCancel={() => setEditing(false)}
        />
      )}

      {editingBriques && (
        <PlayableBricksEditor
          worldSlug={worldSlug}
          entry={entry}
          onDone={() => {
            setEditingBriques(false);
            relireFiche();
          }}
          onCancel={() => setEditingBriques(false)}
        />
      )}

      {editingMonnaie && (
        <CurrencySystemEditor
          worldSlug={worldSlug}
          entry={entry}
          onDone={() => {
            setEditingMonnaie(false);
            relireFiche();
          }}
          onCancel={() => setEditingMonnaie(false)}
        />
      )}

      {/* V4-63 : pendant la saisie, l'aperçu de l'éditeur montre la fiche ; la page ne la montre pas deux fois. */}
      {!(editing && editeurUnique) && (
      <>
      {entry.devoilement && !playerRestricted && !apercu && (
        <DevoilementMonstre key={entry.entryKey} worldSlug={worldSlug} entryKey={entry.entryKey} initial={entry.devoilement} />
      )}
      {entry.histoire && (
        <section>
          <h3 className="block-title mb-2">{t("devoilement.histoire")}</h3>
          <p className="whitespace-pre-line text-sm leading-relaxed text-ink">{entry.histoire}</p>
        </section>
      )}
      <MissingBlocksBanner missingBlocks={entry.missingBlocks} />

      <FournirNomsCites value={entry.citedNames ?? {}}>
      <div className="flex flex-col">
        {entry.blocks
          .filter(
            (block) =>
              block.blockType !== "custom_table" &&
              !mergedIds?.has(block.id) &&
              // V4-56 : montrés en puces sous le nom, sauf s'ils sont modifiés dans la variante (la bascule reste dans leur section).
              !(BLOCS_EN_PUCES.has(block.blockType) && block.originalData === undefined) &&
              // V4-58 : un bloc « Choix » sans choix (seulement des réponses imposées, Acolyte) ne dit rien ; la carte du don les montre.
              !(block.blockType === "choices" && choixVide(block.data) && block.originalData === undefined) &&
              // V4-59 (esquisse A) : l'identité d'un objet est en puces ; sa section ne reste que pour ce qui n'y tient pas.
              !(block.blockType === "item_properties" && block.originalData === undefined && !proprietesHorsPuces(block.data as Record<string, unknown>)) &&
              !(playerRestricted && RAW_DATA_BLOCK_TYPES.has(block.blockType))
          )
          .map((block) =>
            statBlockEntry && block.id === statBlockEntry.id ? (
              <div key={block.id} className="border-b border-edge/60 py-4 first:pt-0 last:border-b-0">
                <h3 className="block-title mb-2">{block.display.label}</h3>
                <ProfilEnFormules statBlock={block.data} />
                <MonsterCard
                  statBlock={block.data as StatBlockBlockData}
                  traits={traitsEntry?.data as TraitsBlockData | undefined}
                  actions={actionsEntry?.data as ActionsBlockData | undefined}
                  legendaryActions={legendaryActionsEntry?.data as LegendaryActionsBlockData | undefined}
                />
              </div>
            ) : entry.itemCasts && block.blockType === "activation" && block.originalData === undefined && entry.itemCasts.rows.length === activationCount(block.data) ? (
              // V4-59 (esquisse A) : un objet qui lance des sorts les montre en tableau soigné, pas en briques.
              <CeQuIlLance key={block.id} vue={entry.itemCasts} worldSlug={worldSlug} />
            ) : (
              <RuleBlockRenderer key={block.id} block={gabarit && block !== gabarit ? { ...block, data: texteDuGabarit(block.data, gabarit.data) } : block} worldSlug={worldSlug} outgoingRefs={entry.outgoingRefs} sansBascule={playerRestricted || apercu} />
            )
          )}
        {/* V4-117 (esquisse A) : la carte de chaque créature que la fiche convoque. */}
        {(entry.summons ?? []).map((c) => (
          <CarteCreatureConvoquee key={c.entryKey} creature={c} worldSlug={worldSlug} />
        ))}
        {/* V4-122 (esquisse A) : les formes au choix (Appel de familier), une rangée et la carte de celle choisie. */}
        {entry.summonForms && <CarteFormesAuChoix formes={entry.summonForms} worldSlug={worldSlug} />}
        <RuleRefsPanel worldSlug={worldSlug} outgoingRefs={entry.outgoingRefs} incomingRefs={entry.incomingRefs} />
        {/* `custom_table` (coquille joueur, retour utilisateur : "le titre
            du bloc Données brutes SRD est toujours visible") — un `<details>`
            replie garde son `<summary>` visible par nature, ce que le
            retour ecarte explicitement : retire entierement le bloc pour
            un joueur plutot que de le replier, jamais pour le MJ. */}
        {!playerRestricted &&
          entry.blocks
            .filter((block) => block.blockType === "custom_table")
            .map((block) => (
              <RuleBlockRenderer key={block.id} block={block} worldSlug={worldSlug} outgoingRefs={entry.outgoingRefs} sansBascule={playerRestricted || apercu} />
            ))}
      </div>
      </FournirNomsCites>
      </>
      )}

      <ConfirmDialog
        open={confirmingDelete}
        title={t("supprimerTitre")}
        message={`« ${entry.name} » sera retirée de ce ruleset. Cette action ne peut pas être annulée depuis l'interface.`}
        confirmLabel={deleting ? "Suppression…" : "Supprimer"}
        cancelLabel="Annuler"
        danger
        onConfirm={handleDelete}
        onCancel={() => setConfirmingDelete(false)}
      />
    </div>
  );
}
