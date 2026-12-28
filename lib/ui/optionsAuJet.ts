/**
 * V4-211 (ADR 0190) — les pastilles d'un jet, construites d'après les options que ses règles portent
 * (bloc `roll_options`), jamais d'après une classe. Pur, sans next-intl : l'appelant fournit ses textes.
 */
import { gestesPrisParLAction, jetsDArme, optionsDuJet, type OptionAuJet, type SortDuJet } from "@/src/core/rules/optionsAuJet";
import type { BotteEnPlus } from "@/src/core/rules/botteEnPlus";
import { TYPES_TRANSMUTABLES } from "@/src/core/rules/ensorceleur";
import type { RollGesture } from "@/src/core/schemas/rule-blocks/rollOptions";
import type { DemandeJetCible, GenreJetCible } from "@/lib/ui/initiative";
import { creaturesAutour, type CreatureDuCombat } from "@/lib/ui/creaturesAutour";
import type { PastilleDeJet } from "@/lib/ui/outilDes";

/** Les identifiants de pastille que `avecPastilles` (`jetCibleOutil.ts`) pose sur l'action du jet. */
export const PREFIXE_METAMAGIE = "mm:";
export const PASTILLE_SURCHARGE = "overchannel";
export const PASTILLE_EPARGNE = "spared";
export const PASTILLE_INTERVENTION = "divine-intervention";
export const PASTILLE_TEMERITE = "reckless";
export const PASTILLE_COUP_BRUTAL = "brutal";
export const PREFIXE_EFFET_BRUTAL = "brutal:";
export const PASTILLE_ARME_SACREE = "sacred";
export const PASTILLE_COUP_AU_BUT = "true-strike";
export const PASTILLE_COUP_AU_BUT_RADIANT = "true-strike:radiant";
/** V4-195 (Crosse des druides) : les dégâts de force, au choix à chaque coup. */
export const PASTILLE_CROSSE_FORCE = "shillelagh:force";
/** V4-197 (Rossée de racines) — la botte jouée en plus de celle de l'arme (`extra-mastery:push`, `extra-mastery:topple`). */
export const PREFIXE_BOTTE_EN_PLUS = "extra-mastery:";
/** V4-173 — la créature qui subit aussi la Marque, aux dégâts : `proie:<ligne>`. */
export const PREFIXE_PROIE = "proie:";
export const PASTILLE_FRAPPE_BONUS = "monk:bonus";
export const PASTILLE_DELUGE = "monk:flurry";
export const PREFIXE_TECHNIQUE = "monk-tech:";
/** Une option qui joue une activation de sa fiche : `opt:<fiche>#<option>`. */
export const PREFIXE_OPTION = "opt:";

/** La pastille d'un geste du moteur. `horde_breaker` n'en a pas : il ouvre une autre attaque sous le résultat. */
const PASTILLE_DU_GESTE: Record<Exclude<RollGesture, "horde_breaker">, string> = {
  reckless: PASTILLE_TEMERITE,
  brutal_strike: PASTILLE_COUP_BRUTAL,
  brutal_forceful: `${PREFIXE_EFFET_BRUTAL}forceful`,
  brutal_hamstring: `${PREFIXE_EFFET_BRUTAL}hamstring`,
  brutal_staggering: `${PREFIXE_EFFET_BRUTAL}staggering`,
  brutal_sundering: `${PREFIXE_EFFET_BRUTAL}sundering`,
  sacred_weapon: PASTILLE_ARME_SACREE,
  true_strike: PASTILLE_COUP_AU_BUT,
  true_strike_radiant: PASTILLE_COUP_AU_BUT_RADIANT,
  shillelagh_force: PASTILLE_CROSSE_FORCE,
  martial_arts_bonus: PASTILLE_FRAPPE_BONUS,
  flurry_of_blows: PASTILLE_DELUGE,
  stunning_strike: `${PREFIXE_TECHNIQUE}stunning`,
  open_hand_addle: `${PREFIXE_TECHNIQUE}addle`,
  open_hand_push: `${PREFIXE_TECHNIQUE}push`,
  open_hand_topple: `${PREFIXE_TECHNIQUE}topple`,
  quivering_palm: `${PREFIXE_TECHNIQUE}quivering`,
  superior_prey: PREFIXE_PROIE,
  overchannel: PASTILLE_SURCHARGE,
  sculpt_spell: PASTILLE_EPARGNE,
  divine_intervention: PASTILLE_INTERVENTION,
  metamagic_careful: `${PREFIXE_METAMAGIE}careful`,
  metamagic_distant: `${PREFIXE_METAMAGIE}distant`,
  metamagic_empowered: `${PREFIXE_METAMAGIE}empowered`,
  metamagic_extended: `${PREFIXE_METAMAGIE}extended`,
  metamagic_heightened: `${PREFIXE_METAMAGIE}heightened`,
  metamagic_quickened: `${PREFIXE_METAMAGIE}quickened`,
  metamagic_seeking: `${PREFIXE_METAMAGIE}seeking`,
  metamagic_subtle: `${PREFIXE_METAMAGIE}subtle`,
  metamagic_transmuted: `${PREFIXE_METAMAGIE}transmuted`,
};

/** Ces gestes demandent une arme en main : jamais à mains nues. */
const AVEC_UNE_ARME: readonly RollGesture[] = ["sacred_weapon", "true_strike", "true_strike_radiant", "shillelagh_force"];
/** Les frappes à mains nues en action Bonus : une fois le Déluge ouvert, la frappe suivante est déjà prise. */
const FRAPPE_EN_ACTION_BONUS: readonly RollGesture[] = ["martial_arts_bonus", "flurry_of_blows"];

export interface TextesDesOptions {
  locale: string;
  /** « Sort transmuté → feu · 1 pt ». */
  transmute: (type: (typeof TYPES_TRANSMUTABLES)[number]) => string;
  botte: (botte: BotteEnPlus) => { libelle: string; detail: string };
}

/** Une option des dégâts : sa pastille, et ce qu'il faut pour qu'elle se propose sur la touche. */
export interface OptionDesDegats {
  pastille: PastilleDeJet;
  /** Seulement après une frappe à mains nues. */
  mainsNues: boolean;
  /** Seulement si l'attaque a pris ce geste. */
  apres?: RollGesture;
  /** Une pastille par créature à cette distance de la cible, en mètres. */
  autourM?: number;
}

/** Une attaque de plus proposée sous le résultat, contre une créature à `rayonM` de la cible (Briseur de hordes). */
export interface OuvertureApres {
  titre: string;
  rayonM: number;
}

/** Ce que les règles proposent à une attaque d'arme : au jet, aux dégâts, puis sous le résultat. */
export interface OptionsDArme {
  pastilles: PastilleDeJet[];
  optionsDesDegats: OptionDesDegats[];
  optionApres?: OuvertureApres;
}

export interface OptionsDuPersonnage {
  /** Ses options, telles que ses règles les portent. */
  options: readonly OptionAuJet[];
  arme: (p?: { mainsNues?: boolean; /** Le Déluge est ouvert : la frappe suivante est déjà prise. */ frappePrise?: boolean }) => OptionsDArme;
  sort: (genre: GenreJetCible, sort: SortDuJet) => PastilleDeJet[];
  /** Le bouton de relance d'une attaque de sort ratée. */
  relance: (sort: SortDuJet) => string | undefined;
}

const geste = (o: OptionAuJet): RollGesture | null => (o.asks.kind === "gesture" ? o.asks.gesture : null);

export function optionsDuPersonnage(p: { options: readonly OptionAuJet[]; bottesEnPlus?: readonly BotteEnPlus[]; textes: TextesDesOptions }): OptionsDuPersonnage {
  const { options, textes } = p;
  const dire = (l: Readonly<Record<string, string>>): string => l[textes.locale] ?? l.fr ?? Object.values(l)[0] ?? "";

  function pastille(o: OptionAuJet): PastilleDeJet[] {
    const g = geste(o);
    if (g === "horde_breaker" || g === "metamagic_seeking") return [];
    const id = g === null ? `${PREFIXE_OPTION}${o.rule}#${o.id}` : PASTILLE_DU_GESTE[g];
    const detail = o.detail ? { detail: dire(o.detail) } : {};
    if (g === "metamagic_transmuted") return TYPES_TRANSMUTABLES.map((type) => ({ id: `${id}:${type}`, libelle: textes.transmute(type), ...detail }));
    return [{ id, libelle: dire(o.label), ...detail }];
  }
  /** Deux règles qui demandent le même geste (une classe maison, un multiclassage) n'en montrent qu'une. */
  const sansDouble = (l: readonly PastilleDeJet[]): PastilleDeJet[] => l.filter((x, i) => l.findIndex((y) => y.id === x.id) === i);

  return {
    options,
    arme: ({ mainsNues = false, frappePrise = false } = {}) => {
      const auJet = optionsDuJet(options, jetsDArme("attack", mainsNues)).filter((o) => {
        const g = geste(o);
        return g === null || !((mainsNues && AVEC_UNE_ARME.includes(g)) || (frappePrise && FRAPPE_EN_ACTION_BONUS.includes(g)));
      });
      const bottes = mainsNues ? [] : (p.bottesEnPlus ?? []).map((b) => ({ id: `${PREFIXE_BOTTE_EN_PLUS}${b}`, ...textes.botte(b) }));
      const apres = optionsDuJet(options, ["after_weapon_attack"])[0];
      return {
        pastilles: sansDouble([...auJet.flatMap(pastille), ...bottes]),
        optionsDesDegats: optionsDuJet(options, jetsDArme("damage", true)).flatMap((o) =>
          pastille(o).map((x) => ({
            pastille: x,
            mainsNues: !o.rolls.includes("weapon_damage"),
            ...(o.after !== undefined ? { apres: o.after } : {}),
            ...(o.other_creature_m !== undefined ? { autourM: o.other_creature_m } : {}),
          }))
        ),
        ...(apres?.other_creature_m !== undefined ? { optionApres: { titre: dire(apres.label), rayonM: apres.other_creature_m } } : {}),
      };
    },
    sort: (genre, sort) => (genre === "attack" || genre === "damage" ? [] : sansDouble(optionsDuJet(options, [genre], sort).flatMap(pastille))),
    relance: (sort) => {
      const o = optionsDuJet(options, ["spell_attack_missed"], sort).find((x) => geste(x) === "metamagic_seeking");
      return o ? dire(o.label) : undefined;
    },
  };
}

/** La tolérance d'arrondi des positions du plan (comme `rodeur.ts`). */
const TOLERANCE_M = 0.01;

/** Les pastilles des dégâts qui suivent une touche : celles que la frappe permet, une par créature proche quand l'option en désigne une. */
export function pastillesDesDegats(options: readonly OptionDesDegats[], action: DemandeJetCible["action"], creatures: readonly CreatureDuCombat[], cibleId: string): PastilleDeJet[] {
  if (action.kind !== "weapon") return [];
  const pris = gestesPrisParLAction(action);
  const permises = options.filter((o) => (!o.mainsNues || action.itemId === "unarmed") && (o.apres === undefined || pris.includes(o.apres)));
  const toutes = permises.flatMap((o): PastilleDeJet[] =>
    o.autourM === undefined
      ? [o.pastille]
      : creaturesAutour(creatures, cibleId, o.autourM + TOLERANCE_M).map((c, i) => ({
          id: `${o.pastille.id}${c.id}`,
          libelle: c.label,
          groupe: "proie",
          ...(i === 0 ? { titreGroupe: o.pastille.libelle } : {}),
        }))
  );
  return toutes.filter((x, i) => toutes.findIndex((y) => y.id === x.id) === i);
}

/** Les créatures qu'une attaque de plus peut viser autour de la cible. */
export function ciblesDeLOuverture(o: OuvertureApres, creatures: readonly CreatureDuCombat[], cibleId: string): CreatureDuCombat[] {
  return creaturesAutour(creatures, cibleId, o.rayonM + TOLERANCE_M);
}

/** Les options cochées qui jouent une activation (`opt:<fiche>#<option>`), telles que le serveur les attend (trois au plus). */
export function optionsCochees(pastilles: readonly string[]): { rule: string; option: string }[] {
  return pastilles.flatMap((x) => {
    if (!x.startsWith(PREFIXE_OPTION)) return [];
    const corps = x.slice(PREFIXE_OPTION.length);
    const i = corps.indexOf("#");
    return i > 0 && i < corps.length - 1 ? [{ rule: corps.slice(0, i), option: corps.slice(i + 1) }] : [];
  }).slice(0, 3);
}
