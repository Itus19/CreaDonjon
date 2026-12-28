import { z } from "zod";
import type { Rng } from "../dice/rng";
import type { Point } from "./geometry";
import { DE_DE_TABLE_MAX, erreurDePlages, tirerSurTable } from "./tableTiree";

/**
 * V4-114 (C18) — imposer une conduite : le tour de la cible pris dans une
 * liste FERMÉE d'ordres (Injonction, Suggestion, Confusion, Renvoi des
 * morts-vivants). Une brique d'effet qui dure (`conduct`) : son porteur, à
 * son tour, suit l'ordre AVANT son but de combat et son moral (ADR 0122).
 * L'ordre est fixé à la pose (la variante du sort choisie dans la phrase), ou
 * tiré au début de chaque tour sur une table (G4, Confusion). Jamais l'IA
 * pour choisir le geste (règle 8) : le moteur tranche, le récit raconte.
 */
export const CONDUCT_ORDERS = [
  /** Approche : droit vers la source, fin du tour à son contact. */
  "approach",
  /** Lâche : laisse tomber ce qu'il tient, fin du tour. */
  "drop",
  /** Fuis : tout son tour à s'éloigner de la source. */
  "flee",
  /** À terre : se jette À terre, fin du tour. */
  "grovel",
  /** Halte : ne bouge pas, ni action ni action Bonus. */
  "halt",
  /** « Cesse le combat » : n'attaque ni la source ni ses alliés ; le reste du tour est libre. */
  "no_attack",
  /** Confusion 1 : tout son mouvement dans une direction tirée au d4, sans action. */
  "wander",
  /** Confusion 7-8 : une attaque au contact contre une créature tirée au hasard ; personne à portée, rien. */
  "attack_random",
  /** Confusion 9-10 : il agit à sa guise (son but de combat reprend la main). */
  "free",
  /** Domination : il se bat pour le camp de sa source (ses ennemis deviennent les siens), sans test de moral. */
  "serve",
  /**
   * V4-95 (Hache du berserker) : la créature la plus proche (tirée au hasard à égalité), alliée comprise, devient
   * son ennemie ; il va vers elle et l'attaque. Tirée à chaque tour ; personne à 18 m au début de son tour : fin.
   */
  "berserk",
  /**
   * V4-247 (Couronne du dément) : avant de bouger, une attaque au corps à corps contre une créature à son contact que
   * la source désigne ; le moteur choisit pour elle (règle 8), parmi celles du camp opposé au sien (`choisies`). Tirée
   * à chaque tour ; personne à désigner, il agit à sa guise.
   */
  "attack_chosen",
] as const;
export type ConductOrder = (typeof CONDUCT_ORDERS)[number];

export const DIRECTIONS = ["north", "east", "south", "west"] as const;
export type Direction = (typeof DIRECTIONS)[number];

/**
 * Où l'errance (Confusion, 1 au d10) mène, à vol d'oiseau : `metres` dans la direction tirée, le nord en haut
 * du plan (y = 0, comme `planSight`). Le pas réel (murs, places prises) est tranché par `stepToward`.
 */
export function pointDErrance(from: Point, direction: Direction, metres: number): Point {
  switch (direction) {
    case "north":
      return { x: from.x, y: from.y - metres };
    case "south":
      return { x: from.x, y: from.y + metres };
    case "east":
      return { x: from.x + metres, y: from.y };
    case "west":
      return { x: from.x - metres, y: from.y };
  }
}

const zConductTable = z
  .object({
    die: z.number().int().min(2).max(DE_DE_TABLE_MAX),
    entries: z.array(z.object({ from: z.number().int().min(1), to: z.number().int().min(1), order: z.enum(CONDUCT_ORDERS) })).min(2).max(20),
  })
  .superRefine((t, ctx) => {
    const erreur = erreurDePlages(t.die, t.entries);
    if (erreur) ctx.addIssue({ code: "custom", message: erreur });
  });

/** La brique : un ordre fixé, ou une table tirée à chaque tour du porteur. */
export const zConductBrick = z.union([z.object({ order: z.enum(CONDUCT_ORDERS) }).strict(), z.object({ table: zConductTable }).strict()]);
export type ConductBrick = { order: ConductOrder; table?: undefined } | { table: z.infer<typeof zConductTable>; order?: undefined };

/** Ce que le porteur fait de son tour, tranché par le moteur. */
export type GesteImpose =
  | { kind: "approach" | "drop" | "flee" | "grovel" | "halt" | "no_attack" | "free" | "serve" }
  | { kind: "wander"; direction: Direction }
  | { kind: "attack_random"; targetId: string | null }
  /** V4-95 : la cible de la fureur et si elle est déjà au contact (sinon le tour se passe à aller vers elle). */
  | { kind: "berserk"; targetId: string | null; auContact: boolean };

export interface ConduiteDuTour {
  order: ConductOrder;
  /** Le dé de la table (Confusion) ; `null` pour un ordre fixé. */
  roll: number | null;
  /** Les faces du dé de la table ; `null` pour un ordre fixé. */
  die: number | null;
  geste: GesteImpose;
}

/**
 * La conduite de ce tour : l'ordre fixé, ou celui que le dé de la table
 * désigne ; puis ce que l'ordre demande au hasard (la direction au d4, la
 * créature frappée parmi celles au contact, alliées comprises).
 */
export function conduiteDuTour(brique: ConductBrick, rng: Rng, ctx: ContexteDuTirage): ConduiteDuTour {
  let order: ConductOrder;
  let roll: number | null = null;
  let die: number | null = null;
  if (brique.table) {
    die = brique.table.die;
    const t = tirerSurTable(brique.table.die, brique.table.entries, rng);
    roll = t.roll;
    order = t.entree?.order ?? "free";
  } else {
    order = brique.order;
  }
  return { order, roll, die, geste: gesteDeLOrdre(order, rng, ctx) };
}

/** Ce que le tirage d'un tour connaît : qui est au contact ; pour la fureur, les plus proches à 18 m (à égalité). */
export interface ContexteDuTirage {
  aPortee: readonly string[];
  plusProches?: readonly string[];
  /** V4-247 (Couronne du dément) : celles au contact que la source peut désigner (le camp opposé au sien), hors le porteur. */
  choisies?: readonly string[];
}

function gesteDeLOrdre(order: ConductOrder, rng: Rng, ctx: ContexteDuTirage): GesteImpose {
  if (order === "berserk") {
    const proches = ctx.plusProches ?? [];
    const targetId = proches.length > 0 ? (proches[rng.nextInt(proches.length)] ?? null) : null;
    return { kind: "berserk", targetId, auContact: targetId !== null && ctx.aPortee.includes(targetId) };
  }
  if (order === "attack_chosen") {
    const choisies = ctx.choisies ?? [];
    return choisies.length > 0 ? { kind: "attack_random", targetId: choisies[rng.nextInt(choisies.length)] ?? null } : { kind: "free" };
  }
  if (order === "wander") return { kind: "wander", direction: DIRECTIONS[rng.nextInt(4)] ?? "north" };
  if (order === "attack_random") return { kind: "attack_random", targetId: ctx.aPortee.length > 0 ? (ctx.aPortee[rng.nextInt(ctx.aPortee.length)] ?? null) : null };
  return { kind: order };
}

/** Les mots de chaque ordre, dans l'ordre où on les cherche : « arrête de te battre » avant « arrête ». */
const MOTS_DES_ORDRES: readonly [ConductOrder, RegExp][] = [
  ["no_attack", /(cesse[rz]? (le combat|de (te |vous |se )?battre)|arr[êe]te[rz]? de (te |vous |se )?battre|ne (m'|nous )?attaque|baisse[rz]? (ton|votre|les) arme|d[ée]pose[rz]? les armes)/],
  ["flee", /\b(fuis|fuyez|fuir|va-t-en|allez-vous-en|d[ée]guerpi|d[ée]campe|sauve-toi|partir|pars)\b/],
  ["approach", /\b(approche[rz]?|viens|venez|venir|rapproche[rz]?|avance[rz]?)\b/],
  ["drop", /\b(l[âa]che[rz]?|laisse[rz]? tomber|jette[rz]? (ton|votre|ses|son|ta|tes))\b/],
  ["grovel", /(à genoux|a genoux|prosterne|couche[-\s]toi|couchez-vous|à plat ventre|a plat ventre|\bà terre\b|\brampe[rz]?\b)/],
  ["halt", /\b(halte|stop|arr[êe]te[rz]?|arr[êe]te-toi|immobile|ne bouge[rz]? plus|fige-toi)\b/],
];

/** L'ordre que la phrase du joueur nomme, parmi ceux que le sort offre ; aucun nommé : `null`. */
export function ordreDansLaPhrase(texte: string, offerts: readonly ConductOrder[]): ConductOrder | null {
  const t = texte.toLowerCase();
  for (const [ordre, motif] of MOTS_DES_ORDRES) {
    if (offerts.includes(ordre) && motif.test(t)) return ordre;
  }
  return null;
}

/** Le nom d'un ordre, tel qu'on le crie. */
export const ORDRE_FR: Record<ConductOrder, string> = {
  approach: "Approche",
  drop: "Lâche",
  flee: "Fuis",
  grovel: "À terre",
  halt: "Halte",
  no_attack: "Cesse le combat",
  wander: "Erre",
  attack_random: "Frappe au hasard",
  free: "Agis à ta guise",
  serve: "Sers",
  berserk: "Fureur",
  attack_chosen: "Frappe qui je te désigne",
};

const DIRECTION_FR: Record<Direction, string> = { north: "le nord", east: "l'est", south: "le sud", west: "l'ouest" };

/** La phrase que le moteur donne au récit pour la conduite d'un tour. */
export function faitDeConduite(p: { nom: string; sourceNom: string; conduite: ConduiteDuTour; libelle?: string; cibleNom?: string | null }): string {
  const { nom, sourceNom, conduite } = p;
  const g = conduite.geste;
  if (conduite.roll !== null) {
    const tete = `${nom}, sous ${p.libelle ?? "un sort"} (d${conduite.die ?? "?"} : ${conduite.roll}),`;
    switch (g.kind) {
      case "wander":
        return `${tete} n'agit pas et use tout son mouvement vers ${DIRECTION_FR[g.direction]}.`;
      case "attack_random":
        return g.targetId ? `${tete} frappe au hasard la créature à son contact : ${p.cibleNom ?? "une créature"}.` : `${tete} n'a personne à son contact à frapper et ne fait rien.`;
      case "free":
        return `${tete} agit à sa guise.`;
      default:
        return `${tete} ne bouge pas et ne fait rien de son tour.`;
    }
  }
  if (g.kind === "berserk") {
    if (!g.targetId) return `${nom}, ${p.libelle ? `sous ${p.libelle}, ` : ""}ne trouve personne sur qui se jeter.`;
    return `${nom}, ${p.libelle ? `pris par ${p.libelle}, ` : ""}${g.auContact ? "frappe" : "fonce sur"} ${p.cibleNom ?? "la créature la plus proche"}${g.auContact ? ", la créature la plus proche" : ", la créature la plus proche ; son tour s'arrête au bout de son mouvement"}.`;
  }
  // V4-247 (Couronne du dément) : la cible que la source désigne.
  if (conduite.order === "attack_chosen") {
    const sous = p.libelle ? `sous ${p.libelle}, ` : "";
    return g.kind === "attack_random" && g.targetId ? `${nom}, ${sous}attaque ${p.cibleNom ?? "une créature"}, que ${sourceNom} lui désigne.` : `${nom}, ${sous}n'a personne à frapper sur ordre et agit à sa guise.`;
  }
  if (g.kind === "serve") return `${nom}, sous l'emprise ${deNom(sourceNom)}${p.libelle ? ` (${p.libelle})` : ""}, se bat pour son camp.`;
  // Épicène : aucun pronom pour le porteur (règle d'écriture du projet) ; « de le mage » devient « du mage ».
  const ordre = `${nom} obéit à l'ordre « ${ORDRE_FR[conduite.order]} » ${deNom(sourceNom)}`;
  switch (g.kind) {
    case "approach":
      return `${ordre} et va droit vers sa source ; son tour s'arrête à son contact.`;
    case "drop":
      return `${ordre} et lâche ce qu'il y a dans ses mains ; son tour s'arrête là.`;
    case "flee":
      return `${ordre} et passe son tour à s'éloigner.`;
    case "grovel":
      return `${ordre} et se jette à terre ; son tour s'arrête là.`;
    case "halt":
      return `${ordre} : ni mouvement ni action ce tour.`;
    case "no_attack":
      return `${ordre} : aucune attaque contre ${sourceNom} ni ses alliés.`;
    default:
      return `${ordre}.`;
  }
}

/** « de Mira », « du mage », « des gardes », « d'Ysolde ». */
export function deNom(nom: string): string {
  if (/^le /i.test(nom)) return `du ${nom.slice(3)}`;
  if (/^les /i.test(nom)) return `des ${nom.slice(4)}`;
  if (/^[aeiouyhâéèêîôû]/i.test(nom)) return `d'${nom}`;
  return `de ${nom}`;
}

// ---------------------------------------------------------------------------
// V4-114 (esquisses solo A + table A, choix de l'auteur) — la conduite d'un
// tour tirée UNE fois, à la bascule du tour du porteur (le d10 de Confusion),
// rangée sur l'effet (`tirage`), puis relue tout le tour : bandeau du
// personnage en solo, ligne de l'écran de bataille à la table, moteur qui
// joue le geste. Un ordre fixé (Injonction) n'a rien à tirer.
// ---------------------------------------------------------------------------

const GESTES = ["approach", "drop", "flee", "grovel", "halt", "no_attack", "free", "serve", "wander", "attack_random", "berserk"] as const;

export const zTirageDeConduite = z.object({
  /** La marque du tour du porteur (`ownTurnStamp`) : le tirage ne vaut que pour ce tour. */
  stamp: z.string().min(1).max(40),
  roll: z.number().int().min(1).max(DE_DE_TABLE_MAX),
  die: z.number().int().min(2).max(DE_DE_TABLE_MAX),
  order: z.enum(CONDUCT_ORDERS),
  geste: z.object({ kind: z.enum(GESTES), direction: z.enum(DIRECTIONS).optional(), targetId: z.string().min(1).max(120).nullable().optional(), auContact: z.boolean().optional() }),
});
export type TirageDeConduite = z.infer<typeof zTirageDeConduite>;

function gesteDuTirage(g: TirageDeConduite["geste"]): GesteImpose {
  if (g.kind === "wander") return { kind: "wander", direction: g.direction ?? "north" };
  if (g.kind === "attack_random") return { kind: "attack_random", targetId: g.targetId ?? null };
  if (g.kind === "berserk") return { kind: "berserk", targetId: g.targetId ?? null, auContact: g.auContact === true };
  return { kind: g.kind };
}

/** V4-95 : un ordre fixé qui se tire quand même à chaque tour (sa cible change : la fureur du berserker). */
const ORDRES_TIRES_A_CHAQUE_TOUR: ReadonlySet<ConductOrder> = new Set(["berserk", "attack_chosen"]);

/** Le tirage du tour qui commence, pour une table ; `null` pour un ordre fixé. */
export function tirerALaBascule(brique: ConductBrick, stamp: string, rng: Rng, ctx: ContexteDuTirage): TirageDeConduite | null {
  if (!brique.table && !ORDRES_TIRES_A_CHAQUE_TOUR.has(brique.order)) return null;
  const c = conduiteDuTour(brique, rng, ctx);
  const g = c.geste;
  return {
    stamp,
    roll: c.roll ?? 1,
    die: c.die ?? brique.table?.die ?? 2,
    order: c.order,
    geste:
      g.kind === "wander"
        ? { kind: "wander", direction: g.direction }
        : g.kind === "attack_random"
          ? { kind: "attack_random", targetId: g.targetId }
          : g.kind === "berserk"
            ? { kind: "berserk", targetId: g.targetId, auContact: g.auContact }
            : { kind: g.kind },
  };
}

/** Ce que le porteur suit ce tour-ci : l'ordre fixé, ou le tirage de CE tour ; `null` si la table n'est pas encore tirée. */
export function conduiteTenue(e: { conduct?: ConductBrick; tirage?: TirageDeConduite }, stamp: string): ConduiteDuTour | null {
  if (!e.conduct) return null;
  if (!e.conduct.table && ORDRES_TIRES_A_CHAQUE_TOUR.has(e.conduct.order)) {
    // La fureur : l'ordre est fixé, sa cible tirée à la bascule de CE tour (sans dé à montrer).
    if (!e.tirage || e.tirage.stamp !== stamp) return null;
    return { order: e.conduct.order, roll: null, die: null, geste: gesteDuTirage(e.tirage.geste) };
  }
  if (!e.conduct.table) {
    const order = e.conduct.order;
    // Un ordre fixé n'a pas de dé : son geste ne dépend d'aucun tirage (« Erre » et « Frappe au hasard » vivent dans les tables).
    return { order, roll: null, die: null, geste: order === "wander" ? { kind: "wander", direction: "north" } : order === "attack_random" ? { kind: "attack_random", targetId: null } : order === "berserk" ? { kind: "berserk", targetId: null, auContact: false } : order === "attack_chosen" ? { kind: "free" } : { kind: order } };
  }
  if (!e.tirage || e.tirage.stamp !== stamp) return null;
  return { order: e.tirage.order, roll: e.tirage.roll, die: e.tirage.die, geste: gesteDuTirage(e.tirage.geste) };
}

const CONSIGNE_DU_PJ: Record<Exclude<GesteImpose["kind"], "wander" | "attack_random" | "serve" | "no_attack" | "berserk">, string> = {
  approach: "Ce tour, tu vas droit vers {source}, puis ton tour s'arrête.",
  drop: "Ce tour, tu lâches ce que tu tiens (pour le reprendre ensuite, coche « Équiper » dans ton sac), puis ton tour s'arrête.",
  flee: "Ce tour, tu t'éloignes {de source} de toute ta vitesse, puis ton tour s'arrête.",
  grovel: "Ce tour, tu te jettes à terre, puis ton tour s'arrête.",
  halt: "Ce tour, tu ne bouges pas et tu ne fais rien.",
  free: "Ce tour, tu agis à ta guise.",
};

/**
 * Le bandeau au-dessus de la phrase (solo A) : ce que l'ordre impose, à la deuxième personne. Ce que la joueuse
 * écrit colore le récit, pas le geste ; « Obéir » joue le tour sans rien écrire.
 */
export function bandeauDeConduite(p: { libelle: string; conduite: ConduiteDuTour; sourceNom: string; cibleNom?: string | null }): { titre: string; consigne: string } {
  const { conduite: c, sourceNom } = p;
  const titre = c.roll !== null ? `${p.libelle} : d${c.die ?? "?"} = ${c.roll}` : `Sous ${p.libelle} : « ${ORDRE_FR[c.order]} »`;
  const g = c.geste;
  switch (g.kind) {
    case "wander":
      return { titre, consigne: `Tu n'agis pas, et tu uses tout ton mouvement vers ${DIRECTION_FR[g.direction]}.` };
    case "attack_random":
      // V4-247 (Couronne du dément) : la cible désignée par la source.
      if (c.order === "attack_chosen") return { titre, consigne: `Avant de bouger, tu attaques au corps à corps ${p.cibleNom ?? "la créature désignée"}, que ${sourceNom} te désigne.` };
      return { titre, consigne: g.targetId ? `Tu ne bouges pas, et tu frappes au hasard une créature à ton contact : ${p.cibleNom ?? "une créature"}.` : "Personne n'est à ton contact : tu ne fais rien de ton tour." };
    case "berserk":
      return {
        titre,
        consigne: !g.targetId
          ? "Personne n'est assez proche : ta fureur cherche une proie."
          : g.auContact
            ? `Tu frappes ${p.cibleNom ?? "la créature la plus proche"}, la plus proche de toi : aucune autre cible ce tour.`
            : `Tu fonces sur ${p.cibleNom ?? "la créature la plus proche"}, la plus proche de toi ; ton tour s'arrête au bout de ton mouvement.`,
      };
    case "serve":
      return { titre, consigne: `Tu te bats pour le camp ${deNom(sourceNom)} : tu n'attaques ni ${sourceNom} ni ses alliés.` };
    case "no_attack":
      return { titre, consigne: `Tu n'attaques ni ${sourceNom} ni ses alliés ; le reste de ton tour est libre.` };
    default:
      return { titre, consigne: CONSIGNE_DU_PJ[g.kind].replace("{de source}", deNom(sourceNom)).replace("{source}", sourceNom) };
  }
}

/** Ce que fait le porteur d'après le dé, en quelques mots, à la troisième personne (la ligne du MJ). */
const GESTE_EN_BREF: Record<ConductOrder, string> = {
  approach: "va vers sa source",
  drop: "lâche ce qui est en main",
  flee: "s'éloigne de sa source",
  grovel: "se jette à terre",
  halt: "ne bouge pas, ne fait rien",
  no_attack: "n'attaque pas sa source",
  wander: "erre au hasard",
  attack_random: "frappe au hasard à son contact",
  free: "agit librement",
  serve: "se bat pour sa source",
  berserk: "attaque la créature la plus proche",
  attack_chosen: "attaque qui sa source désigne",
};

/**
 * V4-114 (esquisse table A) — la pastille d'une conduite sur la ligne de
 * l'écran de bataille : l'ordre fixé (« Injonction · « À terre » »), ou le
 * dernier dé tiré à la bascule et ce qu'il impose (« Confusion · d10 = 4 : ne
 * bouge pas, ne fait rien »). Le dernier tirage reste affiché jusqu'au suivant.
 */
export function pastilleDeConduite(e: { label: string; conduct?: ConductBrick; tirage?: TirageDeConduite }): string | null {
  if (!e.conduct) return null;
  if (!e.conduct.table) return `${e.label} · « ${ORDRE_FR[e.conduct.order]} »`;
  if (!e.tirage) return `${e.label} · d${e.conduct.table.die} au début de son tour`;
  return `${e.label} · d${e.tirage.die} = ${e.tirage.roll} : ${GESTE_EN_BREF[e.tirage.order]}`;
}
