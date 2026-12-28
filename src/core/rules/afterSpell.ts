import type { ActivationBlockData, SpellCastTrigger } from "../schemas/rule-blocks/playable";
import { SPELL_SCHOOLS, type SpellSchool } from "../schemas/rule-blocks/spellBlocks";

/**
 * V3.1-205 — les utilisations qu'une fiche propose juste après un sort lancé
 * (Magie envoûtante : « aussitôt après avoir lancé un sort d'Enchantement ou
 * d'Illusion par un emplacement de sort »). Pur. Ce n'est qu'une proposition :
 * l'utilisation passe ensuite par la route d'activation, comme au clic, qui
 * vérifie coût et ressources (règle 8 : rien ne se décide ici).
 */
export interface CastSpellInfo {
  /** L'école du sort (`spell_casting.school`, « Enchantment » ou sa traduction « Enchantement ») ; `null` si inconnue. */
  school: string | null;
  /** Le niveau de l'emplacement dépensé ; 0 : sort mineur, aucun emplacement. */
  slotLevel: number;
  /** V4-197 : le sort rend des points de vie ; absent : non. */
  heals?: boolean;
  /** V4-197 : les listes de classes du sort (`spell_casting.classes`) ; absentes, un filtre de liste refuse. */
  classLists?: readonly string[];
  /** V4-197 (Foulée des fées) : la clé du sort ; absente, un filtre de sorts refuse. */
  spellKey?: string;
  /** V4-197 (Magie envoûtante) : le sort se lance par l'action ; absent : non (un filtre d'action refuse). */
  castByAction?: boolean;
  /** V4-197 (Âme radiante) : les types des dégâts du sort (`radiant`) ; absents, un filtre de types refuse. */
  damageTypes?: readonly string[];
}

/** Les écoles telles que les traductions françaises les écrivent (`ruleset_entry_translations`), vers leur nom anglais. */
const ECOLES_TRADUITES: Readonly<Record<string, SpellSchool>> = {
  abjuration: "Abjuration",
  invocation: "Conjuration",
  divination: "Divination",
  enchantement: "Enchantment",
  evocation: "Evocation",
  illusion: "Illusion",
  necromancie: "Necromancy",
  transmutation: "Transmutation",
};

const sansAccents = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** L'école canonique d'un sort, qu'elle soit lue en anglais (« Enchantment ») ou en français (« Enchantement ») ; `null` sinon. */
export function canonicalSchool(school: string | null): SpellSchool | null {
  if (!school) return null;
  const s = sansAccents(school.trim());
  return SPELL_SCHOOLS.find((e) => e.toLowerCase() === s) ?? ECOLES_TRADUITES[s] ?? null;
}

export function spellCastMatches(trigger: SpellCastTrigger, cast: CastSpellInfo): boolean {
  if (trigger.with_slot && cast.slotLevel <= 0) return false;
  if (trigger.cantrip && cast.slotLevel !== 0) return false;
  if (trigger.heals && cast.heals !== true) return false;
  if (trigger.class_list && !(cast.classLists ?? []).includes(trigger.class_list)) return false;
  if (trigger.spells && (cast.spellKey === undefined || !trigger.spells.includes(cast.spellKey))) return false;
  if (trigger.action_cast && cast.castByAction !== true) return false;
  if (trigger.damage_types && !(cast.damageTypes ?? []).some((t) => trigger.damage_types!.includes(t.toLowerCase()))) return false;
  if (!trigger.schools) return true;
  const ecole = canonicalSchool(cast.school);
  return ecole !== null && trigger.schools.includes(ecole);
}

export interface SpellCastProposal {
  ruleKey: string;
  activationId: string;
  label: string;
  featureLabel: string;
  /** V4-197 (Coupe de vie) : l'utilisation suit un sort de soin (`heals`) ; elle se joue d'office en solo. */
  apresUnSoin?: true;
  /** V4-197 (Bouffée de Sorcellerie sauvage) : jouée d'office en solo après tout sort qui lui convient (`automatic`). */
  dOffice?: true;
  /** V4-197 (esquisse A) : elle vise une créature, à `porteeM` mètres au plus (absente : sans limite connue). */
  cible?: { porteeM: number | null; soiFauteDeCible: boolean };
}

export function proposalsAfterSpell(
  features: readonly { key: string; label: string; activation?: ActivationBlockData }[],
  cast: CastSpellInfo
): SpellCastProposal[] {
  const out: SpellCastProposal[] = [];
  for (const f of features) {
    for (const a of f.activation?.activations ?? []) {
      if (a.trigger?.on !== "spell_cast" || !spellCastMatches(a.trigger, cast)) continue;
      // V4-197 : une cible tirée au hasard ne se choisit pas.
      const visee = a.targets.kind === "creature" && a.targets.random !== true ? { cible: { porteeM: a.targets.range?.value ?? null, soiFauteDeCible: a.targets.self_if_none === true } } : {};
      out.push({ ruleKey: f.key, activationId: a.id, label: a.label.fr ?? a.label.en ?? a.id, featureLabel: f.label, ...(a.trigger.heals ? { apresUnSoin: true as const } : {}), ...(a.trigger.automatic ? { dOffice: true as const } : {}), ...visee });
    }
  }
  return out;
}

/** Une créature du combat vue par la bande après un sort : sa ligne, son nom, son camp vu de la lanceuse, sa place (mètres). */
export interface CreatureAPortee {
  id: string;
  label: string;
  camp: "ally" | "enemy";
  pos: { x: number; y: number } | null;
}

/**
 * V4-197 (Coupe de vie, esquisse A) — les cibles proposées en pastilles sous la bande : la lanceuse d'abord, puis ses
 * alliés, puis les autres, à `porteeM` mètres au plus d'elle. Sans plan (elle n'a pas de place), toutes ; avec un
 * plan, une créature non posée est écartée. Pur : le serveur vérifie encore la portée à l'activation.
 */
export function ciblesDeLaSuite(creatures: readonly CreatureAPortee[], acteurId: string | null, porteeM: number | null): CreatureAPortee[] {
  const moi = creatures.find((c) => c.id === acteurId) ?? null;
  const autres = creatures.filter((c) => c.id !== acteurId);
  const aPortee = moi?.pos && porteeM !== null ? autres.filter((c) => c.pos !== null && Math.hypot(c.pos.x - moi.pos!.x, c.pos.y - moi.pos!.y) <= porteeM) : autres;
  return [...(moi ? [moi] : []), ...aPortee.filter((c) => c.camp === "ally"), ...aPortee.filter((c) => c.camp !== "ally")];
}

const motsDe = (s: string) => sansAccents(s).split(/[^a-z0-9]+/).filter((m) => m.length >= 4);

/**
 * V4-197 (Foulée des fées) — en solo, la suite d'un sort que la phrase choisit (« foulée brumeuse, provocatrice ») :
 * chaque libellé compte ses mots (4 lettres ou plus) présents dans la phrase, hors ceux que toutes les suites partagent
 * (« foulée ») ; la plus haute l'emporte, à égalité la plus courte. Aucun mot : aucune suite (le sort se joue seul). Pur.
 */
export function suiteNommeeDansLaPhrase<T extends { label: string }>(texte: string, suites: readonly T[]): T | null {
  const phrase = new Set(motsDe(texte));
  const listes = suites.map((s) => motsDe(s.label));
  const communs = new Set(suites.length > 1 ? (listes[0] ?? []).filter((m) => listes.every((l) => l.includes(m))) : []);
  let meilleure: { suite: T; score: number } | null = null;
  for (const [i, suite] of suites.entries()) {
    const score = new Set(listes[i]!.filter((m) => !communs.has(m) && phrase.has(m))).size;
    if (score === 0) continue;
    if (!meilleure || score > meilleure.score || (score === meilleure.score && suite.label.length < meilleure.suite.label.length)) meilleure = { suite, score };
  }
  return meilleure?.suite ?? null;
}
