import { SeededRng } from "../dice/rng";
import { PERSONALITY_POLE_KEYS } from "../psyche/keys";
import { MOTIVES } from "../psyche/motives";
import type { CastPerson, CastPool, CastRelation } from "../intrigues/casting";
import { penchantsOf } from "../psyche/orientation";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { graineDeLaCondition } from "../worldgen/condition";
import { maturiteParDefaut, situationIntimeDe } from "../worldgen/intimeEnVille";
import { deriveSeed } from "../worldgen/seed";
import { AGE_ADULTE, ageALaSemaine, bornesDuLibelle, semaineDeNaissance } from "./ages";
import { creerCalculFamilial, type CalculFamilial, type ContexteFamilial, type Foyer, type Genre, type KinLink, type Proche, type RelationEcrite } from "./family";
import { semaineDeSaison } from "./naissances";
import { aisanceDuFoyer, naissancesDeLaVille } from "./naissancesEnVille";
import { nomQuePorte, parenteDuFoyer, regleDHeritage, type NomDeMaison } from "./heritage";
import { detailler, maisonsDeLaVille, membresDesMaisons, type Lignee, type MaisonDetaillee, type MaisonVoisine } from "./houses";

/**
 * V4-238 — Les liens de famille du vivier d'une ville (`specs/intrigues.md`
 * §16.2) : le foyer de chaque personne du vivier, en relations que le
 * casting des intrigues et les porteurs d'un tort lisent (`CastRelation`).
 *
 * - Les proches adultes et vivants entrent au vivier (`familyOnly`) : ils
 *   ne tiennent un rôle que par un lien (une condition `relation` du rôle,
 *   ou un rôle posé par un tort), jamais au hasard d'un rôle sans lien.
 * - Les mineurs portent un tort et attendent (`mineurs`) ; les morts ne
 *   portent rien mais transmettent (`morts`).
 * - Rien n'est matérialisé ici : un proche ne devient une page que quand
 *   une intrigue le distribue (le serveur, `donnerUnePageAuxNotables`).
 *
 * Module PUR. Coût : linéaire dans le nombre de personnes du vivier ; sous
 * 20 ms pour une ville de 5 000 habitants (test).
 */

/** Une personne calculée du vivier : un notable, un habitant d'un tort, un proche. */
export interface PersonneCalculee extends CastPerson {
  label: string;
  /** Pour un proche : de qui, et comment. */
  ancreId?: string;
  lien?: KinLink;
  /** V4-329 — comment il ou elle porte le nom de son ancre. Absent : comme avant, le même nom. */
  nomDeMaison?: Exclude<NomDeMaison, "same">;
  /** V5-83 — un enfant adopté : sa relation s'écrit `adopted_by` quand sa page naît, et il ne tient pas son visage de ses parents. */
  adopte?: true;
  /** V5-82 — son genre, quand la famille le dit : il s'écrit sur sa page le jour où elle naît. */
  genre?: Genre;
}

export interface AncreDuVivier {
  id: string;
  /** Le libellé d'un notable (« noble, d'âge mûr ») : il dit l'âge, et nomme les proches. */
  label?: string | null;
  archetype?: string | null;
  /** Son nom, pour nommer ses proches (« enfant de Mira Valois ») ; ne dit rien de son âge, à l'inverse du libellé. */
  nom?: string | null;
  /** V4-329 — ce que ses pronoms disent, quand ils ne disent qu'une chose. */
  genre?: Genre;
}

export interface EntreeDesLiens {
  graine: number;
  cityId: string;
  population: number;
  /** La semaine de jeu : les âges avancent d'un an toutes les cinquante-deux semaines. */
  semaine: number;
  ancres: readonly AncreDuVivier[];
  /** Les relations écrites au wiki et celles des notables calculés. */
  relations: readonly RelationEcrite[];
  /** Les personnes déjà au vivier : on n'y ajoute pas un doublon. */
  dejaAuVivier: ReadonlySet<string>;
  pages?: ReadonlyMap<string, string>;
  ages?: ReadonlyMap<string, number>;
  morts?: ReadonlySet<string>;
  lignees?: readonly Lignee[];
  connues?: ReadonlyMap<string, Lignee>;
  voisines?: readonly MaisonVoisine[];
  /** V4-49 — la ville, dont les usages disent qui s'y marie ; sans elle, ou sans usages connus, une union simple. */
  ville?: SettlementBlockData;
}

/** V4-49 — la même situation que celle du vivier et de la scène (`situationIntimeDe`) : le conjoint calculé existe quand elle dit « mariée ». */
function situationsDeLaVille(ville: SettlementBlockData | undefined, archetypes: ReadonlyMap<string, string | null>): Pick<ContexteFamilial, "situation" | "memeGenre"> {
  if (!ville?.history_present?.intimates) return {};
  const adulte = maturiteParDefaut(ville);
  const de = (cle: string, age: number, genre?: Genre) => situationIntimeDe({ ...(genre ? { genre } : {}), seed: graineDeLaCondition(ville, cle), age, adulte, archetype: archetypes.get(cle) ?? null, penchants: penchantsOf(cle, null, []) }, ville);
  return {
    situation: (cle, age, genre) => de(cle, age, genre)?.etat ?? (age < adulte ? "single" : null),
    memeGenre: (cle, age, genre) => de(cle, age, genre)?.memeGenre === true,
  };
}

export interface LiensDeFamille {
  people: PersonneCalculee[];
  relations: CastRelation[];
  mineurs: Set<string>;
  morts: Set<string>;
  /** La maison de chacun (`LiensDuTort.maisons`). */
  maisons: Record<string, string>;
  /** V4-331 — le calcul lui-même : le foyer de n'importe qui d'ici, sans rien refaire. */
  calcul: CalculFamilial;
  /** Les maisons avec leurs foyers et leurs secrets : réservé au moteur (règle 5). */
  houses: MaisonDetaillee[];
  /** V4-239 — L'âge de chacun à cette semaine, quand on le connaît. */
  ages: Record<string, number>;
  /**
   * V4-239 — Ceux qu'une querelle de maison peut faire entrer en jeu sans
   * qu'ils soient au vivier : les enfants mineurs des maisons, un enfant
   * caché, les gens d'une maison voisine. Avec les liens à écrire s'ils
   * prennent une page (jamais celui d'un enfant caché : c'est un secret).
   */
  reserve: { people: PersonneCalculee[]; relations: CastRelation[] };
}

const LIBELLE: Record<KinLink, string> = {
  spouse: "conjoint·e",
  parent: "parent",
  sibling: "membre de la fratrie",
  child: "enfant",
};

/** Le nom d'un proche tant qu'on ne connaît pas le vrai : « enfant de Mira Valois », « enfant de « noble, d'âge mûr » ». */
export function libelleDuProche(lien: KinLink, ancre: string | null | undefined, venu?: Pick<Proche, "voie">): string {
  const dit = lien === "child" && venu?.voie === "adoption" ? "enfant par adoption" : lien === "child" && venu?.voie === "rite" ? "enfant d'un rite" : LIBELLE[lien];
  if (!ancre) return `${dit} de quelqu'un de la ville`;
  // Un libellé de notable se cite ; un nom se dit tel quel.
  return `${dit} de ${ancre.includes(",") ? `« ${ancre} »` : ancre}`;
}

function personne(graine: number, id: string, siteId: string, label: string, extra: Partial<PersonneCalculee>): PersonneCalculee {
  const rng = new SeededRng(deriveSeed(graine, "family-person", id));
  const motive = MOTIVES[rng.nextInt(MOTIVES.length)]!;
  // Comme les notables : deux tirages moyennés, la plupart des gens sont modérés.
  const poles = Object.fromEntries(PERSONALITY_POLE_KEYS.map((k) => [k, Math.round((rng.nextInt(121) - 60 + rng.nextInt(121) - 60) / 2)]));
  return { id, siteId, motive, archetype: null, poles, isPlayer: false, familyOnly: true, label, ...extra };
}

/** L'âge qu'un libellé de notable laisse entendre, tiré à graine fixe. */
function ageDuLibelle(graine: number, id: string, label: string | null | undefined): number | null {
  const b = label ? bornesDuLibelle(label) : null;
  if (!b) return null;
  return b[0] + new SeededRng(deriveSeed(graine, "family-age", id)).nextInt(b[1] - b[0] + 1);
}

/** La relation qu'un proche tient de son ancre, dans le sens stocké (SCHEMA.md §8). */
export function relationDuProche(ego: string, autre: string, lien: KinLink, adopte = false): CastRelation {
  switch (lien) {
    case "parent":
      return { from: autre, type: "parent_of", to: ego };
    case "child":
      return adopte ? { from: autre, type: "adopted_by", to: ego } : { from: ego, type: "parent_of", to: autre };
    case "spouse":
      return ego < autre ? { from: ego, type: "married_to", to: autre } : { from: autre, type: "married_to", to: ego };
    case "sibling":
      return ego < autre ? { from: ego, type: "sibling_of", to: autre } : { from: autre, type: "sibling_of", to: ego };
  }
}

const cleDeRelation = (r: { from: string; type: string; to: string }) => {
  const sym = r.type === "married_to" || r.type === "sibling_of" || r.type === "half_sibling_of" || r.type === "partner_of";
  return sym && r.from > r.to ? `${r.to}|${r.type}|${r.from}` : `${r.from}|${r.type}|${r.to}`;
};

/** Le nom d'un enfant caché tant qu'il n'a pas de page : rien n'y dit le secret. */
const LIBELLE_DU_CACHE = "habitant·e de la ville, sans famille connue";

export function liensDeFamille(e: EntreeDesLiens): LiensDeFamille {
  const versCle = new Map([...(e.pages ?? [])].map(([k, page]) => [page, k] as const));
  /** L'identifiant stable : celui du notable ou du proche, avant qu'il n'ait une page. */
  const cle = (id: string) => versCle.get(id) ?? id;
  const parente = parenteDuFoyer(e.ville);
  const naissances = parente && e.ville ? naissancesDeLaVille(e.ville, parente) : null;
  // V4-387 : une espèce qui a sa saison y met ses enfants au monde.
  const naissanceDe = (id: string) => (naissances?.facon === "season" ? semaineDeSaison : (n: number) => n)(semaineDeNaissance(e.graine, cle(id)));
  const ages = new Map(e.ages ?? []);
  for (const a of e.ancres) {
    if (ages.has(a.id)) continue;
    // L'identifiant stable : un notable devenu page garde son âge, donc ses enfants (V4-239).
    const age = ageDuLibelle(e.graine, cle(a.id), a.label);
    if (age !== null) ages.set(a.id, age);
  }
  const nobles = e.ancres.filter((a) => a.archetype === "noble").map((a) => a.id);
  const regle = parente ? regleDHeritage(parente) : undefined;
  const genres = new Map(e.ancres.flatMap((a) => (a.genre ? [[a.id, a.genre] as const] : [])));
  const archetypes = new Map(e.ancres.map((a) => [cle(a.id), a.archetype ?? null] as const));
  const base = {
    ...(parente ? { parente, genres } : {}),
    ...(naissances ? { naissances: { ville: naissances, aisance: aisanceDuFoyer(e.ville!, archetypes) } } : {}),
    population: e.population,
    relations: e.relations,
    ages,
    nobles: new Set(nobles),
    ...(e.pages ? { pages: e.pages } : {}),
    ...(e.morts ? { morts: e.morts } : {}),
    ...situationsDeLaVille(e.ville, archetypes),
  };
  // Les maisons d'abord : leurs alliances valent ensuite un conjoint écrit.
  const { maisons: houses, unions } = maisonsDeLaVille(creerCalculFamilial(e.graine, base), {
    cityId: e.cityId,
    nobles,
    relations: e.relations,
    ...(e.lignees ? { lignees: e.lignees } : {}),
    ...(e.connues ? { connues: e.connues } : {}),
    ...(e.voisines ? { voisines: e.voisines } : {}),
    cle,
    ...(regle ? { regle } : {}),
  });
  const calc = creerCalculFamilial(e.graine, { ...base, unions });

  const ancres = new Set(e.ancres.map((a) => a.id));
  const labelOf = new Map(e.ancres.map((a) => [a.id, a.nom ?? a.label ?? null]));
  const vu = new Set(e.relations.map(cleDeRelation));
  const relations: CastRelation[] = [];
  const people = new Map<string, PersonneCalculee>();
  const mineurs = new Set<string>();
  const morts = new Set<string>();
  const agesDuJour: Record<string, number> = {};
  const ageDuJour = (id: string, age: number) => (agesDuJour[id] ??= ageALaSemaine(age, naissanceDe(id), e.semaine));
  const lier = (r: CastRelation) => {
    const k = cleDeRelation(r);
    if (vu.has(k)) return;
    vu.add(k);
    relations.push(r);
  };

  /** V4-329 — le nom suit la filiation ; rien à dire quand il est celui de l'ancre. */
  const nomPorte = (ego: Genre | undefined, p: Pick<Proche, "lien" | "genre">): Pick<PersonneCalculee, "nomDeMaison"> => {
    const porte = nomQuePorte(p.lien, p.genre, ego, parente?.parente.descent ?? null);
    return porte === "same" ? {} : { nomDeMaison: porte };
  };

  const foyers: Foyer[] = e.ancres.map((a) => calc.familleDe(a.id));
  for (const f of foyers) {
    ageDuJour(f.personneId, f.age);
    for (const p of f.proches) {
      lier(relationDuProche(f.personneId, p.id, p.lien));
      if (!p.vivant) {
        morts.add(p.id);
        continue;
      }
      const mineur = p.age !== null && ageDuJour(p.id, p.age) < AGE_ADULTE;
      if (mineur) mineurs.add(p.id);
      if (!p.calcule || mineur || ancres.has(p.id) || e.dejaAuVivier.has(p.id) || people.has(p.id)) continue;
      people.set(p.id, personne(e.graine, p.id, e.cityId, libelleDuProche(p.lien, labelOf.get(f.personneId), p), { ancreId: f.personneId, lien: p.lien, ...(p.voie === "adoption" ? { adopte: true as const } : {}), ...(p.genre ? { genre: p.genre } : {}), ...nomPorte(f.genre, p) }));
    }
  }
  // Les mariages d'alliance avec une maison voisine : le conjoint n'est pas de cette ville, le lien est écrit quand même.
  for (const [a, b] of unions) if (a < b) lier({ from: a, type: "married_to", to: b });

  // V4-239 — Les maisons en détail, et ceux qu'une querelle peut faire entrer en jeu.
  const detaillees = houses.map((h) => detailler(h, calc, naissanceDe, (id) => e.pages?.get(id) ?? id, regle));
  const reserve = new Map<string, PersonneCalculee>();
  const liensDeReserve: CastRelation[] = [];
  const reserver = (ego: string, siteId: string, proches: readonly Pick<Proche, "id" | "lien" | "age" | "vivant" | "genre" | "voie">[], nom: string | null, maisonId?: string) => {
    for (const p of proches) {
      if (!p.vivant || p.id === ego || ancres.has(p.id) || people.has(p.id) || reserve.has(p.id)) continue;
      const age = p.age === null ? undefined : ageDuJour(p.id, p.age);
      reserve.set(p.id, personne(e.graine, p.id, siteId, libelleDuProche(p.lien, nom, p), { ancreId: ego, lien: p.lien, ...(p.voie === "adoption" ? { adopte: true as const } : {}), ...(p.genre ? { genre: p.genre } : {}), ...nomPorte(calc.familleDe(ego).genre, p), ...(age !== undefined ? { age } : {}), ...(maisonId ? { houseId: maisonId } : {}) }));
      liensDeReserve.push(relationDuProche(ego, p.id, p.lien));
    }
  };
  for (const h of detaillees) {
    for (const [ego, membres] of Object.entries(h.foyers)) reserver(ego, e.cityId, membres, labelOf.get(ego) ?? people.get(ego)?.label ?? null);
    for (const c of h.enfantsCaches) {
      if (reserve.has(c.id) || e.dejaAuVivier.has(c.id)) continue;
      reserve.set(c.id, personne(e.graine, c.id, e.cityId, LIBELLE_DU_CACHE, { age: ageDuJour(c.id, c.age) }));
    }
  }
  for (const v of e.voisines ?? []) {
    if (!v.foyer || !v.cityId || houses.some((h) => h.id === v.id)) continue;
    if (v.chef) reserve.set(v.chefId, { ...v.chef, id: v.chefId, siteId: v.cityId, houseId: v.id, houseRank: 0, age: ageDuJour(v.chefId, v.foyer.age) });
    reserver(v.chefId, v.cityId, v.foyer.proches, v.chef?.label ?? null, v.id);
  }

  // Ceux d'une maison voisine en sont aussi : un conjoint venu de là-bas vit ici, mais reste des siens.
  const maisons = membresDesMaisons(houses);
  for (const v of e.voisines ?? []) {
    if (!v.foyer || houses.some((h) => h.id === v.id)) continue;
    for (const id of [v.chefId, ...v.foyer.proches.filter((p) => p.vivant).map((p) => p.id)]) maisons[id] ??= v.id;
  }

  return {
    people: [...people.values()].sort((a, b) => a.id.localeCompare(b.id)),
    relations,
    mineurs,
    morts,
    maisons,
    calcul: calc,
    houses: detaillees,
    ages: agesDuJour,
    reserve: { people: [...reserve.values()].sort((a, b) => a.id.localeCompare(b.id)), relations: liensDeReserve },
  };
}

/**
 * V4-239 — Ce que les liens de famille disent de chacun, posé sur le vivier :
 * sa maison, son rang, son âge. C'est ce que lisent les conditions `kin`,
 * `house` et `age` d'un gabarit.
 */
export function avecLesMaisons(people: readonly CastPerson[], liens: Pick<LiensDeFamille, "houses" | "maisons" | "ages">): CastPerson[] {
  const rangs = new Map(liens.houses.map((h) => [h.id, h.rangs]));
  return people.map((p) => {
    const houseId = p.houseId ?? liens.maisons[p.id];
    const houseRank = houseId ? rangs.get(houseId)?.[p.id] : undefined;
    const age = liens.ages[p.id];
    if (houseId === undefined && age === undefined) return p;
    return { ...p, ...(houseId ? { houseId } : {}), ...(houseRank !== undefined ? { houseRank } : {}), ...(age !== undefined ? { age } : {}) };
  });
}

/**
 * V4-239 — La maison du premier noble d'une ville voisine, avec le foyer que
 * CETTE ville calcule (sa population, l'âge que dit le libellé du noble) :
 * les deux villes parlent ainsi des mêmes gens. `null` sans noble.
 */
export function maisonVoisine(e: {
  graine: number;
  cityId: string;
  population: number;
  stateId: string | null;
  notables: { people: readonly PersonneCalculee[]; relations: readonly RelationEcrite[] };
  /** Les relations écrites au wiki, et les notables de cette ville devenus pages. */
  relations?: readonly RelationEcrite[];
  pages?: ReadonlyMap<string, string>;
  /** V4-49 — comme `EntreeDesLiens.ville`. */
  ville?: SettlementBlockData;
}): MaisonVoisine | null {
  const nobles = e.notables.people.filter((n) => n.archetype === "noble");
  const chef = [...nobles].sort((a, b) => a.id.localeCompare(b.id))[0];
  if (!chef) return null;
  const sw = (id: string) => e.pages?.get(id) ?? id;
  const ages = new Map(nobles.flatMap((n) => {
    const age = ageDuLibelle(e.graine, n.id, n.label);
    return age === null ? [] : [[sw(n.id), age] as const];
  }));
  const calc = creerCalculFamilial(e.graine, {
    population: e.population,
    nobles: new Set(nobles.map((n) => sw(n.id))),
    ages,
    relations: [...(e.relations ?? []), ...e.notables.relations.map((r) => ({ from: sw(r.from), type: r.type, to: sw(r.to) }))],
    ...(e.pages ? { pages: e.pages } : {}),
    ...situationsDeLaVille(e.ville, new Map(e.notables.people.map((n) => [n.id, n.archetype]))),
  });
  const chefId = sw(chef.id);
  return { id: `house:${e.cityId}:0`, chefId, cityId: e.cityId, stateId: e.stateId, foyer: calc.familleDe(chefId), chef };
}

const HABITANT = "habitant:";

/** L'identifiant d'un habitant anonyme tiré à graine fixe (la victime d'un événement de la ville, son auteur). */
export const habitantId = (cityId: string, graine: number) => `${HABITANT}${cityId}:${graine}`;
export const isHabitantId = (id: string) => id.startsWith(HABITANT);

/**
 * Les habitants anonymes nommés par la mémoire des torts (victimes et
 * auteurs des événements de la ville) : ils entrent au vivier pour qu'un
 * tort trouve ses porteurs, et son auteur sa cible. Ils ne tiennent un rôle
 * que par un lien, comme les proches.
 */
export function habitantsDesTorts(graine: number, cityId: string, torts: readonly { victimId: string; authorId: string | null }[], deja: ReadonlySet<string>): PersonneCalculee[] {
  const ids = new Set<string>();
  for (const t of torts) for (const id of [t.victimId, t.authorId]) if (id && isHabitantId(id) && !deja.has(id)) ids.add(id);
  return [...ids].sort().map((id) => personne(graine, id, cityId, "personne de la ville", {}));
}

/**
 * Le vivier avec la famille : les proches et les habitants qui n'y sont pas
 * encore, et TOUS les liens de famille, même vers un mineur ou un mort qui
 * n'est pas au vivier (un mort transmet son tort à ses enfants, un mineur le
 * porte et attend).
 */
export function avecLaFamille(pool: CastPool, gens: readonly PersonneCalculee[], relations: readonly CastRelation[]): CastPool {
  const ids = new Set(pool.people.map((p) => p.id));
  const vu = new Set(pool.relations.map(cleDeRelation));
  const ajoutes: PersonneCalculee[] = [];
  for (const g of gens) {
    if (ids.has(g.id)) continue;
    ids.add(g.id);
    ajoutes.push(g);
  }
  const liens = relations.filter((r) => {
    const k = cleDeRelation(r);
    if (vu.has(k)) return false;
    vu.add(k);
    return true;
  });
  return { ...pool, people: [...pool.people, ...ajoutes], relations: [...pool.relations, ...liens] };
}

/**
 * V4-238 (choix de Gab, 25 décembre) — Les proches des personnes présentes,
 * dont elles peuvent parler : le même calcul que le vivier des intrigues
 * (`liensDeFamille`, même graine, mêmes notables et mêmes maisons), vu de
 * la scène. Les ancres sont les notables (devenus pages ou non, avec leur
 * archétype) et les présents ; un présent nomme ses proches de son nom.
 *
 * Une différence assumée avec le vivier : un noble écrit à la main, qui
 * n'est pas un notable, n'est noble ici que si l'archétype est donné.
 */
export function prochesDesPresents(e: {
  graine: number;
  cityId: string;
  population: number;
  semaine: number;
  notables: readonly { id: string; label: string; archetype: string | null }[];
  /** Les personnes calculées devenues pages (notables et proches), identifiant calculé → page. */
  pages: ReadonlyMap<string, string>;
  relations: readonly RelationEcrite[];
  /** Les relations calculées entre notables (`notablesOfCity`), avec leurs identifiants de notable. */
  relationsDesNotables: readonly RelationEcrite[];
  presents: readonly { id: string; nom: string }[];
  /** V4-49 — comme `EntreeDesLiens.ville`. */
  ville?: SettlementBlockData;
}): Map<string, PersonneCalculee[]> {
  return famillesDesPresents(e).proches;
}

/** V4-387 — les mêmes proches, avec le foyer de chaque présent là où la parenté vit (réservé au moteur, règle 5). */
export function famillesDesPresents(e: Parameters<typeof prochesDesPresents>[0]): { proches: Map<string, PersonneCalculee[]>; foyers: Map<string, Foyer> } {
  const sw = (id: string) => e.pages.get(id) ?? id;
  const presents = new Set(e.presents.map((p) => p.id));
  const ancres: AncreDuVivier[] = [
    ...e.notables.map((n) => ({ id: sw(n.id), label: n.label, archetype: n.archetype })),
    ...e.presents.filter((p) => !e.notables.some((n) => sw(n.id) === p.id)).map((p) => ({ id: p.id })),
  ].map((a) => {
    const present = e.presents.find((p) => p.id === a.id);
    return present ? { ...a, nom: present.nom } : a;
  });
  const liens = liensDeFamille({
    graine: e.graine,
    cityId: e.cityId,
    population: e.population,
    semaine: e.semaine,
    ancres,
    relations: [...e.relations, ...e.relationsDesNotables.map((r) => ({ from: sw(r.from), type: r.type, to: sw(r.to) }))],
    dejaAuVivier: new Set(ancres.map((a) => a.id)),
    pages: e.pages,
    ...(e.ville ? { ville: e.ville } : {}),
  });
  const out = new Map<string, PersonneCalculee[]>();
  for (const k of liens.people) if (k.ancreId && presents.has(k.ancreId)) out.set(k.ancreId, [...(out.get(k.ancreId) ?? []), k]);
  return { proches: out, foyers: new Map(parenteDuFoyer(e.ville) ? e.presents.map((p) => [p.id, liens.calcul.familleDe(p.id)] as const) : []) };
}
