import { laPlusAncienne } from "./grammaire";
import type { Rng } from "../dice/rng";
import { XP_LEVEL_THRESHOLDS } from "../rules/experience";
import type { FamilleDeDenree } from "../economie/familles";
import type { PriceListGroup } from "../schemas/blocks/priceList";
import type { Axe, Axes, Condition, Foule, Situation } from "./conditions";

/**
 * Les déductions sensibles (V4-307, `specs/plume-du-moteur.md` §5) : « dans cet
 * état du jeu, ce champ lexical est permis ». Une flamme dans une faible lumière
 * permet la pénombre ; une salle pleine, le brouhaha. Sans cause dans l'état du
 * jeu, pas de détail : c'est tout ce qui sépare déduire d'inventer.
 *
 * Les mots de chaque champ sont des données (`src/i18n/plume/champsFr.ts`).
 * Module PUR.
 */
export const SENS = ["vue", "ouie", "odorat", "toucher", "corps"] as const;
export type Sens = (typeof SENS)[number];

export const CHAMPS = {
  penombre: "vue", noir: "vue", contre_jour: "vue", plein_soleil: "vue", denuement: "vue", apparat: "vue", ciel_bas: "vue", etoiles: "vue", brume: "vue", neige: "vue",
  tambourinement: "ouie", hurlement_du_vent: "ouie", ruissellement: "ouie", tonnerre: "ouie", brouhaha: "ouie", silence: "ouie", recueillement: "ouie", grillons: "ouie",
  poisson: "odorat", viande: "odorat", epices: "odorat", betail: "odorat", cuisine: "odorat", fumee: "odorat", terre_mouillee: "odorat", resine: "odorat", marais: "odorat", embruns: "odorat",
  froid: "toucher", chaleur: "toucher", vent_sur_la_peau: "toucher", averse: "toucher", moiteur: "toucher", cohue: "toucher",
  corps_fatigue: "corps", corps_faim: "corps", corps_soif: "corps", corps_transi: "corps", corps_brulant: "corps", corps_blesse: "corps", corps_peur: "corps",
} as const satisfies Record<string, Sens>;
export type CleDeChamp = keyof typeof CHAMPS;

/** Une condition, ou plusieurs dont une suffit. */
type Exigence = Condition | readonly Condition[];

export interface Deduction {
  champ: CleDeChamp;
  /** Toutes vraies. */
  si: readonly [Exigence, ...Exigence[]];
  /** Aucune vraie ; un axe seul (« percu ») vaut pour toutes ses valeurs. */
  sauf?: readonly (Condition | Axe)[];
  /** Ce qui, dans l'état du jeu, le permet. Deux touches d'un texte n'ont jamais la même. */
  cause: string;
}

const PLUIE = ["precipitation:rain", "precipitation:downpour"] as const;
const DEHORS = "exposition:outdoor";
const DEDANS = "exposition:indoor";
/** Là où la richesse d'un lieu se voit d'un coup d'œil. */
const TENU = ["lieu:inn", "lieu:tavern", "lieu:temple", "lieu:workshop", "lieu:gambling_house", "lieu:brothel"] as const;

export const DEDUCTIONS: readonly Deduction[] = [
  { champ: "penombre", si: ["lumiere:dim", "flamme"], cause: "peu de lumière, et une flamme allumée" },
  { champ: "noir", si: ["lumiere:dark", DEDANS], cause: "la nuit, dedans, sans lumière" },
  { champ: "noir", si: ["lumiere:dark", DEHORS, "ciel:overcast"], cause: "la nuit, dehors, sous un ciel couvert" },
  { champ: "contre_jour", si: ["soleil_bas", DEDANS, "ciel:clear"], sauf: ["brouillard"], cause: "le soleil bas, par temps clair" },
  { champ: "plein_soleil", si: ["lumiere:bright", DEHORS, "ciel:clear"], sauf: ["brouillard"], cause: "dehors, en plein jour, sans nuage" },
  { champ: "denuement", si: ["rang:modeste", TENU, DEDANS], sauf: ["lumiere:dark"], cause: "un lieu pauvre" },
  { champ: "apparat", si: ["rang:repute", TENU, DEDANS], sauf: ["lumiere:dark"], cause: "un lieu riche" },
  { champ: "ciel_bas", si: ["lumiere:bright", DEHORS, "ciel:overcast", "precipitation:none"], sauf: ["brouillard"], cause: "un ciel couvert" },
  { champ: "etoiles", si: ["lumiere:dark", DEHORS, "ciel:clear"], sauf: ["brouillard"], cause: "la nuit, par temps clair" },
  { champ: "brume", si: ["brouillard", DEHORS], sauf: ["lumiere:dark"], cause: "le brouillard" },
  { champ: "neige", si: ["precipitation:snow", DEHORS], sauf: ["lumiere:dark"], cause: "la neige qui tombe" },

  { champ: "tambourinement", si: ["percu:rain_on_roof", DEDANS], cause: "la pluie sur le toit" },
  { champ: "hurlement_du_vent", si: ["percu:wind_howls", DEDANS], cause: "la tempête au-dehors" },
  { champ: "ruissellement", si: [PLUIE, DEHORS], cause: "la pluie" },
  { champ: "tonnerre", si: ["percu:thunder", DEDANS], cause: "l'orage" },
  { champ: "tonnerre", si: ["precipitation:thunderstorm", DEHORS], cause: "l'orage" },
  { champ: "brouhaha", si: ["foule:plein", ["lieu:inn", "lieu:tavern", "lieu:market", "lieu:gambling_house"]], cause: "la foule d'un lieu où l'on parle" },
  { champ: "silence", si: ["moment:nuit", DEDANS, ["foule:vide", "foule:seul"]], sauf: ["percu"], cause: "la nuit, et presque personne" },
  { champ: "recueillement", si: ["lieu:temple", DEDANS, ["foule:seul", "foule:peu", "foule:du_monde"]], sauf: ["percu"], cause: "des gens dans un temple" },
  { champ: "grillons", si: ["moment:nuit", DEHORS, "saison:summer", "ciel:clear", ["biome:grassland", "biome:savanna", "biome:temperate_deciduous_forest"]], sauf: ["vent:wind", "vent:gale"], cause: "une nuit d'été claire" },

  { champ: "poisson", si: ["etal_poisson"], cause: "du poisson à l'étal" },
  { champ: "viande", si: ["etal_viande"], cause: "de la viande à la vente" },
  { champ: "epices", si: ["etal_epices"], cause: "des épices à l'étal" },
  { champ: "betail", si: ["etal_betes"], cause: "des bêtes à vendre" },
  { champ: "cuisine", si: ["on_y_mange", ["lieu:inn", "lieu:tavern"], ["moment:midi", "moment:soir"], ["foule:du_monde", "foule:plein"]], cause: "l'heure du repas, là où l'on sert à manger" },
  { champ: "fumee", si: ["lumiere:dim", "flamme", DEDANS], cause: "la fumée d'une flamme allumée, dedans" },
  { champ: "terre_mouillee", si: [["precipitation:drizzle", "precipitation:rain"], DEHORS], sauf: ["saison:winter"], cause: "la pluie sur le sol" },
  { champ: "resine", si: ["biome:taiga", DEHORS], cause: "le pays de taïga" },
  { champ: "marais", si: ["biome:wetland", DEHORS], cause: "le pays de marais" },
  { champ: "embruns", si: ["biome:marine", DEHORS], cause: "la mer toute proche" },

  { champ: "froid", si: [["temperature:freezing", "temperature:cold"], DEHORS], sauf: ["corps_transi"], cause: "le froid" },
  { champ: "froid", si: ["percu:cold_seeps", DEDANS], sauf: ["corps_transi"], cause: "le froid" },
  { champ: "chaleur", si: [["temperature:hot", "temperature:scorching"], DEHORS], sauf: ["corps_brulant"], cause: "la chaleur" },
  { champ: "chaleur", si: ["percu:stifling_heat", DEDANS], sauf: ["corps_brulant"], cause: "la chaleur" },
  { champ: "vent_sur_la_peau", si: [["vent:wind", "vent:gale"], [DEHORS, "exposition:sheltered"]], cause: "le vent" },
  { champ: "averse", si: [PLUIE, DEHORS], cause: "la pluie" },
  { champ: "moiteur", si: ["biome:tropical_rainforest", DEHORS], cause: "le pays de forêt humide" },
  { champ: "cohue", si: ["foule:plein"], cause: "la foule" },

  { champ: "corps_fatigue", si: ["corps_fatigue"], cause: "l'Épuisement du personnage" },
  { champ: "corps_faim", si: ["corps_faim"], cause: "la faim du personnage" },
  { champ: "corps_soif", si: ["corps_soif"], cause: "la soif du personnage" },
  { champ: "corps_transi", si: ["corps_transi"], cause: "le froid extrême qui menace le personnage" },
  { champ: "corps_brulant", si: ["corps_brulant"], cause: "la chaleur extrême qui menace le personnage" },
  { champ: "corps_blesse", si: ["corps_blesse"], cause: "la blessure du personnage" },
  { champ: "corps_peur", si: ["corps_peur"], cause: "le personnage est Effrayé" },
];

const vraie = (e: Exigence, vraies: ReadonlySet<string>) => (typeof e === "string" ? vraies.has(e) : e.some((c) => vraies.has(c)));
const leve = (s: string, vraies: ReadonlySet<string>) => vraies.has(s) || [...vraies].some((v) => v.startsWith(`${s}:`));

/** Tout ce que la situation permet de sentir. */
export function deduire(vraies: ReadonlySet<string>): Deduction[] {
  return DEDUCTIONS.filter((d) => d.si.every((e) => vraie(e, vraies)) && !(d.sauf ?? []).some((s) => leve(s, vraies)));
}

/** La déduction s'appuie-t-elle sur l'une de ces conditions ? La touche dit alors déjà ce qu'elles diraient. */
export const sAppuieSur = (d: Deduction, conditions: ReadonlySet<string>): boolean => d.si.flat().some((c) => conditions.has(c));

export const TOUCHES_MAX = 2;

/** Au plus `combien` touches : jamais deux du même sens ni de la même cause, ni celles de la fois d'avant. */
export function tirerLesTouches(p: { vraies: ReadonlySet<string>; dejaDits: ReadonlySet<string>; combien: number; rng: Rng }): Deduction[] {
  const possibles = deduire(p.vraies);
  let reste = possibles.filter((d) => !p.dejaDits.has(d.champ));
  if (reste.length === 0) {
    // Tout a déjà été senti : le plus ancien revient, jamais ce qu'on vient de lire.
    const derniers = new Set([...p.dejaDits].slice(-TOUCHES_MAX));
    const anciens = possibles.filter((d) => !derniers.has(d.champ));
    if (anciens.length > 0) reste = [laPlusAncienne(anciens, (d) => d.champ, p.dejaDits)];
  }
  const prises: Deduction[] = [];
  while (reste.length > 0 && prises.length < Math.min(p.combien, TOUCHES_MAX)) {
    const d = reste[p.rng.nextInt(reste.length)]!;
    prises.push(d);
    reste = reste.filter((x) => CHAMPS[x.champ] !== CHAMPS[d.champ] && x.cause !== d.cause);
  }
  return prises;
}

/** Une flamme allumée éclaire la nuit : on n'y est plus dans le noir. */
export const lumiereAvecFlamme = (ambiante: Axes["lumiere"], flamme: boolean): Axes["lumiere"] => (flamme && ambiante === "dark" ? "dim" : ambiante);

/** Le soleil est bas à l'heure qui ouvre et à celle qui ferme le plein jour (`lightingAt`). */
export const soleilBas = (heure: number): boolean => heure === 7 || heure === 18;

/** Ce que le lieu vend, tel que son étal ou sa carte le dit. */
export function etalDe(offres: readonly { group: PriceListGroup; family?: FamilleDeDenree }[]): Situation {
  const enVente = (f: FamilleDeDenree) => offres.some((o) => o.family === f && (o.group === "goods" || o.group === "herbs"));
  const plat = (o: { group: PriceListGroup }) => o.group === "starters" || o.group === "mains";
  return {
    etal_poisson: enVente("fish"),
    etal_viande: enVente("meat") || offres.some((o) => o.family === "meat" && plat(o)),
    etal_epices: enVente("spices"),
    etal_betes: enVente("livestock"),
    on_y_mange: offres.some(plat),
  };
}

/** Combien de monde, rapporté à la place (en m²) quand on la connaît. */
export function fouleDe(presents: number, surface: number | null): Foule {
  if (presents === 0) return "vide";
  if (presents === 1) return "seul";
  const place = surface === null ? null : surface / presents;
  if (presents >= 8 ? place === null || place <= 12 : presents >= 5 && place !== null && place <= 5) return "plein";
  return presents >= 4 ? "du_monde" : "peu";
}

/**
 * Une blessure sérieuse, sans relire la fiche pour connaître le maximum de
 * points de vie : la moitié de ce qu'a, à ce niveau, le personnage le plus
 * fragile (d6, Constitution −1). Une personne robuste peut être blessée sans
 * que cela se dise ; personne ne l'est à tort.
 */
export function serieusementBlesse(pv: number, xp: number): boolean {
  // Un niveau de moins que ses points d'expérience n'en donnent : il n'est peut-être pas encore pris.
  const niveau = Math.max(1, XP_LEVEL_THRESHOLDS.filter((seuil) => xp >= seuil).length - 1);
  return pv > 0 && pv * 2 <= 2 + 3 * niveau;
}

/** Ce que l'état du personnage lui fait sentir. */
export function corpsDuPersonnage(p: {
  epuisement: number;
  conditions: readonly string[];
  blesse: boolean;
  faim: boolean;
  soif: boolean;
  froid: boolean;
  chaleur: boolean;
}): Situation {
  return {
    corps_fatigue: p.epuisement > 0,
    corps_faim: p.faim,
    corps_soif: p.soif,
    corps_transi: p.froid,
    corps_brulant: p.chaleur,
    corps_blesse: p.blesse,
    corps_peur: p.conditions.includes("frightened"),
  };
}
