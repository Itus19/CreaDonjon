"use client";

import type { TempsDuLien } from "@/src/core/rules/harmonisation";
import { CompteDesLiens, PastilleDuLien, type ReglesDesLiens } from "./LiensDuSac";
import PlanteDuSac from "@/components/blocks/PlanteDuSac";
import { armeDuSac, facteurDePoids } from "@/src/core/butin/objetAssemble";
import NomDeButin from "./CarteDeButin";
import { carteDeLaLigne, type CarteDuSac } from "@/lib/ui/carteDeButin";
import PastilleObjetInconnu, { type GesteDIdentification } from "@/components/blocks/PastilleObjetInconnu";
import { estNonIdentifie, potionInconnueVue } from "@/src/core/rules/identification";

import { useState } from "react";
import Link from "@/components/shared/Lien";
import NomDeRegle from "./NomDeRegle";
import FicheCourte, { BoutonInfo, useAppuiLong, type ReglePourFiche } from "@/components/rules/FicheCourte";
import type { InventoryBlockData, InventoryItem } from "@/src/core/schemas/blocks/inventory";
import type { BlockReference } from "@/src/core/schemas/blocks/reference";
import { lightExtraDamageMod, weaponAttackAbility, weaponAttackAbilityMod } from "@/src/core/rules/action";
import { lightExtraAddsAbility, rollBonus, type Modifier } from "@/src/core/rules/sheet";
import { complementDes, plageCritique, sourcesDesTexte } from "@/lib/ui/valeursCalculees";
import { useLocale, useTranslations } from "next-intl";
import type { ArmorData, ItemCost, WeaponData } from "@/src/core/rules/srdMapping";
import { lbToKg, ftToM } from "@/src/core/rules/encumbrance";
import { coinAmount, DEFAULT_CURRENCY_SYSTEM, isStandardCoin, depositCoins, spendCoins, type CurrencySystem } from "@/src/core/rules/currency";
import { piecesAffichees } from "@/lib/ui/monnaie";
import { useReferenceChips, refIdentity, type ResolvedChipView } from "./useReferenceChips";
import { itemRef, nomDeLigne, nomsDeLaCarte } from "./inventoryItem";
import { ligneAvecLeRecu, recuDeLaLigne } from "@/lib/blocks/objetRecu";
import ItemAutocomplete from "./ItemAutocomplete";
import { ChampChoixRecu, PuceChoixRecu } from "./ChoixRecu";
import type { ItemReceives } from "@/src/core/schemas/rule-blocks/blocks";
import Stepper from "@/components/shared/Stepper";
import { ARMOR_CATEGORY_LABELS_FR, CURRENCY_LABELS_FR, WEAPON_MASTERY_LABELS_FR, WEAPON_PROPERTY_LABELS_FR } from "@/src/i18n/fr";
import { dieSidesFromFormula } from "@/src/core/dice/dieSides";
import DieIcon from "@/components/shared/DieIcon";
import Dropdown from "@/components/shared/Dropdown";
import InfoTags, { type InfoTagItem } from "@/components/shared/InfoTags";
import { PROPRIETE_ARTS_MARTIAUX } from "@/src/core/rules/moine";
import { useRuleEntryBlocks } from "./useRuleEntryBlocks";

/**
 * Bouton d'action en pastille (V1-C12, puis refonte sur retour utilisateur :
 * "les boutons pour lancer les des ne me satisfont pas") : la silhouette du de
 * reellement lance a gauche, le verbe (« Attaquer ») et le detail symbolique
 * (« 1d20+DEX+maîtrise ») au milieu, la formule resolue en nombres
 * (« 1d20+7 ») a droite. Les trois informations d'avant sont toutes la — c'est
 * leur hierarchie qui change : elles etaient empilees en 10/14/10 px, ou le
 * detail pesait autant que le verbe et ou la formule ne ressortait pas.
 *
 * Les deux formules sont deja calculees par l'appelant (memes valeurs que
 * celles reellement envoyees au serveur au clic, jamais une seconde regle qui
 * pourrait diverger). Le de se lit de la formule resolue : un bouton dont le
 * libelle n'est pas une formule (« Sort mineur », « 2/3 ») n'a pas d'icone
 * plutot qu'une icone fausse.
 *
 * Le bouton prend toute la largeur qu'on lui donne et ne decide pas de sa
 * propre grille : ce sont les conteneurs (carte d'arme, carte de sort) qui
 * posent `repeat(auto-fit, minmax(15rem, 1fr))`, seule mise en page qui reste
 * reguliere du telephone au grand ecran la ou l'ancien `flex-wrap` sur une
 * largeur minimale fixe laissait des rangees en escalier. Exporte (retour
 * utilisateur, sorts a lancer "meme esthetique que les objets equipes") :
 * reutilise tel quel par `ActionsTab.tsx` pour les boutons de sort, jamais
 * une deuxieme version qui pourrait diverger visuellement.
 */
export function ActionButton({
  label,
  resolvedFormula,
  detailFormula,
  busy,
  primary,
  onClick,
  complement,
  titre,
  regle,
}: {
  label: string;
  resolvedFormula: string;
  detailFormula: string;
  /** V3.1-157 : les dés de bonus à coller derrière la formule (« +1d4 »), hors de la détection de la taille du dé. */
  complement?: string;
  /** V3.1-157 : le survol (sources des dés de bonus). */
  titre?: string;
  busy: boolean;
  /** Action principale de la carte (le jet d'attaque) : teintee pour se reperer dans une liste d'armes. Les autres restent neutres. */
  primary?: boolean;
  onClick: () => void;
  /**
   * V4-164 : la règle que le bouton joue. Présente, un petit « i » s'ajoute en
   * haut à droite (et un appui long sur téléphone) : il ouvre la fiche courte,
   * dont « Lancer » appelle `onClick`. Absente, le rendu ne change pas.
   */
  regle?: ReglePourFiche;
}) {
  const sides = dieSidesFromFormula(resolvedFormula);
  const [ficheOuverte, setFicheOuverte] = useState(false);
  const appui = useAppuiLong(regle !== undefined, () => setFicheOuverte(true));
  const bouton = (
    <button
      type="button"
      disabled={busy}
      onClick={onClick}
      title={titre}
      className={`flex min-h-11 w-full items-center gap-2 rounded-full border py-1.5 pl-2 text-left text-ink transition-colors disabled:opacity-50 ${regle ? "pr-11" : "pr-3"} ${
        primary ? "border-accent bg-accent/10 hover:bg-accent/20" : "border-edge hover:bg-panel"
      }`}
    >
      {sides !== null && (
        <DieIcon sides={sides} className={`h-7 w-7 shrink-0 ${primary ? "text-accent" : "text-ink-muted"}`} />
      )}
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-xs font-semibold leading-tight">{label}</span>
        {/* `.mech` (globals.css) impose son propre `font-size: 0.9em`, hors de
            tout `@layer` Tailwind — il l'emporte toujours sur une classe
            `text-[Npx]` combinee sur le meme element, peu importe l'ordre
            ecrit ici (regle CSS Cascade Layers : le non-layer bat tout layer).
            Seul un style en ligne (priorite maximale, avant `!important`) peut
            fixer une taille exacte a cote de `mech` — d'ou son usage ici,
            jamais une classe Tailwind seule. */}
        <span className="mech truncate text-ink-muted" style={{ fontSize: "0.625rem" }}>
          {detailFormula}
        </span>
      </span>
      <span className="mech ml-auto shrink-0 pl-1" style={{ fontSize: "1rem" }}>
        {resolvedFormula}
        {complement}
      </span>
    </button>
  );
  if (!regle) return bouton;
  return (
    <div className="relative select-none" {...appui}>
      {bouton}
      <BoutonInfo nom={regle.nom} onOuvrir={() => setFicheOuverte(true)} />
      {ficheOuverte && <FicheCourte regle={regle} onLancer={onClick} lancerDesactive={busy} onFermer={() => setFicheOuverte(false)} />}
    </div>
  );
}

/** Ajoute un modificateur signe a une notation de de (`"1d20"` + 2 -> `"1d20+2"`), omis si nul. Exporte (meme raison que `ActionButton`) : reutilise par `ActionsTab.tsx` pour le jet d'attaque de sort. */
export function withModifier(base: string, mod: number): string {
  if (mod === 0) return base;
  return `${base}${mod > 0 ? "+" : ""}${mod}`;
}

/**
 * Retire le prefixe redondant d'un `ai_digest` (toujours `"<nom> (<type>) —
 * <texte>"`, cf. `scripts/ingest-srd.ts`) — sans ca, une propriete d'arme
 * affichee a cote de son propre badge FR redirait deux fois son nom (« Light
 * — Light (feature) — A light weapon... »). Repli sur le texte complet si le
 * motif attendu n'est pas trouve, jamais une chaine vide.
 */
/** V4-401 : le poids et le prix d'une ligne, matière, facture et traits compris. */
const poidsUnitaire = (lb: number | null | undefined, item: InventoryItem): number | null => (lb == null ? null : lb * facteurDePoids(item));

function stripDigestPrefix(digest: string): string {
  const match = digest.match(/^.*? \([a-z]+\) — ([\s\S]*)$/);
  return match ? match[1] : digest;
}

/**
 * Encadre d'objet d'inventaire (V1-C11/V1-C12/V1-C18, sur retours
 * utilisateur successifs) : meme langage visuel que les encadres de l'onglet
 * Traits (V1-C9). Reutilise par l'onglet Actions de la fiche jouable
 * (`onToggleEquipped`/`onChangeQty`/`onRemove` omis dans ce contexte : gerer
 * l'inventaire n'est pas le role de cet onglet, seulement l'utiliser) et par
 * `InventoryPanel` (bloc d'inventaire autonome, V1-C18) — un seul composant,
 * jamais une copie qui pourrait diverger.
 *
 * Bascule Equiper en bandeau vertical (V1-C12) : `writing-mode` + rotation
 * plutot qu'un bouton en ligne — occupe toute la hauteur de l'encadre a
 * gauche, `items-stretch` (comportement flex par defaut) fait le reste.
 */
export function ItemCard({
  worldSlug,
  item,
  chip,
  weapon,
  armor,
  weightLb,
  cost,
  strMod,
  dexMod,
  chaMod,
  proficiencyBonus,
  isMonk,
  masteryKey,
  /** Lignes Attaquer/Degats (V1-C18) : ne se calculent que si l'entite a une vraie fiche de personnage a cote (FOR/DEX/maitrise reels) — un bloc d'inventaire seul sur une entite sans personnage (boutique, coffre) n'a rien de reel a partir de quoi les deviner ; `strMod`/`dexMod`/`proficiencyBonus` valent alors 0 par convention et ne doivent jamais s'afficher comme si c'etait un vrai calcul. */
  showAttackInfo,
  collapsible,
  busy,
  onAttack,
  onDamage,
  onExtraAttack,
  onToggleEquipped,
  onToggleAttuned,
  tempsDuLien = "instant",
  onChangeQty,
  onRemove,
  rollModifiers,
  aChoisir,
  onChoisir,
  precision,
  etiquette,
  identification,
  butin,
  force,
}: {
  worldSlug: string;
  item: InventoryItem;
  chip: ResolvedChipView | undefined;
  weapon: WeaponData | null;
  armor: ArmorData | null;
  weightLb: number | null;
  cost: ItemCost | null;
  strMod: number;
  dexMod: number;
  /** V4-137 : le Charisme, pour l'arme de pacte. Absent : jamais choisi. */
  chaMod?: number;
  proficiencyBonus: number;
  /** Masque la propriete "monk" (V1-C12 suite, sur retour utilisateur) : pertinente seulement pour un personnage qui a des niveaux de Moine, contrairement aux autres proprietes d'arme qui restent des faits sur l'objet lui-meme. */
  isMonk: boolean;
  /** Botte d'arme debloquee sur CETTE arme (retour utilisateur : "au meme endroit et dans le meme style que les autres caracteristiques"). `null` quand l'arme n'est pas maitrisee par le personnage, ou hors fiche de personnage : c'est une propriete du couple personnage+arme, pas de l'objet — d'ou l'arbitrage laisse a l'appelant, qui seul connait les choix de maitrise. */
  masteryKey?: string | null;
  showAttackInfo: boolean;
  /** Repliable (V1-C13, onglet Inventaire seulement) : l'onglet Actions garde ses boutons toujours visibles, c'est son seul role. Replie par defaut — les descriptions/boutons restent a un clic, pas caches definitivement. */
  collapsible: boolean;
  busy: boolean;
  onAttack?: () => void;
  onDamage?: (versatile: boolean) => void;
  /** Propriété Légère : l'attaque en plus (action Bonus), quand une autre arme Légère est en main. Absent sinon. */
  onExtraAttack?: () => void;
  onToggleEquipped?: () => void;
  /** AG-19 : lier ou délier un artéfact qui demande une harmonisation ; absent pour tout autre objet. */
  onToggleAttuned?: () => void;
  /** V5-51 : ce que demande un lien, pour dire quand il se nouera. */
  tempsDuLien?: TempsDuLien;
  onChangeQty?: (qty: number) => void;
  onRemove?: () => void;
  /** V3.1-157 : les modificateurs d'attaque, de dégâts et de critique de la fiche (`sheet.rollModifiers`) ; absents hors fiche de personnage. */
  rollModifiers?: readonly Modifier[];
  /** V4-59 : ce que l'objet reçoit et n'a pas encore (sort du Parchemin, arme de l'Arme +1) ; la puce « Choisir… ». */
  aChoisir?: ItemReceives;
  onChoisir?: (key: string) => void;
  /** V4-59 : le nom du sort inscrit ou de la fiche magique posée sur la base, entre parenthèses après le titre. */
  precision?: string;
  /** V4-137 : une petite étiquette à côté du nom (« Pacte » : l'arme est liée au pacte). */
  etiquette?: string;
  /** V4-95 (esquisses A et D) : la pastille « non identifié », ses gestes, « maudit », et la case du MJ. */
  identification?: Parameters<typeof PastilleObjetInconnu>[0];
  /** V4-406 : un objet assemblé ouvre sa carte de butin, à côté de celle de l'objet porté. */
  butin?: { carte: CarteDuSac; portee: CarteDuSac | null };
  /** V4-406 : la Force de la personne, face au minimum d'une armure ; absente hors fiche. */
  force?: number;
}) {
  const tv = useTranslations("valeursCalculees");
  const [collapsed, setCollapsed] = useState(collapsible);
  const [choixOuvert, setChoixOuvert] = useState(false);
  const title = nomDeLigne(item, chip);
  // V4-51 : sous le nom d'un artefact, l'objet qu'il est, puis sa fiche magique une fois connue.
  const sousTitre = item.artefact && chip?.found ? [chip.name, precision].filter(Boolean).join(", ") : precision;
  /** V4-164 : la fiche courte de l'arme, seulement quand elle a une fiche de règle. */
  const regleArme: ReglePourFiche | undefined = chip?.found && chip.kind === "rule" ? { worldSlug, nom: title, cle: chip.key } : undefined;

  /**
   * Cle de reference + libelle FR de chaque propriete d'arme (V1-C12) — la
   * cle sert a resoudre sa fiche de regle (`Weapon-Properties`, importee
   * depuis ce ticket, `entry_type: "feature"` comme `Traits`/`Feats`) pour
   * en tirer la vraie description SRD (`chip.summary`, non traduite comme
   * le reste des descriptions d'aptitude, cf. V1-C9). Prefixe
   * `weapon-property-` (pas l'index brut, ex. "light") : ces index sont des
   * mots ordinaires qui percutent un sort/une classe/un objet du meme nom
   * (verifie a l'import : "light", "monk", "ammunition", "versatile" y sont
   * deja pris) — sans prefixe, la fiche resolue serait celle du sort
   * "Light", pas de la propriete. Armure : un seul badge de categorie, sans
   * fiche de regle correspondante (aucune categorie `Armor-Categories` dans
   * le SRD) — pas de description a reporter.
   */
  function weaponPropertyRefKey(property: string): string {
    return `weapon-property-${property}`;
  }
  const propertyRefs = weapon
    ? weapon.properties.filter((p) => p !== PROPRIETE_ARTS_MARTIAUX && (p !== "monk" || isMonk)).map((p) => ({ key: p, label: WEAPON_PROPERTY_LABELS_FR[p] ?? p }))
    : [];
  const armorLabel = armor ? (ARMOR_CATEGORY_LABELS_FR[armor.category] ?? armor.category) : null;
  // Tableau recree a chaque rendu, sans useMemo : `useReferenceChips` deduplique
  // deja en interne sur la cle jointe des refs (`dedupeKey`), pas sur
  // l'identite du tableau — un useMemo ici n'aurait rien evite de reel.
  // La botte d'arme suit exactement le meme chemin que les proprietes : meme
  // prefixe anti-collision a l'import (`weapon-mastery-`, cf. `stripReferencePrefix`,
  // srdMapping.ts), donc meme resolution de fiche et meme resume.
  const masteryRefKey = masteryKey ? `weapon-mastery-${masteryKey}` : null;
  const propertyChips = useReferenceChips(worldSlug, [
    ...propertyRefs.map((p) => ({ kind: "rule" as const, key: weaponPropertyRefKey(p.key) })),
    ...(masteryRefKey ? [{ kind: "rule" as const, key: masteryRefKey }] : []),
  ]);

  // Explication d'une caracteristique : le bloc `description` ENTIER de sa
  // fiche de regle, pas le resume du chip (retour utilisateur : "il faudrait
  // qu'il y ait tout le texte d'explication" — le resume est plafonne a 240
  // caracteres, soit environ cinq lignes sur telephone, et ce plafond doit
  // rester, c'est lui qui tient les resumes courts sous chaque trait de
  // l'onglet Traits). Meme hook que les sorts de l'onglet Actions : la
  // traduction est deja appliquee bloc par bloc cote serveur.
  const tagBlocks = useRuleEntryBlocks(
    worldSlug,
    [...propertyRefs.map((p) => weaponPropertyRefKey(p.key)), ...(masteryRefKey ? [masteryRefKey] : [])]
  );

  /** Explication complete d'une caracteristique. Repli sur le resume du chip pour une fiche sans bloc `description` — jamais rien du tout quand un texte existe quelque part. */
  function tagDescription(refKey: string): string | null {
    const data = tagBlocks[refKey]?.find((b) => b.blockType === "description")?.data as { segments?: { text: string }[] } | undefined;
    const full = data?.segments?.map((s) => s.text).join("\n\n").trim();
    if (full) return full;
    const chip = propertyChips.get(refIdentity({ kind: "rule", key: refKey }));
    return chip?.found && chip.summary ? stripDigestPrefix(chip.summary) : null;
  }

  const tagItems: InfoTagItem[] = [
    ...propertyRefs.map((p) => ({ key: p.key, label: p.label, description: tagDescription(weaponPropertyRefKey(p.key)) })),
    ...(masteryKey && masteryRefKey
      ? [
          {
            key: `mastery-${masteryKey}`,
            label: `Botte : ${WEAPON_MASTERY_LABELS_FR[masteryKey] ?? masteryKey}`,
            description: tagDescription(masteryRefKey),
            tone: "accent" as const,
          },
        ]
      : []),
    ...(armorLabel ? [{ key: "armor-category", label: armorLabel, description: null }] : []),
  ];

  // Meme regle que le serveur (`weaponAttackAbilityMod`, resolveAction.ts) —
  // le libelle affiche ici doit refleter la meme caracteristique que celle
  // reellement utilisee au clic, jamais une supposition separee.
  // V4-137 : l'arme de pacte (propriété `pact`) au Charisme s'il est meilleur.
  const caracteristique = weapon ? weaponAttackAbility(weapon.properties, weapon.isRanged, strMod, dexMod, chaMod) : undefined;
  const abilityMod = weapon ? weaponAttackAbilityMod(weapon.properties, weapon.isRanged, strMod, dexMod, chaMod) : 0;
  const abilityLabel = caracteristique === "cha" ? "CHA" : caracteristique === "dex" ? "DEX" : caracteristique === "str" ? "FOR" : "";
  // V3.1-157 : ce que les règles du personnage ajoutent à l'attaque et aux dégâts (même calcul que le serveur : `rollBonus`).
  const sheetRolls = { rollModifiers: rollModifiers ? [...rollModifiers] : [] };
  const bonusAttaque = rollBonus(sheetRolls, { roll: "attack", kind: "weapon" });
  const bonusDegats = rollBonus(sheetRolls, {
    roll: "damage",
    kind: "weapon",
    ability: caracteristique,
    ...(weapon?.damageType ? { damageType: weapon.damageType } : {}),
  });
  const critique = plageCritique(bonusAttaque.critRange);
  const attackResolved = withModifier(withModifier(withModifier("1d20", abilityMod), proficiencyBonus), bonusAttaque.value);
  const attackDetail = `1d20+${abilityLabel}+maîtrise${critique ? ` · ${tv("critique", { plage: critique })}` : ""}`;
  const attackDes = complementDes(bonusAttaque.dice);
  const damageDes = complementDes(bonusDegats.dice);
  const damageResolved = (dice: string) => withModifier(dice, abilityMod + bonusDegats.value);
  const damageDetail = (dice: string) => (abilityMod !== 0 ? `${dice}+${abilityLabel}` : dice);
  // L'attaque en plus d'une arme Légère : le modificateur ne s'ajoute aux dégâts que s'il est négatif, ou avec Combat à deux armes (même calcul que le serveur).
  const modEnPlus = lightExtraDamageMod(abilityMod, lightExtraAddsAbility(sheetRolls));

  // Independant des handlers (V1-C14) : le texte informatif de l'onglet
  // Inventaire s'affiche meme sur une arme non equipee (onAttack/onDamage
  // alors absents), donc la fleche de pliage doit refleter cette meme
  // condition — sinon une arme non equipee n'aurait jamais de fleche alors
  // que le texte, une fois deplie, y apparaitrait bien.
  const hasCollapsibleContent = propertyRefs.length > 0 || weapon !== null;
  const showDetails = !collapsible || !collapsed;

  return (
    <div className="flex flex-col overflow-hidden rounded-md border border-edge/60 bg-panel-raised">
      {/* Bascule pliage/depliage en bandeau horizontal (V1-C15, sur retour
       * utilisateur) : pleine largeur en tete de l'encadre, symetrique du
       * bandeau vertical "Equiper" plus bas (meme principe de bande
       * cliquable, sur l'autre axe). Remplace la pastille centrale
       * qui mordait sur la largeur disponible au titre et empechait
       * l'alignement du poids/de la valeur/de la quantite entre objets. */}
      {collapsible && hasCollapsibleContent && (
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
        {onToggleEquipped && (
          <button
            type="button"
            onClick={onToggleEquipped}
            title={item.equipped ? "Cliquer pour déséquiper" : "Cliquer pour équiper"}
            className={`w-7 shrink-0 border-r text-[10px] font-semibold uppercase tracking-widest transition-colors ${
              item.equipped ? "border-accent/50 bg-accent/20 text-accent" : "border-edge/60 bg-panel text-ink-muted hover:bg-panel-raised"
            }`}
            style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}
          >
            {item.equipped ? "Équipé" : "Au sac"}
          </button>
        )}
        <div
          className={`flex min-w-0 flex-1 flex-col gap-1.5 px-2.5 pb-2.5 ${
            collapsible && hasCollapsibleContent ? "pt-1.5" : "pt-2.5"
          }`}
        >
          {/*
           * Un seul empilement, dans les deux onglets : nom, caracteristiques,
           * puis boutons sur toute la largeur.
           *
           * L'onglet Actions rangeait avant le titre et les tags a gauche, les
           * boutons en colonne a droite ("gagner de la place", V1-C14). Cet
           * arbitrage valait pour les anciens boutons, compacts et empiles sur
           * trois lignes. Avec les boutons en pastille il etranglait les deux
           * colonnes a la fois, sur telephone : le nom de l'arme tombait a
           * "Epee ...", le detail du jet a "1d2...", et le verbe chevauchait la
           * valeur. Constate sur un vrai telephone, pas suppose.
           *
           * `contents` sur le wrapper interne : evite une boite superflue, pour
           * que titre et tags restent des enfants directs de la colonne.
           */}
          <div className="flex flex-col gap-1.5">
            <div className="contents">
              {/* Poids/valeur/quantite a largeur fixe et texte aligne a
                  droite (V1-C15, sur retour utilisateur) : la meme largeur
                  pour chaque colonne d'un objet a l'autre les aligne entre
                  encadres quel que soit le contenu ; seul le titre s'etire
                  et se tronque (`min-w-0 flex-1 truncate`) pour laisser la
                  place aux noms longs. */}
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  {butin && (!chip || (chip.found && chip.kind === "rule")) ? (
                    <NomDeButin worldSlug={worldSlug} carte={butin.carte} portee={butin.portee} cleDeBase={chip?.found && chip.kind === "rule" ? chip.key : null} force={force} libelle={title} />
                  ) : chip?.found && chip.kind === "rule" ? (
                    <NomDeRegle worldSlug={worldSlug} ruleKey={chip.key} className="block max-w-full truncate text-sm font-semibold">
                      {title}
                    </NomDeRegle>
                  ) : chip?.found ? (
                    // Objet du monde (entité) : pas une règle, le lien d'avant.
                    <Link href={chip.href} className="block truncate text-sm font-semibold no-underline hover:underline" style={{ color: "var(--link-rule)" }}>
                      {title}
                    </Link>
                  ) : (
                    <span className="block truncate text-sm font-semibold text-ink">{title || "Sans nom"}</span>
                  )}
                  {sousTitre && <span className="block truncate text-xs text-ink-muted">({sousTitre})</span>}
                  <PlanteDuSac item={item} />
                  {identification && <PastilleObjetInconnu {...identification} />}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {etiquette && <span className="rounded-full border border-accent/50 bg-accent/20 px-2 py-0.5 text-xs text-accent">{etiquette}</span>}
                  {aChoisir && onChoisir && <PuceChoixRecu recoit={aChoisir} ouvert={choixOuvert} onBasculer={() => setChoixOuvert((o) => !o)} />}
                  {onToggleAttuned && (
                    <PastilleDuLien item={item} temps={tempsDuLien} onBasculer={onToggleAttuned} />
                  )}
                  {weightLb !== null && (
                    <span className="mech w-12 text-right text-ink-muted" style={{ fontSize: "0.625rem" }}>
                      {lbToKg(weightLb)} kg
                    </span>
                  )}
                  {cost && (
                    <span className="mech w-14 text-right text-ink-muted" style={{ fontSize: "0.625rem" }}>
                      {cost.quantity} {CURRENCY_LABELS_FR[cost.unit] ?? cost.unit}
                    </span>
                  )}
                  {onChangeQty ? (
                    <input
                      type="number"
                      min={0}
                      value={item.qty}
                      onChange={(e) => onChangeQty(Number(e.target.value) || 0)}
                      className="w-12 rounded-md border border-edge bg-transparent px-1 py-0.5 text-right text-xs text-ink outline-none"
                      aria-label="Quantité"
                    />
                  ) : (
                    <span className="w-10 text-right text-[10px] text-ink-muted">× {item.qty}</span>
                  )}
                </div>
                {onRemove && (
                  <button
                    type="button"
                    onClick={onRemove}
                    title="Supprimer l'objet"
                    aria-label="Supprimer l'objet"
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-base text-danger transition-colors hover:bg-danger/10"
                  >
                    ×
                  </button>
                )}
              </div>

              {aChoisir && onChoisir && choixOuvert && (
                <ChampChoixRecu
                  worldSlug={worldSlug}
                  recoit={aChoisir}
                  onChoisir={(cle) => {
                    setChoixOuvert(false);
                    onChoisir(cle);
                  }}
                />
              )}
              <InfoTags items={tagItems} />
            </div>

            {/* Onglet Actions : boutons, jamais de texte — c'est le seul endroit ou on jette reellement les des. */}
            {!collapsible && weapon && (onAttack || onDamage) && (
              <div className="grid grid-cols-[repeat(auto-fit,minmax(15rem,1fr))] gap-2">
                {onAttack && (
                  <ActionButton label="Attaquer" resolvedFormula={attackResolved} complement={attackDes} titre={sourcesDesTexte(bonusAttaque.dice) || undefined} detailFormula={attackDetail} busy={busy} primary onClick={onAttack} regle={regleArme} />
                )}
                {onAttack && weapon.properties.includes("thrown") && (
                  <ActionButton label="Lancer" resolvedFormula={attackResolved} complement={attackDes} titre={sourcesDesTexte(bonusAttaque.dice) || undefined} detailFormula={attackDetail} busy={busy} onClick={onAttack} regle={regleArme} />
                )}
                {onDamage && (
                  <ActionButton
                    label="Dégâts"
                    resolvedFormula={damageResolved(weapon.damageDice)}
                    complement={damageDes}
                    titre={sourcesDesTexte(bonusDegats.dice) || undefined}
                    detailFormula={damageDetail(weapon.damageDice)}
                    busy={busy}
                    onClick={() => onDamage(false)}
                    regle={regleArme}
                  />
                )}
                {onExtraAttack && (
                  <ActionButton
                    label="Attaque en plus (action Bonus)"
                    resolvedFormula={attackResolved}
                    complement={attackDes}
                    titre={sourcesDesTexte(bonusAttaque.dice) || undefined}
                    detailFormula={rollModifiers ? `${attackDetail} · dégâts ${withModifier(weapon.damageDice, modEnPlus + bonusDegats.value)}` : attackDetail}
                    busy={busy}
                    onClick={onExtraAttack}
                    regle={regleArme}
                  />
                )}
                {onDamage && weapon.versatileDamageDice && (
                  <ActionButton
                    label="Dégâts (2 mains)"
                    resolvedFormula={damageResolved(weapon.versatileDamageDice)}
                    complement={damageDes}
                    titre={sourcesDesTexte(bonusDegats.dice) || undefined}
                    detailFormula={damageDetail(weapon.versatileDamageDice)}
                    busy={busy}
                    onClick={() => onDamage(true)}
                    regle={regleArme}
                  />
                )}
              </div>
            )}
          </div>

          {/* Onglet Inventaire seulement : descriptions de propriete (retirees
              de l'onglet Actions, "gagner de la place" — elles restent
              consultables depuis la fiche de regle liee au titre). Toujours
              affichees, meme sans personnage : ce sont des faits sur l'objet
              lui-meme (SRD), pas un calcul derive d'une fiche. */}
          {collapsible && showDetails && propertyRefs.length > 0 && (
            <div className="flex flex-col gap-0.5">
              {propertyRefs.map((p) => {
                const description = tagDescription(weaponPropertyRefKey(p.key));
                return description ? (
                  <p key={p.key} className="whitespace-pre-line text-xs leading-relaxed text-ink-muted">
                    <span className="font-semibold text-ink">{p.label}</span> — {description}
                  </p>
                ) : null;
              })}
            </div>
          )}

          {/* Onglet Inventaire seulement : texte informatif, jamais de bouton
              — on ne jette pas les des depuis la gestion de l'inventaire, cf.
              l'onglet Actions plus haut. Independant de l'equipement (contrairement
              aux boutons) : une info sur une arme reste utile meme non equipee.
              Meme format que les descriptions de propriete ci-dessus (V1-C15,
              sur retour utilisateur) : libelle en gras, tiret, valeur — cette
              ligne EST une caracteristique de l'objet, au meme titre que les
              autres. Gate par `showAttackInfo` (V1-C18) : sans personnage sur
              l'entite, il n'y a pas de FOR/DEX/maitrise reels a afficher. */}
          {collapsible && showDetails && weapon && showAttackInfo && (
            <div className="flex flex-col gap-0.5">
              <p className="text-xs leading-relaxed text-ink-muted">
                <span className="font-semibold text-ink">Attaquer</span> — <span className="mech">{attackDetail}</span>
              </p>
              {weapon.properties.includes("thrown") && (
                <p className="text-xs leading-relaxed text-ink-muted">
                  <span className="font-semibold text-ink">Lancer</span> — <span className="mech">{attackDetail}</span>
                </p>
              )}
              <p className="text-xs leading-relaxed text-ink-muted">
                <span className="font-semibold text-ink">Dégâts</span> — <span className="mech">{damageDetail(weapon.damageDice)}</span>
              </p>
              {weapon.versatileDamageDice && (
                <p className="text-xs leading-relaxed text-ink-muted">
                  <span className="font-semibold text-ink">Dégâts (2 mains)</span> — <span className="mech">{damageDetail(weapon.versatileDamageDice)}</span>
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Ajout d'objet par recherche de regle (V1-C11, remplace le couple menu
 * "Objet en ligne/Reference de regle" + champ separe) : un seul champ, une
 * quantite, un bouton. Une suggestion choisie cree une reference ; un texte
 * libre sans suggestion choisie cree un objet en ligne (homebrew) — les deux
 * flux restent possibles, `ItemAutocomplete` gere deja ce repli cote UI.
 */
export function AddItemRow({ worldSlug, onAdd }: { worldSlug: string; onAdd: (item: InventoryItem) => void }) {
  const [resetKey, setResetKey] = useState(0);
  const [ref, setRef] = useState<BlockReference | null>(null);
  const [query, setQuery] = useState("");
  const [qty, setQty] = useState(1);

  function submit() {
    const trimmed = query.trim();
    if (!ref && trimmed === "") return;
    const item: InventoryItem = ref ? { id: crypto.randomUUID(), qty, ref } : { id: crypto.randomUUID(), qty, label: trimmed };
    onAdd(item);
    setRef(null);
    setQuery("");
    setQty(1);
    setResetKey((k) => k + 1);
  }

  return (
    <div className="flex items-center gap-2">
      <div className="flex-1">
        <ItemAutocomplete key={resetKey} worldSlug={worldSlug} value={ref} onChange={setRef} onQueryChange={setQuery} />
      </div>
      <input
        type="number"
        min={1}
        value={qty}
        onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))}
        className="w-16 rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none"
        aria-label="Quantité"
      />
      <button
        type="button"
        onClick={submit}
        className="shrink-0 rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised"
      >
        + Ajouter
      </button>
    </div>
  );
}

/**
 * Corps de l'onglet Inventaire de la fiche jouable, extrait tel quel (V1-C18,
 * demande explicite : « un copier-coller de cet onglet ») pour etre partage
 * avec le bloc d'inventaire autonome (`InventoryBlockEditor`) — un seul
 * composant, deux points d'entree, jamais deux implementations qui pourraient
 * diverger. Les deux vues editent le meme bloc `inventory` (meme `id`, meme
 * etat React `EntityBlocks.blocks`) : ajouter un objet dans l'une le fait
 * apparaitre dans l'autre sans mecanisme de synchronisation dedie.
 *
 * Le contexte de personnage (`strMod`/`dexMod`/`proficiencyBonus`/`isMonk`/
 * `showAttackInfo`/`encumbrance`) est optionnel cote appelant : un bloc
 * d'inventaire sur une entite sans fiche de personnage (boutique, coffre)
 * n'a ni FOR/DEX/maitrise ni capacite de charge reels — `showAttackInfo:
 * false` et `encumbrance: undefined` degradent proprement l'affichage
 * (poids/valeur/tags/pliage restent identiques, seuls les jets et la barre
 * de charge disparaissent) plutot que d'afficher un faux "+0".
 */
export default function InventoryPanel({
  worldSlug,
  inventory,
  onUpdateInventory,
  strMod,
  dexMod,
  proficiencyBonus,
  isMonk,
  showAttackInfo,
  weaponByKey,
  equipment,
  weight,
  cost,
  encumbrance,
  server,
  monnaieLectureSeule = false,
  currencySystem = DEFAULT_CURRENCY_SYSTEM,
  harmonisables,
  liens,
  objetsMagiques,
  mjDe,
  force,
}: {
  worldSlug: string;
  inventory: InventoryBlockData | undefined;
  onUpdateInventory: (data: InventoryBlockData) => void;
  /**
   * V3.1-24 (ADR 0036 §1) : quand l'entite existe et que son bloc `inventory`
   * aussi, la monnaie et l'equipement passent par les services serveur
   * (`/actions/currency`, `/actions/equip`) au lieu de renvoyer le bloc entier.
   * Absent (assistant de creation, apercu) : l'ancien chemin local, inchange.
   */
  server?: { entityId: string; campaignId: string | null; onBlockRefreshed: (fresh: { id: string; data: unknown; version: number }) => void };
  strMod: number;
  dexMod: number;
  proficiencyBonus: number;
  isMonk: boolean;
  showAttackInfo: boolean;
  weaponByKey: Record<string, WeaponData | null>;
  equipment: Record<string, ArmorData | null>;
  weight: Record<string, number | null>;
  cost: Record<string, ItemCost | null>;
  encumbrance?: { carried: number; capacity: number; tier: "none" | "encumbered" | "heavily_encumbered" };
  /** V3.1-109 : l'interrupteur « pièces » du MJ est coupé — les pièces se voient, sans saisie ni ▲▼. */
  monnaieLectureSeule?: boolean;
  /** AG-19 : les objets qui demandent une harmonisation ; chacun reçoit sa bascule « Lié ». */
  harmonisables?: ReadonlySet<string>;
  /** V5-51 : la limite et le temps d'un lien, lus sur la fiche du serveur ; absents hors d'une partie. */
  liens?: ReglesDesLiens;
  /** V4-59 : ce que reçoit chaque fiche magique du sac (`receives`), par clé de règle. */
  objetsMagiques?: Readonly<Record<string, { receives?: ItemReceives }>>;
  /** V3.1-219 (ADR 0102) : le système monétaire du monde (défaut : celui du 13 octobre). */
  currencySystem?: CurrencySystem;
  /** V4-95 (esquisse D) : le MJ d'une table regarde ce sac ; le nom de qui le porte, pour la case « inconnu de… ». */
  mjDe?: string;
  /** V4-406 : la Force de la personne, comparée au minimum d'une armure sur la carte de butin. */
  force?: number;
}) {
  const [faitDIdentification, setFaitDIdentification] = useState<string | null>(null);
  const [coinDelta, setCoinDelta] = useState("");
  const [coinType, setCoinType] = useState<string>("gp");
  const tm = useTranslations("fiche.monnaie");
  const locale = useLocale();
  const pieces = piecesAffichees(inventory?.currency ?? { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 }, currencySystem, locale);
  const piecesDuSysteme = pieces.filter((p) => p.status === "known");
  const [coinError, setCoinError] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  // V4-59 : le sort inscrit et la fiche magique posée sur la base se nomment avec le reste.
  const inventoryRefs = (inventory?.items ?? []).flatMap((it) => [itemRef(it), it.magic ?? null, it.spell ?? null]).filter((r): r is BlockReference => r !== null);
  const itemChips = useReferenceChips(worldSlug, inventoryRefs);

  function inventoryBase(): InventoryBlockData {
    return inventory ?? { __v: 1, items: [], containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } };
  }

  function updateInventoryItem(index: number, patch: Partial<InventoryItem>) {
    const base = inventoryBase();
    onUpdateInventory({ ...base, items: base.items.map((it, i) => (i === index ? ({ ...it, ...patch } as InventoryItem) : it)) });
  }

  function removeInventoryItem(index: number) {
    const base = inventoryBase();
    onUpdateInventory({ ...base, items: base.items.filter((_, i) => i !== index) });
  }

  function addInventoryItem(item: InventoryItem) {
    const base = inventoryBase();
    onUpdateInventory({ ...base, items: [...base.items, item] });
  }

  /**
   * Champ + boutons + type de piece (V1-C16, sur retour utilisateur) : meme
   * motif que `applyHpDelta`/`applyXpDelta` de la fiche jouable (montant
   * tape une fois, +/- l'appliquent puis vident le champ), avec un menu pour
   * cibler la denomination. Le depot ajoute simplement au type choisi ; la
   * depense passe par `spendCoins` (src/core/rules/currency.ts), qui casse
   * automatiquement des pieces plus grosses si le type choisi n'en a pas
   * assez, et recompose tout le porte-monnaie avec le moins de pieces
   * possible. `null` signale une valeur totale insuffisante : rien n'est
   * modifie, seul `coinError` s'allume pour le signaler.
   */
  /**
   * Geste serveur (V3.1-24) : POST sur la route de l'action, puis le bloc
   * ecrit rafraichit l'ecran (`onBlockRefreshed`). Rend `true` si le geste a
   * abouti ; l'echec est affiche, jamais tu (`coinError` pour des fonds
   * insuffisants, le message du serveur sinon).
   */
  async function postInventoryAction(path: "currency" | "equip", body: Record<string, unknown>): Promise<boolean> {
    if (!server || pending) return false;
    setPending(true);
    setServerError(null);
    try {
      const res = await fetch(`/api/entities/${server.entityId}/actions/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campaignId: server.campaignId, ...body }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => null)) as { error?: string } | null;
        if (path === "currency" && res.status === 400) setCoinError(true);
        else setServerError(err?.error ?? "Action impossible.");
        return false;
      }
      // V4-95 : une malédiction déclenchée (s'harmoniser, enfiler) se dit sous le sac.
      const malediction = res.headers.get("x-malediction");
      if (malediction) setFaitDIdentification(decodeURIComponent(malediction));
      server.onBlockRefreshed((await res.json()) as { id: string; data: unknown; version: number });
      return true;
    } catch (erreur) {
      // Reseau coupe ou reponse illisible : le geste n'a pas abouti, on le dit.
      console.error("Action d'inventaire impossible", erreur);
      setServerError("Action impossible : vérifiez la connexion et réessayez.");
      return false;
    } finally {
      setPending(false);
    }
  }

  /** V4-95 : ce que la ligne montre de son identification ; `undefined` : rien (objet ordinaire et connu). */
  function identificationDe(item: InventoryItem, index: number): Parameters<typeof PastilleObjetInconnu>[0] | undefined {
    const ref = itemRef(item);
    const magique = item.magic !== undefined || item.spell !== undefined || (ref?.kind === "rule" && (objetsMagiques?.[ref.key] !== undefined || harmonisables?.has(ref.key) === true));
    const inconnu = estNonIdentifie(item);
    if (mjDe) {
      // V4-95 : un objet porté ou lié se fait connaître en s'en servant : la case ne s'offre pas.
      if ((!magique && !inconnu) || (!inconnu && (item.equipped === true || item.attuned === true))) return undefined;
      return { inconnu, maudit: item.curse_known === true, peutGouter: false, mj: { nom: mjDe, onBasculer: () => updateInventoryItem(index, { identified: inconnu ? undefined : false }) } };
    }
    if (!inconnu && !item.curse_known) return undefined;
    return { inconnu, maudit: item.curse_known === true, peutGouter: potionInconnueVue(item), occupe: pending, ...(server ? { onGeste: (g: GesteDIdentification) => void identifier(item.id, g) } : {}) };
  }

  /** V4-95 (esquisse A) : « Étudier » (le Repos court de la fiche, passé sur l'objet) ou « Goûter ». */
  async function identifier(itemId: string, moyen: GesteDIdentification) {
    if (!server || pending) return;
    setPending(true);
    setServerError(null);
    setFaitDIdentification(null);
    try {
      const res = await fetch(`/api/entities/${server.entityId}/actions/identify`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ campaignId: server.campaignId, itemId, moyen }) });
      const corps = (await res.json().catch(() => null)) as { fait?: string; error?: string; block?: { id: string; data: unknown; version: number } } | null;
      if (!res.ok || !corps?.block) {
        setServerError(corps?.error ?? "L'objet n'a pas pu être identifié.");
        return;
      }
      server.onBlockRefreshed(corps.block);
      setFaitDIdentification(corps.fait ?? null);
    } catch (erreur) {
      console.error("Identification impossible", erreur);
      setServerError("Action impossible : vérifiez la connexion et réessayez.");
    } finally {
      setPending(false);
    }
  }

  /** Champ de piece quitte (mode serveur) : l'ecart avec la valeur affichee devient un delta de cette piece. */
  async function commitCoinField(coin: string, raw: string) {
    const typed = Math.max(0, Math.trunc(Number(raw) || 0));
    const diff = typed - (inventory ? coinAmount(inventory.currency, coin) : 0);
    if (diff === 0) return;
    setCoinError(false);
    await postInventoryAction("currency", { delta: { [coin]: diff } });
  }

  async function applyCoinDelta(sign: 1 | -1) {
    const amount = coinDelta.trim() === "" ? 1 : Math.abs(Math.trunc(Number(coinDelta)));
    if (!amount) return;
    if (server && inventory) {
      if (await postInventoryAction("currency", { delta: { [coinType]: sign * amount } })) {
        setCoinError(false);
        setCoinDelta("");
      }
      return;
    }
    const base = inventoryBase();
    if (sign === 1) {
      onUpdateInventory({ ...base, currency: depositCoins(base.currency, coinType, amount, currencySystem) });
    } else {
      const next = spendCoins(base.currency, coinType, amount, currencySystem);
      if (!next) {
        setCoinError(true);
        return;
      }
      onUpdateInventory({ ...base, currency: next });
    }
    setCoinError(false);
    setCoinDelta("");
  }

  return (
    <div className="flex flex-col gap-3">
      {encumbrance && (
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-widest text-ink-muted">
            <span>Charge</span>
            <span className={encumbrance.tier !== "none" ? "text-danger" : "text-ink-muted"}>
              {lbToKg(encumbrance.carried)}/{lbToKg(encumbrance.capacity)} kg
              {encumbrance.tier === "encumbered" && ` · Encombré (vitesse −${ftToM(10)} m)`}
              {encumbrance.tier === "heavily_encumbered" && ` · Lourdement encombré (vitesse −${ftToM(20)} m, désavantage FOR/DEX/CON)`}
            </span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-panel-sunken">
            <div
              className={`h-full rounded-full transition-[width] ${encumbrance.tier !== "none" ? "bg-danger" : "bg-accent"}`}
              style={{
                width: `${Math.min(100, encumbrance.capacity > 0 ? (encumbrance.carried / encumbrance.capacity) * 100 : 0)}%`,
              }}
            />
          </div>
        </div>
      )}

      {/* Depot/depense a montant tape + type de piece choisi (V1-C16, sur
          retour utilisateur), sur la meme ligne que les cinq champs de
          pieces — colonne etroite (le panneau partage sa largeur avec les
          caracteristiques dans la fiche jouable) : champs et boutons
          resserres, pas de `flex-wrap` — a cette largeur, un retour a la
          ligne casserait la demande explicite ("sur la meme ligne"), alors
          qu'un shrink discret des elements suffit a tout faire tenir. */}
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-end gap-2">
          {/* V3.1-219 (ADR 0102) : les pièces du système (cinq ou plus), 3 rem au moins chacune : la grille passe à la ligne plutôt que d'écraser les champs ;
              une pièce hors système ou inconnue est signalée et ne se saisit pas. */}
          <div className="grid min-w-[12rem] flex-1 gap-1" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(3rem, 1fr))" }}>
            {pieces.map((piece) => {
              const horsSysteme = piece.status !== "known";
              const aide = piece.status === "outside" ? tm("horsSysteme") : piece.status === "unknown" ? tm("inconnue") : piece.label;
              return (
                <label key={piece.key} className="flex min-w-0 flex-col gap-1 text-xs text-ink-muted" title={aide}>
                  <span className={`truncate ${horsSysteme ? "italic" : ""}`}>
                    {piece.abbr}
                    {horsSysteme && <span aria-hidden="true"> ?</span>}
                    {horsSysteme && <span className="sr-only"> — {aide}</span>}
                  </span>
                  {monnaieLectureSeule || horsSysteme ? (
                    <span className="rounded-md border border-edge px-1 py-1 text-center text-xs text-ink">{piece.amount}</span>
                  ) : server && inventory ? (
                    // Mode serveur : on valide en quittant le champ (un delta par saisie
                    // finie, pas par frappe) ; la cle remet le champ a la valeur ecrite.
                    <input
                      key={`${piece.key}-${piece.amount}`}
                      type="number"
                      min={0}
                      defaultValue={piece.amount}
                      disabled={pending}
                      onBlur={(e) => void commitCoinField(piece.key, e.target.value)}
                      className="w-full rounded-md border border-edge bg-transparent px-1 py-1 text-center text-xs text-ink outline-none disabled:opacity-50"
                    />
                  ) : (
                    <input
                      type="number"
                      min={0}
                      value={piece.amount}
                      onChange={(e) => {
                        const base = inventoryBase();
                        const n = Number(e.target.value) || 0;
                        const currency =
                          isStandardCoin(piece.key)
                            ? { ...base.currency, [piece.key]: n }
                            : { ...base.currency, extra: { ...base.currency.extra, [piece.key]: n } };
                        onUpdateInventory({ ...base, currency });
                      }}
                      className="w-full rounded-md border border-edge bg-transparent px-1 py-1 text-center text-xs text-ink outline-none"
                    />
                  )}
                </label>
              );
            })}
          </div>
          {!monnaieLectureSeule && (
          <div className="flex shrink-0 items-center gap-1">
            <Dropdown
              value={coinType}
              onChange={(v) => {
                setCoinType(v);
                setCoinError(false);
              }}
              aria-label="Type de pièce"
              options={piecesDuSysteme.map((p) => ({ value: p.key, label: p.abbr }))}
            />
            <Stepper onIncrement={() => applyCoinDelta(1)} onDecrement={() => applyCoinDelta(-1)} incrementLabel="Ajouter" decrementLabel="Retirer" className="w-12">
              <input
                type="number"
                value={coinDelta}
                onChange={(e) => {
                  setCoinDelta(e.target.value);
                  setCoinError(false);
                }}
                placeholder="1"
                aria-label="Montant"
                className="w-full bg-transparent text-center text-xs text-ink outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
            </Stepper>
          </div>
          )}
        </div>
        {coinError && <span className="text-xs text-danger">Fonds insuffisants, même en cassant des pièces plus grosses.</span>}
        {serverError && <span className="text-xs text-danger">{serverError}</span>}
        {faitDIdentification && <span className="text-xs text-ink-soft">{faitDIdentification}</span>}
      </div>

      <AddItemRow worldSlug={worldSlug} onAdd={addInventoryItem} />

      {liens && <CompteDesLiens items={inventory?.items ?? []} limite={liens.limite} />}

      <div className="flex flex-col gap-2">
        {(inventory?.items ?? []).map((item, index) => {
          const ref = itemRef(item);
          const weapon = armeDuSac(weaponByKey, item);
          const armor = ref?.kind === "rule" ? equipment[ref.key] : null;
          const recu = recuDeLaLigne(item, objetsMagiques);
          const butin = carteDeLaLigne(item, inventory?.items ?? [], { armes: weaponByKey, armures: equipment, prix: cost, poids: weight }, (i) => nomsDeLaCarte(i, itemChips));
          const precisionRef = item.spell ?? item.magic;
          const precisionChip = precisionRef ? itemChips.get(refIdentity(precisionRef)) : undefined;
          return (
            <ItemCard
              key={item.id}
              worldSlug={worldSlug}
              item={item}
              chip={ref ? itemChips.get(refIdentity(ref)) : undefined}
              weapon={weapon}
              armor={armor}
              weightLb={ref?.kind === "rule" ? poidsUnitaire(weight[ref.key], item) : null}
              cost={ref?.kind === "rule" ? (butin && butin.carte.vue.valeurCp !== null ? { quantity: butin.carte.vue.valeurCp / 100, unit: "gp" } : (cost[ref.key] ?? null)) : null}
              butin={butin ?? undefined}
              force={force}
              strMod={strMod}
              dexMod={dexMod}
              proficiencyBonus={proficiencyBonus}
              isMonk={isMonk}
              showAttackInfo={showAttackInfo}
              collapsible={true}
              busy={false}
              onToggleEquipped={() =>
                server && inventory
                  ? void postInventoryAction("equip", { itemId: item.id, equipped: !item.equipped })
                  : updateInventoryItem(index, { equipped: !item.equipped })
              }
              onToggleAttuned={
                harmonisables?.has(item.id)
                  ? () =>
                      server && inventory
                        ? void postInventoryAction("equip", { itemId: item.id, attuned: !(item.attuned || item.bonding) })
                        : updateInventoryItem(index, { attuned: !item.attuned })
                  : undefined
              }
              tempsDuLien={server?.campaignId ? (liens?.temps ?? "short_rest") : "instant"}
              onChangeQty={(qty) => updateInventoryItem(index, { qty })}
              onRemove={() => removeInventoryItem(index)}
              precision={precisionRef ? (precisionChip?.found ? precisionChip.name : precisionRef.kind === "rule" ? precisionRef.key : undefined) : undefined}
              aChoisir={recu ?? undefined}
              onChoisir={recu && ref ? (cle) => updateInventoryItem(index, ligneAvecLeRecu(recu, ref, cle)) : undefined}
              identification={identificationDe(item, index)}
            />
          );
        })}
        {(inventory?.items.length ?? 0) === 0 && <p className="text-sm text-ink-muted">Aucun objet pour l&apos;instant.</p>}
      </div>
    </div>
  );
}

