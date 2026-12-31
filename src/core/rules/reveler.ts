/**
 * V4-112 (brique C16) — révéler : ce que le moteur sait dans un rayon autour
 * de celui qui lance, par catégorie, à travers ce qui ne bloque pas.
 *
 * Fonction pure. Le service fait la liste de ce qui est là (présents de la
 * pièce, lignes du combat, sacs, effets en cours) ; ici, on garde ce que le
 * sort perçoit. Le SRD 5.2.1 dit pour chaque détection : « bloqué par 30 cm de
 * pierre, de terre ou de bois, par 2,5 cm de métal (une simple feuille dans le
 * cas du plomb) ». Un mur de pièce, d'épaisseur inconnue, est tenu pour plein :
 * c'est la règle que le solo suivait déjà (une détection ne passe pas d'une
 * pièce à l'autre, V3.2-213).
 *
 * Règle 5 et découverte (V3-C4) : une créature que le personnage ne connaît
 * pas n'est jamais nommée. Le sort apprend sa position et son type, pas son
 * nom : la phrase dit « un Fiélon », et le nom reste au serveur.
 */

/** Ce que révèle l'effet : la magie (et l'école d'un sort), des créatures par type, les poisons et maladies. */
export const REVEAL_KINDS = ["magic", "creatures", "poison_disease"] as const;
export type RevealKind = (typeof REVEAL_KINDS)[number];
/**
 * V4-197 (Observation de l'ennemi) : l'effet `reveal` peut aussi dire `defenses`, les immunités, résistances et
 * vulnérabilités d'UNE créature visée (`who` : la cible), lues sur son profil par le service (`phraseDesDefenses`).
 * Ce n'est pas une détection autour du lanceur : `reveler` ne la connaît pas.
 */
/**
 * V5-40 : deux autres lectures d'UNE créature visée. `concealed` : ce qu'elle cache sur elle, objets et signes
 * dissimulés, sans fouille ni jet ; `mind` : ce qu'elle pense de qui lance, et une chose qu'elle garde pour elle.
 * Jouées par `sortsSurLEsprit.ts`.
 */
export const LECTURES_DE_LA_CIBLE = ["concealed", "mind"] as const;
export type LectureDeLaCible = (typeof LECTURES_DE_LA_CIBLE)[number];
export const REVEAL_EFFECT_KINDS = [...REVEAL_KINDS, "defenses", ...LECTURES_DE_LA_CIBLE] as const;
export type RevealEffectKind = (typeof REVEAL_EFFECT_KINDS)[number];

/** Une détection autour du lanceur, ou la lecture d'une seule créature. */
export const estUneDetection = (what: RevealEffectKind): what is RevealKind => (REVEAL_KINDS as readonly string[]).includes(what);

export interface RevealSpec {
  what: RevealKind;
  /** Avec `creatures` : les types perçus (en minuscules) ; absent, toute créature. */
  creature_types?: readonly string[];
  range_m: number;
}

export type Barriere = { material: "stone" | "earth" | "wood" | "metal" | "lead"; thickness_cm: number } | { material: "wall" };

/** Les épaisseurs qui arrêtent une détection (SRD 5.2.1), en centimètres. */
const SEUILS_CM: Record<"stone" | "earth" | "wood" | "metal", number> = { stone: 30, earth: 30, wood: 30, metal: 2.5 };

export function barriereBloque(b: Barriere): boolean {
  if (b.material === "wall" || b.material === "lead") return true;
  return b.thickness_cm >= SEUILS_CM[b.material];
}

/** Une chose que le moteur connaît près du lanceur. */
export interface ChoseADeceler {
  id: string;
  /** Son nom tel que le moteur le connaît ; dit seulement si `known`. */
  label: string;
  /** Le personnage la connaît déjà (découverte, ou présente et vue). */
  known: boolean;
  /** Distance au lanceur ; `null` : inconnue, mais dans la même pièce et pas « au loin » (le service a déjà trié). */
  distance_m: number | null;
  /** Ce qui sépare la chose du lanceur ; `null` : rien. */
  barrier: Barriere | null;
  kind: "creature" | "object";
  creature_type?: string | null;
  /** Les objets magiques portés (ou l'objet lui-même) et les sorts en cours sur elle, avec leur école. */
  magic?: { items: number; spells: readonly { school?: string }[] };
  /** Le genre de poison qu'elle est ou qu'elle porte (venin, poison de base…). */
  poison?: string | null;
  /** Le genre de maladie magique qui l'affecte. */
  disease?: string | null;
}

export interface Revele {
  id: string;
  /** `null` : le personnage ne la connaît pas, le moteur ne la nomme pas. */
  label: string | null;
  thing: "creature" | "object";
  kind: "magic" | "creature" | "poison" | "disease";
  creature_type?: string;
  items?: number;
  schools?: string[];
  genre?: string;
}

const aPortee = (c: ChoseADeceler, rangeM: number): boolean => c.distance_m === null || c.distance_m <= rangeM;

export function reveler(effet: RevealSpec, choses: readonly ChoseADeceler[]): Revele[] {
  const out: Revele[] = [];
  for (const c of choses) {
    if (!aPortee(c, effet.range_m) || (c.barrier !== null && barriereBloque(c.barrier))) continue;
    const base = { id: c.id, label: c.known ? c.label : null, thing: c.kind };
    switch (effet.what) {
      case "magic": {
        const items = c.magic?.items ?? 0;
        const spells = c.magic?.spells ?? [];
        if (items === 0 && spells.length === 0) break;
        out.push({ ...base, kind: "magic", items, schools: spells.map((s) => s.school ?? "unknown") });
        break;
      }
      case "creatures": {
        if (c.kind !== "creature") break;
        const type = c.creature_type ?? null;
        if (effet.creature_types && (type === null || !effet.creature_types.includes(type))) break;
        out.push({ ...base, kind: "creature", ...(type ? { creature_type: type } : {}) });
        break;
      }
      case "poison_disease": {
        if (c.poison) out.push({ ...base, kind: "poison", genre: c.poison });
        if (c.disease) out.push({ ...base, kind: "disease", genre: c.disease });
        break;
      }
    }
  }
  return out;
}

const TYPES_FR: Record<string, string> = {
  aberration: "une Aberration",
  beast: "une Bête",
  celestial: "un Céleste",
  construct: "une Créature artificielle",
  dragon: "un Dragon",
  elemental: "un Élémentaire",
  fey: "une Fée",
  fiend: "un Fiélon",
  giant: "un Géant",
  humanoid: "un Humanoïde",
  monstrosity: "une Créature monstrueuse",
  ooze: "une Vase",
  plant: "une Plante",
  undead: "un Mort-vivant",
};

const ECOLES_FR: Record<string, string> = {
  abjuration: "d'abjuration",
  conjuration: "d'invocation",
  divination: "de divination",
  enchantment: "d'enchantement",
  evocation: "d'évocation",
  illusion: "d'illusion",
  necromancy: "de nécromancie",
  transmutation: "de transmutation",
};

function liste(morceaux: readonly string[]): string {
  return morceaux.length <= 1 ? (morceaux[0] ?? "") : `${morceaux.slice(0, -1).join(", ")} et ${morceaux[morceaux.length - 1]}`;
}

function morceau(r: Revele): string {
  const ou = r.label ? ` (${r.label})` : "";
  switch (r.kind) {
    case "creature":
      return `${TYPES_FR[r.creature_type ?? ""] ?? "une créature"}${ou}`;
    case "poison":
      return `du poison, ${r.genre ?? "d'un genre inconnu"}${ou}`;
    case "disease":
      return `une maladie magique, ${r.genre ?? "d'un genre inconnu"}${ou}`;
    case "magic": {
      const details = [
        ...((r.items ?? 0) > 0 ? [(r.items ?? 0) === 1 ? "un objet magique" : `${r.items} objets magiques`] : []),
        ...(r.schools ?? []).map((s) => `un sort ${ECOLES_FR[s] ?? "d'une école inconnue"} en cours`),
      ];
      return `une aura${r.label ? ` autour de ${r.label}` : r.thing === "object" ? " sur un objet" : " autour d'une créature"} (${details.join(", ")})`;
    }
  }
}

/** La phrase du moteur : ce que le personnage perçoit, sans rien nommer qu'il ne connaisse. Le récit la raconte. */
export function revealFact(caster: string, spellLabel: string, effet: Pick<RevealSpec, "range_m">, reveles: readonly Revele[]): string {
  const portee = `${String(effet.range_m).replace(".", ",")} m`;
  if (reveles.length === 0) return `${spellLabel} : ${caster} ne perçoit rien à ${portee} ou moins.`;
  return `${spellLabel} : ${caster} perçoit ${liste(reveles.map(morceau))}, à ${portee} ou moins.`;
}

/** V4-197 — les défenses d'une créature, telles que son profil les porte (clés du SRD ou texte de la fiche). */
export interface DefensesDeCreature {
  immunites: readonly string[];
  resistances: readonly string[];
  vulnerabilites: readonly string[];
  etats: readonly string[];
}

const DEGATS_FR: Record<string, string> = {
  slashing: "tranchants",
  piercing: "perforants",
  bludgeoning: "contondants",
  poison: "de poison",
  fire: "de feu",
  cold: "de froid",
  lightning: "de foudre",
  acid: "d'acide",
  necrotic: "nécrotiques",
  radiant: "radiants",
  psychic: "psychiques",
  thunder: "de tonnerre",
  force: "de force",
};

/** Les défenses d'une créature, une par morceau de phrase. Vide : elle n'en a pas. */
export function defensesEnMots(defenses: DefensesDeCreature): string[] {
  const degats = (l: readonly string[]) => liste(l.map((t) => DEGATS_FR[t.trim().toLowerCase()] ?? t.trim()));
  return [
    ...(defenses.immunites.length > 0 ? [`immunité aux dégâts ${degats(defenses.immunites)}`] : []),
    ...(defenses.resistances.length > 0 ? [`résistance aux dégâts ${degats(defenses.resistances)}`] : []),
    ...(defenses.vulnerabilites.length > 0 ? [`vulnérabilité aux dégâts ${degats(defenses.vulnerabilites)}`] : []),
    ...(defenses.etats.length > 0 ? [`immunité aux états ${liste(defenses.etats.map((e) => e.trim()))}`] : []),
  ];
}

/** Sous ce score, une caractéristique est une faiblesse qu'on sait nommer. */
const SCORE_FAIBLE = 6;
/** V5-45 — ce que son corps et son esprit cèdent, au-delà des types de dégâts : une régénération qu'on arrête, une bête lente ou qui se trompe. */
export function faiblessesEnMots(c: { dex: number; wis: number; regeneration: { brique: { unless_damaged_by?: string[] } } | null }): string[] {
  const arretee = c.regeneration?.brique.unless_damaged_by ?? [];
  return [
    ...(c.regeneration ? [arretee.length > 0 ? `régénération, arrêtée par les dégâts ${arretee.map((t) => DEGATS_FR[t] ?? t).join(" ou ")}` : "régénération"] : []),
    ...(c.dex <= SCORE_FAIBLE ? ["esquive mal"] : []),
    ...(c.wis <= SCORE_FAIBLE ? ["volonté qui cède vite"] : []),
  ];
}

/**
 * V4-197 (Observation de l'ennemi) — la phrase du moteur : ce que le personnage sait des défenses de la créature.
 * `cible` : son nom tel que le personnage le connaît, ou `null` (« la créature »). `defenses` : `null`, le profil
 * est inconnu du moteur (la phrase le dit, le MJ répond).
 */
export function phraseDesDefenses(lanceur: string, regle: string, cible: string | null, defenses: DefensesDeCreature | null): string {
  const qui = cible ?? "la créature";
  if (defenses === null) return `${regle} : ${lanceur} étudie ${qui} ; le moteur ne connaît pas ses défenses, le MJ les dit.`;
  const morceaux = defensesEnMots(defenses);
  if (morceaux.length === 0) return `${regle} : ${lanceur} sait que ${qui} n'a ni immunité, ni résistance, ni vulnérabilité.`;
  return `${regle} : ${lanceur} sait que ${qui} a ${liste(morceaux)}.`;
}
