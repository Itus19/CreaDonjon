import { SeededRng } from "../dice/rng";
import type { StatblockBlockData, StatblockEntry, VieDUnPnj } from "../schemas/blocks/statblock";
import { deriveSeed } from "../worldgen/seed";
import { VIE_DE_REFERENCE } from "../worldgen/longevite";
import { estLeMetier } from "../worldgen/terreDeNaissance";
import { ABILITIES, SKILLS, SKILL_ABILITIES, type Skill } from "./abilities";
import { competenceApprise, FOND_DE_LA_CARACTERISTIQUE, lecteurDeCompetences, PV_DE_DEPART, PV_PAR_VIGUEUR, type CatalogueDeCompetences, type CompetenceDuJeu, type LecteurDeCompetences } from "./competences";
import { donsPortes, lectureSousDons, pratiqueSousDons, pvParVigueur, type DonPorte, type DonsPortes } from "./dons";
import { choixDeLOrigine, heuresDeDepart, naitre, partageDesHeures, type JeuDeNaissance, type OrigineDuJeu } from "./naitre";
import { cleDeCompetence, degatsDeFormule, formuleDeDegats, npcAttackFromAction } from "./npcRolls";
import { donsTires, foyerTire } from "./personnageNe";
import { donPourCanaliser, jeuDansCeMonde } from "./reglagesDeNaissance";
import type { CranDeCanalisation } from "../worldgen/canalisation";
import { apprisAvantLeJeu, heuresPour, NIVEAU_MAX_EN_SOLITAIRE, PART_DU_FOND, type PratiqueGardee } from "./pratique";
import { ageDeLaVie, duCorps, facteurDeLAge, regler, vieDansLaPartie, vivreJusqua, type NiveauPerdu } from "./vieillir";

/**
 * V5-47 (`specs/regles-sans-classes.md` §5.2, ADR 0226) — un PNJ dans des
 * règles sans classes. Son âge, son métier et son origine disent ses heures,
 * tirées une fois à la naissance de sa page ; il naît par `naitre`, comme un
 * personnage, et vieillit par `vieillir.ts`. Les nombres de sa fiche sont ceux
 * de ses heures. Module PUR.
 */

// ——— Son métier ———————————————————————————————————————————————————————————————

/** Le métier que dit un archétype de vie quand on n'en sait pas plus ; absent, la personne n'a pas de métier. */
const METIER_DE_L_ARCHETYPE: Readonly<Record<string, string>> = {
  personnel_de_lieu: "aubergiste",
  artisan: "artisan",
  journalier: "paysan",
  marchand_etabli: "marchand",
  marchand_ambulant: "colporteur",
  garde: "garde",
  mercenaire: "mercenaire",
  pretre: "prêtre",
  joueur: "voleur",
  voyageur: "caravanier",
  messager: "messager",
  saltimbanque: "saltimbanque",
  malfrat: "voleur",
  revendeur: "contrebandier",
  noble: "noble",
  figure_general: "capitaine",
  figure_chef: "brigand",
  figure_fondateur: "seigneur",
  figure_heros: "chevalier",
  figure_guide: "caravanier",
  figure_prophete: "prêtre",
};

const enVit = (metier: string, debuts: readonly string[] | undefined): boolean => debuts?.some((d) => estLeMetier(metier, d) || metier.split(/[\s,'’]+/).some((mot) => estLeMetier(mot, d))) ?? false;

interface MetierVecu {
  origine: OrigineDuJeu | undefined;
  /** La compétence qui porte ce métier, quand sa fiche le nomme. */
  competence: CompetenceDuJeu | undefined;
}
/** Le métier dit s'il est connu de ces règles, sinon celui de l'archétype. */
function metierVecu(metiers: readonly (string | null | undefined)[], jeu: JeuDeNaissance): MetierVecu {
  for (const m of metiers) {
    if (!m) continue;
    const origine = jeu.origines.find((o) => enVit(m, o.trades));
    const competence = jeu.competences.find((c) => enVit(m, c.trades));
    if (origine || competence) return { origine, competence };
  }
  return { origine: undefined, competence: undefined };
}

// ——— Son âge ——————————————————————————————————————————————————————————————————

/** Les âges d'un archétype, en part de la longévité ; les autres sont des adultes de tout âge. */
const AGES: Readonly<Record<string, readonly [number, number]>> = { enfant: [0.07, 0.17], vieillard: [0.72, 0.88] };
const AGE_ORDINAIRE = [0.22, 0.62] as const;
/** Ceux que leur fiche de départ dit aguerris ont vécu. */
const AGUERRIS: ReadonlySet<string> = new Set(["veteran", "gladiator", "knight", "bandit-captain", "berserker", "assassin", "mage", "archmage", "priest", "cult-fanatic", "druid"]);
const AGE_AGUERRI = [0.36, 0.6] as const;

const entre = (rng: SeededRng, [min, max]: readonly [number, number]): number => min + ((max - min) * rng.nextInt(1_000)) / 1_000;

// ——— Naître ———————————————————————————————————————————————————————————————————

export interface PnjANaitre {
  /** Sa graine : la même personne naît toujours pareille. */
  graine: number;
  archetype?: string | undefined;
  /** Son métier en clair, quand on le sait (« forgeron »). */
  metier?: string | null | undefined;
  /** Sa fiche de départ du SRD : elle dit les aguerris, l'arme et l'armure. */
  fiche: Pick<StatblockBlockData, "ac" | "abilities" | "actions" | "based_on">;
  age?: number | undefined;
  adulte?: number | undefined;
  /** La longévité de son espèce. */
  vie?: number | undefined;
  espece?: string | null | undefined;
  donsDeLEspece?: readonly string[] | undefined;
  /** V5-37 : qui canalise dans ce monde ; absent : qui s'y met. */
  canalisation?: CranDeCanalisation | undefined;
  /** V5-28 : faux dans une partie sans vieillesse : les années déjà vécues n'ont rien pris. */
  vieillesse?: boolean;
  parents?: readonly { species: string | null; gifts?: readonly DonPorte[] | undefined }[] | undefined;
}

/** Ce que le métier et le corps prennent de ses heures d'adulte ; le reste va à l'ordinaire (choix maison). */
const PART_DU_METIER = 0.65;
const PART_DU_CORPS = 0.1;
/**
 * Jusqu'où mène une vie ordinaire (choix maisons, à régler). Un métier s'exerce
 * pour de bon et n'a pas de plafond (§2.2) ; ce qu'on fait à côté s'apprend
 * seul (§3.1) ; une arme ne sert presque jamais pour de bon, on s'y entraîne ;
 * et le corps ne s'endurcit plus à refaire les mêmes gestes. Qui a connu la
 * guerre ou l'aventure (les aguerris) n'a aucun de ces plafonds.
 */
const PLAFOND_DE_L_ORDINAIRE = NIVEAU_MAX_EN_SOLITAIRE;
const PLAFOND_DE_L_EXERCICE = 9;
const PLAFOND_DU_FOND = 3;
const PLAFOND_DU_FOND_EXERCE = 6;
/** Combien d'autres compétences l'ordinaire de sa vie lui a données. */
const AUTRES_COMPETENCES = 3;
const ADULTE_ORDINAIRE = 18;

const modificateur = (valeur: number): number => Math.floor((valeur - 10) / 2);
const motsDeCle = (cle: string): string => cle.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).sort().join("-");
/** La clé d'arme que nomme une action : « Light Crossbow » et `light-crossbow` sont la même. */
function armeDeLAction(a: Pick<StatblockEntry, "name" | "id">, catalogue: CatalogueDeCompetences): string | null {
  const dites = [a.id ?? "", a.name].map(motsDeCle);
  return catalogue.flatMap((c) => c.weapons ?? []).find((w) => dites.includes(motsDeCle(w))) ?? null;
}

/** Les compétences d'une origine et leur part, ses choix faits : `prefere` d'abord, puis au sort. */
function duMetier(o: OrigineDuJeu, competences: CatalogueDeCompetences, prefere: (c: CompetenceDuJeu) => boolean, rng: SeededRng): { choix: string[]; parts: Map<string, number> } {
  const choix = choixDeLOrigine(o, competences).flatMap((permises) => {
    const voulues = permises.filter(prefere);
    const parmi = voulues.length > 0 ? voulues : permises;
    return parmi.length > 0 ? [parmi[rng.nextInt(parmi.length)]!.key] : [];
  });
  const restants = [...choix];
  const parts = new Map<string, number>();
  for (const s of o.skills) {
    const cle = "skill" in s ? s.skill : "choose" in s ? restants.shift() : undefined;
    if (cle && competences.some((c) => c.key === cle)) parts.set(cle, (parts.get(cle) ?? 0) + heuresPour(s.level));
  }
  return { choix, parts };
}

const total = (parts: ReadonlyMap<string, number>): number => [...parts.values()].reduce((a, b) => a + b, 0);

const duCombat = (c: CompetenceDuJeu): boolean => (c.weapons?.length ?? 0) > 0 || (c.roles ?? []).some((r) => r === "armor" || r === "shield" || r === "unarmed");

/** Une année de sa vie : son métier, le corps qu'elle use, et trois choses de plus. Les parts font un. */
function sesJournees(metier: ReadonlyMap<string, number>, jeu: JeuDeNaissance, qui: { magie: boolean; aguerri: boolean }, rng: SeededRng): Pick<VieDUnPnj, "work" | "core_cap"> {
  const fiche = new Map(jeu.competences.map((c) => [c.key, c]));
  const vigueur = jeu.competences.find((c) => c.core === "vigor");
  // Le reste vient de ce qu'enseignent les autres vies ordinaires ; la magie ne s'attrape pas en passant.
  const ordinaires = [...new Set(jeu.origines.filter((o) => qui.magie || !demandeUneEcole(o)).flatMap((o) => o.skills.flatMap((s) => ("skill" in s ? [s.skill] : []))))].filter((k) => !metier.has(k) && fiche.has(k) && !fiche.get(k)!.core);
  const autres: string[] = [];
  while (autres.length < AUTRES_COMPETENCES && ordinaires.length > 0) autres.push(...ordinaires.splice(rng.nextInt(ordinaires.length), 1));
  const poids = new Map<string, number>();
  const ajouter = (cle: string, part: number) => poids.set(cle, (poids.get(cle) ?? 0) + part);
  for (const [cle, p] of metier) ajouter(cle, (PART_DU_METIER * p) / total(metier));
  if (vigueur) ajouter(vigueur.key, PART_DU_CORPS);
  for (const cle of autres) ajouter(cle, Math.max(0, 1 - PART_DU_CORPS - (metier.size > 0 ? PART_DU_METIER : 0)) / autres.length);
  const soldat = [...metier.keys()].some((k) => duCombat(fiche.get(k)!));
  const plafond = (cle: string): number | undefined => (qui.aguerri || fiche.get(cle)!.core ? undefined : !metier.has(cle) ? PLAFOND_DE_L_ORDINAIRE : duCombat(fiche.get(cle)!) ? PLAFOND_DE_L_EXERCICE : undefined);
  const somme = total(poids);
  return {
    work: Object.fromEntries([...poids].map(([cle, p]) => [cle, { share: p / somme, ...(plafond(cle) !== undefined ? { cap: plafond(cle)! } : {}) }])),
    ...(qui.aguerri ? {} : { core_cap: soldat ? PLAFOND_DU_FOND_EXERCE : PLAFOND_DU_FOND }),
  };
}
const demandeUneEcole = (o: OrigineDuJeu): boolean => o.needs?.includes("magic_school") ?? false;

/** La vie d'un PNJ, tirée de sa graine ; `null` si ces règles n'ont aucune origine. */
export function naitrePnj(p: PnjANaitre, regles: JeuDeNaissance): VieDUnPnj | null {
  const cran = p.canalisation ?? "learned";
  const jeu = jeuDansCeMonde(regles, cran);
  const rng = new SeededRng(deriveSeed(p.graine, "vie-de-pnj"));
  const lifespan = p.vie ?? VIE_DE_REFERENCE;
  const adult = p.adulte ?? ADULTE_ORDINAIRE;
  const aguerri = AGUERRIS.has(p.fiche.based_on?.key ?? "");
  const tire = Math.round(lifespan * entre(rng, AGES[p.archetype ?? ""] ?? (aguerri ? AGE_AGUERRI : AGE_ORDINAIRE)));
  const age = p.age ?? (p.archetype === "enfant" ? Math.min(tire, Math.ceil(adult) - 1) : Math.max(tire, Math.ceil(adult)));

  const { origine: duTravail, competence } = metierVecu([p.metier, METIER_DE_L_ARCHETYPE[p.archetype ?? ""]], jeu);
  const armes = new Set(p.fiche.actions.flatMap((a) => armeDeLAction(a, jeu.competences) ?? []));
  const prefere = (c: CompetenceDuJeu) => c.key === competence?.key || (!competence && (c.weapons?.some((w) => armes.has(w)) ?? false));
  const metier = duTravail ? duMetier(duTravail, jeu.competences, prefere, rng) : { choix: [], parts: new Map<string, number>() };
  if (competence && !metier.parts.has(competence.key)) metier.parts.set(competence.key, Math.max(heuresPour(5), ...metier.parts.values()));

  // Deux fois sur trois, on fait le métier de la maison où l'on a grandi.
  const magie = duTravail !== undefined && demandeUneEcole(duTravail);
  const autres = jeu.origines.filter((o) => !demandeUneEcole(o));
  const ailleurs = autres.length > 0 ? autres[rng.nextInt(autres.length)]! : jeu.origines[0];
  const deLaMaison = duTravail !== undefined && rng.nextInt(3) < 2;
  const origine = deLaMaison ? duTravail : (ailleurs ?? duTravail);
  if (!origine) return null;
  const choices = deLaMaison ? metier.choix : duMetier(origine, jeu.competences, () => false, rng).choix;

  const enTete = [...metier.parts].filter(([k]) => !jeu.competences.find((c) => c.key === k)?.core).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const journees = sesJournees(metier.parts, jeu, { magie, aguerri }, rng);
  const temps = partageDesHeures(heuresDeDepart(age, adult));

  // V5-37 : là où la magie est réservée, qui en vit est né avec le don qu'il faut.
  const vitDeMagie = magie || [...metier.parts.keys()].some((k) => jeu.competences.find((c) => c.key === k)?.roles?.includes("channeling"));
  const donsDeLEspece = [...new Set([...(p.donsDeLEspece ?? []).filter((k) => jeu.dons.some((d) => d.key === k)), ...(vitDeMagie ? donPourCanaliser(jeu, cran).map((d) => d.key) : [])])];
  // Une personne sur deux n'a rien de particulier ; les autres, comme un personnage tiré au sort.
  const dons = rng.nextInt(2) === 0 ? donsTires(rng, jeu, donsDeLEspece.map((key) => ({ key }))) : [];
  const naissance = {
    id: `pnj:${p.graine}`, age, adulte: adult, sang: { species: p.espece ?? null, ...(p.parents?.length ? { parents: p.parents } : {}) },
    foyers: [{ home: foyerTire(rng, origine.raised_by ?? []), origin: origine.key, choices }], jeunesse: enTete, libres: {}, donsDeLEspece, canalisation: cran,
  };
  // Ce que le sang ou le sort ont donné peut exclure un don tiré : on naît alors sans ceux du budget.
  const essai = naitre({ ...naissance, dons }, jeu, null);
  const fini = "ne" in essai ? essai : naitre({ ...naissance, dons: [] }, jeu, null);
  if (!("ne" in fini)) return null;
  const portes = donsPortes(jeu.dons, fini.ne.gifts);
  // Après l'enfance et la jeunesse, ses journées ; puis les années déjà vécues prennent leur part, par les mêmes jets que ceux d'un personnage.
  const vecue = travailler(fini.ne.practice, { ...journees, adult, lifespan }, { heures: temps.libres + (enTete === null ? temps.jeunesse : 0) }, portes, jeu.competences);
  const { pratique } = vivreJusqua(vecue, { id: naissance.id, graine: p.graine, vie: vieDansLaPartie(lifespan, p.vieillesse), dons: portes, catalogue: jeu.competences }, adult, age);
  return {
    age, adult, lifespan, practice: pratique, gifts: fini.ne.gifts, ...journees, origin: origine.key,
    ...(enTete ? { craft: enTete } : {}),
    armor: Math.max(0, p.fiche.ac.value - 10 - modificateur(p.fiche.abilities.dex)),
  };
}

// ——— Les années ———————————————————————————————————————————————————————————————

/** L'âge d'aujourd'hui, tel que ses années l'ont compté. */
export const ageDuPnj = (v: Pick<VieDUnPnj, "age" | "practice">): number => v.practice.aged?.age ?? v.age;

/** Les heures d'une année de travail, comme avant le jeu (`naitre.ts`). */
const heuresDUneAnnee = (age: number, adulte: number): number => heuresDeDepart(age + 1, adulte) - heuresDeDepart(age, adulte);

/**
 * Les années pleines depuis la dernière fois : son travail les remplit, puis
 * l'âge en prend sa part. La première fois, on note seulement le jour. `null` :
 * rien n'a changé. `mort` : l'âge où la vieillesse l'emporte.
 */
export function passerLesAnnees(v: VieDUnPnj, temps: { id: string; graine: number; jour: number; joursParAn: number; suspendu?: boolean; /** V5-28 : faux, l'âge n'use personne dans cette partie. */ vieillesse?: boolean }, jeu: JeuDeNaissance): { vie: VieDUnPnj; ans: number; pertes: NiveauPerdu[]; mort: number | null } | null {
  const dons = donsPortes(jeu.dons, v.gifts);
  const qui = { id: temps.id, graine: temps.graine, vie: vieDansLaPartie(v.lifespan, temps.vieillesse), dons, catalogue: jeu.competences };
  const depuis = v.practice.aged;
  const ans = depuis && !temps.suspendu ? Math.max(0, Math.floor((temps.jour - depuis.day) / temps.joursParAn)) : 0;
  let practice: PratiqueGardee = v.practice;
  for (let i = 0; i < ans; i++) practice = travailler(practice, v, { heures: heuresDUneAnnee(depuis!.age + i, v.adult), age: depuis!.age + i, vieillesse: temps.vieillesse }, dons, jeu.competences);
  const r = regler(practice, qui, { ...temps, ageConnu: v.age });
  return r ? { vie: { ...v, practice: r.pratique }, ans, pertes: r.pertes, mort: r.mort } : null;
}

/** Des heures de sa vie ordinaire, réparties comme ses journées. `age` : ce que l'âge change à l'apprentissage du corps. */
function travailler(p: PratiqueGardee, v: Pick<VieDUnPnj, "work" | "core_cap" | "adult" | "lifespan">, temps: { heures: number; age?: number; vieillesse?: boolean | undefined }, dons: DonsPortes, catalogue: CatalogueDeCompetences): PratiqueGardee {
  const auPlus = (a: number | undefined, b: number | undefined) => Math.min(a ?? Infinity, b ?? Infinity);
  return Object.entries(v.work).reduce((acc, [cle, { share, cap }]) => {
    const c = catalogue.find((x) => x.key === cle);
    const apprise = competenceApprise(catalogue, cle);
    if (!c || !apprise) return acc;
    const sous = pratiqueSousDons(dons, c);
    const facteur = (sous.facteur ?? 1) * (temps.age === undefined ? 1 : facteurDeLAge(ageDeLaVie(temps.age, v.lifespan, v.adult), { corps: duCorps(c), langue: false }, temps.vieillesse));
    const avant = acc.hours[cle] ?? 0;
    const apres = apprisAvantLeJeu(acc, { key: cle }, temps.heures * share, { ...sous, facteur, plafond: auPlus(sous.plafond, c.core ? v.core_cap : cap) });
    // Le quart qui va au fond, sans dépasser ce que ces journées en font.
    return apprise.trains ? apprisAvantLeJeu(apres, { key: apprise.trains }, ((apres.hours[cle] ?? 0) - avant) * PART_DU_FOND, { plafond: auPlus(v.core_cap, undefined) }) : apres;
  }, p);
}

// ——— Sa fiche —————————————————————————————————————————————————————————————————

const signe = (n: number): string => (n < 0 ? `-${-n}` : `+${n}`);
const JET = /((?:Attack Roll|corps à corps(?: ou (?:à )?distance)?|distance)\s*:?\s*)[+\-−]\s*\d+/i;
const DEGATS = /((?:Hit|Touché)\s*:\s*)\d+\s*\((\d+)d(\d+)(?:\s*[+\-−]\s*\d+)?\)/i;
const DD_DES_SORTS = /((?:spell save DC|DD de sauvegarde (?:contre les sorts|des sorts))\s*:?\s*)\d+/gi;
const DES_COUPS: ReadonlySet<string> = new Set(["slashing", "piercing", "bludgeoning"]);

/** Une attaque aux nombres de ses heures : le jet, puis ce qui s'ajoute au premier dé. Le texte et les briques disent la même chose. */
function attaqueRechiffree(a: StatblockEntry, jet: number, enPlus: number): StatblockEntry {
  const text = a.text
    .replace(JET, (_t, avant: string) => `${avant}${signe(jet)}`)
    .replace(DEGATS, (_t, avant: string, n: string, faces: string) => `${avant}${Math.floor((Number(n) * (Number(faces) + 1)) / 2) + enPlus} (${n}d${faces}${enPlus > 0 ? ` + ${enPlus}` : ""})`);
  if (!a.play?.effects) return { ...a, text };
  const effects = a.play.effects.map((e) => {
    if (e.action !== "attack") return e;
    let premier = true;
    const on_hit = e.on_hit?.map((h) => {
      const d = premier && h.action === "deal_damage" ? degatsDeFormule(h.amount, h.damage_type ?? "") : null;
      if (h.action !== "deal_damage") return h;
      premier = false;
      return d && d.count > 0 ? { ...h, amount: formuleDeDegats({ ...d, bonus: enPlus }) } : h;
    });
    return { ...e, bonus: { op: "num" as const, value: jet }, ...(on_hit ? { on_hit } : {}) };
  });
  return { ...a, text, play: { ...a.play, effects } };
}

/** La moitié de la compétence de fond que cette arme travaille s'ajoute à ses dégâts (V5-24). */
function degatsDeLArme(l: LecteurDeCompetences, competence: CompetenceDuJeu | undefined): number {
  const fond = competence?.trains === "reflexes" ? "reflexes" : "power";
  return Math.floor(l.fond(fond).level / 2);
}

export interface LibellesDeFiche {
  /** Le nom d'un test du SRD, dans la langue de la fiche. */
  test: (s: Skill) => string;
}

/**
 * La fiche d'un PNJ d'après ses heures : tous les nombres sont recalculés,
 * jamais ajoutés, et la recalculer deux fois ne change rien. Le reste (taille,
 * vitesse, traits, dés de ses armes) vient de sa fiche de départ.
 */
export function ficheDUnPnj(fiche: StatblockBlockData, vie: VieDUnPnj, jeu: Pick<JeuDeNaissance, "competences" | "dons">, libelles: LibellesDeFiche): StatblockBlockData {
  const { competences } = jeu;
  const dons = donsPortes(jeu.dons, vie.gifts);
  const l = lecteurDeCompetences(competences, vie.practice.hours, lectureSousDons(dons));
  const niveaux = Object.fromEntries(ABILITIES.map((a) => [a, l.fond(FOND_DE_LA_CARACTERISTIQUE[a]).level])) as Record<(typeof ABILITIES)[number], number>;
  // Sous 30, la caractéristique dit le niveau ; au-delà, la sauvegarde et les tests le portent.
  const abilities = Object.fromEntries(ABILITIES.map((a) => [a, Math.min(30, 10 + 2 * niveaux[a])])) as StatblockBlockData["abilities"];

  const skills: Record<string, number> = {};
  for (const s of SKILLS) {
    const lu = l.test(s).level;
    if (lu !== modificateur(abilities[SKILL_ABILITIES[s]])) skills[libelles.test(s)] = lu;
  }
  for (const c of competences) {
    const niveau = l.propres[c.key];
    if (niveau && !c.core && cleDeCompetence(c.name) === null && skills[c.name] === undefined) skills[c.name] = niveau;
  }

  const duMetier = vie.craft ? l.lire(vie.craft).level : 0;
  const armes: number[] = [];
  const actions = fiche.actions.map((a): StatblockEntry => {
    const text = a.text.replace(DD_DES_SORTS, (_t, avant: string) => `${avant}${8 + duMetier}`);
    const lue = npcAttackFromAction(a);
    if (!lue) return { ...a, text };
    const cle = armeDeLAction(a, competences);
    // Une attaque qui n'est pas un coup se joue par son métier : la foi, les arcanes (V5-31 les composera).
    if (cle === null && !DES_COUPS.has(lue.damage[0]?.type ?? "")) return attaqueRechiffree({ ...a, text }, duMetier, 0);
    const lu = cle === null ? l.role("unarmed") : l.arme(cle);
    armes.push(lu.level);
    return attaqueRechiffree({ ...a, text }, lu.level, degatsDeLArme(l, competences.find((c) => c.key === lu.key)));
  });

  const parade = Math.max(l.fond("reflexes").level, ...(armes.length > 0 ? armes : [l.role("unarmed").level]));
  const pvParNiveau = PV_PAR_VIGUEUR + pvParVigueur(dons).reduce((s, d) => s + d.value, 0);
  const { hit_dice: _des, ...hp } = fiche.hp;
  void _des;
  return {
    ...fiche,
    abilities,
    ac: { ...fiche.ac, value: 10 + vie.armor + Math.floor(parade / 2) },
    hp: { ...hp, value: Math.max(1, PV_DE_DEPART + pvParNiveau * l.fond("vigor").level) },
    saving_throws: niveaux,
    skills,
    ...(fiche.senses !== undefined ? { senses: fiche.senses.replace(/((?:passive[ _]perception|perception passive)\s*)\d+/i, (_t, avant: string) => `${avant}${10 + l.test("perception").level}`) } : {}),
    actions,
    life: vie,
  };
}

/** Ses dons et ses tares, en traits de sa fiche : le MJ les lit, un indice les découvre. */
export const traitsDesDons = (jeu: Pick<JeuDeNaissance, "dons">, gifts: readonly DonPorte[], texte: (kind: "gift" | "flaw") => string): StatblockEntry[] =>
  gifts.flatMap((g) => {
    const d = jeu.dons.find((x) => x.key === g.key);
    return d ? [{ name: d.name, text: texte(d.kind) }] : [];
  });
