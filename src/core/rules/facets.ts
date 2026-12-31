import type { StatblockBlockData } from "../schemas/blocks/statblock";
import type { InventoryBlockData } from "../schemas/blocks/inventory";
import type { BlockAbility } from "../schemas/blocks/abilities";
import { z } from "zod";
import { zBlockReference, type BlockReference } from "../schemas/blocks/reference";
import { bourseEnMots } from "./ficheDecouverte";
import { isPsycheFacet } from "../psyche/psycheDecouverte";
import { regenerationDesTraits } from "./legendaires";
import { defensesEnMots, faiblessesEnMots } from "./reveler";
import { estIncantation, FACETTE_MAGIE, incantationDuPnj, sortsReconnus } from "./npcSpells";

/**
 * V3.2-49 (ADR 0118) — Les facettes d'un PNJ et la vue joueur.
 *
 * Une facette est un détail qu'on découvre séparément : une caractéristique
 * (`ability:str`), la CA (`ac`), les PV (`hp`), la vitesse (`speed`), une
 * action ou un trait par son rang (`action:0`, `trait:1`), un objet par son
 * identifiant (`item:pnj-1`), la bourse (`purse`), un signe distinctif
 * dissimulé par son paragraphe (`mark:<id>`, V3.2-81).
 * V3.2-64 : `speech`, la façon de parler du bloc `personality`, entendue.
 * V4-96 : `trap:<id>--<chose>`, ce qu'on a remarqué d'un piège d'un lieu (`pieges.ts`).
 * V4-47 : `law:<délit>`, la peine qu'une ville prévoit, apprise sur place (`worldgen/loi.ts`).
 * V4-87 : `edict:<famille>`, ce qu'une ville règle du commerce d'une denrée (`economie/politiques.ts`).
 * V4-43 : `taken:<id>`, un objet trouvé dans un lieu et déjà pris (`lieuxAventure.ts`).
 * V4-184 : `nature`, la vraie nature d'un métamorphe déguisé, percée (`deguisements.ts`).
 * V4-320 : `seen`, le moteur l'a déjà décrit ; `seen:<quoi>`, ce qu'on lui a déjà vu (`plume/premiereVue.ts`).
 *
 * La vue joueur se CONSTRUIT à partir des facettes découvertes, champ par
 * champ, plutôt que de retirer ce qui est caché : un champ ajouté plus tard
 * au bloc ne peut pas fuir par oubli (règle absolue 5).
 */

const ABILITY_KEYS: readonly BlockAbility[] = ["str", "dex", "con", "int", "wis", "cha"];
// V3.2-147 : `magic` (il sait lancer des sorts), `spell_seen:<clé>` (vu, pas reconnu), `spell:<clé>` (reconnu), `npcSpells.ts`.
/** V5-46 — ses faiblesses et ses défenses, reconnues par qui sait assez de son domaine. */
export const FACETTE_DEFENSES = "defenses";
const FACET_PATTERN = /^(?:ac|seen|defenses|hp|speed|purse|speech|magic|nature|(?:law|edict|custom):[a-z_]{1,32}|(?:spell|spell_seen):[a-z0-9-]{1,64}|ability:(?:str|dex|con|int|wis|cha)|(?:action|trait):\d{1,3}|(?:item|mark|trap|taken|seen):[A-Za-z0-9_-]{1,64})$/;

export function isFacetKey(value: string): boolean {
  // V3.2-63 : et les facettes de psyché (`pole:<clé>`, `aspiration:<id>`…, `psycheDecouverte.ts`).
  return FACET_PATTERN.test(value) || isPsycheFacet(value);
}

export interface PlayerStatblockView {
  abilities: Partial<Record<BlockAbility, number>>;
  ac?: number;
  hp?: number;
  speed?: string;
  actions: { name: string; text: string }[];
  traits: { name: string; text: string }[];
  /** V3.2-147 — il a été vu lancer un sort. Jamais le nom ni le niveau d'un sort vu sans être reconnu. */
  magic?: true;
  /** V3.2-147 — les clés des sorts de sa fiche que le personnage a reconnus. */
  spells?: string[];
  /** V5-46 — ce qui la blesse, ce qui ne la blesse pas, en mots ; vide : on sait qu'elle n'a rien de tel. */
  defenses?: string[];
}

export function playerViewOfStatblock(data: StatblockBlockData, known: ReadonlySet<string>): PlayerStatblockView {
  const abilities: Partial<Record<BlockAbility, number>> = {};
  for (const ability of ABILITY_KEYS) if (known.has(`ability:${ability}`)) abilities[ability] = data.abilities[ability];
  const view: PlayerStatblockView = {
    abilities,
    // V3.2-147 : l'action d'incantation ne se montre jamais telle quelle (elle nomme tous ses sorts) : la magie passe par `magic` et `spells`.
    actions: data.actions.filter((a, i) => known.has(`action:${i}`) && !estIncantation(a.name)).map((a) => ({ name: a.name, text: a.text })),
    traits: data.traits.filter((_, i) => known.has(`trait:${i}`)).map((t) => ({ name: t.name, text: t.text })),
  };
  if (known.has("ac")) view.ac = data.ac.value;
  if (known.has("hp")) view.hp = data.hp.value;
  if (known.has("speed")) view.speed = data.speed;
  if (known.has(FACETTE_MAGIE)) view.magic = true;
  if (known.has(FACETTE_DEFENSES)) {
    const d = data.defenses ?? {};
    view.defenses = [
      ...defensesEnMots({ immunites: d.damage_immunities ?? [], resistances: d.damage_resistances ?? [], vulnerabilites: d.damage_vulnerabilities ?? [], etats: d.condition_immunities ?? [] }),
      ...faiblessesEnMots({ dex: data.abilities.dex, wis: data.abilities.wis, regeneration: regenerationDesTraits(data.traits) }),
    ];
  }
  const siens = new Set(incantationDuPnj(data.actions)?.sorts.map((s) => s.key) ?? []);
  const reconnus = sortsReconnus(known).filter((k) => siens.has(k));
  if (reconnus.length > 0) view.spells = reconnus;
  return view;
}

/** Un objet vu : ni notes, ni drapeau « caché », ni poids saisi à la main. */
export type PlayerItemView = { id: string; qty: number; equipped: boolean } & ({ ref: BlockReference } | { label: string });

export interface PlayerInventoryView {
  items: PlayerItemView[];
  currency?: InventoryBlockData["currency"];
  /** V3.2-62 — la bourse découverte, dite en un mot (« maigre ») ; le montant exact reste dans `currency`. */
  purseWords?: string;
}

export function playerViewOfInventory(data: InventoryBlockData, known: ReadonlySet<string>): PlayerInventoryView {
  const items: PlayerItemView[] = data.items
    .filter((item) => known.has(`item:${item.id}`))
    .map((item) => {
      const common = { id: item.id, qty: item.qty, equipped: item.equipped === true };
      return "ref" in item ? { ...common, ref: item.ref } : { ...common, label: item.label };
    });
  if (!known.has("purse")) return { items };
  const c = data.currency;
  const purseWords = bourseEnMots(c.pp * 1000 + c.gp * 100 + c.ep * 50 + c.sp * 10 + c.cp);
  return { items, currency: data.currency, purseWords };
}

/** Les facettes qu'on découvre en voyant le PNJ : ce qu'il porte sans le cacher. */
export function seenAtAGlance(data: InventoryBlockData): string[] {
  return data.items.filter((item) => item.equipped === true && item.concealed !== true).map((item) => `item:${item.id}`);
}

/**
 * V3.2-87 — La vue joueur d'un PNJ telle que la base la rend
 * (`npc_player_view`, jeu à table) : même forme que `playerViewOfStatblock` et
 * `playerViewOfInventory`. Un objet Zod non strict retire tout champ inconnu :
 * même si la fonction SQL dérivait, rien d'autre ne partirait vers l'écran.
 * `null` : un refus de la base, ou une forme inattendue.
 */
const zNamedText = z.object({ name: z.string(), text: z.string() });
const zPlayerNpcView = z.object({
  sheet: z
    .object({
      abilities: z.object({ str: z.number(), dex: z.number(), con: z.number(), int: z.number(), wis: z.number(), cha: z.number() }).partial(),
      ac: z.number().optional(),
      hp: z.number().optional(),
      speed: z.string().optional(),
      actions: z.array(zNamedText),
      traits: z.array(zNamedText),
    })
    .nullable(),
  gear: z
    .object({
      items: z.array(
        z.union([
          z.object({ id: z.string(), qty: z.number(), equipped: z.boolean(), ref: zBlockReference }),
          z.object({ id: z.string(), qty: z.number(), equipped: z.boolean(), label: z.string() }),
        ])
      ),
      currency: z.object({ pp: z.number(), gp: z.number(), ep: z.number(), sp: z.number(), cp: z.number() }).optional(),
      purseWords: z.string().optional(),
    })
    .nullable(),
});

export function parseNpcPlayerView(raw: unknown): { sheet: PlayerStatblockView | null; gear: PlayerInventoryView | null } | null {
  const lu = zPlayerNpcView.safeParse(raw);
  return lu.success ? lu.data : null;
}
