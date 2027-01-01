import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

/**
 * Ce qui n'a le droit d'etre importe que d'un seul endroit.
 *
 * Les trois premiers contournent TOUTE la RLS (CLAUDE.md, regle absolue 2) :
 * trois trous confines, de portees differentes, jamais elargis l'un par
 * l'autre. Le client de partage public (V1 D-01) ; le provisioning des comptes
 * invites (V2-M4, docs/adr/0015-provisioning-comptes-invites.md) ; tout ce qui
 * touche un mot de passe (V3.1-10, docs/adr/0031-comptes-tag-et-mots-de-passe-natifs.md §6).
 * Electron ne sert qu'a la fenetre de l'app installee (specs/app-sur-le-poste.md §5).
 */
const CONFINES = {
  service: { fichier: "src/server/services/publicShare.ts", quoi: "Le client service-role est confine" },
  serviceAccountProvisioning: { fichier: "src/server/services/accountProvisioning.ts", quoi: "Le client service-role de provisioning est confine" },
  serviceAccountAuth: { fichier: "src/server/services/accountAuth.ts", quoi: "Le client service-role de mots de passe est confine" },
  electron: { fichier: "poste/src/electron/**", quoi: "Electron est confine" },
};

function importsInterdits({ sauf, noyau = false } = {}) {
  const patterns = Object.entries(CONFINES)
    .filter(([module]) => module !== sauf)
    .map(([module, { fichier, quoi }]) => ({
      group: module === "electron" ? ["electron"] : [`*/lib/supabase/${module}`, `@/lib/supabase/${module}`, `./${module}`, `../${module}`],
      message: `${quoi} a ${fichier} (CLAUDE.md, regles absolues ; docs/ARCHITECTURE.md §4). Passe par ce que ce fichier exporte.`,
    }));
  if (noyau) {
    patterns.push({
      group: ["next", "next/*", "react", "react/*", "react-dom", "react-dom/*", "@supabase/*", "@supabase/**"],
      message: "src/core est un noyau pur (regle absolue 19) : aucun import de framework ni de reseau.",
    });
  }
  return ["error", { patterns }];
}

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Rapport genere par `npm run test:coverage`, jamais suivi par Git.
    "coverage/**",
    // Copie d'un code tiers (V4-244), jamais retouchee a la main.
    "public/azgaar/**",
    // Worktrees Git poses par les sessions d'agent (`.git/info/exclude` les
    // cache deja a Git, mais ESLint parcourt le disque, pas l'index) : ce
    // sont des COPIES du depot, avec leur propre `eslint.config.mjs`. Sans
    // cette ligne, `npm run lint` verifie le projet une fois par worktree
    // ouvert — et une regle de chemin comme le confinement du client
    // service-role (`src/server/services/accountProvisioning.ts`) ne
    // reconnait plus le fichier confine sous son prefixe de worktree, donc
    // echoue sur du code pourtant conforme.
    ".claude/worktrees/**",
    // V4-5 : ce que la construction de l'installateur produit, jamais suivi par Git.
    "poste/dist/**",
    "poste/app-construite/**",
    "poste/pieces/**",
    "poste/sortie/**",
    "poste/sortie-suivante/**",
  ]),
  // Les imports interdits. ESLint ne CUMULE PAS deux blocs qui reglent la meme
  // regle pour un meme fichier : le dernier remplace les autres. Quatre blocs
  // separes se sont ainsi annules en silence jusqu'au 27 decembre 2026 (V4-5) :
  // seul le dernier protegeait encore. Chaque fichier recoit donc ici UNE
  // liste complete, moins ce qui lui est confie. Verifie par
  // `lib/importsInterdits.test.ts`.
  {
    files: ["**/*.{ts,tsx,mjs}"],
    rules: { "no-restricted-imports": importsInterdits() },
  },
  ...Object.entries(CONFINES).map(([confie, { fichier }]) => ({
    files: [fichier],
    rules: { "no-restricted-imports": importsInterdits({ sauf: confie }) },
  })),
  // src/core est un noyau pur (CLAUDE.md, regle absolue 19) : aucun import de
  // framework ni de reseau.
  {
    files: ["src/core/**/*.{ts,tsx}"],
    rules: { "no-restricted-imports": importsInterdits({ noyau: true }) },
  },
  // V2.1-27 — PLANCHER DE 12 px SUR LES TAILLES DE TEXTE.
  //
  // `docs/CHARTE-UI.md` §4 le dit depuis la V2 : « Rien en dessous de
  // `text-xs` ». La regle y ajoutait la bonne politique — convertir un
  // ecran quand on le rouvre, surtout pas de passe globale — et cette
  // politique ne tient pas toute seule : la charte comptait 209
  // occurrences, il y en avait 227 le 23 septembre. Personne n'en ajoute
  // par defi : on recopie le composant d'a cote.
  //
  // D'ou cette regle, qui n'interdit que les NOUVELLES. Les fichiers
  // existants sont exemptes NOMMEMENT, et cette liste ne peut que
  // raccourcir : y ajouter un nom demande de le dire en revue, ce qui est
  // exactement la conversation qu'on veut avoir.
  //
  // ATTENTION EN MODIFIANT CETTE LISTE : un chemin de route Next porte des
  // `[segments]` et des `(groupes)`, qui sont des caracteres de GLOB. Sans
  // les echapper, l'exemption ne matche pas le fichier qu'elle nomme — et
  // elle ne le dit pas : elle ne fait rien. Constate le 23 septembre, deux
  // fichiers pourtant listes remontaient trois erreurs.
  {
    files: ["**/*.{ts,tsx}"],
    ignores: [
        "app/WorldCardActions.tsx",
        "app/m/\\[worldSlug\\]/\\(monde\\)/f/\\[entitySlug\\]/EditEntityForm.tsx",
        "app/m/\\[worldSlug\\]/\\(monde\\)/page.tsx",
        "components/blocks/ActionsTab.tsx",
        "components/blocks/CharacterCreatorWizard.tsx",
        "components/blocks/EntityBlocks.tsx",
        "components/blocks/GeneratorBlockEditor.tsx",
        "components/blocks/ImageBlockEditor.tsx",
        "components/blocks/InventoryPanel.tsx",
        "components/blocks/ItemAutocomplete.tsx",
        "components/blocks/MagicTab.tsx",
        "components/blocks/MasteriesTab.tsx",
        "components/blocks/MonsterStatblockSheet.tsx",
        "components/blocks/PlayableCharacterSheet.tsx",
        "components/blocks/SpellcastingBlockEditor.tsx",
        "components/blocks/TraitsTab.tsx",
        "components/blocks/characterCreatorSteps/AbilityScoreStep.tsx",
        "components/blocks/characterCreatorSteps/BackgroundStep.tsx",
        "components/blocks/characterCreatorSteps/LevelClassesStep.tsx",
        "components/blocks/characterCreatorSteps/SpeciesStep.tsx",
        "components/blocks/characterCreatorSteps/SpellSelectionStep.tsx",
        "components/entities/PortraitUpload.tsx",
        "components/entities/psyche/PersonalityEventTable.tsx",
        "components/entities/psyche/PersonalityPoleSliders.tsx",
        "components/entities/psyche/PersonalityRadar.tsx",
        "components/entities/psyche/RelationshipAxisSliders.tsx",
        "components/entities/psyche/RelationshipEventTable.tsx",
        "components/entities/psyche/RelationshipRadar.tsx",
        "components/entities/psyche/WorldviewEventTable.tsx",
        "components/entities/psyche/WorldviewPoleSliders.tsx",
        "components/entities/psyche/WorldviewRadar.tsx",
        "components/entities/public/PublicBlockView.tsx",
        "components/entities/public/PublicSouvenirsTable.tsx",
        "components/entities/public/RefPreviewLayer.tsx",
        "components/entities/richtext/RefLinkPopover.tsx",
        "components/entities/timeline/TimelineAxis.tsx",
        "components/rules/CreateHomebrewWeaponForm.tsx",
        "components/rules/ModifiedBlockBadge.tsx",
        "components/rules/MonsterRollButton.tsx",
        "components/rules/PlayerRulesSidebar.tsx",
        "components/rules/RuleEntryView.tsx",
        "components/rules/RulesSidebar.tsx",
        "components/rules/RulesetSelector.tsx",
        "components/rules/blockContentRenderer.tsx",
        "components/rules/layouts/ProgressionTable.tsx",
        "components/rules/layouts/Table.tsx",
        "components/shared/GameDateInput.tsx",
        "components/shared/InfoTags.tsx",
        "components/shell/AdminPanel.tsx",
        "components/shell/CampaignDetail.tsx",
        "components/shell/ChatPanel.tsx",
        "components/shell/ChatThreadsPanel.tsx",
        "components/shell/DiceRollPanel.tsx",
        "components/shell/EncounterBuilder.tsx",
        "components/shell/EntityTree.tsx",
        "components/shell/GmJournalPanel.tsx",
        "components/shell/HomeScreen.tsx",
        "components/shell/HomeShell.tsx",
        "components/shell/InitiativeTracker.tsx",
        "components/shell/MjSidebar.tsx",
        "components/shell/PlayerShell.tsx",
        "components/shell/ShareLinkPanel.tsx",
        "components/shell/WorldTimelineView.tsx",
        "components/shell/notebook/NotebookWorkspace.tsx",
        "components/shell/scheduling/AvailabilityHeatmap.tsx",
        "components/shell/scheduling/AvailabilityPaintGrid.tsx",
        "components/shell/scheduling/NextSessionBadge.tsx",
        "components/shell/scheduling/RequestAvailabilityForm.tsx",
        "components/shell/scheduling/SchedulingMjPanel.tsx",
        "components/shell/sessionJournal/SessionJournalMjPanel.tsx",
    ],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "Literal[value=/text-\\[(?:[0-9]|1[01])px\\]/]",
          message:
            "Plancher de 12 px (CHARTE-UI.md §4) : `text-xs` est la plus petite taille de texte du produit. Un libelle qui n'y tient pas est trop long, pas trop gros. Pour un GLYPHE plutot qu'un texte, sortir la classe en constante et y poser un `eslint-disable-next-line` motive (voir components/shared/Stepper.tsx).",
        },
        {
          selector: "TemplateElement[value.raw=/text-\\[(?:[0-9]|1[01])px\\]/]",
          message:
            "Plancher de 12 px (CHARTE-UI.md §4), meme dans un gabarit de chaine. Voir le message ci-dessus.",
        },
      ],
    },
  },
  // Aucun cycle d'import (V3.1-120, audit du 10 octobre, ADR 0054). Un
  // cycle rend l'ordre de chargement fragile : une constante peut valoir
  // `undefined` au moment ou un module la lit. Pour en casser un : appeler
  // le repo, ou descendre la fonction partagee dans un module feuille ;
  // jamais un `import()` dynamique (docs/backlog-v3.1/termines.md, V3.1-120).
  // Le plugin `import` est charge par eslint-config-next, avec son
  // resolveur TypeScript (alias `@/`).
  {
    files: ["src/**/*.{ts,tsx}", "components/**/*.{ts,tsx}"],
    rules: {
      "import/no-cycle": ["error", { ignoreExternal: true }],
    },
  },
]);

export default eslintConfig;
