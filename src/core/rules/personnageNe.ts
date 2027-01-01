import { SeededRng } from "../dice/rng";
import type { CharacterBlockData } from "../schemas/blocks/character";
import type { InventoryBlockData, InventoryItem } from "../schemas/blocks/inventory";
import { givenName, houseName } from "../worldgen/history/lineages";
import { splitCp } from "./currency";
import { BUDGET_DE_DONS, refusDesDons, type DonPorte } from "./dons";
import type { Foyer } from "./foyers";
import { choixDeLOrigine, heuresDeDepart, naitre, partageDesHeures, type JeuDeNaissance, type Naissance, type Ne } from "./naitre";
import { graineDuTirage, type GenreTire } from "./personnageTire";
import { niveauDe } from "./pratique";
import { donPourCanaliser, jeuDansCeMonde, NAISSANCE_PAR_DEFAUT, type ReglagesDeNaissance } from "./reglagesDeNaissance";
import { SERVICES_SRD } from "./servicesSrd";

/**
 * V5-52 (`specs/regles-sans-classes.md` §5) — un personnage tiré au sort dans
 * des règles sans classes : un par origine, là où les règles à classes en
 * tirent un par classe (`personnageTire.ts`). La graine, l'origine et le
 * compteur disent tout : le serveur refait le même tirage quand on le choisit.
 * Module PUR.
 */

export interface EspeceANaitre {
  key: string;
  label: string;
  adulte: number;
  gifts: readonly string[];
}

export interface PersonnageNe {
  origine: string;
  compteur: number;
  especeKey: string | null;
  givenName: string;
  familyName: string;
  gender: GenreTire | "unspecified";
  age: number;
  home: Foyer;
  /** V5-26 : les foyers d'une enfance choisie, dans leur ordre ; absents : `home` et `origine` seuls. */
  homes?: { home: Foyer; origin: string }[];
  ne: Ne;
  description: string;
}

/** Combien de foyers sur vingt (choix maison) ; une institution ou la rue seulement là où l'origine les permet. */
const FOYERS_COURANTS: readonly (readonly [Foyer, number])[] = [["two_parents", 10], ["one_parent", 3], ["grandparents", 2], ["kin", 2], ["adoptive", 2], ["master", 1]];
const DONS_TIRES_MAX = 2;

const PASSES: Readonly<Record<Foyer, string>> = {
  two_parents: "{p} a grandi entre ses deux parents",
  one_parent: "{p} n'a connu qu'un de ses deux parents",
  grandparents: "{p} a grandi chez ses grands-parents",
  kin: "{p} a grandi auprès des siens, sans ses parents",
  adoptive: "{p} a grandi dans une famille d'adoption",
  master: "{p} a grandi chez la personne qui lui a appris son métier",
  institution: "{p} a grandi entre les murs d'une institution",
  none: "{p} a grandi sans personne",
};

/** Qui a élevé cette personne, et dans quel milieu. */
export const direLePasse = (home: Foyer, prenom: string, origine: string): string => `${PASSES[home].replace("{p}", prenom)} (${origine}).`;

const pick = <T>(rng: SeededRng, l: readonly T[]): T => l[rng.nextInt(l.length)]!;
function melange<T>(rng: SeededRng, l: readonly T[]): T[] {
  const r = [...l];
  for (let i = r.length - 1; i > 0; i--) {
    const j = rng.nextInt(i + 1);
    [r[i], r[j]] = [r[j]!, r[i]!];
  }
  return r;
}

export function foyerTire(rng: SeededRng, eleve: readonly ("institution" | "none")[]): Foyer {
  // Qui n'a eu personne : c'est toute cette origine.
  if (eleve.includes("none")) return "none";
  const parmi = eleve.includes("institution") ? [...FOYERS_COURANTS, ["institution", 3] as const] : FOYERS_COURANTS;
  let n = rng.nextInt(parmi.reduce((s, [, poids]) => s + poids, 0));
  for (const [f, poids] of parmi) if ((n -= poids) < 0) return f;
  return "two_parents";
}

/** Un don ou deux que le budget permet, avec parfois la tare qui les paie ; jamais un don de lignée, que rien ici ne prouve. */
export function donsTires(rng: SeededRng, jeu: JeuDeNaissance, recus: readonly DonPorte[], budget: number = BUDGET_DE_DONS): DonPorte[] {
  const nomme = (key: string): DonPorte => {
    const choix = jeu.dons.find((d) => d.key === key)?.choose;
    const permises = choix ? jeu.competences.filter((c) => choix.among?.includes(c.family) ?? true) : [];
    if (!choix || permises.length === 0) return { key };
    const elue = pick(rng, permises);
    return { key, of: choix.kind === "family" ? elue.family : elue.key };
  };
  const enVente = melange(rng, jeu.dons.filter((d) => !d.drawn && !d.lineage));
  const tare = rng.nextInt(2) === 0 ? enVente.find((d) => d.kind === "flaw") : undefined;
  let choisis: DonPorte[] = tare ? [nomme(tare.key)] : [];
  let dons = 0;
  for (const d of enVente) {
    if (d.kind !== "gift" || dons >= DONS_TIRES_MAX) continue;
    const essai = [...choisis, nomme(d.key)];
    if (refusDesDons(jeu.dons, jeu.competences, { choisis: essai, recus, budget }).length > 0) continue;
    choisis = essai;
    dons += 1;
  }
  return refusDesDons(jeu.dons, jeu.competences, { choisis, recus, budget }).length > 0 ? [] : choisis;
}

const coutDe = (jeu: JeuDeNaissance, dons: readonly DonPorte[]): number => dons.reduce((n, p) => n + (jeu.dons.find((d) => d.key === p.key)?.cost ?? 0), 0);

/** Tire la personne d'une origine ; `null` si ces règles ne la connaissent pas. */
export function tirerNaissance(regles: JeuDeNaissance, especes: readonly EspeceANaitre[], graine: number, origineKey: string, compteur: number, reglages: ReglagesDeNaissance = NAISSANCE_PAR_DEFAUT): PersonnageNe | null {
  // V5-37 : là où la magie est réservée, on n'a grandi dans une école de magie qu'avec le don qu'il faut.
  const jeu = jeuDansCeMonde(regles, reglages.channeling);
  const origine = jeu.origines.find((o) => o.key === origineKey);
  if (!origine) return null;
  const doue = origine.needs?.includes("magic_school") ? donPourCanaliser(jeu, reglages.channeling) : [];
  const rng = new SeededRng(graineDuTirage(graine, origineKey, compteur));
  const espece = especes.length > 0 ? pick(rng, especes) : null;
  const adulte = espece?.adulte ?? 18;
  // De la majorité à cinq ans de plus, à l'échelle de l'espèce.
  const age = Math.round((adulte * (18 + rng.nextInt(6))) / 18);
  const home = foyerTire(rng, origine.raised_by ?? []);

  const pris = new Set<string>();
  const choices = choixDeLOrigine(origine, jeu.competences).flatMap((permises) => {
    if (permises.length === 0) return [];
    const libres = permises.filter((c) => !pris.has(c.key));
    const elue = pick(rng, libres.length > 0 ? libres : permises).key;
    pris.add(elue);
    return [elue];
  });

  // La jeunesse : une fois sur deux une arme, sinon de quoi poursuivre ce que le foyer a commencé.
  const armes = jeu.competences.filter((c) => !c.core && c.weapons?.length);
  const duFoyer = jeu.competences.filter((c) => !c.core && (choices.includes(c.key) || origine.skills.some((s) => "skill" in s && s.skill === c.key)));
  const voies = armes.length > 0 && (duFoyer.length === 0 || rng.nextInt(2) === 0) ? armes : duFoyer;
  const jeunesse = voies.length > 0 ? pick(rng, voies).key : null;

  // Les heures libres : tenir debout, se protéger, et savoir se battre si la jeunesse ne l'a pas appris.
  const heures = partageDesHeures(reglages.starting_hours ?? heuresDeDepart(age, adulte));
  const aRepartir = Math.floor((heures.libres + (jeunesse === null ? heures.jeunesse : 0)) / 3);
  const saitSeBattre = [jeunesse, ...choices, ...duFoyer.map((c) => c.key)].some((k) => armes.some((a) => a.key === k));
  const utiles = [
    jeu.competences.find((c) => c.core === "vigor"),
    jeu.competences.find((c) => c.roles?.includes("armor")) ?? jeu.competences.find((c) => c.core === "reflexes"),
    !saitSeBattre && armes.length > 0 ? pick(rng, armes) : pick(rng, duFoyer.length > 0 ? duFoyer : jeu.competences),
  ];
  const libres: Record<string, number> = {};
  for (const c of utiles) if (c) libres[c.key] = (libres[c.key] ?? 0) + aRepartir;

  const id = `tire:${graine}:${origineKey}:${compteur}`;
  const donsDeLEspece = (espece?.gifts ?? []).filter((k) => jeu.dons.some((d) => d.key === k));
  const vie: Naissance = { id, age, adulte, sang: { species: espece?.key ?? null }, foyers: [{ home, origin: origineKey, choices }], jeunesse, libres, donsDeLEspece, dons: [...doue, ...donsTires(rng, jeu, [...donsDeLEspece.map((key) => ({ key })), ...doue], reglages.gift_budget - coutDe(jeu, doue))], budget: reglages.gift_budget, heures: reglages.starting_hours, canalisation: reglages.channeling };
  // Le sort peut donner à la naissance un don qui exclut un don tiré : on naît alors sans ceux du budget.
  const essai = naitre(vie, jeu, null);
  const fini = "ne" in essai ? essai : naitre({ ...vie, dons: doue }, jeu, null);
  if (!("ne" in fini)) return null;

  const prenom = givenName(rng);
  const familyName = houseName(rng);
  const gender = pick(rng, ["feminine", "masculine", "neutral"] as const);
  const appris = jeunesse ? jeu.competences.find((c) => c.key === jeunesse)?.name : undefined;
  const portes = fini.ne.gifts.flatMap((g) => jeu.dons.find((d) => d.key === g.key && !donsDeLEspece.includes(d.key))?.name ?? []);
  const description = [
    direLePasse(home, prenom, origine.name),
    ...(appris ? [`Ses années de jeunesse sont allées à ceci : ${appris}.`] : []),
    ...(portes.length > 0 ? [`De naissance : ${portes.join(", ")}.`] : []),
  ].join(" ");
  return { origine: origineKey, compteur, especeKey: espece?.key ?? null, givenName: prenom, familyName, gender, age, home, ne: fini.ne, description };
}

/** Ses meilleures compétences, pour sa carte. */
export function competencesEnVue(jeu: JeuDeNaissance, p: PersonnageNe, combien = 6): { key: string; name: string; level: number }[] {
  return jeu.competences
    .map((c) => ({ key: c.key, name: c.name, level: niveauDe(p.ne.practice.hours[c.key] ?? 0) }))
    .filter((c) => c.level > 0)
    .sort((a, b) => b.level - a.level || a.name.localeCompare(b.name, "fr"))
    .slice(0, combien);
}

/** Le bloc `character` : aucune classe, aucun historique ; les caractéristiques se lisent sur les compétences de fond. */
export function blocDeNaissance(p: PersonnageNe): CharacterBlockData {
  return {
    __v: 1,
    species: p.especeKey ? { kind: "rule", key: p.especeKey } : null,
    background: null,
    classes: [],
    abilities: { method: "standard_array", base: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 } },
    choices: {},
    hp_method: "fixed",
    portrait_asset_id: null,
    gender: p.gender,
    pronouns: { sets: [] },
    age: p.age,
    given_name: p.givenName,
    family_name: p.familyName,
    gifts: p.ne.gifts,
    upbringing: { homes: p.homes ?? [{ home: p.home, origin: p.origine }], literate: p.ne.literate },
  };
}

/** Une arme de sa meilleure compétence d'arme, et l'armure que son entraînement porte sans malus. */
const ARMURE_LEGERE = "leather-armor";
const NIVEAU_D_ARMURE_LEGERE = 2;
/** De quoi vivre dix jours comme chez soi (choix maison). */
const JOURS_DE_BOURSE = 10;

export function affairesDeNaissance(jeu: JeuDeNaissance, p: PersonnageNe): InventoryBlockData {
  const niveau = (key: string) => niveauDe(p.ne.practice.hours[key] ?? 0);
  const armee = jeu.competences.filter((c) => c.weapons?.length && niveau(c.key) > 0).sort((a, b) => niveau(b.key) - niveau(a.key))[0];
  const enArmure = jeu.competences.some((c) => c.roles?.includes("armor") && niveau(c.key) >= NIVEAU_D_ARMURE_LEGERE);
  const regles = [...(armee ? [armee.weapons![0]!] : []), ...(enArmure ? [ARMURE_LEGERE] : [])];
  const items: InventoryItem[] = [
    ...regles.map((key, i): InventoryItem => ({ id: `naissance-regle-${i}`, qty: 1, notes: "", ref: { kind: "rule", key } })),
    ...p.ne.goods.map((label, i): InventoryItem => ({ id: `naissance-bien-${i}`, qty: 1, notes: "", label })),
  ];
  const currency = { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 };
  for (const { coin, amount } of splitCp(p.ne.lifestyle ? SERVICES_SRD.trainDeVieCp[p.ne.lifestyle] * JOURS_DE_BOURSE : 0)) currency[coin] += amount;
  return { __v: 1, items, containers: [], currency };
}
