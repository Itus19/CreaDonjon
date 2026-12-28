import type { FormulaNode } from "../formula";
/**
 * V4-134 — l'ensorceleur complet, niveaux 1 à 20, Sorcellerie draconique
 * comprise (SRD 5.2.1). Ce que le moteur tranche pour la Métamagie, la Source
 * de magie et la Restauration ensorcelée. Le solo et la table appellent ces
 * fonctions ; les dés viennent du serveur (règle 8). Pur.
 */

export const INNATE_SORCERY = "sorcerer-innate-sorcery";
export const FONT_OF_MAGIC = "sorcerer-font-of-magic";
export const METAMAGIC = "sorcerer-metamagic";
export const SORCEROUS_RESTORATION = "sorcerer-sorcerous-restoration";
export const SORCERY_INCARNATE = "sorcerer-sorcery-incarnate";
export const ARCANE_APOTHEOSIS = "sorcerer-arcane-apotheosis";

/** La ressource des points de sorcellerie (`runtime_state.resources`, déclarée par Source de magie). */
export const SORCERY_POINTS = "sorcery-points";
/** L'effet qui dure de la Sorcellerie innée (`playable-2024.json`). */
export const INNATE_SORCERY_EFFECT = "innate-sorcery";
/** Le compteur de la Restauration ensorcelée (une fois par repos long). */
export const RESTORATION_RESOURCE = "restauration-ensorcelee";
/** Les emplacements créés par Source de magie, par niveau, qui disparaissent au repos long (`runtime_state.resources`). */
export const CREATED_SLOT_PREFIX = "emplacement-cree:";

export type MetamagieId =
  | "careful"
  | "distant"
  | "empowered"
  | "extended"
  | "heightened"
  | "quickened"
  | "seeking"
  | "subtle"
  | "transmuted"
  | "twinned";

export interface Metamagie {
  id: MetamagieId;
  /** Le nom français du SRD 5.2.1. */
  nom: string;
  cout: number;
}

export const METAMAGIES: readonly Metamagie[] = [
  { id: "careful", nom: "Sort prudent", cout: 1 },
  { id: "distant", nom: "Sort distant", cout: 1 },
  { id: "empowered", nom: "Sort renforcé", cout: 1 },
  { id: "extended", nom: "Sort étendu", cout: 1 },
  { id: "heightened", nom: "Sort intensifié", cout: 2 },
  { id: "quickened", nom: "Sort accéléré", cout: 2 },
  { id: "seeking", nom: "Sort ciblé", cout: 1 },
  { id: "subtle", nom: "Sort subtil", cout: 1 },
  { id: "transmuted", nom: "Sort transmuté", cout: 1 },
  { id: "twinned", nom: "Sort jumelé", cout: 1 },
];

export function metamagie(id: MetamagieId): Metamagie {
  const m = METAMAGIES.find((x) => x.id === id);
  if (!m) throw new Error(`Métamagie inconnue : ${id}`);
  return m;
}

/** Le nombre d'options connues : 2 au niveau 2, 4 au niveau 10, 6 au niveau 17. */
export function optionsDeMetamagieConnues(niveau: number): number {
  return niveau >= 17 ? 6 : niveau >= 10 ? 4 : niveau >= 2 ? 2 : 0;
}

function sansAccents(texte: string): string {
  return texte.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Les mots qui nomment chaque option dans une phrase (adjectif accordé ou verbe). */
const MOTS: Record<MetamagieId, RegExp> = {
  careful: /\bprudent(e|s|es)?\b|\bprudemment\b/,
  distant: /\bdistant(e|s|es)?\b|\bdistance doublee\b|\bportee doublee\b/,
  empowered: /\brenforce(e|s|es)?\b|\bje renforce\b/,
  extended: /\betendu(e|s|es)?\b|\bprolonge(e|s|es)?\b|\bduree doublee\b/,
  heightened: /\bintensifi(e|ee|es|ees)\b|\bj'intensifie\b/,
  quickened: /\baccelere(e|s|es)?\b|\bj'accelere\b/,
  // « ciblé » se lit avec son accent (`CIBLE_ACCENTUE`) : sans lui, c'est le nom « cible ».
  seeking: /\bsort cible\b|\bje cible mieux\b/,
  subtle: /\bsubtil(e|s|es)?\b|\bsubtilement\b|\ben silence\b/,
  transmuted: /\btransmute(e|s|es)?\b/,
  twinned: /\bjumele(e|s|es)?\b|\bje jumelle\b/,
};

const CIBLE_ACCENTUE = /ciblée?s?(?!\p{L})/u;

/** Les options que la phrase nomme, triées par identifiant (« boule de feu accélérée », « trait de feu ciblé »). */
export function metamagiesDansLaPhrase(texte: string): MetamagieId[] {
  const t = sansAccents(texte);
  const brut = texte.toLowerCase();
  return METAMAGIES.map((m) => m.id).filter((id) => MOTS[id].test(t) || (id === "seeking" && CIBLE_ACCENTUE.test(brut)));
}

/** Ce que la Métamagie lit d'un sort (fiche du sort, V4-55). */
export interface FaitsDuSort {
  genre: string;
  /** La portée en mètres ; 0 pour personnelle ou contact. */
  rangeM: number;
  touch: boolean;
  damage: boolean;
  damageTypes: readonly string[];
  durationRounds: number | null;
  /** Le temps d'incantation : `action`, `bonus`, `reaction`, ou plus long. */
  castingAction: string;
  components: readonly string[];
  /** Le sort gagne une cible par niveau d'emplacement au-dessus du sien (Charme-personne, Immobilisation de personne). */
  upcastAddsTarget: boolean;
}

/** Les types d'énergie que Sort transmuté échange. */
export const TYPES_TRANSMUTABLES = ["acid", "cold", "fire", "lightning", "poison", "thunder"] as const;

/** L'option s'applique-t-elle à ce sort ? Les conditions du texte de chaque option. */
export function metamagieApplicable(id: MetamagieId, s: FaitsDuSort): boolean {
  switch (id) {
    case "careful":
    case "heightened":
      return s.genre === "save";
    case "seeking":
      return s.genre === "attack";
    case "empowered":
      return s.damage;
    case "transmuted":
      return s.damage && s.damageTypes.some((t) => (TYPES_TRANSMUTABLES as readonly string[]).includes(t));
    case "quickened":
      return s.castingAction === "action";
    case "extended":
      return s.durationRounds !== null && s.durationRounds >= 10;
    case "distant":
      return s.touch || s.rangeM >= 1.5;
    case "subtle":
      return s.components.includes("V") || s.components.includes("S");
    case "twinned":
      return s.upcastAddsTarget;
  }
}

/** Une option par sort ; deux sous la Sorcellerie innée quand la Sorcellerie incarnée est acquise. */
export function metamagiesMax(p: { innee: boolean; incarnee: boolean }): number {
  return p.innee && p.incarnee ? 2 : 1;
}

/**
 * Le coût en points des options choisies. Apothéose arcanique : sous la
 * Sorcellerie innée, une option par tour ne coûte rien ; le moteur offre la
 * plus chère.
 */
export function coutDesMetamagies(ids: readonly MetamagieId[], p: { apotheoseDisponible: boolean }): { points: number; gratuite: MetamagieId | null } {
  const tries = [...ids].sort((a, b) => metamagie(b).cout - metamagie(a).cout);
  const gratuite = p.apotheoseDisponible ? (tries[0] ?? null) : null;
  const points = tries.reduce((s, id) => s + (id === gratuite ? 0 : metamagie(id).cout), 0);
  return { points, gratuite };
}

/** Convertir un emplacement : autant de points que son niveau (sans action). */
export function pointsDUnEmplacement(niveau: number): number {
  return Math.max(0, niveau);
}

/** La table « Créer des emplacements de sort » : coût en points et niveau d'ensorceleur minimum. */
const CREATION: Record<number, { cout: number; min: number }> = {
  1: { cout: 2, min: 2 },
  2: { cout: 3, min: 3 },
  3: { cout: 5, min: 5 },
  4: { cout: 6, min: 7 },
  5: { cout: 7, min: 9 },
};

export function creationEmplacement(p: {
  niveau: number;
  niveauEnsorceleur: number;
  points: number;
}): { ok: true; cout: number } | { ok: false; raison: "niveau_trop_haut" | "niveau_insuffisant" | "points_insuffisants" } {
  const ligne = CREATION[p.niveau];
  if (!ligne) return { ok: false, raison: "niveau_trop_haut" };
  if (p.niveauEnsorceleur < ligne.min) return { ok: false, raison: "niveau_insuffisant" };
  if (p.points < ligne.cout) return { ok: false, raison: "points_insuffisants" };
  return { ok: true, cout: ligne.cout };
}

const NOMBRES: Record<string, number> = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9 };
function niveauNomme(t: string): number | null {
  const m = /niveau (\d|un|deux|trois|quatre|cinq|six|sept|huit|neuf)\b/.exec(t);
  if (!m) return null;
  return /\d/.test(m[1]) ? Number(m[1]) : (NOMBRES[m[1]] ?? null);
}

/** « je convertis un emplacement du niveau 2 en points » : le niveau de l'emplacement converti, 0 quand la phrase n'en nomme aucun, null quand elle ne demande rien. */
export function conversionDemandee(texte: string): number | null {
  const t = sansAccents(texte);
  if (!/\b(convertis|convertir|je change|transforme|transformer)\b[^.]*\bemplacement\b[^.]*\bpoints?\b/.test(t) && !/\bemplacement\b[^.]*\ben points?\b/.test(t)) return null;
  return niveauNomme(t) ?? 0;
}

/** « je crée un emplacement du niveau 3 », « je transforme mes points en un emplacement » : le niveau voulu, 0 sans niveau nommé, null quand la phrase ne demande rien. */
export function creationDemandee(texte: string): number | null {
  const t = sansAccents(texte);
  if (!/\b(cree|creer|forge|forger)\b[^.]*\bemplacement\b/.test(t) && !/\bpoints?\b[^.]*\ben (un )?emplacement\b/.test(t)) return null;
  return niveauNomme(t) ?? 0;
}

/** La phrase demande-t-elle la Restauration ensorcelée ? */
export function restaurationDemandee(texte: string): boolean {
  return /\brestauration ensorcelee\b|\brecupere[rs]? (mes|des) points de sorcellerie\b/.test(sansAccents(texte));
}

/** Restauration ensorcelée : au plus la moitié du niveau d'ensorceleur (arrondie à l'inférieur), sans dépasser ce qui a été dépensé. */
export function restaurationEnsorcelee(p: { niveau: number; depenses: number }): number {
  return Math.max(0, Math.min(Math.floor(p.niveau / 2), p.depenses));
}

/**
 * Sort renforcé : les dés de dégâts à relancer, au plus le modificateur de
 * Charisme (1 au moins). Le moteur relance les plus faibles, et seulement ceux
 * sous la moyenne du dé (le nouveau résultat s'impose). Rend leurs positions.
 */
export function relancesRenforcees(des: readonly { value: number; faces: number }[], modCharisme: number): number[] {
  const max = Math.max(1, modCharisme);
  return des
    .map((d, i) => ({ i, d }))
    .filter(({ d }) => d.value < (d.faces + 1) / 2)
    .sort((a, b) => a.d.value - b.d.value || a.i - b.i)
    .slice(0, max)
    .map(({ i }) => i)
    .sort((a, b) => a - b);
}

const TYPES_FR: Record<(typeof TYPES_TRANSMUTABLES)[number], RegExp> = {
  acid: /\bacide\b/,
  cold: /\bfroid\b|\bglace\b/,
  fire: /\bfeu\b/,
  lightning: /\bfoudre\b|\belectri/,
  poison: /\bpoison\b/,
  thunder: /\btonnerre\b/,
};

/** Sort transmuté : le type nommé après « transmuté(e) en » ; null s'il n'y en a pas. */
export function typeTransmuteDansLaPhrase(texte: string): (typeof TYPES_TRANSMUTABLES)[number] | null {
  const t = sansAccents(texte);
  const m = /\btransmute(e|s|es)? (en|vers|par) ([a-z' ]+)/.exec(t);
  if (!m) return null;
  return TYPES_TRANSMUTABLES.find((type) => TYPES_FR[type].test(m[3])) ?? null;
}

/** Sorcellerie incarnée : la Sorcellerie innée pour 2 points, seulement quand ses usages sont épuisés. */
export function incarneePermise(p: { usagesInnee: number; maxInnee: number }): boolean {
  return p.usagesInnee >= p.maxInnee;
}

/** Les clés de choix de la Métamagie (`choices-2024.json`, `sorcerer-metamagic`). */
export const METAMAGIC_CHOICE_KEYS = ["sorcerer-metamagic.options", "sorcerer-metamagic.options-10", "sorcerer-metamagic.options-17"] as const;

/** Les options que l'ensorceleur a choisies, triées, sans valeur inconnue. */
export function metamagiesConnues(choix: Readonly<Record<string, unknown>>): MetamagieId[] {
  const ids = new Set(METAMAGIES.map((m) => m.id) as string[]);
  const lues = METAMAGIC_CHOICE_KEYS.flatMap((k) => (Array.isArray(choix[k]) ? (choix[k] as unknown[]) : [])).filter((v): v is MetamagieId => typeof v === "string" && ids.has(v));
  return [...new Set(lues)].sort();
}

export type RefusMetamagie = { ok: false; raison: "inconnue" | "inapplicable"; id: MetamagieId } | { ok: false; raison: "trop" | "points" };

/** Les options demandées pour un sort : connues, applicables, pas plus que permis, et payables. */
export function validerMetamagie(p: {
  demandees: readonly MetamagieId[];
  connues: readonly MetamagieId[];
  faits: FaitsDuSort;
  innee: boolean;
  incarnee: boolean;
  points: number;
  apotheoseDisponible: boolean;
}): { ok: true; ids: MetamagieId[]; points: number; gratuite: MetamagieId | null } | RefusMetamagie {
  const ids = [...new Set(p.demandees)].sort();
  if (ids.length === 0) return { ok: true, ids: [], points: 0, gratuite: null };
  for (const id of ids) {
    if (!p.connues.includes(id)) return { ok: false, raison: "inconnue", id };
    if (!metamagieApplicable(id, p.faits)) return { ok: false, raison: "inapplicable", id };
  }
  if (ids.length > metamagiesMax({ innee: p.innee, incarnee: p.incarnee })) return { ok: false, raison: "trop" };
  const cout = coutDesMetamagies(ids, { apotheoseDisponible: p.apotheoseDisponible && p.innee });
  if (cout.points > p.points) return { ok: false, raison: "points" };
  return { ok: true, ids, points: cout.points, gratuite: cout.gratuite };
}

/** Un Rng qui garde chaque dé tiré (valeur de 1 à faces), pour le rejouer (Sort renforcé). */
export function rngEnregistreur(source: { nextInt(max: number): number }): { nextInt(max: number): number; des: { value: number; faces: number }[] } {
  const des: { value: number; faces: number }[] = [];
  return {
    des,
    nextInt(max: number) {
      const v = source.nextInt(max);
      des.push({ value: v + 1, faces: max });
      return v;
    },
  };
}

/** Rejoue les dés gardés dans le même ordre ; ceux des positions `relancer` sont tirés de nouveau par `source`. */
export function rngRejoue(des: readonly { value: number; faces: number }[], relancer: ReadonlySet<number>, source: { nextInt(max: number): number }): { nextInt(max: number): number } {
  let i = 0;
  return {
    nextInt(max: number) {
      const k = i++;
      const garde = des[k];
      if (!garde || relancer.has(k) || garde.faces !== max) return source.nextInt(max);
      return garde.value - 1;
    },
  };
}

/**
 * Sort jumelé : les sorts du SRD dont la montée en puissance ajoute une cible
 * par niveau d'emplacement (« une créature supplémentaire »), relevés dans le
 * texte des sorts le 10 décembre 2026.
 */
export const SORTS_JUMELABLES: readonly string[] = [
  "bane", "banishment", "bless", "blindness-deafness", "charm-monster", "charm-person", "command", "enhance-ability", "fly", "heroism", "hold-monster", "hold-person", "invisibility", "longstrider",
];

/** Les faits que la Métamagie lit, d'après la fiche du sort (`spell_casting`) et le résumé de ses effets (`spellSummary`). */
export function faitsDuSort(p: {
  spellKey: string;
  casting: {
    casting_time: { unit: string; amount: number };
    range: { kind: string; value?: number };
    duration: { unit: string; amount?: number };
    components: readonly string[];
  };
  summary: { genre: string; formula: unknown; damageType: string | undefined; damageTypeChoices: readonly string[] | null };
}): FaitsDuSort {
  const d = p.casting.duration;
  const parUnite: Record<string, number> = { round: 1, minute: 10, hour: 600, day: 14400 };
  const durationRounds = parUnite[d.unit] !== undefined && d.amount !== undefined ? d.amount * parUnite[d.unit]! : null;
  const damage = p.summary.formula !== null && (p.summary.genre === "attack" || p.summary.genre === "save" || p.summary.genre === "damage");
  const types = [...new Set([...(p.summary.damageType ? [p.summary.damageType] : []), ...(p.summary.damageTypeChoices ?? [])])];
  const unite = p.casting.casting_time.unit;
  return {
    genre: p.summary.genre,
    rangeM: p.casting.range.kind === "distance" ? (p.casting.range.value ?? 0) : 0,
    touch: p.casting.range.kind === "touch",
    damage,
    damageTypes: damage ? types : [],
    durationRounds,
    castingAction: unite === "bonus_action" ? "bonus" : unite,
    components: [...p.casting.components],
    upcastAddsTarget: SORTS_JUMELABLES.includes(p.spellKey),
  };
}

/** Sort intensifié : le désavantage au premier jet de sauvegarde de la cible, combiné à ce que ses états imposent déjà. */
export function avecDesavantage(selon: "fail" | "advantage" | "disadvantage" | "normal" | null): "fail" | "disadvantage" | "normal" {
  if (selon === "fail") return "fail";
  return selon === "advantage" ? "normal" : "disadvantage";
}

/** Sort prudent : au plus le modificateur de Charisme (1 au moins) créatures choisies, les premières nommées. */
export function protegesPrudent(choisies: readonly string[], modCharisme: number): string[] {
  return [...new Set(choisies)].slice(0, Math.max(1, modCharisme));
}

/**
 * Source de magie — convertir un emplacement en points (sans action). Les
 * points dépensés baissent d'autant (le maximum de la table ne se dépasse
 * pas) ; refusé sans emplacement libre ou quand rien n'a été dépensé.
 */
export function convertirEmplacement(p: {
  niveau: number;
  emplacementsUtilises: number;
  emplacementsMax: number;
  pointsUtilises: number;
  pointsMax: number;
}): { ok: true; emplacementsUtilises: number; pointsUtilises: number; gagnes: number } | { ok: false; raison: "aucun_emplacement" | "points_au_maximum" } {
  if (p.niveau < 1 || p.emplacementsUtilises >= p.emplacementsMax) return { ok: false, raison: "aucun_emplacement" };
  const gagnes = Math.min(pointsDUnEmplacement(p.niveau), Math.max(0, p.pointsUtilises));
  if (gagnes <= 0 || p.pointsMax <= 0) return { ok: false, raison: "points_au_maximum" };
  return { ok: true, emplacementsUtilises: p.emplacementsUtilises + 1, pointsUtilises: p.pointsUtilises - gagnes, gagnes };
}

/**
 * Source de magie — créer un emplacement (action Bonus). Un emplacement créé
 * se note en baissant le compte des emplacements dépensés de ce niveau, sous
 * zéro au besoin : le repos long remet ce compte à zéro, et l'emplacement
 * créé disparaît avec lui, comme le dit la règle.
 */
export function creerEmplacement(p: {
  niveau: number;
  niveauEnsorceleur: number;
  emplacementsUtilises: number;
  pointsUtilises: number;
  pointsMax: number;
}): { ok: true; emplacementsUtilises: number; pointsUtilises: number; cout: number } | { ok: false; raison: "niveau_trop_haut" | "niveau_insuffisant" | "points_insuffisants" } {
  const c = creationEmplacement({ niveau: p.niveau, niveauEnsorceleur: p.niveauEnsorceleur, points: Math.max(0, p.pointsMax - p.pointsUtilises) });
  if (!c.ok) return c;
  return { ok: true, emplacementsUtilises: p.emplacementsUtilises - 1, pointsUtilises: p.pointsUtilises + c.cout, cout: c.cout };
}

/** Compagnon draconique (Sorcellerie draconique 18) : Convocation de dragon, sans composante matérielle. */
export const DRAGON_COMPANION = "draconic-sorcery-dragon-companion";
export const SUMMON_DRAGON = "summon-dragon";
/** Sans Concentration, le sort dure 1 minute (10 rounds). */
export const DUREE_SANS_CONCENTRATION = 10;

/**
 * Le Compagnon draconique permet-il ce lancer sans Concentration ? V4-197 (Asservissement) : ou une aptitude de la fiche
 * qui porte le modificateur `spell_no_concentration.<clé du sort>` (`modifiers` : ceux des aptitudes, s'ils sont lus).
 */
export function sansConcentrationPermise(p: { spellKey: string; aptitudes: readonly string[]; modifiers?: readonly { target: string; value?: unknown }[] }): boolean {
  if (p.spellKey === SUMMON_DRAGON && p.aptitudes.includes(DRAGON_COMPANION)) return true;
  return (p.modifiers ?? []).some((m) => m.target === `spell_no_concentration.${p.spellKey}` && m.value !== 0 && m.value !== false);
}

/** « sans concentration », « sans me concentrer » dans la phrase. */
export function sansConcentrationDemandee(texte: string): boolean {
  return /\bsans (concentration|me concentrer|se concentrer)\b/.test(sansAccents(texte));
}

/** V4-197 (Sorcellerie psionique) : la phrase paie-t-elle le sort par les points de sorcellerie (« par la sorcellerie ») ? */
export function sorcellerieAuLieuDEmplacement(texte: string): boolean {
  return /\b(avec|par|en depensant) (mes |des |les )?points? de sorcellerie\b|\bpar (la|ma) sorcellerie\b/.test(sansAccents(texte));
}

/** V4-197 (Créatures fantasmagoriques) : la phrase demande-t-elle la version Illusion, sans emplacement (« en illusion ») ? */
export function illusionAuLieuDEmplacement(texte: string): boolean {
  return /\b(en|version|sous forme d'?) ?illusion\b|\bfantasmagorique|\bspectral/.test(sansAccents(texte));
}

/** Une aptitude qui offre une option de lancement (forme lue : seulement ce dont le solo a besoin). */
export interface AptitudeAOptions {
  key: string;
  activation?: { activations: readonly { cast_options?: readonly { id: string; only_spells?: readonly string[]; replaces_slot?: true; no_components?: true; summon_hp?: "half"; cost: { resources: readonly { key: string; amount?: FormulaNode }[] } }[] }[] } | null;
}

/**
 * V4-197 (Sorcellerie psionique) — l'option de lancement qui paie CE sort à la place de son emplacement (ses ressources,
 * au niveau du sort), ou `null`. La première trouvée l'emporte.
 */
export function optionQuiRemplaceLEmplacement(
  features: readonly AptitudeAOptions[],
  spellKey: string,
): { ruleKey: string; optionId: string; ressource: string; sansComposantes: boolean; montant?: FormulaNode; moitieDesPv?: true } | null {
  for (const f of features) {
    for (const a of f.activation?.activations ?? []) {
      for (const o of a.cast_options ?? []) {
        if (!o.replaces_slot || (o.only_spells && !o.only_spells.includes(spellKey))) continue;
        const ressource = o.cost.resources[0]?.key;
        const montant = o.cost.resources[0]?.amount;
        if (ressource) return { ruleKey: f.key, optionId: o.id, ressource, sansComposantes: o.no_components === true, ...(montant ? { montant } : {}), ...(o.summon_hp === "half" ? { moitieDesPv: true as const } : {}) };
      }
    }
  }
  return null;
}
