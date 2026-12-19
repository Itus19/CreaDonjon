import type { CreatureSpellcasting } from "../schemas/rule-blocks/creatureBlocks";
import type { Modifier } from "../schemas/rule-blocks/primitives";
import { exclureChoisies, filtreDeCible, type TargetRestriction } from "./targetRestriction";
import type { ActionRestriction, EffectArea } from "../schemas/rule-blocks/effectVocabulary";
import type { Ability } from "./abilities";
import type { ButDeCombat } from "./combatMinds";
import { areaTargets, type Point } from "./geometry";
import { abilityKey } from "./creatureRecharge";
import type { ZoneCombat } from "./npcRolls";
import type { ActiveDurableEffect, AggravationDEtat } from "./durableEffects";
import type { ConductOrder } from "./conduite";

/**
 * V3.2-161 — Les sorts d'un PNJ à fiche allégée (bloc `statblock`), lus dans
 * l'action « Spellcasting » telle que le SRD 2024 l'écrit :
 * « The mage casts one of the following spells, using Intelligence as the
 * spellcasting ability (spell save DC 14): At Will: Light, Mage Hand
 * 2/Day Each: Fireball (level 4 version), Invisibility 1/Day Each: Fly ».
 *
 * Le DD, le bonus et les usages viennent de la fiche ; la mécanique de
 * chaque sort vient de sa fiche de règle (le serveur la lit) ; les dés se
 * lancent côté serveur (règle 8). Ici, seulement la lecture et le choix.
 *
 * Module PUR.
 */

export interface SortDePnj {
  /** La clé de la fiche de règle (`fireball`), tirée du nom anglais. */
  key: string;
  nom: string;
  /** `null` : à volonté. */
  usages: number | null;
  /** « (level 4 version) » : le niveau auquel il le lance, au-dessus du sien. */
  niveauLance: number | null;
  /** V4-139 : lancé par une action bonus ou une réaction de la fiche (Foulée brumeuse, Magie protectrice), pas par son action. */
  cout?: "bonus" | "reaction";
  /**
   * V4-140 : la clé où ses lancers se comptent (`resources_used`) quand l'action qui le lance a ses propres
   * usages (« Divine Aid (2/Day) : Bless, Lesser Restoration ou Sanctuary ») : partagés entre ses sorts.
   * Absente : `spell:<clé>`.
   */
  cleUsage?: string;
}

/** V4-140 — la clé où se comptent les lancers d'un sort de PNJ (`resources_used`). */
export function cleDUsage(s: Pick<SortDePnj, "key" | "cleUsage">): string {
  return s.cleUsage ?? `spell:${s.key}`;
}

/** V4-198 — l'heure où un PNJ se lève de son repos long : l'aube, 6 h (en minutes depuis minuit). */
export const AUBE_DU_PNJ = 6 * 60;
/** Son repos long dure 8 heures, comme celui du personnage (`LONG_REST_MIN_MINUTES`). */
export const REPOS_LONG_DU_PNJ = 8 * 60;

/**
 * V4-198 — un PNJ a-t-il fini un repos long depuis son dernier sort borné (minute absolue `dernier`) ? Il dort
 * la nuit et se lève à l'aube : ses usages reviennent à la première aube qui suit d'au moins 8 heures ce dernier
 * sort (un sort lancé à 3 h ne revient pas à 6 h le jour même, mais le lendemain à l'aube).
 */
export function reposLongDuPnjFini(dernier: number, maintenant: number): boolean {
  const auPlusTot = dernier + REPOS_LONG_DU_PNJ;
  let aube = Math.floor(auPlusTot / (24 * 60)) * 24 * 60 + AUBE_DU_PNJ;
  if (aube < auPlusTot) aube += 24 * 60;
  return aube <= maintenant;
}

/**
 * V4-198 — les usages bornés d'un PNJ (« 1/Day ») vivent sur sa ligne de combat (`resources_used`) ; la
 * scène les garde jusqu'à son repos long (`usagesPnj`), d'un combat à l'autre et hors combat. Ceux qui
 * n'ont pas encore été rendus à `maintenant` (minute absolue).
 */
export function usagesAvantLeRepos(entree: { dernier: number; cles: Readonly<Record<string, number>> } | undefined, maintenant: number): Record<string, number> {
  return entree && !reposLongDuPnjFini(entree.dernier, maintenant) ? { ...entree.cles } : {};
}

/** Les usages de la ligne complétés par ceux d'avant le repos (le plus haut des deux), pour ses seuls sorts bornés ; `null` : rien de neuf. */
export function usagesReportes(incantation: IncantationPnj, dejaUtilises: Readonly<Record<string, number>>, ligne: Readonly<Record<string, number>>): Record<string, number> | null {
  const bornes = new Set(incantation.sorts.filter((s) => s.usages !== null).map(cleDUsage));
  const neufs = Object.entries(dejaUtilises).filter(([cle, n]) => bornes.has(cle) && n > (ligne[cle] ?? 0));
  return neufs.length > 0 ? { ...ligne, ...Object.fromEntries(neufs) } : null;
}

export interface IncantationPnj {
  caracteristique: Ability;
  dd: number | null;
  bonusAttaque: number | null;
  sorts: SortDePnj[];
  /** V3.2-222 : la fiche dit « requires no Material components » (la plupart des incantations du SRD 2024). */
  sansMateriel?: boolean;
}

const CARACS: Record<string, Ability> = { strength: "str", dexterity: "dex", constitution: "con", intelligence: "int", wisdom: "wis", charisma: "cha" };
const GROUPE = /(At Will|\d+\/Day(?: Each)?)\s*:/gi;

/** La clé de règle d'un nom de sort du SRD : « Cone of Cold » → `cone-of-cold` ; « Long- strider » (coupure du PDF) → `longstrider`. */
export function cleDeSort(nom: string): string {
  return nom
    .replace(/-\s+/g, "")
    .replace(/\([^)]*\)/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** L'action d'incantation d'une fiche du SRD (« Spellcasting », « Incantation » en français). */
export function estIncantation(nom: string): boolean {
  return /^(spellcasting|incantation)\b/i.test(nom.trim());
}

/** V4-135 — l'incantation écrite en briques (`play.spellcasting`), telle que le moteur la lit. */
export function incantationDuJeu(sc: CreatureSpellcasting, noms: ReadonlyMap<string, string> = new Map()): IncantationPnj {
  return {
    caracteristique: sc.ability,
    dd: sc.dc ?? null,
    bonusAttaque: sc.attack_bonus ?? null,
    sorts: sc.spells.map((s) => ({ key: s.key, nom: noms.get(s.key) ?? s.key, usages: s.uses, niveauLance: s.level ?? null })),
    ...(sc.no_material ? { sansMateriel: true } : {}),
  };
}

/** V4-135 — l'incantation d'un texte anglais du SRD, en briques ; `null` si le texte ne se lit pas (aucun sort). */
export function incantationEnBriques(texte: string): CreatureSpellcasting | null {
  const lue = incantationDuTexte(texte);
  if (!lue || lue.sorts.length === 0) return null;
  return {
    ability: lue.caracteristique,
    ...(lue.dd !== null ? { dc: lue.dd } : {}),
    ...(lue.bonusAttaque !== null ? { attack_bonus: lue.bonusAttaque } : {}),
    ...(lue.sansMateriel ? { no_material: true as const } : {}),
    spells: lue.sorts.slice(0, 30).map((s) => ({ key: s.key, uses: s.usages, ...(s.niveauLance ? { level: s.niveauLance } : {}) })),
  };
}

const CARAC_RE = /using (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) as the spellcasting ability/i;

/**
 * V4-139 — une action autre que l'incantation qui lance un sort : « The mage
 * casts Misty Step, using the same spellcasting ability as Spellcasting »,
 * « casts Bless, Lesser Restoration, or Sanctuary ». Les sorts par clé ; la
 * caractéristique dite, sinon celle de l'incantation (`base`) ; sans l'une ni
 * l'autre, `null`. Ses usages sont ceux de l'action (« 2/Day »), pas des sorts.
 */
export function sortsLancesDuTexte(texte: string, base?: CreatureSpellcasting): CreatureSpellcasting | null {
  const m = /\bcasts? (?:the )?([A-Z][^.:]*?)(?:\s+spell)?(?=,\s*(?:requiring|using)|\s+(?:on|in response|with)\b|\.|$)/.exec(texte);
  if (!m) return null;
  const noms = m[1]!.split(/,\s*(?:or\s+)?|\s+or\s+/).map((n) => n.trim()).filter(Boolean);
  const spells = noms.flatMap((brut) => {
    const key = cleDeSort(brut);
    if (!key) return [];
    const niveau = /\(level (\d+) version\)/i.exec(brut);
    return [{ key, uses: null, ...(niveau ? { level: Number(niveau[1]) } : {}) }];
  });
  if (spells.length === 0) return null;
  const carac = CARAC_RE.exec(texte);
  const ability = carac ? CARACS[carac[1]!.toLowerCase()]! : base?.ability;
  if (!ability) return null;
  const dd = /spell save DC (\d+)/i.exec(texte);
  return {
    ability,
    ...(dd ? { dc: Number(dd[1]) } : base?.dc !== undefined ? { dc: base.dc } : {}),
    ...(base?.attack_bonus !== undefined ? { attack_bonus: base.attack_bonus } : {}),
    ...(/no (?:Material|spell) components/i.test(texte) ? { no_material: true as const } : {}),
    spells,
  };
}

/**
 * Les sorts d'une fiche : les briques de l'action d'incantation d'abord (une
 * fiche affichée en français les garde), sinon son texte anglais.
 */
export function incantationDuPnj(
  actions: readonly { name: string; text: string; play?: { cost?: string; spellcasting?: CreatureSpellcasting; usage?: { kind: string; times?: number } } }[],
): IncantationPnj | null {
  // L'incantation de son action ; les sorts lancés en action bonus ou en réaction ont leur propre coût (V4-139).
  const enAction = actions.filter((a) => a.play?.spellcasting && (a.play.cost === undefined || a.play.cost === "action"));
  const enBriques = enAction.find((a) => estIncantation(a.name)) ?? enAction[0];
  const action = actions.find((a) => estIncantation(a.name));
  const principale = enBriques?.play?.spellcasting ? incantationDuJeu(enBriques.play.spellcasting) : action ? incantationDuTexte(action.text) : null;
  // V4-139 : les sorts lancés en action bonus ou en réaction, avec leur coût ; leurs usages sont ceux de l'action (« 3/Day »).
  // V4-176 : « casts Bless, …, using the same spellcasting ability as Spellcasting » (Aide divine) : la caractéristique
  // et le DD de l'incantation, quand l'import n'a pas pu les mettre dans ses briques.
  const baseLue: CreatureSpellcasting | undefined = principale ? { ability: principale.caracteristique, ...(principale.dd !== null ? { dc: principale.dd } : {}), spells: [] } : undefined;
  const autres = actions.flatMap((a) => {
    const cout = a.play?.cost;
    const sc = a.play?.spellcasting ?? (baseLue && (cout === "bonus" || cout === "reaction") && /same spellcasting ability as Spellcasting/i.test(a.text) ? (sortsLancesDuTexte(a.text, baseLue) ?? undefined) : undefined);
    if (!sc || (cout !== "bonus" && cout !== "reaction")) return [];
    const usages = a.play?.usage?.kind === "per_day" ? (a.play.usage.times ?? null) : null;
    // V4-140 : un usage par jour de l'action est partagé entre les sorts qu'elle lance (clé de l'action).
    const cleUsage = usages !== null ? abilityKey(a.name) : undefined;
    return [{ sc, sorts: sc.spells.map((s): SortDePnj => ({ key: s.key, nom: s.key, usages, niveauLance: s.level ?? null, cout, ...(cleUsage ? { cleUsage } : {}) })) }];
  });
  if (!principale && autres.length === 0) return null;
  const base = principale ?? incantationDuJeu({ ...autres[0]!.sc, spells: autres[0]!.sc.spells });
  const deja = new Set(base.sorts.map((s) => `${s.key}|${s.cout ?? ""}`));
  const enPlus = autres.flatMap((x) => x.sorts).filter((s) => !deja.has(`${s.key}|${s.cout}`));
  return { ...base, sorts: [...(principale ? base.sorts : []), ...enPlus] };
}

/** L'incantation telle que le SRD anglais l'écrit ; `null` pour un texte en français (ses noms de sorts ne donnent pas de clé). */
function incantationDuTexte(texte: string): IncantationPnj | null {
  if (!/\bspell|\bcasts?\b/i.test(texte)) return null;
  const carac = /using (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma)/i.exec(texte);
  const dd = /spell save DC (\d+)/i.exec(texte);
  const bonus = /([+\-−]\s*\d+) to hit with spell attacks/i.exec(texte);
  const reperes = [...texte.matchAll(GROUPE)];
  const sorts: SortDePnj[] = [];
  reperes.forEach((m, i) => {
    const debut = m.index! + m[0].length;
    const fin = i + 1 < reperes.length ? reperes[i + 1]!.index! : texte.length;
    const usages = /^at will$/i.test(m[1]!) ? null : Number(/^\d+/.exec(m[1]!)![0]);
    for (const brut of texte.slice(debut, fin).split(",")) {
      const nom = brut.replace(/\([^)]*\)/g, "").replace(/-\s+/g, "").trim();
      const key = cleDeSort(brut);
      if (!key) continue;
      const niveau = /\(level (\d+) version\)/i.exec(brut);
      sorts.push({ key, nom, usages, niveauLance: niveau ? Number(niveau[1]) : null });
    }
  });
  return {
    caracteristique: CARACS[(carac?.[1] ?? "intelligence").toLowerCase()]!,
    dd: dd ? Number(dd[1]) : null,
    bonusAttaque: bonus ? Number(bonus[1]!.replace(/\s/g, "").replace("−", "-")) : null,
    sorts,
    ...(/no Material components/i.test(texte) ? { sansMateriel: true } : {}),
  };
}

/** La moyenne d'une formule de dégâts écrite (« 8d6 », « 2d8 + 3 ») ; 0 sans dé ni nombre. */
export function moyenneFormule(texte: string): number {
  let somme = 0;
  for (const m of texte.matchAll(/(\d+)d(\d+)/g)) somme += (Number(m[1]) * (Number(m[2]) + 1)) / 2;
  const sansDes = texte.replace(/\d+d\d+/g, "");
  for (const m of sansDes.matchAll(/([+\-])\s*(\d+)/g)) somme += (m[1] === "-" ? -1 : 1) * Number(m[2]);
  return somme;
}

/** Un sort tel que le moteur sait le jouer pour ce PNJ, ce tour. */
export interface SortJouable {
  key: string;
  usages: number | null;
  utilises: number;
  /** La moyenne de ses dégâts au niveau où le PNJ le lance ; 0 sans dégâts. */
  moyenne: number;
  /** Il impose un état (Immobilisation de personne). */
  impose: boolean;
  /** V4-154 : les états qu'il impose (clés SRD) ; absents d'un sort qui impose, il n'est pas joué. */
  etats?: string[];
  /** V3.2-162 — combien d'ennemis du PNJ il toucherait (une zone) ; 1 par défaut. */
  touches?: number;
  /** V3.2-164 — combien de ses alliés il toucherait (une zone, après Sculpter les sorts) ; 0 par défaut. */
  allies?: number;
  /** V4-114 (C18) — il impose une conduite (Injonction, Suggestion, Confusion) ; absent : non. */
  conduite?: true;
}

/**
 * La tactique fixe (ADR 0121, V3.2-73), étendue aux sorts : le PNJ lance le
 * sort de dégâts le plus fort qui lui reste quand il frappe plus fort que sa
 * meilleure arme à portée (`moyenneArme`, `null` sans arme utilisable). Un
 * sort à volonté ne remplace pas une arme ; qui veut survivre ne gaspille
 * pas ses sorts. Un sort sans dégâts n'est pas joué ; V4-154 : un sort qui
 * impose un état que la cible ne porte pas passe d'abord.
 * V3.2-162 : un sort de zone vaut ses dégâts fois les ennemis qu'il prend.
 * V3.2-164 (choix de l'auteur) : chaque allié pris retire autant qu'un ennemi
 * en rapporte ; un sort qui ne vaut rien ou moins n'est pas joué. Un PNJ peut
 * donc sacrifier un allié quand la zone prend assez d'ennemis.
 */
/** Ce que vaut un sort ce tour : ses dégâts moyens fois (ennemis touchés − alliés touchés). */
const valeur = (s: SortJouable) => s.moyenne * (Math.max(1, s.touches ?? 1) - (s.allies ?? 0));

export function sortDuTour(p: {
  sorts: readonly SortJouable[];
  moyenneArme: number | null;
  but?: ButDeCombat;
  /** V4-154 : les états que porte déjà la cible visée ; un sort qui en impose un autre passe d'abord. */
  etatsDeLaCible?: readonly string[];
  /** V4-114 : la cible suit déjà un ordre imposé ; absent : on ne sait pas, et un sort de conduite n'est pas joué. */
  cibleSousConduite?: boolean;
}): string | null {
  if (p.but === "survivre") return null;
  const disponible = (s: SortJouable) => (s.usages === null ? p.moyenneArme === null : s.utilises < s.usages);
  // V4-154 : comme une capacité qui pose un état seul (`soloNpcTurns`, V4-104) : d'abord, tant que la cible ne le porte pas.
  const etatNeuf = (s: SortJouable) => s.impose && (s.etats?.length ?? 0) > 0 && p.etatsDeLaCible !== undefined && !s.etats!.every((e) => p.etatsDeLaCible!.includes(e));
  const prioritaire = p.sorts.filter((s) => disponible(s) && etatNeuf(s) && Math.max(1, s.touches ?? 1) > (s.allies ?? 0)).sort((a, b) => valeur(b) - valeur(a))[0];
  if (prioritaire) return prioritaire.key;
  // V4-114 (C18) : une conduite imposée passe aussi d'abord, tant que la cible ne suit aucun ordre (et seulement si on le sait).
  const ordre = p.cibleSousConduite === false ? p.sorts.find((s) => s.conduite && disponible(s) && Math.max(1, s.touches ?? 1) > (s.allies ?? 0)) : undefined;
  if (ordre) return ordre.key;
  const jouables = p.sorts
    .filter((s) => valeur(s) > 0 && (!s.impose || (s.etats?.length ?? 0) > 0) && disponible(s))
    .sort((a, b) => valeur(b) - valeur(a));
  const choisi = jouables[0];
  if (!choisi) return null;
  return p.moyenneArme === null || valeur(choisi) > p.moyenneArme ? choisi.key : null;
}

/**
 * V4-114 (C18) — L'ordre qu'un PNJ donne avec un sort de conduite (les variantes d'Injonction, de Suggestion),
 * selon son but de combat, comme sa tactique : vaincre fait tomber (« À terre » donne l'avantage au contact),
 * défendre éloigne la menace, piller fait lâcher, arrêter fait cesser le combat, survivre fait fuir. Un ordre
 * qui ne sert pas son but (« Approche » vers lui) n'est jamais donné. `null` : aucun ordre à choisir (Confusion).
 */
const ORDRES_PAR_BUT: Record<ButDeCombat, readonly ConductOrder[]> = {
  vaincre: ["grovel", "halt", "drop", "no_attack", "flee"],
  defendre: ["flee", "no_attack", "grovel", "halt", "drop"],
  piller: ["drop", "grovel", "halt", "no_attack", "flee"],
  arreter: ["no_attack", "grovel", "halt", "drop", "flee"],
  survivre: ["flee", "no_attack", "halt", "grovel", "drop"],
};

export function ordreDuPnj<T extends { variant: string | null; order: ConductOrder }>(but: ButDeCombat | undefined, offerts: readonly T[]): T | null {
  for (const voulu of ORDRES_PAR_BUT[but ?? "vaincre"]) {
    const trouve = offerts.find((o) => o.order === voulu);
    if (trouve) return trouve;
  }
  return null;
}

/**
 * V3.2-147 — Ce que le personnage sait de la magie d'un PNJ, en facettes
 * (`entity_facet_discoveries`, liées au tour) :
 * - `magic` : il l'a vu lancer un sort, il « sait lancer des sorts » ;
 * - `spell_seen:<clé>` : CE sort a été vu, sans être reconnu. Jamais montré
 *   tel quel (la clé dit le nom) : il sert au moteur à fixer le DD ;
 * - `spell:<clé>` : reconnu par un jet d'Arcanes, son nom se montre.
 */
export const FACETTE_MAGIE = "magic";
export const facetteSortVu = (key: string) => `spell_seen:${key}`;
export const facetteSortReconnu = (key: string) => `spell:${key}`;

/** Les clés des sorts reconnus. */
export function sortsReconnus(known: ReadonlySet<string>): string[] {
  return [...known].filter((f) => f.startsWith("spell:")).map((f) => f.slice("spell:".length));
}

/**
 * Le sort qu'un jet d'Arcanes cherche à reconnaître : parmi ceux vus et pas
 * encore reconnus, le plus bas (puis par clé), pour que la proposition du jet
 * et sa lecture désignent le même. DD 15 + son niveau (règles 2024).
 * `niveaux` : le niveau auquel le PNJ le lance.
 */
export function sortAReconnaitre(p: { known: ReadonlySet<string>; niveaux: ReadonlyMap<string, number> }): { key: string; niveau: number; dd: number } | null {
  const candidats = [...p.known]
    .filter((f) => f.startsWith("spell_seen:"))
    .map((f) => f.slice("spell_seen:".length))
    .filter((key) => !p.known.has(facetteSortReconnu(key)) && p.niveaux.has(key))
    .map((key) => ({ key, niveau: p.niveaux.get(key)! }))
    .sort((a, b) => a.niveau - b.niveau || a.key.localeCompare(b.key));
  const choisi = candidats[0];
  return choisi ? { ...choisi, dd: 15 + choisi.niveau } : null;
}

/** V3.2-162 — la zone d'un sort ; V4-55 : la zone typée de sa fiche (`spell_casting.area`, en mètres), qui dit d'où elle part. */
export type ZoneDeSort = EffectArea;

/**
 * V3.2-162 — Qui un sort de PNJ touche. Sans zone : la cible seule.
 *
 * Sur le plan (le lanceur et la cible posés) : la zone du sort, en mètres,
 * posée sur la cible (une sphère, un cube, un cylindre lu comme une sphère),
 * ou partant du lanceur vers elle (un cône, une ligne, une zone « Self ») ;
 * tous ceux qui s'y trouvent, alliés du lanceur compris, jamais le lanceur
 * pour une zone qui part de lui.
 *
 * Sans plan, les zones du solo se lisent depuis le personnage : une cible au
 * contact du personnage (ou le personnage lui-même) entraîne tous les ennemis
 * du lanceur au contact du personnage ; sinon, la cible seule. Les alliés du
 * lanceur ne sont pas pris : sans positions, on ne sait pas où ils sont.
 *
 * Rendus dans l'ordre de `autres`, la cible toujours dedans.
 */
export function areaTargetsInScene(p: {
  zone: ZoneDeSort | null;
  lanceur: { id: string; pos: Point | null };
  cible: { id: string; pos: Point | null };
  /** Les autres participants debout (cible comprise, lanceur exclu) ; `ennemi` : du lanceur ; `zone` : vis-à-vis du personnage, « engaged » pour lui-même. */
  autres: readonly { id: string; pos: Point | null; ennemi: boolean; zone: ZoneCombat }[];
  /**
   * V4-120 — le lanceur peut se trouver dans sa propre zone posée sur un point (la Boule de feu
   * d'un personnage sur un ennemi au contact) : il est alors pris, en dernier. Jamais pour une
   * zone qui part de lui (cône, ligne, « Self »).
   */
  lanceurDedans?: boolean;
}): string[] {
  if (!p.zone) return [p.cible.id];
  if (p.lanceur.pos && p.cible.pos) {
    const directionnelle = p.zone.shape === "cone" || p.zone.shape === "line";
    const depuisLui = directionnelle || p.zone.origin === "self";
    const lu = areaTargets({
      area: { shape: p.zone.shape, size: p.zone.size, ...(p.zone.width ? { width: p.zone.width } : {}), origin: depuisLui ? "self" : "point" },
      caster: p.lanceur,
      point: p.cible.pos,
      aim: p.cible.pos,
      // Une zone posée sur un point ne met pas le lanceur à part (`areaTargets`) : il y est pris s'il s'y tient.
      others: [...p.autres.map((o) => ({ id: o.id, pos: o.pos })), ...(p.lanceurDedans && !depuisLui ? [p.lanceur] : [])],
    });
    const ids = new Set(lu.ok ? lu.ids : []);
    ids.add(p.cible.id);
    const pris = p.autres.filter((o) => ids.has(o.id)).map((o) => o.id);
    return ids.has(p.lanceur.id) && p.lanceurDedans && !depuisLui ? [...pris, p.lanceur.id] : pris;
  }
  const cible = p.autres.find((o) => o.id === p.cible.id);
  if (!cible || cible.zone !== "engaged") return [p.cible.id];
  return p.autres.filter((o) => o.id === p.cible.id || (o.ennemi && o.zone === "engaged")).map((o) => o.id);
}


/**
 * V3.2-164 — Sculpter les sorts (magicien évocateur, niveau 6, SRD 2024) : un
 * sort d'évocation épargne jusqu'à 1 + son niveau créatures choisies, qui
 * réussissent leur sauvegarde et ne subissent aucun dégât. Le PNJ choisit ses
 * alliés touchés, dans l'ordre de `cibles` ; les épargnés sortent des cibles.
 * `niveau` : celui où le sort est lancé (0 pour un sort mineur).
 */
export function epargnerAllies(p: { cibles: readonly string[]; allies: ReadonlySet<string>; sculpte: boolean; ecole: string | null; niveau: number }): string[] {
  const evocation = p.ecole !== null && /^[ée]vocation$/i.test(p.ecole.trim());
  if (!p.sculpte || !evocation) return [];
  // V4-107 (B3) : la même exclusion que toute zone ; le PNJ choisit ses alliés pris dedans.
  return exclureChoisies(p.cibles, p.cibles.filter((id) => p.allies.has(id)), 1 + p.niveau).epargnees;
}

/** V3.2-164 — la fiche porte le trait « Sculpter les sorts » (nom anglais du SRD ou français). */
export function sculpteLesSorts(traits: readonly { name: string }[] | undefined): boolean {
  return (traits ?? []).some((t) => /^(sculpt spells|sculpter les sorts)$/i.test(t.name.trim()));
}

/**
 * V4-127, V4-154 — l'effet qui tient l'état qu'un sort de PNJ impose à une cible qui a raté : tenu par la
 * concentration du lanceur (rompue, il tombe) et, si le sort le dit, refait à la fin des tours de la cible.
 * Le même à la table (`monstresALaTable`) et en solo. `porteur` : l'entité d'un PJ, ou `participant:<ligne>`.
 */
export function effetDEtatsDuSort(p: {
  sortKey: string;
  nom: string;
  porteur: string;
  lanceurId: string;
  etats: readonly string[];
  concentration: boolean;
  repete: { ability: Ability; dc: number } | null;
  round: number | null;
  /** V4-184 : l'état tombe à la fin du prochain tour de cette ligne de combat (« until the end of the mummy's next turn »). */
  jusquAuProchainTourDe?: string;
  /** V4-184 : la sauvegarde refaite ratée aggrave l'état (souffles de Sommeil et de Paralysie). */
  aggrave?: AggravationDEtat;
  /** V4-184 : les modificateurs et restrictions d'un souffle qui gêne (Lenteur, Affaiblissement). */
  modifiers?: Modifier[];
  restrictions?: ActionRestriction[];
  /** V4-184 : l'effet tombe à la fin du prochain tour du porteur (posé hors de son tour). */
  finDuProchainTourDuPorteur?: true;
  /** V4-184 : il tombe au bout de tant de rounds (« After 1 minute, it succeeds automatically »). */
  rounds?: number;
  /** V4-184 : il tombe quand le porteur subit des dégâts (le sommeil du Cauchemar de l'incube). */
  finSurDegats?: true;
  /**
   * V4-184 : il tombe à la fin du prochain tour de cet acteur (sa clé telle quelle : l'entité du personnage), posé
   * après son tour (« until the end of your next turn » du Regard fiélon de la monture, qui joue après son maître).
   */
  finDuProchainTourDe?: string;
}): ActiveDurableEffect {
  return {
    instanceId: `cast:${p.sortKey}:${p.porteur}`,
    effectId: p.sortKey,
    activationId: `cast:${p.sortKey}`,
    label: p.nom,
    bearer: p.porteur,
    source: `participant:${p.lanceurId}`,
    conditions: [...p.etats],
    modifiers: [...(p.modifiers ?? [])],
    ...(p.restrictions && p.restrictions.length > 0 ? { restrictions: [...p.restrictions] } : {}),
    concentration: p.concentration,
    endsOn: p.finSurDegats ? [{ event: "damage_taken", subject: "bearer" }] : [],
    remainingRounds: p.rounds ?? null,
    // Posé pendant son tour, il passe la fin de ce tour-ci (2) et tombe à la fin du suivant ; posé hors du tour du porteur, à la fin du prochain (1).
    untilTurnEnd: p.jusquAuProchainTourDe
      ? { actor: `participant:${p.jusquAuProchainTourDe}`, left: 2 }
      : p.finDuProchainTourDuPorteur
        ? { actor: p.porteur, left: 2 }
        : p.finDuProchainTourDe
          ? { actor: p.finDuProchainTourDe, left: 2 }
          : null,
    untilRest: false,
    tokenGrants: null,
    tokenUsesLeft: 0,
    startedRound: p.round,
    ...(p.repete ? { repeatSave: { ...p.repete, ...(p.aggrave ? { escalate: p.aggrave } : {}) } } : {}),
  };
}

/**
 * V4-180 — un PNJ lance-t-il ce sort sur cette cible ? Le filtre de type du
 * sort (Domination de bête, Immobilisation de personne) doit la laisser
 * passer. À la table, un type inconnu ne refuse rien (le MJ tranche) ; ici, le
 * moteur décide pour le PNJ : sans type connu, il ne parie pas son sort.
 */
export function sortPermisSurLaCible(filtre: TargetRestriction | null | undefined, typeDeLaCible: string | null): boolean {
  if (!filtre) return true;
  const filtreDeType = (filtre.creature_types?.length ?? 0) > 0 || (filtre.exclude_creature_types?.length ?? 0) > 0;
  if (!filtreDeType) return true;
  if (typeDeLaCible === null) return false;
  return filtreDeCible({ ...(filtre.creature_types ? { creature_types: filtre.creature_types } : {}), ...(filtre.exclude_creature_types ? { exclude_creature_types: filtre.exclude_creature_types } : {}) }, { creatureType: typeDeLaCible, conditionImmunities: [] }).ok;
}
