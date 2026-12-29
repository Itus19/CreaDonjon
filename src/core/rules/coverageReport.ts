import { actionDeFiche, actionJouee, jeuDe } from "./actionDeCreature";
import { estIncantation, incantationDuPnj } from "./npcSpells";
import { reactionDeCa } from "./opportunite";
import { actionADeclencheur, capaciteJusquAuProchainTourJouee } from "./declencheursDeMonstre";
import { abilityKey } from "./creatureRecharge";
import { zCreatureActionPlay, type CreatureActionPlay } from "../schemas/rule-blocks/creatureBlocks";
import { auraDeDebutDeTour, estVolSansOpportunite, fouleeDeLEsprit } from "./convocation";
import { regenerationDesTraits } from "./legendaires";
import { riposteDuConvoque, soinDuConvoque } from "./pouvoirsDuConvoque";
import { modificateursDesTraits } from "./situation";
import {
  COVERAGE_BRICKS,
  coverageCategoryOf,
  coverageOf,
  coverageTally,
  playedByEngineCode,
  type CoverageCategory,
  type CoverageFacts,
  type CoverageResult,
  type RawGap,
} from "./coverage";
import { MECHANICAL_BLOCK_TYPES } from "./activation";

/**
 * V3.1-214 (ADR 0100) — l'assemblage des faits d'une fiche et la mise en forme du rapport
 * `docs/couverture-srd.md`. Pur : le script lit la base, ce fichier calcule et met en page.
 */

export interface ReportEntry {
  id: string;
  key: string;
  type: string;
  /** Le nom français, ou la clé à défaut. */
  name: string;
  sourceRaw: unknown;
  blocks: readonly { block_type: string; data: unknown }[];
}

export interface ReportRow {
  key: string;
  name: string;
  type: string;
  category: CoverageCategory;
  result: CoverageResult;
  /** Niveau de la règle (sort, aptitude de classe), quand on sait le lire. */
  level?: number;
  /** V4-30 — la classe d'une aptitude, ou les classes dont la liste porte un sort (vide sinon). */
  classes: string[];
  /** V4-30 — la sous-classe d'une aptitude de sous-classe. */
  subclass?: string;
  /**
   * V4-30 — une aptitude venue de la base 2014 que la fusion n'a pas remplacée : souvent un doublon
   * dont la clé a changé en 2024 (`rage` contre `barbarian-rage`), parfois une option gardée
   * (manifestation occulte). Hors du compte par classe, comptée à part.
   */
  edition2014: boolean;
  /** V4-133 — l'état vient des dons qu'elle offre (Faveur épique) : ses lacunes sont les leurs, déjà comptées sur eux. */
  agrege?: boolean;
}

const estObjet = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const liste = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const chaine = (v: unknown): string | undefined => (typeof v === "string" ? v : undefined);

const blocDe = (e: ReportEntry, type: string): unknown => e.blocks.find((b) => b.block_type === type)?.data;

/** Le niveau : `level` numérique, ou `level.index` « classe-N », ou le bloc `spell_casting`. */
export function levelOfEntry(sourceRaw: unknown, blocks: readonly { block_type: string; data: unknown }[]): number | undefined {
  const raw = estObjet(sourceRaw) ? sourceRaw.level : undefined;
  if (typeof raw === "number") return raw;
  if (estObjet(raw)) {
    const m = /-(\d+)$/.exec(chaine(raw.index) ?? "");
    if (m) return Number(m[1]);
  }
  const sort = blocks.find((b) => b.block_type === "spell_casting")?.data;
  if (estObjet(sort) && typeof sort.level === "number") return sort.level;
  return undefined;
}

/**
 * V4-30 — les classes d'une fiche : `class.index` pour une aptitude de classe,
 * `classes[].index` pour un sort (listes de sorts telles que l'import les a lues). Triées, sans doublon.
 */
export function classesOfEntry(sourceRaw: unknown): string[] {
  if (!estObjet(sourceRaw)) return [];
  const out = new Set<string>();
  if (estObjet(sourceRaw.class)) {
    const c = chaine(sourceRaw.class.index);
    if (c) out.add(c);
  }
  for (const c of liste(sourceRaw.classes)) {
    const i = estObjet(c) ? chaine(c.index) : undefined;
    if (i) out.add(i);
  }
  return [...out].sort();
}

function lacunesDe(data: unknown): RawGap[] {
  if (!estObjet(data)) return [];
  const gaps: RawGap[] = [];
  for (const g of liste(data.gaps)) {
    if (!estObjet(g)) continue;
    const text = chaine(g.text);
    if (text === undefined) continue;
    gaps.push({ text, missing: chaine(g.missing) ?? "", brick: chaine(g.brick) });
  }
  return gaps;
}

/** La sous-classe que désigne le `source_raw` d'une aptitude du SRD (`subclass.index`), si elle en a une. */
export function subclassIndexOf(sourceRaw: unknown): string | undefined {
  return estObjet(sourceRaw) && estObjet(sourceRaw.subclass) ? chaine(sourceRaw.subclass.index) : undefined;
}

/** V4-176 : les sorts qu'un PNJ lance en action bonus en solo (le soin de `soinBonus`, les renforts de `renfortBonus`). */
const SORTS_DE_RENFORT_JOUES: readonly string[] = ["bless", "sanctuary", "cure-wounds", "healing-word", "spiritual-weapon"];

/** V4-258 : respirer sous l'eau. Le moteur ne noie aucune créature : le trait est respecté sans rien jouer. */
const RESPIRE_SOUS_L_EAU = /^(?:amphibious|water breathing|respiration aquatique|amphibie)\b/i;

/** V4-258 — le moteur joue-t-il ce trait : ses briques (`passive`), son texte (régénération, aura de début de tour) ou son nom (avantage en situation, vol sans attaque d'opportunité) ? */
function traitJoue(t: Record<string, unknown>): boolean {
  const name = chaine(t.name) ?? "";
  const lu = { name, text: chaine(t.description) ?? "" };
  return (
    liste(t.passive).length > 0 ||
    modificateursDesTraits([lu]).length > 0 ||
    regenerationDesTraits([{ ...lu, ...(chaine(t.id) ? { id: chaine(t.id)! } : {}) }]) !== null ||
    auraDeDebutDeTour([lu]) !== null ||
    estVolSansOpportunite(name) ||
    RESPIRE_SOUS_L_EAU.test(name)
  );
}

/** V4-258 — ce que le moteur joue d'une créature à profil en formules (une convocation) : ses attaques multiples comptées par la formule, sa Foulée féerique, son soin, sa riposte. */
function actionDeConvoqueJouee(a: { name: string; description: string; play?: CreatureActionPlay }, stat: unknown): boolean {
  const formules = estObjet(stat) && estObjet(stat.profile_formulas) ? stat.profile_formulas : null;
  if (!formules) return false;
  if (formules.multiattack_count !== undefined && /^(?:attaques multiples|multiattack)\b/i.test(a.name.trim())) return true;
  return fouleeDeLEsprit([a], null, null) !== null || soinDuConvoque([a], { "slot.level": 1 }) !== null || riposteDuConvoque([a]) !== null;
}

function faitsSimples(e: ReportEntry, category: CoverageCategory): CoverageFacts {
  switch (category) {
    case "monster": {
      const actions = estObjet(blocDe(e, "actions")) ? liste((blocDe(e, "actions") as Record<string, unknown>).actions) : [];
      const traits = estObjet(blocDe(e, "traits")) ? liste((blocDe(e, "traits") as Record<string, unknown>).traits) : [];
      return {
        category: "monster",
        actions: (() => {
          const fiches = actions.filter(estObjet).map((a) => actionDeFiche({ name: chaine(a.name) ?? "", description: chaine(a.description) ?? "", ...(zCreatureActionPlay.safeParse(a.play).success ? { play: zCreatureActionPlay.parse(a.play) } : {}) }));
          const incantation = incantationDuPnj(fiches);
          // V4-184 : Foulée brumeuse, Magie protectrice « using the same spellcasting ability as Spellcasting ».
          const base = fiches.find((f) => estIncantation(f.name))?.play?.spellcasting;
          return actions.filter(estObjet).map((a, i) => ({
            name: chaine(a.name) ?? "",
            attack: a.attack_bonus !== undefined,
            damage: liste(a.damage).length > 0,
            // V4-60 : jouée par ses briques (ou son texte), ou par l'incantation des créatures (V4-127).
            // V4-135 : une réaction qui ajoute à la CA contre l'attaque (Parade) est jouée par `paradeDuPnj`.
            played:
              actionJouee(jeuDe(fiches[i]!, fiches, "action", base)) ||
              actionDeConvoqueJouee({ name: chaine(a.name) ?? "", description: chaine(a.description) ?? "", ...(fiches[i]!.play ? { play: fiches[i]!.play } : {}) }, blocDe(e, "stat_block")) ||
              (incantation !== null && estIncantation(fiches[i]!.name)) ||
              (fiches[i]!.play?.cost === "reaction" && reactionDeCa([fiches[i]!]) !== null) ||
              // V4-142 : engloutir et se fractionner, joués par le tour solo des PNJ.
              actionADeclencheur(fiches[i]!) ||
              // V4-184 : un état jusqu'au prochain tour de la créature (Regard effroyable, Gémissement), joué en solo.
              capaciteJusquAuProchainTourJouee(fiches[i]!, fiches) ||
              // V4-176 : l'Aide divine (action bonus) dont un sort est joué en solo : un soin, Bénédiction ou Sanctuaire.
              (incantation !== null && incantation.sorts.some((s) => s.cout === "bonus" && s.cleUsage === abilityKey(fiches[i]!.name) && SORTS_DE_RENFORT_JOUES.includes(s.key))),
          }));
        })(),
        traits: traits.filter(estObjet).map((t) => ({ name: chaine(t.name) ?? "", played: traitJoue(t) })),
      };
    }
    case "condition": {
      const effets = blocDe(e, "condition_effects");
      return { category: "condition", key: e.key, briques: estObjet(effets) && estObjet(effets.effect) };
    }
    case "feature":
    case "spell":
    case "magic_item":
    case "weapon":
    case "armor":
    case "class":
      // Une aptitude jouée par le moteur en code (maîtrise des armes, choix de la sous-classe) compte comme portant sa progression.
      return {
        category,
        blockTypes: [...e.blocks.map((b) => b.block_type), ...((category === "feature" || category === "spell") && playedByEngineCode(e.key) ? ["class_progression"] : [])],
        gaps: lacunesDe(blocDe(e, "coverage")),
      };
    default:
      return { category: "out_of_scope" };
  }
}

/** Les fiches simples d'abord, puis les espèces et sous-classes, qui agrègent des aptitudes. Tri par clé. */
export function assembleCoverage(entries: readonly ReportEntry[]): ReportRow[] {
  const tries = [...entries].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  const parClé = new Map<string, ReportRow>();
  const rows: ReportRow[] = [];
  const ligne = (e: ReportEntry, category: CoverageCategory, result: CoverageResult): ReportRow => ({
    key: e.key,
    name: e.name,
    type: e.type,
    category,
    result,
    level: levelOfEntry(e.sourceRaw, e.blocks),
    classes: classesOfEntry(e.sourceRaw),
    subclass: subclassIndexOf(e.sourceRaw),
    edition2014: category === "feature" && estObjet(e.sourceRaw) && (chaine(e.sourceRaw.url) ?? "").startsWith("/api/2014/"),
  });

  const agregees: { e: ReportEntry; category: CoverageCategory }[] = [];
  const choixDeDon: { e: ReportEntry; categorieDeDon: string }[] = [];
  for (const e of tries) {
    const category = coverageCategoryOf(e.type);
    if (category === "species" || category === "subclass") {
      agregees.push({ e, category });
      continue;
    }
    const categorieDeDon = category === "feature" ? seulementUnChoixDeDon(e) : undefined;
    if (categorieDeDon !== undefined) {
      choixDeDon.push({ e, categorieDeDon });
      continue;
    }
    const row = ligne(e, category, coverageOf(faitsSimples(e, category)));
    rows.push(row);
    if (category === "feature") parClé.set(e.key, row);
  }

  // V4-133 : une aptitude qui n'est qu'un choix de don (Faveur épique) vaut ce que valent les dons offerts.
  for (const { e, categorieDeDon } of choixDeDon) {
    // Un don est une fiche qui porte un bloc `feat` (en base, de type `feature`).
    const offerts = tries.filter((f) => estObjet(blocDe(f, "feat")) && (blocDe(f, "feat") as Record<string, unknown>).category === categorieDeDon);
    const parts = offerts.map((f) => parClé.get(f.key)).filter((r): r is ReportRow => r !== undefined);
    const result: CoverageResult =
      parts.length === 0 || parts.every((r) => r.result.state === "unevaluated")
        ? { state: "unevaluated", gaps: [] }
        : {
            state: parts.every((r) => r.result.state === "playable") ? "playable" : "partial",
            gaps: parts.flatMap((r) => r.result.gaps.map((g) => ({ ...g, text: `${r.name} : ${g.text}` }))),
          };
    const row = { ...ligne(e, "feature", result), agrege: true };
    rows.push(row);
    parClé.set(e.key, row);
  }

  for (const { e, category } of agregees) {
    let parts: CoverageResult[];
    if (category === "species") {
      const traits = estObjet(blocDe(e, "species_traits")) ? liste((blocDe(e, "species_traits") as Record<string, unknown>).traits) : [];
      // V4-58 (ADR 0156) : un trait joué par les fiches de lignage compte comme joué — sur l'espèce, celui qui
      // annonce ses lignages (sa clé préfixe la leur : `elven-lineage` → `elven-lineage-drow`) ; sur un lignage,
      // celui qui ne fait que nommer un de ses sorts accordés (`lineage-spell-darkness`).
      const lignages = tries.filter((f) => estObjet(f.sourceRaw) && estObjet(f.sourceRaw.species) && f.sourceRaw.species.index === e.key).map((f) => f.key);
      const sorts = estObjet(blocDe(e, "granted_spells")) ? liste((blocDe(e, "granted_spells") as Record<string, unknown>).spells) : [];
      const clesDeSorts = sorts.filter(estObjet).map((x) => chaine(x.key)).filter((k): k is string => k !== undefined);
      const joueParLeLignage = (cle: string) => lignages.some((l) => l.startsWith(`${cle}-`)) || clesDeSorts.some((k) => cle.endsWith(`-${k}`));
      parts = traits
        .filter(estObjet)
        .filter((t) => t.kind === "rule")
        .map((t) => chaine(t.key) ?? "")
        .map((cle) => (joueParLeLignage(cle) ? ({ state: "playable", gaps: [] } satisfies CoverageResult) : parClé.get(cle)?.result))
        .filter((r): r is CoverageResult => r !== undefined);
    } else {
      // V4-57 (ADR 0155) : les aptitudes que la sous-classe cite ; à défaut (fiche pas encore convertie), celles que l'import rattache à elle.
      const cites = estObjet(blocDe(e, "subclass_features")) ? liste((blocDe(e, "subclass_features") as Record<string, unknown>).features) : [];
      const cles = new Set(cites.filter(estObjet).map((f) => chaine(f.feature)).filter((k): k is string => k !== undefined));
      for (const f of tries) if (estObjet(f.sourceRaw) && estObjet(f.sourceRaw.subclass) && f.sourceRaw.subclass.index === e.key) cles.add(f.key);
      parts = [...cles].map((k) => parClé.get(k)?.result).filter((r): r is CoverageResult => r !== undefined);
    }
    rows.push(ligne(e, category, coverageOf({ category: category as "species" | "subclass", parts })));
  }
  return rows.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}

/**
 * V4-133 — la catégorie de don que l'aptitude offre, quand son seul bloc mécanique est un choix
 * de don (`choices`, chaque option `from.kind = "feat"` d'une même catégorie) et qu'elle ne déclare
 * aucune lacune ; sinon undefined (l'aptitude se juge comme les autres).
 */
function seulementUnChoixDeDon(e: ReportEntry): string | undefined {
  const mecaniques = e.blocks.map((b) => b.block_type).filter((t) => t !== "choices" && (MECHANICAL_BLOCK_TYPES as readonly string[]).includes(t));
  if (mecaniques.length > 0 || playedByEngineCode(e.key) || lacunesDe(blocDe(e, "coverage")).length > 0) return undefined;
  const choix = blocDe(e, "choices");
  const grants = estObjet(choix) ? liste(choix.grants) : [];
  const categories = new Set(grants.map((g) => (estObjet(g) && estObjet(g.from) && g.from.kind === "feat" ? chaine(g.from.category) : undefined)));
  if (grants.length === 0 || categories.size !== 1) return undefined;
  const [categorie] = [...categories];
  return categorie;
}

const CATEGORIES: { category: CoverageCategory; label: string }[] = [
  { category: "feature", label: "Aptitudes et dons" },
  { category: "spell", label: "Sorts" },
  { category: "magic_item", label: "Objets magiques" },
  { category: "weapon", label: "Armes" },
  { category: "armor", label: "Armures" },
  { category: "class", label: "Classes" },
  { category: "subclass", label: "Sous-classes" },
  { category: "species", label: "Espèces" },
  { category: "monster", label: "Monstres" },
  { category: "condition", label: "États" },
];

const BRIQUES: Record<string, string> = {
  timing: "Moment ou limite",
  duration: "Durée",
  choice: "Choix",
  spell_slots: "Emplacements de sort",
  turn_restriction: "Restriction de tour",
  target_filter: "Cibles filtrées",
  scaling: "Progression par niveau",
  area_damage: "Dégâts de zone",
  equipment_condition: "Condition d'équipement",
  ending_event: "Événement de fin",
  monster_action: "Action de monstre",
  monster_trait: "Trait de monstre",
  other: "Autre",
};

const pct = (n: number, total: number): string => (total === 0 ? "–" : `${Math.round((n / total) * 100)} %`);
const cellule = (s: string): string => s.replace(/\s+/g, " ").replace(/\|/g, "\\|").trim();
const compare = (a: ReportRow, b: ReportRow): number => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);

/** Le Markdown du rapport. Ordre stable : la date tient sur une seule ligne, le reste ne dépend que des données. */
export function formatCoverageReport(rows: readonly ReportRow[], date: string, command: string, title = "Couverture du SRD 5.2"): string {
  const triees = [...rows].sort(compare);
  const out: string[] = [];
  out.push(`# ${title}`);
  out.push("");
  out.push(`Généré le ${date}.`);
  out.push("");
  out.push(`Pour régénérer (lecture seule, à la main) : \`${command}\``);
  out.push("");
  out.push("Ce que « jouable » veut dire : voir l'ADR 0100. Fichier généré, ne pas l'éditer à la main.");
  out.push("");
  out.push("## Par catégorie");
  out.push("");
  out.push("| Catégorie | Jouables | Partielles | Non évaluées | Total | % jouable |");
  out.push("|---|---:|---:|---:|---:|---:|");
  const toutes = [];
  for (const { category, label } of CATEGORIES) {
    const resultats = triees.filter((r) => r.category === category).map((r) => r.result);
    toutes.push(...resultats);
    const t = coverageTally(resultats);
    out.push(`| ${label} | ${t.playable} | ${t.partial} | ${t.unevaluated} | ${t.total} | ${pct(t.playable, t.total)} |`);
  }
  const g = coverageTally(toutes);
  out.push(`| **Ensemble** | ${g.playable} | ${g.partial} | ${g.unevaluated} | ${g.total} | ${pct(g.playable, g.total)} |`);
  out.push("");

  out.push("## Lacunes par brique");
  out.push("");
  out.push("Chaque lacune compte une fois, sur la fiche qui la porte : une espèce ou une sous-classe est partielle à cause de ses aptitudes, sans recompter leurs lacunes.");
  out.push("");
  out.push("| Brique | Lacunes |");
  out.push("|---|---:|");
  // Les lacunes d'une espèce ou d'une sous-classe sont celles de ses aptitudes, déjà listées : ne pas les compter deux fois.
  const lacunes = triees.filter((r) => r.category !== "species" && r.category !== "subclass" && !r.agrege).flatMap((r) => r.result.gaps.map((gap) => ({ row: r, gap })));
  for (const b of COVERAGE_BRICKS) {
    out.push(`| \`${b}\` (${BRIQUES[b] ?? b}) | ${lacunes.filter((l) => l.gap.brick === b).length} |`);
  }
  out.push("");
  out.push("## Règles concernées, par brique");
  out.push("");
  for (const b of COVERAGE_BRICKS) {
    const ici = lacunes.filter((l) => l.gap.brick === b);
    if (ici.length === 0) continue;
    out.push(`### \`${b}\` (${BRIQUES[b] ?? b}) — ${ici.length}`);
    out.push("");
    for (const { row, gap } of ici) out.push(`- ${cellule(row.name)} (\`${row.key}\`) : ${cellule(gap.text)}`);
    out.push("");
  }

  out.push("## Fréquentes d'abord");
  out.push("");
  const frequentes = (cat: CoverageCategory, min: number, max: number) =>
    triees.filter((r) => r.category === cat && r.result.state !== "playable" && r.level !== undefined && r.level >= min && r.level <= max);
  const liste1 = (titre: string, items: ReportRow[]) => {
    out.push(`### ${titre} — ${items.length}`);
    out.push("");
    for (const r of items) {
      const etat = r.result.state === "partial" ? "partielle" : "non évaluée";
      out.push(`- niveau ${r.level} : ${cellule(r.name)} (\`${r.key}\`), ${etat}`);
    }
    out.push("");
  };
  liste1("Aptitudes non jouables, niveaux 1 à 5", frequentes("feature", 1, 5));
  liste1("Sorts non jouables, niveaux 0 à 3", frequentes("spell", 0, 3));
  out.push(...parClasse(triees));
  return out.join("\n").replace(/\n+$/, "\n");
}

/** V4-30 — les douze classes du SRD, dans l'ordre du livre, avec leur nom français. */
const CLASSES: { key: string; label: string }[] = [
  { key: "barbarian", label: "Barbare" },
  { key: "bard", label: "Barde" },
  { key: "cleric", label: "Clerc" },
  { key: "druid", label: "Druide" },
  { key: "fighter", label: "Guerrier" },
  { key: "monk", label: "Moine" },
  { key: "paladin", label: "Paladin" },
  { key: "ranger", label: "Rôdeur" },
  { key: "rogue", label: "Roublard" },
  { key: "sorcerer", label: "Ensorceleur" },
  { key: "warlock", label: "Occultiste" },
  { key: "wizard", label: "Magicien" },
];

/**
 * V4-30 — la section « Par classe et par niveau » : pour chaque classe, ses aptitudes
 * (sous-classe du SRD comprise) ventilées par niveau, les règles qui ne sont pas jouables
 * nommées (c'est la liste que reçoit V4-54), puis les sorts de sa liste par niveau de sort.
 * Une aptitude qui revient à plusieurs niveaux (amélioration de caractéristique) compte une fois,
 * au premier niveau où elle apparaît.
 */
function parClasse(rows: readonly ReportRow[]): string[] {
  const out: string[] = [];
  const nomsSousClasses = new Map(rows.filter((r) => r.category === "subclass").map((r) => [r.key, r.name]));
  out.push("## Par classe et par niveau");
  out.push("");
  out.push(
    "Aptitudes de la classe et de sa sous-classe du SRD, au niveau où elles s'obtiennent ; « À rendre jouable » nomme celles qui ne le sont pas, sous-classe entre parenthèses. Sorts : la liste de la classe telle que l'import l'a lue. Les fiches d'aptitude venues de la base 2014 sont comptées à part.",
  );
  out.push("");
  for (const { key, label } of CLASSES) {
    const deLaClasse = rows.filter((r) => r.category === "feature" && r.classes.includes(key));
    const aptitudes = deLaClasse.filter((r) => !r.edition2014);
    const fantomes = deLaClasse.length - aptitudes.length;
    const sorts = rows.filter((r) => r.category === "spell" && r.classes.includes(key));
    const t = coverageTally(aptitudes.map((r) => r.result));
    out.push(`### ${label}`);
    out.push("");
    if (aptitudes.length === 0 && sorts.length === 0) {
      out.push("Aucune fiche de cette classe dans le ruleset.");
      out.push("");
      continue;
    }
    out.push(`aptitudes : ${t.playable} jouable(s) sur ${t.total}${sorts.length > 0 ? ` ; sorts : ${coverageTally(sorts.map((r) => r.result)).playable} jouable(s) sur ${sorts.length}` : ""}`);
    if (fantomes > 0) {
      out.push("");
      out.push(`Hors du compte : ${fantomes} fiche(s) d'aptitude héritée(s) du SRD 2014, que le tri de V4-69 a gardées exprès (options de métamagie, de pacte et d'invocation qui existent en 2024 ; leur texte 2014 est à réécrire en V4-57).`);
    }
    out.push("");
    if (aptitudes.length > 0) {
      out.push("| Niveau | Jouables | Partielles | Non évaluées | À rendre jouable |");
      out.push("|---:|---:|---:|---:|---|");
      const niveaux = [...new Set(aptitudes.map((r) => r.level ?? 0))].sort((a, b) => a - b);
      for (const n of niveaux) {
        const ici = aptitudes.filter((r) => (r.level ?? 0) === n);
        const tn = coverageTally(ici.map((r) => r.result));
        const manque = ici
          .filter((r) => r.result.state !== "playable")
          .map((r) => cellule(r.subclass ? `${r.name} (${nomsSousClasses.get(r.subclass) ?? r.subclass})` : r.name))
          .join(", ");
        out.push(`| ${n === 0 ? "?" : n} | ${tn.playable} | ${tn.partial} | ${tn.unevaluated} | ${manque || "–"} |`);
      }
      out.push("");
    }
    if (sorts.length > 0) {
      out.push("| Niveau de sort | Jouables | Total | % jouable |");
      out.push("|---:|---:|---:|---:|");
      const niveaux = [...new Set(sorts.map((r) => r.level ?? -1))].sort((a, b) => a - b);
      for (const n of niveaux) {
        const tn = coverageTally(sorts.filter((r) => (r.level ?? -1) === n).map((r) => r.result));
        out.push(`| ${n < 0 ? "?" : n} | ${tn.playable} | ${tn.total} | ${pct(tn.playable, tn.total)} |`);
      }
      out.push("");
    }
  }
  return out;
}
