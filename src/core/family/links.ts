import { SeededRng } from "../dice/rng";
import { PERSONALITY_POLE_KEYS } from "../psyche/keys";
import { MOTIVES } from "../psyche/motives";
import type { CastPerson, CastPool, CastRelation } from "../intrigues/casting";
import { deriveSeed } from "../worldgen/seed";
import { AGE_ADULTE, bornesDuLibelle } from "./ages";
import { creerCalculFamilial, type Foyer, type KinLink, type RelationEcrite } from "./family";
import { maisonsDeLaVille, membresDesMaisons, type Lignee, type Maison, type MaisonVoisine } from "./houses";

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
}

export interface AncreDuVivier {
  id: string;
  /** Le libellé d'un notable (« noble, d'âge mûr ») : il dit l'âge, et nomme les proches. */
  label?: string | null;
  archetype?: string | null;
  /** Son nom, pour nommer ses proches (« enfant de Mira Valois ») ; ne dit rien de son âge, à l'inverse du libellé. */
  nom?: string | null;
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
}

export interface LiensDeFamille {
  people: PersonneCalculee[];
  relations: CastRelation[];
  mineurs: Set<string>;
  morts: Set<string>;
  /** La maison de chacun (`LiensDuTort.maisons`). */
  maisons: Record<string, string>;
  houses: Maison[];
}

const SEMAINES_PAR_AN = 52;

const LIBELLE: Record<KinLink, string> = {
  spouse: "conjoint·e",
  parent: "parent",
  sibling: "membre de la fratrie",
  child: "enfant",
};

/** Le nom d'un proche tant qu'on ne connaît pas le vrai : « enfant de Mira Valois », « enfant de « noble, d'âge mûr » ». */
export function libelleDuProche(lien: KinLink, ancre: string | null | undefined): string {
  if (!ancre) return `${LIBELLE[lien]} de quelqu'un de la ville`;
  // Un libellé de notable se cite ; un nom se dit tel quel.
  return `${LIBELLE[lien]} de ${ancre.includes(",") ? `« ${ancre} »` : ancre}`;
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
export function relationDuProche(ego: string, autre: string, lien: KinLink): CastRelation {
  switch (lien) {
    case "parent":
      return { from: autre, type: "parent_of", to: ego };
    case "child":
      return { from: ego, type: "parent_of", to: autre };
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

export function liensDeFamille(e: EntreeDesLiens): LiensDeFamille {
  const ages = new Map(e.ages ?? []);
  for (const a of e.ancres) {
    if (ages.has(a.id)) continue;
    const age = ageDuLibelle(e.graine, a.id, a.label);
    if (age !== null) ages.set(a.id, age);
  }
  const nobles = e.ancres.filter((a) => a.archetype === "noble").map((a) => a.id);
  const base = {
    population: e.population,
    relations: e.relations,
    ages,
    nobles: new Set(nobles),
    ...(e.pages ? { pages: e.pages } : {}),
    ...(e.morts ? { morts: e.morts } : {}),
  };
  // Les maisons d'abord : leurs alliances valent ensuite un conjoint écrit.
  const { maisons: houses, unions } = maisonsDeLaVille(creerCalculFamilial(e.graine, base), {
    cityId: e.cityId,
    nobles,
    relations: e.relations,
    ...(e.lignees ? { lignees: e.lignees } : {}),
    ...(e.connues ? { connues: e.connues } : {}),
    ...(e.voisines ? { voisines: e.voisines } : {}),
  });
  const calc = creerCalculFamilial(e.graine, { ...base, unions });

  const ancres = new Set(e.ancres.map((a) => a.id));
  const labelOf = new Map(e.ancres.map((a) => [a.id, a.nom ?? a.label ?? null]));
  const vu = new Set(e.relations.map(cleDeRelation));
  const relations: CastRelation[] = [];
  const people = new Map<string, PersonneCalculee>();
  const mineurs = new Set<string>();
  const morts = new Set<string>();
  const ajoutAns = Math.floor(Math.max(0, e.semaine) / SEMAINES_PAR_AN);
  const lier = (r: CastRelation) => {
    const k = cleDeRelation(r);
    if (vu.has(k)) return;
    vu.add(k);
    relations.push(r);
  };

  const foyers: Foyer[] = e.ancres.map((a) => calc.familleDe(a.id));
  for (const f of foyers) {
    for (const p of f.proches) {
      lier(relationDuProche(f.personneId, p.id, p.lien));
      if (!p.vivant) {
        morts.add(p.id);
        continue;
      }
      const mineur = p.age !== null && p.age + ajoutAns < AGE_ADULTE;
      if (mineur) mineurs.add(p.id);
      if (!p.calcule || mineur || ancres.has(p.id) || e.dejaAuVivier.has(p.id) || people.has(p.id)) continue;
      people.set(p.id, personne(e.graine, p.id, e.cityId, libelleDuProche(p.lien, labelOf.get(f.personneId)), { ancreId: f.personneId, lien: p.lien }));
    }
  }
  // Les mariages d'alliance avec une maison voisine : le conjoint n'est pas de cette ville, le lien est écrit quand même.
  for (const [a, b] of unions) if (a < b) lier({ from: a, type: "married_to", to: b });

  return {
    people: [...people.values()].sort((a, b) => a.id.localeCompare(b.id)),
    relations,
    mineurs,
    morts,
    maisons: membresDesMaisons(houses),
    houses,
  };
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
}): Map<string, PersonneCalculee[]> {
  const sw = (id: string) => e.pages.get(id) ?? id;
  const presents = new Set(e.presents.map((p) => p.id));
  const ancres: AncreDuVivier[] = [
    // Un notable devenu page est une page du wiki pour le vivier : son âge se tire, son libellé ne le dit plus.
    ...e.notables.map((n) => (e.pages.has(n.id) ? { id: sw(n.id), archetype: n.archetype } : { id: n.id, label: n.label, archetype: n.archetype })),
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
  });
  const out = new Map<string, PersonneCalculee[]>();
  for (const k of liens.people) if (k.ancreId && presents.has(k.ancreId)) out.set(k.ancreId, [...(out.get(k.ancreId) ?? []), k]);
  return out;
}
