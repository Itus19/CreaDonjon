import { distance, inArea, type Point } from "./geometry";
import { aLaCapacite, type WorldCapabilities } from "./capacitesDeMonde";
import { lumiereDesZones, sceneEn, sceneSurLaVue, type ZonePosee } from "./zones";

/**
 * V3.1-180 (ADR 0078) — qui voit qui, en fonctions PURES. Les entrées : la
 * lumière ambiante et les sources de lumière (posées sur le plan), les sens
 * de l'observateur (en mètres, comme `sheet.senses`), les états Aveuglé,
 * Invisible et Caché. Aucun dé, aucune base.
 *
 * Sans plan (`planned: false`, moins de deux jetons posés), seuls les états
 * comptent : la lumière et la portée des sens ne se mesurent pas, un sens
 * possédé compte comme à portée.
 */

export type Lighting = "bright" | "dim" | "dark";

/**
 * V4-146 : la lumière choisie pour un combat de table. Le plein soleil (`sunlight`) est une lumière vive pour la vue,
 * et en plus du soleil pour les règles qui le lisent (Sensibilité au soleil, Nimbe sacré).
 */
export type LumiereDuCombat = Lighting | "sunlight";
export const LUMIERES_DU_COMBAT = ["sunlight", "bright", "dim", "dark"] as const satisfies readonly LumiereDuCombat[];

/** La lumière pour la vue : le plein soleil y est une lumière vive ; une valeur inconnue aussi. */
export function lumierePourLaVue(lumiere: string | null | undefined): Lighting {
  return lumiere === "dim" || lumiere === "dark" ? lumiere : "bright";
}

/** Le combat est-il en plein soleil ? Seule la pastille « Plein soleil » le dit. */
export function enPleinSoleil(lumiere: string | null | undefined): boolean {
  return lumiere === "sunlight";
}

/** Une source de lumière : `bright` mètres de lumière vive, puis `dim` mètres de lumière faible au-delà. */
export interface LightSource {
  pos: Point;
  bright: number;
  dim: number;
  /** V4-187 : une lumière en cône (lanterne sourde), tournée vers cet angle en degrés (0 = +x) ; absent : en rond. */
  vers?: number;
}

export interface PerceptionWorld {
  ambient: Lighting;
  sources: readonly LightSource[];
  planned: boolean;
  /** V4-108 (D6) : les zones qui durent posées sur le plan ; seules celles qui changent la vue comptent. */
  zones?: readonly ZonePosee[];
}

export interface Perceiver {
  id: string;
  pos: Point | null;
  /** Clés d'états : `blinded`, `invisible`, `hidden`… */
  conditions: readonly string[];
  /** Portées en mètres ; absent : le sens manque. */
  senses: Partial<Record<"darkvision" | "blindsight" | "tremorsense" | "truesight", number>>;
  /** Caché : le total du test de Discrétion qui l'a posé ; `null` ou absent : inconnu (personne ne le trouve). */
  hiddenTotal?: number | null;
  /** V4-110 (capacité `sight.darkness`, Vision du diable) : voit normalement dans la lumière faible et les ténèbres jusqu'à cette portée (mètres). */
  seesInDarkness?: number;
  /** V4-195 (capacité `sight.invisible`, Détection de l'invisibilité) : voit les créatures Invisibles jusqu'à cette portée (mètres). */
  seesInvisible?: number;
  /** V4-197 : sa clé de source de zone (l'entité d'un PJ) : les zones qu'il a posées et qui le laissent voir (`scene.source_sees`) ne voilent rien pour lui. */
  zoneSource?: string;
  /**
   * V4-197 (Vision ombreuse, cible `sight.unseen_by_darkvision`) : entièrement dans les Ténèbres, Invisible pour qui
   * ne le perçoit que par sa vision dans le noir (ni perception aveugle, ni vision véritable, ni Vision du diable).
   */
  hidesFromDarkvision?: boolean;
}

export type Sight = "clear" | "obscured" | "unseen";

const RANG: Record<Lighting, number> = { dark: 0, dim: 1, bright: 2 };
const EPS = 1e-9;

/** La lumière en un point : la plus vive de l'ambiante et des sources (une source n'assombrit jamais). */
export function lightAt(p: Point | null, world: Pick<PerceptionWorld, "ambient" | "sources"> & Partial<Pick<PerceptionWorld, "zones">>): Lighting {
  let best: Lighting = world.ambient;
  if (!p) return best;
  // V4-181 : une zone qui éclaire (Mur prismatique) est une source de plus.
  const deZone = world.zones && world.zones.length > 0 ? lumiereDesZones(world.zones, p) : null;
  if (deZone && RANG[deZone] > RANG[best]) best = deZone;
  for (const s of world.sources) {
    const d = distance(s.pos, p);
    if (s.vers !== undefined && !dansLeFaisceau(s, p)) continue;
    const here: Lighting = d <= s.bright + EPS ? "bright" : d <= s.bright + s.dim + EPS ? "dim" : "dark";
    if (RANG[here] > RANG[best]) best = here;
  }
  return best;
}

/**
 * V4-197 (Foulée d'ombre) — la lumière qui RÈGNE en un point, pour une règle
 * qui demande « une zone de Lumière faible ou de Ténèbres » : comme `lightAt`,
 * mais une zone de ténèbres (le sort Ténèbres) qui couvre le point le met dans
 * les Ténèbres, quelles que soient les lumières autour.
 */
export function lumiereQuiRegne(p: Point | null, world: Pick<PerceptionWorld, "ambient" | "sources"> & Partial<Pick<PerceptionWorld, "zones">>): Lighting {
  if (p && world.zones && world.zones.length > 0 && sceneEn(world.zones, p).darkness) return "dark";
  return lightAt(p, world);
}

/** V4-187 : le point est-il dans le cône d'une lumière tournée (sa longueur : vive puis faible) ? Son porteur aussi y voit. */
export function dansLeFaisceau(s: LightSource, p: Point): boolean {
  if (distance(s.pos, p) <= EPS) return true;
  const a = ((s.vers ?? 0) * Math.PI) / 180;
  return inArea({ shape: "cone", size: s.bright + s.dim }, s.pos, { x: s.pos.x + Math.cos(a), y: s.pos.y + Math.sin(a) }, p);
}

/**
 * Ce que l'observateur voit de la cible.
 * - On se voit toujours soi-même.
 * - Caché : pas vu tant qu'on ne l'a pas trouvé (`perception` au moins égale au total de Discrétion).
 * - Observateur Aveuglé : seule la perception aveugle (ou des vibrations) à portée perçoit.
 * - Cible Invisible : seules la vision véritable et la perception aveugle (ou des vibrations) à portée la perçoivent.
 * - Ténèbres sur la cible : vision véritable ou perception aveugle → vue ; vision dans le noir → voilée ; sinon non vue.
 * - Lumière faible sur la cible : voilée (désavantage en Perception), sauf vision dans le noir à portée.
 */
export function canSee(observer: Perceiver, target: Perceiver, world: PerceptionWorld, opts: { perception?: number } = {}): Sight {
  if (observer.id === target.id) return "clear";
  const d = world.planned && observer.pos && target.pos ? distance(observer.pos, target.pos) : null;
  const aPortee = (sens: keyof Perceiver["senses"]) => {
    const r = observer.senses[sens];
    if (r === undefined || r <= 0) return false;
    return d === null ? true : d <= r + EPS;
  };
  const sansYeux = aPortee("blindsight") || aPortee("tremorsense");
  const voitDansLeNoir = observer.seesInDarkness !== undefined && observer.seesInDarkness > 0 && (d === null || d <= observer.seesInDarkness + EPS);

  if (target.conditions.includes("hidden")) {
    const total = target.hiddenTotal;
    if (opts.perception === undefined || total === null || total === undefined || opts.perception < total) return "unseen";
  }
  if (observer.conditions.includes("blinded")) return sansYeux ? "clear" : "unseen";
  const voitLInvisible = observer.seesInvisible !== undefined && observer.seesInvisible > 0 && (d === null || d <= observer.seesInvisible + EPS);
  if (target.conditions.includes("invisible") && !(aPortee("truesight") || sansYeux || voitLInvisible)) return "unseen";

  // Sans plan, la lumière ne se mesure pas.
  if (!world.planned) return "clear";

  // V4-108 (D6) : une zone sur la ligne de vue (la cible dedans, l'observateur dedans, ou entre eux).
  let voile = false;
  if (world.zones && world.zones.length > 0 && observer.pos && target.pos) {
    const vues = observer.zoneSource ? world.zones.filter((z) => !(z.zone.scene?.source_sees && z.source === observer.zoneSource)) : world.zones;
    const sc = sceneSurLaVue(vues, observer.pos, target.pos);
    // V4-143 : un mur opaque entre les deux (Mur de feu, Mur de pierre) : rien ne se voit au travers.
    if (sc.mur) return "unseen";
    // Ténèbres magiques : ni la vision dans le noir ni la lumière n'y font rien ; la vision véritable, la perception aveugle
    // et la Vision du diable (V4-110, « magiques ou non »), si.
    if (sc.darkness === "magical") return aPortee("truesight") || sansYeux || voitDansLeNoir ? "clear" : "unseen";
    // Ténèbres ordinaires : comme le noir (la vision dans le noir y voit voilé).
    if (sc.darkness === "normal") {
      if (aPortee("truesight") || sansYeux || voitDansLeNoir) return "clear";
      if (!aPortee("darkvision") || target.hidesFromDarkvision) return "unseen";
      voile = true;
    }
    // Visibilité nulle (brouillard épais) : seule la perception aveugle (ou des vibrations) perçoit.
    if (sc.obscured === "heavy" && sc.darkness === null) return sansYeux ? "clear" : "unseen";
    // Visibilité réduite : voilée (désavantage en Perception), sauf sans les yeux.
    if (sc.obscured === "light" && !sansYeux) voile = true;
  }

  const lumiere = lightAt(target.pos, world);
  if (lumiere === "dark") {
    if (aPortee("truesight") || sansYeux || voitDansLeNoir) return "clear";
    return aPortee("darkvision") && !target.hidesFromDarkvision ? "obscured" : "unseen";
  }
  if (voile) return "obscured";
  if (lumiere === "dim") return aPortee("darkvision") || aPortee("truesight") || sansYeux || voitDansLeNoir ? "clear" : "obscured";
  return "clear";
}

/** Ce que la vue fait à une attaque : cible non vue → désavantage ; attaquant non vu → avantage ; les deux s'annulent. */
export function attackSight(p: { attackerSeesTarget: Sight; targetSeesAttacker: Sight }): "advantage" | "disadvantage" | "normal" {
  const desavantage = p.attackerSeesTarget === "unseen";
  const avantage = p.targetSeesAttacker === "unseen";
  if (avantage && !desavantage) return "advantage";
  if (desavantage && !avantage) return "disadvantage";
  return "normal";
}

/**
 * M15 — une cible que ses règles mettent hors d'atteinte : `untargetable.<étiquette>`
 * (l'Amulette d'antidétection contre la divination) ou `immune.spell.<clé>`.
 */
export function targetingRefusal(
  target: { untargetable: readonly string[]; immuneSpells: readonly string[] },
  by: { tags: readonly string[]; spellKey?: string | null }
): "untargetable" | "immune_spell" | null {
  if (by.spellKey && target.immuneSpells.includes(by.spellKey)) return "immune_spell";
  if (by.tags.some((t) => target.untargetable.includes(t.toLowerCase()))) return "untargetable";
  return null;
}

/** Les états qui comptent pour la vue, quelle que soit leur écriture : clé du moteur ou nom français du menu du MJ. */
const ETATS_VUE: Record<string, "blinded" | "invisible" | "hidden"> = {
  blinded: "blinded", "aveuglé": "blinded", aveugle: "blinded",
  invisible: "invisible",
  hidden: "hidden", "caché": "hidden", cache: "hidden",
};

/** V3.1-180 : les états d'un participant ramenés aux clés que lit `canSee` (les autres sont gardés tels quels). */
export function perceptionConditions(conditions: readonly string[]): string[] {
  return conditions.map((c) => ETATS_VUE[c.trim().toLowerCase()] ?? c);
}

/** Les noms d'un sens dans un bloc de stats, en anglais (SRD) ou en français (wiki), vers la clé de `Perceiver.senses`. */
const NOMS_DE_SENS: [RegExp, keyof Perceiver["senses"]][] = [
  [/darkvision|vision dans le noir/i, "darkvision"],
  [/blindsight|perception aveugle|vision aveugle/i, "blindsight"],
  [/tremorsense|perception des vibrations/i, "tremorsense"],
  [/truesight|vision v[ée]ritable/i, "truesight"],
];

/** « 60 ft. » → 18 (1,5 m pour 5 pieds, comme le SRD français) ; « 18 m » → 18. */
function metres(texte: string): number | null {
  const m = /(\d+(?:[.,]\d+)?)\s*(ft|feet|pieds?|m\b|mètres?)/i.exec(texte);
  if (!m) return null;
  const n = Number(m[1].replace(",", "."));
  return /^(ft|feet|pied)/i.test(m[2]) ? Math.round(n * 0.3 * 100) / 100 : n;
}

/**
 * V3.1-181 — les sens d'une créature d'après son bloc de stats : un objet
 * (`senses` du JSON du SRD, valeurs en pieds) ou un texte (bloc `statblock`
 * du wiki). Ce qui ne se lit pas est laissé de côté : on ne devine pas.
 */
export function sensesFromStatBlock(raw: Readonly<Record<string, string>> | string | undefined): { senses: Perceiver["senses"]; passivePerception: number | null } {
  const senses: Perceiver["senses"] = {};
  let passivePerception: number | null = null;
  if (!raw) return { senses, passivePerception };
  const morceaux = typeof raw === "string" ? raw.split(/[,;]/) : Object.entries(raw).map(([k, v]) => `${k.replace(/_/g, " ")} ${v}`);
  for (const m of morceaux) {
    if (/passive|passive_perception|perception passive/i.test(m)) {
      const n = /(-?\d+)/.exec(m);
      if (n) passivePerception = Number(n[1]);
      continue;
    }
    const sens = NOMS_DE_SENS.find(([re]) => re.test(m));
    const portee = metres(m);
    if (sens && portee !== null) senses[sens[1]] = portee;
  }
  return { senses, passivePerception };
}

/**
 * V4-110 (capacité `hearing.none`, état Assourdi) — n'entend rien : tout test
 * qui demande l'ouïe rate d'office, et un bruit ne le réveille pas
 * (`premierReveil`). L'état Assourdi pose la capacité (`etats.ts`) ; une fiche
 * dont les états ne sont pas encore relus par `characterSheet()` le dit aussi
 * par sa liste d'états, d'où les deux entrées.
 */
export function estSourd(p: { capacites?: WorldCapabilities | null; etats?: readonly string[] }): boolean {
  if (aLaCapacite(p.capacites, "hearing.none")) return true;
  return (p.etats ?? []).some((e) => /^(deafened|assourdie?)$/i.test(e.trim()));
}

const OUIE = /\b(ecout\w*|entend\w*|ouie|oreille|tend l.oreille|bruits?|sons?|murmur\w*|chuchot\w*|voix|pas qui|qui approche)\b/;

/**
 * V4-110 — un test de Perception demandé par la phrase du joueur demande-t-il
 * l'ouïe (« j'écoute à la porte », « je tends l'oreille », « j'entends des
 * pas ? ») ? Les paroles entre guillemets ne comptent pas.
 */
export function testDemandeLOuie(p: { competence: string; texte: string }): boolean {
  if (p.competence !== "perception") return false;
  const t = p.texte
    .replace(/«[^»]*»|"[^"]*"|“[^”]*”/g, " ")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  return OUIE.test(t);
}

/** V4-195 — la portée de Détection de l'invisibilité d'une fiche, pour `Perceiver.seesInvisible` (absente : pas de capacité). */
export function porteeDeLInvisible(capacites?: WorldCapabilities | null): number | undefined {
  const r = capacites?.["sight.invisible"];
  return r !== undefined && r > 0 ? r : undefined;
}

/** La portée de la Vision du diable d'une fiche, pour `Perceiver.seesInDarkness` (absente : pas de capacité). */
export function porteeDansLeNoir(capacites?: WorldCapabilities | null): number | undefined {
  const r = capacites?.["sight.darkness"];
  return r !== undefined && r > 0 ? r : undefined;
}
