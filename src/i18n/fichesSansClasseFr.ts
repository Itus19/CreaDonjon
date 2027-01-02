import { formatFormulaNode, type FormulaNode } from "@/src/core/formula";
import { ABILITY_LABELS, type Ability } from "@/src/core/rules/abilities";
import { POUVOIRS, VERBES, type CleDePouvoir, type Verbe } from "@/src/core/rules/pouvoirsMagiques";
import { heuresPour, HEURES_PAR_JOUR, NIVEAU_MAX_EN_SOLITAIRE } from "@/src/core/rules/pratique";
import type { PalierDeVie } from "@/src/core/rules/servicesSrd";
import type { SpeedMode } from "@/src/core/rules/vitessesCreature";
import type { Teinte } from "@/src/core/nature/teintes";
import { zGiftBlockData, zOriginBlockData, type BesoinDOrigine, type GiftBlockData, type OriginBlockData } from "@/src/core/schemas/rule-blocks/birthBlocks";
import { zSkillBlockData, type ROLES_DE_COMPETENCE, type SkillBlockData, type SkillCore } from "@/src/core/schemas/rule-blocks/blocks";
import { zCreatureTemplateBlockData, type BESOINS_D_UN_TRAIT, type CreatureTemplateBlockData, type LieuDeNaissance } from "@/src/core/schemas/rule-blocks/creatureTemplate";
import type { NatureMagique } from "@/src/core/schemas/rule-blocks/magicBlocks";
import { etatFr, POUVOIR_FR, typeDeDegatsFr } from "@/src/i18n/atelierMagieFr";
import { domaineFr } from "@/src/i18n/doctrineFr";
import { CONDITION_LABELS_FR, CREATURE_TYPE_LABELS_FR, SKILL_LABELS_FR } from "@/src/i18n/fr";
import { categorieDeDonFr, familleFr, heuresFr } from "@/src/i18n/pratiqueFr";

/**
 * V5-49 — Les fiches des règles sans classes, mises en forme pour la page de
 * règle : des puces d'identité et des tableaux soignés, comme les sorts et les
 * espèces (esquisses A de l'auteur, V4-55 à V4-59). Un seul dessin pour toutes
 * (`components/rules/FicheSansClasse.tsx`) ; ici, rien que les mots.
 *
 * Une cellule est un texte, ou les clés des fiches qu'elle cite : la page les
 * nomme et les ouvre.
 */
export type Cellule = string | { cles: readonly string[] };
export interface TableauDeFiche {
  titre: string;
  colonnes: readonly string[];
  lignes: readonly (readonly Cellule[])[];
  note?: string;
  /** Une longue liste ne s'ouvre qu'à la demande. */
  repliee?: true;
}
export interface VueDeFiche {
  puces: readonly string[];
  tableaux: readonly TableauDeFiche[];
}

const pluriel = (n: number, mot: string): string => `${n.toLocaleString("fr-FR")} ${mot}${Math.abs(n) > 1 ? "s" : ""}`;
const fois = (n: number): string => `×${n.toLocaleString("fr-FR")}`;
const signe = (n: number): string => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);
const grand = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const tableau = (titre: string, colonnes: readonly string[], lignes: readonly (readonly Cellule[])[], reste: Pick<TableauDeFiche, "note" | "repliee"> = {}): TableauDeFiche[] => (lignes.length > 0 ? [{ titre, colonnes, lignes, ...reste }] : []);

/* ---------- Une compétence ---------- */

const FOND_FR: Record<SkillCore, string> = { vigor: "Vigueur", reflexes: "Réflexes", will: "Volonté", power: "Puissance" };
const ROLE_FR: Record<(typeof ROLES_DE_COMPETENCE)[number], string> = {
  shield: "Permet de porter un bouclier", armor: "Permet de porter une armure", unarmed: "Mains nues", channeling: "Tient la réserve de magie", faith: "Tient la Faveur d'une foi", pact: "Tient le lien d'un pacte",
};
const VERBE_FR: Record<Verbe, string> = {
  harm: "Blesser", heal: "Soigner", protect: "Protéger", hinder: "Entraver", move: "Déplacer", perceive: "Percevoir", deceive: "Tromper", compel: "Contraindre", transform: "Transformer", create: "Créer", undo: "Défaire", strengthen: "Renforcer",
};
const TEINTE_FR: Record<Teinte, string> = { fire: "Le feu", cold: "Le froid", storm: "L'orage", life: "La vie", death: "La mort", mind: "L'esprit", shadow: "L'ombre", light: "La lumière" };

const verbeDe = (p: CleDePouvoir): Verbe => POUVOIRS[p].verbe;
/** Les pouvoirs d'un élément, rangés sous l'intention qui les emploie. */
const pouvoirsParIntention = (opens: readonly CleDePouvoir[]): Cellule[][] =>
  VERBES.flatMap((v) => {
    const siens = opens.filter((p) => verbeDe(p) === v);
    return siens.length > 0 ? [[VERBE_FR[v], siens.map((p) => POUVOIR_FR[p]).join(", ")]] : [];
  });
const nature = (n: NatureMagique): { degats: string; resiste: string } => ({ degats: n.damage.length > 0 ? n.damage.map((d) => typeDeDegatsFr(d).toLowerCase()).join(", ") : "aucun", resiste: FOND_FR[n.save] });

function magieDe(magic: NonNullable<SkillBlockData["magic"]>): VueDeFiche {
  const sorts = (titre: string, cles: readonly string[] | undefined) => tableau(titre, ["Sorts"], cles?.length ? [[{ cles }]] : [], { repliee: true });
  switch (magic.kind) {
    case "element": {
      const n = nature(magic);
      return {
        puces: [`Dégâts : ${n.degats}`, `On y résiste par ${n.resiste}`, ...(magic.conditions?.length ? [`États : ${magic.conditions.map((e) => etatFr(e).toLowerCase()).join(", ")}`] : []), ...(magic.thrives ? ["Une terre maudite le nourrit"] : [])],
        tableaux: [
          ...tableau("Ce qu'il ouvre", ["Intention", "Pouvoirs"], pouvoirsParIntention(magic.opens)),
          ...tableau("Ses mélanges", ["Avec", "Donne", "Dégâts", "On y résiste par"], (magic.mixes ?? []).map((m) => [{ cles: [m.with] }, m.name, nature(m).degats, nature(m).resiste])),
          ...sorts("Les sorts qui en viennent", magic.spells),
        ],
      };
    }
    case "intention":
      return {
        puces: [],
        tableaux: [
          ...tableau("Ce qu'elle sait faire", ["Pouvoirs"], (Object.keys(POUVOIRS) as CleDePouvoir[]).filter((p) => verbeDe(p) === magic.verb).map((p) => [grand(POUVOIR_FR[p])])),
          ...sorts("Les sorts qui en viennent", magic.spells),
        ],
      };
    case "well": {
      const contrecoup = magic.backlash.action === "roll_table" ? magic.backlash : null;
      return {
        puces: [],
        tableaux: [
          ...tableau("Le contrecoup", [`d${contrecoup?.die ?? 20}`, "Ce qui arrive"], (contrecoup?.entries ?? []).map((e) => [e.from === e.to ? `${e.from}` : `${e.from} à ${e.to}`, e.label]), { note: "Il se tire quand on rate un sort lancé au-dessus de son plafond." }),
          ...tableau("Les sorts qui n'engagent qu'elle", ["Sort", "Pourquoi"], (magic.apart ?? []).map((a) => [{ cles: [a.spell] }, a.why]), { repliee: true }),
        ],
      };
    }
    case "faith":
      return {
        puces: [],
        tableaux: tableau("Les prières", ["Domaine", "Ce que le dieu prête"], [["Toute foi", { cles: magic.common }], ...Object.entries(magic.domains).map(([d, cles]): Cellule[] => [grand(domaineFr(d as keyof typeof magic.domains)), { cles }])], { note: "Le niveau de Ferveur borne ce qu'on peut demander." }),
      };
    case "pact":
      return {
        puces: [],
        tableaux: tableau("Les sorts prêtés", ["Nature", "Ce que la puissance prête"], [["Tout pacte", { cles: magic.common }], ...Object.entries(magic.natures).map(([k, cles]): Cellule[] => [TEINTE_FR[k as Teinte], { cles }])]),
      };
  }
}

export function vueDeCompetence(s: SkillBlockData): VueDeFiche {
  const magie = s.magic ? magieDe(s.magic) : { puces: [], tableaux: [] };
  const couvre: Cellule[][] = [
    ...(s.checks?.length ? [["Tests", s.checks.map((c) => SKILL_LABELS_FR[c]).join(", ")]] : []),
    ...(s.weapons?.length ? [["Armes", { cles: s.weapons }]] : []),
    ...(s.tools?.length ? [["Outils", { cles: s.tools }]] : []),
  ];
  const techniques = (s.techniques ?? []).flatMap((t) => {
    const [premier, ...suite] = t.tiers.map((x) => x.level).sort((a, b) => a - b);
    return premier === undefined ? [] : [{ feature: t.feature, premier, suite }];
  });
  const grandit = techniques.some((t) => t.suite.length > 0);
  return {
    puces: [
      s.core ? "Compétence de fond" : familleFr(s.family),
      ...(s.trains ? [`Nourrit ${FOND_FR[s.trains]}`] : []),
      ...(s.roles ?? []).map((r) => ROLE_FR[r]),
      ...(s.book_max === undefined ? [] : [s.book_max === 0 ? "Ne s'apprend pas dans un livre" : `Un livre l'enseigne jusqu'au niveau ${s.book_max}`]),
      ...magie.puces,
    ],
    tableaux: [
      ...tableau("Ce qu'elle couvre", ["Quoi", "Lesquels"], couvre),
      ...tableau(
        "Ses techniques",
        ["Niveau", "Heures", "Technique", ...(grandit ? ["Grandit aux niveaux"] : [])],
        techniques.sort((a, b) => a.premier - b.premier).map((t) => [`${t.premier}`, heuresFr(heuresPour(t.premier)).replace(" h", "\u00a0h"), { cles: [t.feature] }, ...(grandit ? [t.suite.join(", ") || "—"] : [])]),
        { note: "Les heures sont celles qu'il faut en tout pour atteindre ce niveau." }
      ),
      ...magie.tableaux,
    ],
  };
}

/* ---------- Un don ou une tare ---------- */

const SOURCE_FR = { teacher: "Une heure auprès de quelqu'un qui enseigne", book: "Une heure dans un livre", alone: "Une heure d'exercice à part soi" } as const;
/** Ce que rend chaque source à tout le monde (`pratique.ts`). */
const SOURCE_ORDINAIRE = { teacher: 2, book: 1.5, alone: 0.5 } as const;

export function vueDuDon(g: GiftBlockData): VueDeFiche {
  const parmi = g.choose?.among?.map(familleFr).join(", ");
  const choisie = g.choose?.kind === "family" ? "la famille choisie" : "la compétence choisie";
  const change: Cellule[][] = [
    ...(g.learning ?? []).flatMap((l): Cellule[][] => {
      const vaut = `comptent ${fois(l.factor)}`;
      return [
        ...(l.families ? [[`Les heures de ${l.families.map(familleFr).join(", ")}`, vaut]] : []),
        ...(l.skills ? [[{ cles: l.skills }, `ses heures ${vaut}`]] : []),
        ...(l.chosen ? [[`Les heures de ${choisie}`, vaut]] : []),
        ...(!l.families && !l.skills && !l.chosen ? [["Toutes les heures de pratique", vaut]] : []),
      ];
    }),
    ...(Object.entries(g.sources ?? {}) as [keyof typeof SOURCE_FR, { rate: number; up_to?: number }][]).map(([s, r]): Cellule[] => [
      SOURCE_FR[s],
      `compte ${fois(r.rate)}, au lieu de ${fois(SOURCE_ORDINAIRE[s])}${r.up_to === undefined ? "" : ` ; jusqu'au niveau ${r.up_to}${s === "alone" ? `, au lieu de ${NIVEAU_MAX_EN_SOLITAIRE}` : ""}`}`,
    ]),
    ...(g.caps ?? []).map((c): Cellule[] => [{ cles: [c.skill] }, c.level === 0 ? "ne se joue ni ne s'apprend" : `ne dépasse jamais le niveau ${c.level}`]),
    ...(g.day_hours === undefined ? [] : [["Une journée de pratique", `compte ${pluriel(g.day_hours, "heure")}, au lieu de ${HEURES_PAR_JOUR}`]]),
    ...(g.missing_share === undefined ? [] : [["Une compétence jamais pratiquée", `vaut ${Math.round(g.missing_share * 100)} % de sa voisine, au lieu de 50 %`]]),
    ...(g.vigor_hp === undefined ? [] : [["Points de vie", `${signe(g.vigor_hp)} par niveau de Vigueur`]]),
    ...(g.channeling_points === undefined ? [] : [["Réserve de magie", `${signe(g.channeling_points)} point par niveau de Canalisation`]]),
    ...(g.opens_channeling ? [["Canaliser", "se peut, même là où le monde réserve la magie à quelques personnes"]] : []),
    ...(g.faith ? [["La foi", g.faith === "forgiven" ? "une faute coûte moitié moins de Faveur" : "aucun dieu ne lui prête rien"]] : []),
    ...(g.lifespan === undefined ? [] : [["Longévité", `${signe(Math.round((g.lifespan - 1) * 100))} %`]]),
    ...(g.aging?.advantage ? [["Jets de vieillesse", "avantage"]] : []),
    ...(g.aging?.early ? [["Jets de vieillesse", "ils commencent une tranche d'âge plus tôt"]] : []),
    ...(g.aging?.rust ? [["Une compétence laissée un an sans pratique", "perd un niveau"]] : []),
  ];
  return {
    puces: [
      g.kind === "gift" ? "Don" : "Tare",
      ...(g.category ? [categorieDeDonFr(g.category)] : []),
      ...(g.drawn ? [`Le sort le donne à une personne sur ${g.drawn.one_in.toLocaleString("fr-FR")}`] : [`${g.kind === "gift" ? "Coûte" : "Rend"} ${pluriel(g.cost, "point")}`]),
      ...(g.lineage ? ["Se transmet par le sang"] : []),
      ...(g.choose ? [`On nomme ${g.choose.kind === "family" ? "une famille" : "une compétence"}${parmi ? ` (${parmi})` : ""}`] : []),
    ],
    tableaux: [...tableau("Ce qui change", ["Quoi", "Effet"], change), ...tableau("À savoir", ["Quoi", "Lesquels"], g.excludes?.length ? [["Ne se prend pas avec", { cles: g.excludes }]] : [])],
  };
}

/* ---------- Une origine ---------- */

const MILIEU_FR: Record<OriginBlockData["milieu"], string> = { country: "Campagne", town: "Ville", margins: "Marges", heights: "Hauteurs" };
const LETTRES_FR: Record<OriginBlockData["literate"], string> = { no: "Ne sait pas lire", sometimes: "Sait parfois lire", yes: "Sait lire" };
const TRAIN_FR: Record<PalierDeVie, string> = { mendiant: "mendiant", miserable: "misérable", pauvre: "pauvre", modeste: "modeste", confortable: "confortable", riche: "riche", aristocratique: "aristocratique" };
const BESOIN_FR: Record<BesoinDOrigine, string> = {
  land: "des terres cultivées", wilds: "des bois ou des landes dont on vit", mines: "une mine", workshops: "des ateliers", trade: "du négoce", port: "un port", town: "un bourg, au moins",
  garrison: "des gens d'armes", nobility: "des gens de haut rang", bondage: "des gens tenus par d'autres", faith: "une foi", learning: "des gens qui savent lire", magic_school: "une école de magie", outlaws: "une bande",
};
const ELEVE_FR: Record<NonNullable<OriginBlockData["raised_by"]>[number], string> = { institution: "Une institution peut élever ainsi", none: "Qui n'a eu personne peut grandir ainsi" };

export function vueDeLOrigine(o: OriginBlockData): VueDeFiche {
  const competence = (c: OriginBlockData["skills"][number]): Cellule => {
    if ("skill" in c) return { cles: [c.skill] };
    if ("core_of" in c) return `La compétence de fond que nourrit la ${c.core_of === 0 ? "première" : `${c.core_of + 1}ᵉ`} de cette liste`;
    return c.choose.skills ? { cles: c.choose.skills } : `Une au choix : ${(c.choose.families ?? []).map(familleFr).join(" ou ")}`;
  };
  return {
    puces: [MILIEU_FR[o.milieu], LETTRES_FR[o.literate], ...(o.lifestyle ? [`Train de vie ${TRAIN_FR[o.lifestyle]}`] : []), ...(o.raised_by ?? []).map((r) => ELEVE_FR[r])],
    tableaux: [
      ...tableau("Ce qu'on y apprend", ["Compétence", "Niveau"], o.skills.map((s) => [competence(s), `${s.level}`]), { note: "Les niveaux disent les proportions : l'enfance entière se partage entre elles." }),
      ...tableau("À savoir", ["Quoi", "Lesquels"], [
        ...(o.goods?.length ? [["Ce qu'on en garde", o.goods.join(", ")]] : []),
        ...(o.needs?.length ? [["Là où l'on y grandit, il y a", o.needs.map((n) => BESOIN_FR[n]).join(", ")]] : []),
      ]),
    ],
  };
}

/* ---------- Un gabarit ou un trait de créature ---------- */

const LIEU_FR: Record<LieuDeNaissance, string> = {
  fire: "une terre marquée par le feu", cold: "une terre marquée par le froid", storm: "une terre marquée par l'orage", life: "une terre marquée par la vie", death: "une terre marquée par la mort", mind: "une terre marquée par l'esprit", shadow: "une terre marquée par l'ombre", light: "une terre marquée par la lumière",
  magic: "une terre marquée par la magie", cursed: "une terre maudite", sacred: "une terre sacrée", hot: "un pays chaud", frozen: "un pays gelé", wet: "un pays humide", wooded: "un pays boisé", deep: "les profondeurs",
  risen_dead: "là où les morts se relèvent", lair: "un antre", spreading_cult: "là où un culte s'étend", cursed_place: "un lieu maudit", blight: "une terre qui dépérit",
};
const BESOIN_DU_TRAIT_FR: Record<(typeof BESOINS_D_UN_TRAIT)[number], string> = { attack: "une attaque", melee: "une attaque au corps à corps", ranged: "une attaque à distance", fly: "des ailes", no_fly: "ne pas voler" };
const MODE_FR: Record<SpeedMode, string> = { walk: "marche", burrow: "creuse", climb: "grimpe", fly: "vole", swim: "nage" };
const SENS_FR: Readonly<Record<string, string>> = { darkvision: "vision dans le noir", blindsight: "vision aveugle", tremorsense: "perception des vibrations", truesight: "vision lucide" };

const lieux = (ls: readonly LieuDeNaissance[]): string => grand(ls.map((l) => LIEU_FR[l]).join(", "));
const types = (ts: readonly string[]): string => ts.map((x) => CREATURE_TYPE_LABELS_FR[x.toLowerCase()] ?? x).join(", ");

const DE_LA_BASE_FR: Readonly<Record<string, string>> = { prof: "bonus de maîtrise", cr: "facteur de puissance", hp: "points de vie" };

/**
 * Un nombre de la fiche, en mots : il se règle sur la créature qui la porte. Son rang va de 1 à 4 (`assemblerCreature`),
 * donc « 1d6 à 4d6 » ; le reste se nomme, « 8 + bonus de maîtrise + modificateur de Constitution ».
 */
function nombreDuGabarit(c: CreatureTemplateBlockData, f: FormulaNode): string {
  const dire = (n: FormulaNode | number, rang: number): string => {
    if (typeof n === "number") return n.toLocaleString("fr-FR");
    switch (n.op) {
      case "num":
        return n.value.toLocaleString("fr-FR");
      case "ref": {
        const carac = /^(str|dex|con|int|wis|cha)\.mod$/.exec(n.name)?.[1];
        if (n.name === "tier") return `${rang}`;
        if (carac) return `modificateur ${/^[iï]/i.test(ABILITY_LABELS[carac as Ability]) ? "d'" : "de "}${ABILITY_LABELS[carac as Ability]}`;
        const nomme = c.values?.[n.name];
        return DE_LA_BASE_FR[n.name] ?? (nomme ? dire(nomme, rang) : n.name);
      }
      case "dice":
        return `${dire(n.count, rang)}d${dire(n.faces, rang)}`;
      case "add":
      case "mul": {
        const [a, b] = n.args.map((x) => dire(x, rang)) as [string, string];
        if (!/^\d+$/.test(a) || !/^\d+$/.test(b)) return `${a} ${n.op === "add" ? "+" : "×"} ${b}`;
        return `${n.op === "add" ? Number(a) + Number(b) : Number(a) * Number(b)}`;
      }
      default:
        return formatFormulaNode(n);
    }
  };
  const [bas, haut] = [dire(f, 1), dire(f, 4)];
  return bas === haut ? bas : `${bas} à ${haut}`;
}

/** Les traits et les actions d'un gabarit, ses nombres nommés (« {souffle} ») remplacés par leurs mots. */
export function texteDuGabarit(donnees: unknown, gabarit: unknown): unknown {
  const c = zCreatureTemplateBlockData.safeParse(gabarit).data;
  if (!c?.values) return donnees;
  const relire = (x: unknown): unknown => {
    if (typeof x === "string") return x.replace(/\{([a-z_]+)\}/g, (tout, nom: string) => (c.values?.[nom] ? nombreDuGabarit(c, c.values[nom]) : tout));
    if (Array.isArray(x)) return x.map(relire);
    return x !== null && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, relire(v)])) : x;
  };
  return relire(donnees);
}

export function vueDuGabarit(c: CreatureTemplateBlockData): VueDeFiche {
  const nombre = (titre: string, n: number | undefined): Cellule[][] => (n ? [[titre, signe(n)]] : []);
  const mots = (titre: string, ms: readonly string[] | undefined, dire: (m: string) => string): Cellule[][] => (ms?.length ? [[titre, ms.map(dire).join(", ")]] : []);
  const degats = (m: string): string => typeDeDegatsFr(m).toLowerCase();
  const formule = (f: FormulaNode): string => {
    const dit = nombreDuGabarit(c, f);
    return dit.includes(" à ") ? `${dit}, selon sa puissance` : dit;
  };
  const change: Cellule[][] = [
    ...(c.hit_points?.mult ? [["Points de vie", fois(c.hit_points.mult)]] : []),
    ...(c.hit_points?.add !== undefined ? [["Points de vie", `+ ${formule(c.hit_points.add)}`]] : []),
    ...nombre("Classe d'armure", c.armor_class),
    ...nombre("Jets d'attaque", c.attack),
    ...nombre("Dégâts de chaque attaque", c.damage),
    ...(c.extra_damage ?? []).map((d): Cellule[] => ["À chaque touche, en plus", `${formule(d.dice)} (${typeDeDegatsFr(d.type).toLowerCase()})`]),
    ...(c.on_hit?.length ? [["À chaque touche, en plus", "un effet, dit dans ses traits"]] : []),
    ...(c.extra_attack ? [["Attaques", "une de plus par action"]] : []),
    ...nombre("DD de ses sauvegardes imposées", c.save_dc),
    ...(c.save_damage ? [["Souffles et zones", `dés ${fois(c.save_damage)}`]] : []),
    ...nombre("Toutes ses sauvegardes", c.saves),
    ...(Object.entries(c.abilities ?? {}) as [Ability, number][]).map(([a, n]): Cellule[] => [ABILITY_LABELS[a], signe(n)]),
    ...(c.size ? [["Taille", `${pluriel(Math.abs(c.size), "cran")} de ${c.size > 0 ? "plus" : "moins"}`]] : []),
    ...(c.creature_type ? [["Type", types([c.creature_type])]] : []),
    ...(c.speed?.mult ? [["Vitesse", fois(c.speed.mult)]] : []),
    ...(Object.keys(MODE_FR) as SpeedMode[]).flatMap((m): Cellule[][] => (c.speed?.gains?.[m] ? [["Vitesse", `${MODE_FR[m]} à ${c.speed.gains[m].value} m`]] : [])),
    ...mots("Vulnérabilités", c.damage_vulnerabilities, degats),
    ...mots("Résistances", c.damage_resistances, degats),
    ...mots("Immunités", c.damage_immunities, degats),
    ...mots("États sans prise", c.condition_immunities, (m) => (CONDITION_LABELS_FR[grand(m)] ?? m).toLowerCase()),
    ...Object.entries(c.senses ?? {}).map(([s, v]): Cellule[] => ["Sens", `${SENS_FR[s] ?? s} ${v}`]),
  ];
  const pour: Cellule[][] = [
    ...(c.fits?.types ? [["Seulement", types(c.fits.types)]] : []),
    ...(c.fits?.not_types ? [["Jamais", types(c.fits.not_types)]] : []),
    ...(c.fits?.needs?.length ? [["Il lui faut", c.fits.needs.map((n) => BESOIN_DU_TRAIT_FR[n]).join(", ")]] : []),
    ...(c.fits?.min_challenge ? [["Facteur de puissance", `${c.fits.min_challenge.toLocaleString("fr-FR")} au moins`]] : []),
  ];
  return {
    puces: [c.kind === "template" ? "Gabarit" : "Trait d'élite", c.epithet.m === c.epithet.f ? `« ${c.epithet.m} »` : `« ${c.epithet.m} », « ${c.epithet.f} »`, ...(c.challenge_steps ? [`${signe(c.challenge_steps)} ${Math.abs(c.challenge_steps) > 1 ? "crans" : "cran"} de facteur de puissance`] : [])],
    tableaux: [
      ...tableau("Ce qui change", ["Quoi", "De combien"], change),
      ...tableau("Sur quelles créatures", ["Condition", "Lesquelles"], pour),
      ...tableau("Où elle naît", ["Combien", "Où"], [...(c.born?.often ? [["Souvent", lieux(c.born.often)]] : []), ...(c.born?.only ? [["Seulement", lieux(c.born.only)]] : []), ...(c.born?.never ? [["Jamais", lieux(c.born.never)]] : [])]),
    ],
  };
}

/** La fiche d'un bloc des règles sans classes ; rien pour un autre bloc, ou une donnée illisible. */
export function vueSansClasse(blockType: string, data: unknown): VueDeFiche | null {
  const lire = <T>(schema: { safeParse: (d: unknown) => { success: boolean; data?: T } }, dire: (d: T) => VueDeFiche): VueDeFiche | null => {
    const lu = schema.safeParse(data);
    return lu.data === undefined ? null : dire(lu.data);
  };
  switch (blockType) {
    case "skill":
      return lire(zSkillBlockData, vueDeCompetence);
    case "gift":
      return lire(zGiftBlockData, vueDuDon);
    case "origin":
      return lire(zOriginBlockData, vueDeLOrigine);
    case "creature_template":
      return lire(zCreatureTemplateBlockData, vueDuGabarit);
    default:
      return null;
  }
}
