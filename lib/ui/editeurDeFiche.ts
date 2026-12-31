import type { RuleEntryDetail } from "@/src/server/services/rules";
import type { BlocDeFiche } from "@/src/core/rules/editeurDeFiche";
import { DEFAULT_BLOCK_DISPLAY } from "@/src/core/schemas/rule-blocks/blockDisplay";
import { isBlockType, type BlockType, type EntryType, type ScalingBlockData, type EffectsBlockData, type ModifiersBlockData, type ClassProgressionBlockData } from "@/src/core/schemas/rule-blocks";
import { REQUIRED_BLOCKS } from "@/src/core/schemas/rule-blocks/entry-types";
import type { SpellCastingBlockData } from "@/src/core/schemas/rule-blocks/spellBlocks";
import type { EffectArea } from "@/src/core/schemas/rule-blocks/effectVocabulary";
import { COVERAGE_ENTRY_TYPES, coverageSummary } from "@/src/core/rules/activationEditor";
import { generateScalingTable, resolveScalingTarget } from "@/src/core/rules/scaling";
import { missingRequiredBlocks } from "@/src/core/rules/requiredBlocks";
import { aptitudesDeLaClasse, progressionNeuve } from "@/lib/ui/classeEditeur";

/**
 * V4-63 — ce que la coquille de l'éditeur de fiche calcule sans réseau : les
 * blocs qu'un type de fiche peut porter, une fiche vide pour « Créer », et
 * l'aperçu (la fiche du wiki appliquée au brouillon, `specs/editeur-de-fiche.md`
 * §4.1, point 3).
 */

/** Les blocs qu'on saisit dans l'éditeur, par type de fiche, dans l'ordre de la fiche. Une famille se branche en s'ajoutant ici (§5). */
export const BLOCS_SAISIS: Partial<Record<EntryType, readonly BlockType[]>> = {
  spell: ["spell_casting", "effects", "scaling", "description"],
  feature: ["feat", "prerequisites", "activation", "roll_options", "modifiers", "granted_spells", "triggers", "description"],
  condition: ["condition_effects", "activation", "description"],
  subclass: ["subclass_features", "subclass_spellcasting", "description"],
  species: ["species_traits", "description"],
  background: ["background", "description"],
  // V4-63, PR 5 : les objets. Les charges d'un objet sont une ressource (ADR 0157 point 6), saisie dans « Ce que la règle fait ».
  weapon: ["weapon", "description"],
  armor: ["armor", "description"],
  item: ["item_properties", "activation", "modifiers", "description"],
  magic_item: ["item_properties", "activation", "modifiers", "description"],
  mount: ["item_properties", "description"],
  language: ["language", "description"],
  // V4-63, PR 6 : les créatures. Les réactions sont des actions au coût « réaction » (ADR 0160).
  monster: ["stat_block", "traits", "actions", "legendary_actions", "description"],
  // V4-63, PR 7 : la classe entière. Ses ressources (rages, focus) vivent sur les fiches de ses aptitudes.
  class: ["class_basics", "class_progression", "subclass_slot", "spellcasting_progression", "class_equipment", "description"],
};

/**
 * Les blocs ouverts d'emblée, même absents de la fiche (donnée `null` : rien
 * ne s'écrit tant qu'on n'y a rien mis) : ce que fait la règle, pour qu'on
 * n'ait pas à chercher où l'ajouter.
 */
export const BLOCS_OUVERTS: Partial<Record<EntryType, readonly BlockType[]>> = {
  spell: ["effects"],
  feature: ["activation"],
  condition: ["activation"],
  magic_item: ["activation"],
};

/** La fiche avec ses blocs ouverts d'emblée, rangés dans l'ordre des blocs saisis. */
export function ouvrirBlocs(entryType: EntryType, blocs: readonly BlocDeFiche[]): BlocDeFiche[] {
  const saisis = BLOCS_SAISIS[entryType] ?? [];
  const suivant = [...blocs];
  for (const t of BLOCS_OUVERTS[entryType] ?? []) if (!suivant.some((b) => b.block_type === t)) suivant.push({ block_type: t, data: null });
  const rang = (b: BlocDeFiche) => {
    const i = saisis.indexOf(b.block_type as BlockType);
    return i === -1 ? saisis.length : i;
  };
  return suivant.map((b, i) => ({ b, i })).sort((x, y) => rang(x.b) - rang(y.b) || x.i - y.i).map((x) => x.b);
}

/** Les types de fiche que l'éditeur sait créer et modifier aujourd'hui. */
export function typeBranche(entryType: string): entryType is EntryType {
  return Object.prototype.hasOwnProperty.call(BLOCS_SAISIS, entryType);
}

/** Les blocs requis d'un type, déjà ouverts à la création. */
export function blocsRequis(entryType: EntryType): readonly string[] {
  return REQUIRED_BLOCKS[entryType] ?? [];
}

export const INCANTATION_PAR_DEFAUT: SpellCastingBlockData = {
  level: 1,
  school: "Evocation",
  classes: [],
  casting_time: { unit: "action", amount: 1 },
  range: { kind: "distance", value: 18, unit: "m" },
  duration: { unit: "instantaneous" },
  concentration: false,
  components: ["V", "S"],
  ritual: false,
};

/** La donnée d'un bloc qu'on vient d'ajouter. `null` : le bloc a son propre brouillon vide (effets). */
export function donneeNeuve(blockType: BlockType, blocs: readonly BlocDeFiche[]): unknown {
  switch (blockType) {
    case "spell_casting":
      return INCANTATION_PAR_DEFAUT;
    case "description":
      return { segments: [{ text: "" }] };
    case "feat":
      return { category: "general" };
    case "condition_effects":
      return { effects: [] };
    case "subclass_features":
      return { features: [] };
    case "roll_options":
      return { options: [] };
    case "granted_spells":
      return { spells: [] };
    case "species_traits":
      return { creature_type: "humanoid", sizes: [{ label: "Medium", size: "medium" }], speed: { value: 30, unit: "ft" }, traits: [] };
    case "background":
      return {
        ability_scores: ["str", "dex", "con"],
        feat: { kind: "rule", key: "" },
        skill_proficiencies: [],
        equipment_options: [
          { label: "A", items: [] },
          { label: "B", items: [], gold: { value: 50, unit: "gp" } },
        ],
      };
    case "weapon":
      return { category: "simple", is_ranged: false, damage: { dice: { op: "dice", count: 1, faces: 6 }, type: "slashing" }, properties: [] };
    case "armor":
      return { category: "light", base_ac: 11, dex_bonus: true };
    case "item_properties":
    case "language":
      return {};
    case "stat_block":
      return {
        size: "Medium",
        creature_type: "Humanoid",
        armor_class: 12,
        hit_points: 11,
        hit_dice: "2d8 + 2",
        speed: { walk: { value: 9, unit: "m" } },
        abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
        challenge_rating: 0.25,
        proficiency_bonus: 2,
      };
    case "traits":
      return { traits: [] };
    case "actions":
      return { actions: [] };
    case "legendary_actions":
      return { actions: [], uses: { count: 3 } };
    case "class_basics":
      return { hit_die: 8, saving_throw_proficiencies: [] };
    case "class_progression":
      return progressionNeuve();
    case "subclass_slot":
      return { label: "", chosen_at_level: 3 };
    case "spellcasting_progression":
      return { ability: "int", starts_at_level: 1, info: [] };
    case "class_equipment":
      return { fixed: [], choices: [] };
    case "subclass_spellcasting":
      return { ability: "int", caster_weight: { fraction: "third", rounding: "down" }, slots: [{ level: 3, counts: [2] }] };
    case "scaling": {
      const sc = blocs.find((b) => b.block_type === "spell_casting")?.data as SpellCastingBlockData | undefined;
      const mineur = (sc?.level ?? 1) === 0;
      return { axis: mineur ? "character_level" : "slot_level", base: mineur ? 1 : (sc?.level ?? 1), rule: null, table: {} } satisfies ScalingBlockData;
    }
    default:
      return null;
  }
}

export function ficheVide(entryType: EntryType): BlocDeFiche[] {
  const blocs: BlocDeFiche[] = [];
  for (const t of blocsRequis(entryType)) if (isBlockType(t)) blocs.push({ block_type: t, data: donneeNeuve(t, blocs) });
  // Une fiche neuve a toujours son texte ; ce que fait la règle est ouvert d'emblée (BLOCS_OUVERTS).
  if (!blocs.some((b) => b.block_type === "description")) blocs.push({ block_type: "description", data: donneeNeuve("description", blocs) });
  return ouvrirBlocs(entryType, blocs);
}

function texteDescription(blocks: readonly { blockType: string; data: unknown }[]): string {
  const d = blocks.find((b) => b.blockType === "description")?.data as { segments?: { text: string }[] } | undefined;
  return (d?.segments ?? []).map((s) => s.text).join("\n");
}

const SLOT_LEVEL_MAX = 9;
const CHARACTER_LEVEL_MAX = 20;

/**
 * La fiche telle que le wiki l'affichera, pour `RuleEntryView` : mêmes blocs,
 * mêmes gabarits, la table de montée en puissance déroulée comme le fait le
 * serveur, l'état jouable calculé par la même fonction (`coverageSummary`).
 * Ce que seul le serveur sait (renvois, créatures convoquées, traduction)
 * n'y est pas : l'aperçu montre le brouillon, pas la base.
 */
type Enr = Record<string, unknown>;
const estEnr = (v: unknown): v is Enr => v !== null && typeof v === "object" && !Array.isArray(v);

/**
 * V4-63, PR 3 et 4 — ce que le serveur joint à certains blocs pour la page
 * (noms des aptitudes et traits cités, du don d'un historique, des objets),
 * posé sur le brouillon d'après la liste des règles du monde (`noms`) et les
 * aptitudes nouvelles. Seulement pour l'aperçu : rien de cela ne s'écrit.
 */
export function blocPourApercu(blockType: string, data: unknown, noms: ReadonlyMap<string, string>): unknown {
  if (!estEnr(data)) return data;
  const nouvelles = new Map((Array.isArray(data.nouvelles) ? data.nouvelles : []).filter(estEnr).map((n) => [String(n.ref), { name: String(n.name ?? ""), text: String(n.text ?? "") }]));
  const nom = (cle: string) => nouvelles.get(cle)?.name || noms.get(cle) || cle;
  if (blockType === "species_traits") {
    const traits = (Array.isArray(data.traits) ? data.traits : []).filter(estEnr).map((t) => ({ ...t, resolved_name: nom(String(t.key)), resolved_description: nouvelles.get(String(t.key))?.text ?? "" }));
    const lignage = estEnr(data.lineage_of) ? { lineage_of_name: nom(String(data.lineage_of.key)) } : {};
    return { ...data, traits, ...lignage };
  }
  if (blockType === "subclass_features" && !Array.isArray(data.resolved)) {
    const resolved = (Array.isArray(data.features) ? data.features : []).filter(estEnr).map((f) => ({ key: String(f.feature), level: Number(f.level), name: nom(String(f.feature)), description: nouvelles.get(String(f.feature))?.text ?? "" }));
    return { ...data, resolved };
  }
  if (blockType === "class_progression" && !Array.isArray(data.resolved_features)) {
    const resolved_features = aptitudesDeLaClasse(data as unknown as ClassProgressionBlockData).map((a) => ({
      key: a.feature,
      level: a.niveaux[0] ?? 1,
      name: nom(a.feature),
      description: nouvelles.get(a.feature)?.text ?? "",
    }));
    return { ...data, resolved_features, resource_columns: [] };
  }
  if (blockType === "subclass_slot") {
    return { ...data, options: (Array.isArray(data.options) ? data.options : []).filter(estEnr).map((o) => ({ ...o, resolved_name: nom(String(o.key)) })) };
  }
  if (blockType === "class_equipment") {
    const objet = (it: Enr) => ({ ...it, resolved_label: estEnr(it.ref) ? nom(String(it.ref.key)) : String(it.label ?? "") });
    const objets = (v: unknown) => (Array.isArray(v) ? v.filter(estEnr).map(objet) : []);
    const choices = (Array.isArray(data.choices) ? data.choices : []).filter(estEnr).map((c) => ({ options: (Array.isArray(c.options) ? c.options : []).filter(estEnr).map((o) => ({ ...o, items: objets(o.items) })) }));
    return { fixed: objets(data.fixed), choices };
  }
  if (blockType === "weapon") {
    const cite = (r: unknown) => (estEnr(r) ? { ...r, resolved_name: nom(String(r.key)), resolved_description: "" } : r);
    return { ...data, properties: (Array.isArray(data.properties) ? data.properties : []).map(cite), ...(data.mastery ? { mastery: cite(data.mastery) } : {}) };
  }
  if (blockType === "background") {
    const don = estEnr(data.feat) ? String(data.feat.key) : "";
    const equipment_options = (Array.isArray(data.equipment_options) ? data.equipment_options : []).filter(estEnr).map((o) => ({
      ...o,
      items: (Array.isArray(o.items) ? o.items : []).filter(estEnr).map((it) => ({ ...it, resolved_label: estEnr(it.ref) ? nom(String(it.ref.key)) : String(it.label ?? "") })),
    }));
    return { ...data, feat_name: don ? nom(don) : "—", feat_description: "", equipment_options };
  }
  return data;
}

/** Les aptitudes citées par la table d'une classe, nommées : la table de l'aperçu les affiche par leur nom, comme la page. */
function refsDeLaProgression(blocs: readonly { block_type: string; data: unknown }[], noms: ReadonlyMap<string, string> | undefined): RuleEntryDetail["outgoingRefs"] {
  const cp = blocs.find((b) => b.block_type === "class_progression")?.data;
  if (!estEnr(cp) || !Array.isArray(cp.rows)) return [];
  const nouvelles = new Map((Array.isArray(cp.nouvelles) ? cp.nouvelles : []).filter(estEnr).map((n) => [String(n.ref), String(n.name ?? "")]));
  return aptitudesDeLaClasse(cp as unknown as ClassProgressionBlockData).map((a) => ({
    key: a.feature,
    name: nouvelles.get(a.feature) || noms?.get(a.feature) || a.feature,
    entryType: "feature" as const,
    refKind: "grants",
    path: null,
  }));
}

export function apercuDeFiche(p: { entryKey: string; entryType: EntryType; name: string; blocks: readonly BlocDeFiche[]; noms?: ReadonlyMap<string, string> }): RuleEntryDetail {
  const valides = p.blocks.filter((b): b is { block_type: BlockType; data: unknown } => isBlockType(b.block_type) && b.data !== null && b.data !== undefined);
  const effets = valides.find((b) => b.block_type === "effects")?.data as EffectsBlockData | undefined;
  const blocks = valides.map((b, i) => {
    let data = p.noms ? blocPourApercu(b.block_type, b.data, p.noms) : b.data;
    if (b.block_type === "scaling") {
      const sc = b.data as ScalingBlockData;
      const base = sc.rule ? resolveScalingTarget(sc.rule.target, effets) : undefined;
      data = { ...sc, table: generateScalingTable(sc, sc.axis === "slot_level" ? SLOT_LEVEL_MAX : CHARACTER_LEVEL_MAX, base) };
    }
    return { id: `apercu:${b.block_type}`, blockType: b.block_type, display: { ...DEFAULT_BLOCK_DISPLAY[b.block_type] }, data, displayOrder: (i + 1) * 100 };
  });
  const couverture = (COVERAGE_ENTRY_TYPES as readonly string[]).includes(p.entryType) ? coverageSummary(blocks.map((b) => ({ blockType: b.blockType, data: b.data }))) : null;
  return {
    id: p.entryKey || "apercu",
    entryKey: p.entryKey,
    entryType: p.entryType,
    name: p.name.trim() || "…",
    sourceAttribution: null,
    blocks,
    missingBlocks: missingRequiredBlocks(p.entryType, blocks.map((b) => b.blockType), { descriptionText: texteDescription(blocks) }),
    outgoingRefs: refsDeLaProgression(valides, p.noms),
    incomingRefs: [],
    modifiedBlockTypes: [],
    personalReference: false,
    isHomebrew: true,
    houseVersion: false,
    isOfficialBase: false,
    tableRule: false,
    coverage: couverture,
  };
}

// --- Les primitives Portée, Zone, Durée (esquisse B) ------------------------

/** Les distances qui reviennent dans le livre, en mètres : une pastille chacune, « autre… » pour le reste. */
export const DISTANCES_COURANTES = [1.5, 3, 9, 18, 27, 36, 45, 90, 150, 300] as const;

export const GENRES_PORTEE = ["self", "touch", "distance", "sight", "unlimited", "special"] as const;
export const UNITES_DUREE_SORT = ["instantaneous", "round", "minute", "hour", "day", "until_dispelled", "special"] as const;
export const UNITES_INCANTATION = ["action", "bonus_action", "reaction", "minute", "hour"] as const;

/** Les mesures que demande une forme de zone, en mètres. */
export function mesuresDeZone(forme: EffectArea["shape"]): ("rayon" | "cote" | "longueur" | "largeur" | "hauteur")[] {
  switch (forme) {
    case "sphere":
    case "emanation":
      return ["rayon"];
    case "cylinder":
      return ["rayon", "hauteur"];
    case "cube":
      return ["cote"];
    case "line":
      return ["longueur", "largeur"];
    case "cone":
      return ["longueur"];
  }
}

/** Une zone neuve de cette forme, en gardant la taille et l'origine d'avant. Une émanation part toujours de soi. */
export function zoneDeForme(avant: EffectArea | undefined, forme: EffectArea["shape"]): EffectArea {
  const size = avant?.size ?? (forme === "line" ? 18 : 6);
  const origin = forme === "emanation" || forme === "cone" || forme === "line" ? "self" : (avant?.origin ?? "point");
  return {
    shape: forme,
    size,
    ...(forme === "line" ? { width: avant?.width ?? 1.5 } : {}),
    ...(forme === "cylinder" ? { height: avant?.height ?? 6 } : {}),
    origin,
    ...(avant?.chosen ? { chosen: true as const } : {}),
  };
}

/** Un nombre de mètres lu d'un champ (virgule ou point) ; `null` s'il n'est pas positif. */
export function metresLus(texte: string): number | null {
  const n = Number(texte.trim().replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** « 4,5 » : une distance écrite à la française. */
export function metresEcrits(n: number): string {
  return String(n).replace(".", ",");
}

// --- Le bloc `modifiers`, tenu par deux cartes -------------------------------

/**
 * V4-63 — le bloc `modifiers` est saisi par deux cartes : « Effets chiffrés »
 * (la liste `modifiers`) et « Ce que la règle fait » (les auras et retouches).
 * Chacune réécrit SA part ; le reste (armes accordées, V4-197) se garde.
 * `null` : le bloc n'a plus rien, il s'enlève.
 */
export function modifiersFusionnes(
  courant: ModifiersBlockData | null | undefined,
  part: { modifiers?: ModifiersBlockData["modifiers"]; auras?: ModifiersBlockData["auras"] | null; patches?: ModifiersBlockData["patches"] | null }
): ModifiersBlockData | null {
  const base: ModifiersBlockData = courant ?? { modifiers: [] };
  const suivant: ModifiersBlockData = { ...base };
  if (part.modifiers !== undefined) suivant.modifiers = part.modifiers;
  for (const cle of ["auras", "patches"] as const) {
    if (!(cle in part)) continue;
    const v = part[cle];
    if (v && v.length > 0) suivant[cle] = v as never;
    else delete suivant[cle];
  }
  const vide = suivant.modifiers.length === 0 && !suivant.auras?.length && !suivant.patches?.length && !suivant.weapons?.length;
  return vide ? null : suivant;
}

/** Les blocs que tient la carte « Ce que la règle fait » (`BlocJouable`), sous l'en-tête `activation`. `modifiers` n'y est que pour ses auras et retouches. */
export const BLOCS_DU_GROUPE_JOUABLE: readonly string[] = ["resources", "activation", "coverage", "forced_save_failures", "modifiers"];
/** Ceux-là n'ont pas de carte à eux quand la fiche a la carte « Ce que la règle fait ». */
export const BLOCS_SOUS_LE_GROUPE: readonly string[] = ["resources", "coverage", "forced_save_failures"];
