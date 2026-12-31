import { formatFormulaNode } from "@/src/core/formula";
import type { FormulaNode } from "@/src/core/formula/ast";
import { actionDeFiche, jeuDe } from "@/src/core/rules/actionDeCreature";
import { abilityName, usageDuNom as usageDuNomSur } from "@/src/core/rules/creatureRecharge";
import { multiattaqueEnNoms } from "@/src/core/rules/multiattaque";
import { estIncantation } from "@/src/core/rules/npcSpells";
import { vitessesDe, vitessesEnPhrase } from "@/src/core/rules/vitessesCreature";
import type { EffectNode } from "@/src/core/rules/triggers";
import type { CreatureActionPlay, CreatureUsage } from "@/src/core/schemas/rule-blocks/creatureBlocks";
import type { DangerDUneCreature } from "@/src/core/schemas/rule-blocks/blocks";
import type { ActionsBlockData, LegendaryActionsBlockData, StatBlockBlockData, TraitsBlockData } from "@/src/core/schemas/rule-blocks";
import { CONDITION_LABELS_FR, CREATURE_TYPE_LABELS_FR, SENSE_LABELS_FR, SIZE_LABELS_FR } from "@/src/i18n/fr";
import { alignmentLabel, conditionLabel, damageQualifierLabel, monsterSkillLabel, translateLanguagesText } from "./libellesCreature";

/**
 * V4-60 (esquisse E, choisie par l'auteur le 10 décembre) — ce que montre la
 * fiche de créature standard : la structure de l'esquisse A (puces d'identité,
 * chiffres, caractéristiques en tableau soigné, une carte par action groupée
 * par moment, actions légendaires en tableau) dans l'habit du bloc de stats
 * du livre (parchemin, serif). Ce module calcule la vue ; le composant
 * `FicheCreature` la dessine. Pur : aucun appel réseau.
 */

export interface Chiffre {
  /** « Touche », « DD », vide pour des dégâts. */
  libelle?: string;
  /** La valeur mise en avant (« +14 », « 1d10 + 8 », « 21 »). */
  valeur: string;
  /** Ce qui suit la valeur (« tranchants », « Dextérité », « moitié si réussi »). */
  suite?: string;
}

export interface CarteAction {
  cle: string;
  nom: string;
  /** « corps à corps 3 m », « à distance 24/96 m », « cône de 18 m ». */
  etiquette?: string;
  /** « recharge 5-6 », « 2 par jour », « coûte 2 ». */
  usage?: string;
  chiffres: Chiffre[];
  /** Le texte de la règle, toujours là ; montré d'emblée quand le moteur ne la joue pas. */
  texte: string;
  jouee: boolean;
  /** L'incantation d'une créature : ses sorts se lancent par le moteur (V4-127), sans briques sur la carte. */
  sorts?: boolean;
  /** Les jets que la carte propose (lancés par le serveur, règle 8) : toucher, dégâts. */
  jets: { libelle: string; formule: string }[];
}

export interface VueCreature {
  puces: { texte: string; or?: boolean }[];
  ca: number;
  pv: { valeur: number; des: string };
  vitesse: string;
  maitrise: number;
  /** Lignes du tableau soigné : valeur (ligne de base, en or), modificateur, sauvegarde si la fiche en a. */
  caracteristiques: { libelle: string; valeurs: string[] }[];
  pucesSecondaires: string[];
  traits: CarteAction[];
  groupes: { cle: "action" | "bonus" | "reaction"; cartes: CarteAction[] }[];
  legendaires: { utilisations: string | null; lignes: { nom: string; cout: string; effet: string }[] } | null;
}

const CARACS = ["str", "dex", "con", "int", "wis", "cha"] as const;
const CARAC_FR: Record<string, string> = { str: "Force", dex: "Dextérité", con: "Constitution", int: "Intelligence", wis: "Sagesse", cha: "Charisme" };
const TYPE_DEGATS: Record<string, string> = {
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
const FORME: Record<string, string> = { cone: "cône", line: "ligne", sphere: "sphère", cube: "cube", cylinder: "cylindre", emanation: "émanation" };

const signe = (n: number) => (n >= 0 ? `+${n}` : `−${-n}`);
const nombre = (n: number) => String(Math.round(n * 100) / 100).replace(".", ",");
/** « 1d10+8 » → « 1d10 + 8 » : l'écriture du livre. */
const formule = (f: FormulaNode) => formatFormulaNode(f).replace(/\s*([+\-])\s*/g, " $1 ");
/** « Dragon (Chromatic) » → « Dragon (chromatique) » si le mot est connu ; la clé est en minuscules sans précision. */
const libelleType = (t: string) => {
  const base = t.replace(/\s*\(.*\)$/, "").toLowerCase();
  return CREATURE_TYPE_LABELS_FR[base] ?? t;
};
const pucesFP = (fp: number, xp: number | undefined) => {
  const fpTexte = fp === 0.125 ? "1/8" : fp === 0.25 ? "1/4" : fp === 0.5 ? "1/2" : nombre(fp);
  return `FP ${fpTexte}${xp !== undefined ? ` · ${xp.toLocaleString("fr-FR")} PX` : ""}`;
};

const DANGERS: Record<NonNullable<DangerDUneCreature["face"]>["danger"], string> = { harmless: "sans danger", easy: "à portée", even: "à égalité", dangerous: "danger", deadly: "danger mortel" };
const enRounds = (n: number) => `${n} round${n > 1 ? "s" : ""}`;
/** V5-43 : sans classes ni niveau, le danger remplace le FP et ses PX : ce que la créature est pour ce personnage (ou le groupe), et ses nombres. */
const pucesDeDanger = (d: DangerDUneCreature): VueCreature["puces"] => {
  const f = d.face;
  const issue = f ? [f.falls_in !== null ? `tombe en ${enRounds(f.falls_in)}` : null, f.fells_in !== null ? `l'emporte en ${enRounds(f.fells_in)}` : null].filter(Boolean).join(", ") : "";
  return [
    ...(f ? [{ texte: `Pour ${f.against ?? "le groupe"} : ${DANGERS[f.danger]}`, or: true }] : []),
    ...(issue ? [{ texte: issue.charAt(0).toUpperCase() + issue.slice(1) }] : []),
    { texte: `${d.damage_per_round} dégâts par round, ${signe(d.attack)} pour toucher` },
  ];
};

export function usageEnMots(u: CreatureUsage | undefined): string | undefined {
  if (!u) return undefined;
  if (u.kind === "recharge") return u.min === u.max ? `recharge ${u.min}` : `recharge ${u.min}-${u.max}`;
  return `${u.times} par jour${u.lair_times ? ` (${u.lair_times} dans l'antre)` : ""}`;
}

function etatEnMots(e: EffectNode): Chiffre | null {
  if (e.action === "apply_condition") return { libelle: "État", valeur: CONDITION_LABELS_FR[e.key] ?? conditionLabel(e.key) };
  return null;
}

function degatsEnChiffres(effets: readonly EffectNode[]): Chiffre[] {
  return effets.flatMap((e): Chiffre[] => {
    if (e.action === "deal_damage") return [{ valeur: formule(e.amount), ...(e.damage_type ? { suite: TYPE_DEGATS[e.damage_type.toLowerCase()] ?? e.damage_type } : {}) }];
    const etat = etatEnMots(e);
    return etat ? [etat] : [];
  });
}

/** Les chiffres d'une action jouée : sa touche et ses dégâts, ou son DD et ce que fait l'échec, ou sa séquence d'attaques. */
function chiffresDuJeu(play: CreatureActionPlay, voisines: readonly { id?: string; name: string }[]): Chiffre[] {
  if (play.multiattack) {
    const enNoms = multiattaqueEnNoms(play.multiattack, voisines);
    if (!enNoms) return [];
    const options = enNoms.options.map((o) => o.steps.map((p) => `${p.count} × ${p.attacks.map(abilityName).join(" ou ")}`).join(", "));
    return [
      { libelle: "Enchaîne", valeur: options.join(" ; ou ") },
      ...(enNoms.replace ? [{ libelle: "Peut remplacer", valeur: `${enNoms.replace.count ?? "toute"} par ${enNoms.replace.with.map(abilityName).join(" ou ")}` }] : []),
      ...(enNoms.uses?.length ? [{ libelle: "Peut utiliser", valeur: enNoms.uses.map(abilityName).join(" ou ") }] : []),
    ];
  }
  const effet = play.effects?.[0];
  if (!effet) return [];
  if (effet.action === "attack") {
    const bonus = effet.bonus.op === "num" ? signe(effet.bonus.value) : formule(effet.bonus);
    return [{ libelle: "Touche", valeur: bonus }, ...degatsEnChiffres(effet.on_hit ?? [])];
  }
  if (effet.action === "saving_throw") {
    const dd = effet.dc.op === "num" ? String(effet.dc.value) : formule(effet.dc);
    const demi = (effet.on_pass ?? []).some((e) => e.action === "deal_damage");
    return [{ libelle: "DD", valeur: dd, suite: CARAC_FR[effet.ability] ?? effet.ability }, ...degatsEnChiffres(effet.on_fail ?? []), ...(demi ? [{ valeur: "moitié", suite: "si réussi" }] : [])];
  }
  return [];
}

function etiquetteDuJeu(play: CreatureActionPlay, moment: string): string | undefined {
  const morceaux = [moment];
  if (play.reach) morceaux.push(`corps à corps ${nombre(play.reach.value)} m`);
  if (play.range) morceaux.push(`à distance ${nombre(play.range.normal.value)}${play.range.long ? `/${nombre(play.range.long.value)}` : ""} m`);
  const zone = play.targets?.kind === "area" ? play.targets.area : undefined;
  if (zone) morceaux.push(`${FORME[zone.shape] ?? zone.shape} de ${nombre(zone.size)} m`);
  return morceaux.filter(Boolean).join(" · ") || undefined;
}

const MOMENT: Record<CreatureActionPlay["cost"], string> = { action: "action", bonus: "action bonus", reaction: "réaction", legendary: "légendaire" };

function carte(
  a: ActionsBlockData["actions"][number],
  i: number,
  voisines: readonly { id?: string; name: string }[],
  prefixe: string,
  cout: CreatureActionPlay["cost"] = "action",
): CarteAction {
  const fiche = actionDeFiche(a);
  const play = jeuDe(fiche, voisines, cout);
  const chiffres = chiffresDuJeu(play, voisines);
  return {
    cle: `${prefixe}-${a.id ?? i}`,
    nom: abilityName(a.name),
    etiquette: etiquetteDuJeu(play, MOMENT[play.cost]),
    usage: usageEnMots(play.usage) ?? (play.legendary_cost ? `coûte ${play.legendary_cost}` : undefined),
    chiffres,
    texte: a.description,
    jouee: chiffres.length > 0,
    sorts: estIncantation(a.name),
    jets: jetsDuJeu(play),
  };
}

/** Toucher (1d20 + bonus) et chaque part de dégâts d'une attaque ; les dégâts d'une sauvegarde. */
function jetsDuJeu(play: CreatureActionPlay): { libelle: string; formule: string }[] {
  const effet = play.effects?.[0];
  const degats = (l: readonly EffectNode[]) =>
    l.flatMap((e) => (e.action === "deal_damage" ? [{ libelle: `Dégâts${e.damage_type ? ` ${TYPE_DEGATS[e.damage_type.toLowerCase()] ?? e.damage_type}` : ""}`, formule: formatFormulaNode(e.amount) }] : []));
  if (effet?.action === "attack" && effet.bonus.op === "num") return [{ libelle: "Toucher", formule: `1d20${signe(effet.bonus.value).replace("−", "-")}` }, ...degats(effet.on_hit ?? [])];
  if (effet?.action === "saving_throw") return degats(effet.on_fail ?? []);
  return [];
}

/** La vue de la fiche à partir de ses blocs de règle (forme 2, ou une forme d'avant relue par `vitessesDe` et `jeuDe`). */
export function vueCreature(p: { statBlock: StatBlockBlockData; traits?: TraitsBlockData; actions?: ActionsBlockData; legendaryActions?: LegendaryActionsBlockData }): VueCreature {
  const s = p.statBlock;
  const toutes = p.actions?.actions ?? [];
  const voisines = toutes.map((a) => ({ ...(a.id ? { id: a.id } : {}), name: a.name }));
  const legendaires = p.legendaryActions?.actions ?? [];
  const sauvegardes = new Map((s.saving_throws ?? []).map((x) => [x.ability.toLowerCase(), x.bonus]));
  const mod = (v: number) => Math.floor((v - 10) / 2);

  const puces: VueCreature["puces"] = [
    { texte: libelleType(s.creature_type) },
    { texte: SIZE_LABELS_FR[s.size] ?? SIZE_LABELS_FR[s.size.toLowerCase()] ?? s.size },
    ...(s.alignment ? [{ texte: alignementEnMots(s.alignment) }] : []),
    ...(s.danger ? pucesDeDanger(s.danger) : [{ texte: pucesFP(s.challenge_rating, s.xp), or: true }]),
    ...(legendaires.length > 0 ? [{ texte: "Légendaire", or: true }] : []),
  ];

  const caracteristiques: VueCreature["caracteristiques"] = [
    { libelle: "Valeur", valeurs: CARACS.map((c) => String(s.abilities[c])) },
    { libelle: "Mod.", valeurs: CARACS.map((c) => signe(mod(s.abilities[c]))) },
    ...(sauvegardes.size > 0 ? [{ libelle: "Sauv.", valeurs: CARACS.map((c) => signe(sauvegardes.get(c) ?? mod(s.abilities[c]))) }] : []),
  ];

  const sens = Object.entries(s.senses ?? {}).map(([k, v]) => `${SENSE_LABELS_FR[k] ?? k} ${sensEnMetres(v)}`);
  const pucesSecondaires = [
    ...(s.skills ?? []).map((x) => `${monsterSkillLabel(x.name)} ${signe(x.bonus)}`),
    ...(s.damage_vulnerabilities ?? []).map((x) => `Vulnérabilité : ${damageQualifierLabel(x).toLowerCase()}`),
    ...(s.damage_resistances ?? []).map((x) => `Résistance : ${damageQualifierLabel(x).toLowerCase()}`),
    ...(s.damage_immunities ?? []).map((x) => `Immunité : ${damageQualifierLabel(x).toLowerCase()}`),
    ...(s.condition_immunities ?? []).map((x) => `Immunité : ${(CONDITION_LABELS_FR[x.toLowerCase()] ?? conditionLabel(x)).toLowerCase()}`),
    ...sens,
    ...(s.languages ? [`Langues : ${/^none$/i.test(s.languages.trim()) ? "aucune" : translateLanguagesText(s.languages)}`] : []),
  ];

  const traits = (p.traits?.traits ?? []).map((t, i): CarteAction => ({
    cle: `trait-${t.id ?? i}`,
    nom: abilityName(t.name),
    usage: usageEnMots(t.usage ?? usageDuNomSur(t.name) ?? undefined),
    chiffres: [],
    texte: t.description,
    jouee: false,
    jets: [],
  }));

  const cartes = toutes.map((a, i) => carte(a, i, voisines, "action"));
  const groupe = (cle: "action" | "bonus" | "reaction") => cartes.filter((_, i) => (jeuDe(actionDeFiche(toutes[i]!), voisines).cost === cle));
  const groupes = (["action", "bonus", "reaction"] as const).map((cle) => ({ cle, cartes: groupe(cle) })).filter((g) => g.cartes.length > 0);

  const u = p.legendaryActions?.uses;
  return {
    puces,
    ca: s.armor_class,
    pv: { valeur: s.hit_points, des: s.hit_dice },
    vitesse: vitessesEnPhrase(vitessesDe(s.speed)),
    maitrise: s.proficiency_bonus,
    caracteristiques,
    pucesSecondaires,
    traits,
    groupes,
    legendaires:
      legendaires.length > 0
        ? {
            utilisations: u ? `${u.count} par round${u.lair_count ? ` (${u.lair_count} dans l'antre)` : ""}` : null,
            lignes: legendaires.map((a, i) => {
              const c = carte(a, i, [...voisines, ...legendaires.map((l) => ({ ...(l.id ? { id: l.id } : {}), name: l.name }))], "legendaire", "legendary");
              const effet = c.chiffres.length > 0 ? c.chiffres.map((x) => [x.libelle, x.valeur, x.suite].filter(Boolean).join(" ")).join(" · ") : premierePhrase(a.description);
              return { nom: abilityName(a.name).replace(/\s*\((?:costs|coûte)[^)]*\)/i, ""), cout: String(jeuDe(actionDeFiche(a), voisines, "legendary").legendary_cost ?? 1), effet };
            }),
          }
        : null,
  };
}

/** « Unaligned » → « Sans alignement » ; « Chaotic Evil » → « Chaotique mauvais ». */
function alignementEnMots(a: string): string {
  if (/^unaligned$/i.test(a.trim())) return "Sans alignement";
  return alignmentLabel(a.toLowerCase()).replace(/^./, (c) => c.toUpperCase());
}

const SENS_MOTS: Record<string, string> = { darkvision: "vision dans le noir", blindsight: "vue aveugle", tremorsense: "perception des vibrations", truesight: "vue véritable" };
/** « 60 ft., Darkvision 120 ft. » → « 18 m, vision dans le noir 36 m » : 1 pied = 0,3 m, comme le SRD en français. */
function sensEnMetres(v: string): string {
  return v
    .replace(/(\d+(?:\.\d+)?)\s*ft\.?/gi, (_m, n: string) => `${nombre(Number(n) * 0.3)} m`)
    .replace(/\b(Darkvision|Blindsight|Tremorsense|Truesight)\b/g, (m) => SENS_MOTS[m.toLowerCase()] ?? m);
}

function premierePhrase(texte: string): string {
  const m = /^(.+?[.!?])(\s|$)/.exec(texte.trim());
  return (m ? m[1]! : texte).slice(0, 160);
}
