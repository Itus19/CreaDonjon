import { AGE_ADULTE, ageALaSemaine, semaineOuAtteint } from "../family/ages";
import { enfantsAppeles, tortsDeFamille, UN_SEUL_HERITIER } from "../family/heritage";
import type { MaisonDetaillee, MaisonVoisine, MembreDeMaison } from "../family/houses";
import { etatDuResume, villeDuResume, type HistorySummary } from "../schemas/blocks/historySummary";
import { SeededRng } from "../dice/rng";
import { deriveSeed } from "../worldgen/seed";
import { castIntrigue, type CastPerson, type CastPool, type IntrigueCasting } from "./casting";
import { HOUSE_TEMPLATES } from "./gabaritsDeMaison";
import type { IntrigueState } from "./progress";
import type { IntrigueDensity } from "./settings";
import type { IntrigueTemplate, RegimeAggregate } from "./template";
import { semaineDuTort, type Wrong, type WrongsBlockData } from "./wrongs";

/**
 * V4-239 — Les querelles de maisons (specs/intrigues.md §16.3 et §16.4,
 * ADR 0184).
 *
 * Une querelle ne se tire pas au sort : un FAIT l'ouvre. `declencheursDeMaison`
 * lit les faits de la semaine (une mort, dix-huit ans atteints, une ruine, un
 * tort entre alliés, une défaite, une guerre finie) et rend les gabarits de
 * maison à tenter, leurs rôles de famille déjà posés ; `ouvrirUneQuerelle`
 * en distribue un, s'il trouve preneur.
 *
 * Qui mène la maison ne se stocke pas (règle 16) : `regneDe` le relit des
 * morts et des issues. Sans les règles de succession par peuple (V4-44),
 * l'aînesse ; quand elles existeront, c'est `heritiersDe` qui les lira.
 *
 * Module PUR, à graine fixe.
 */

/** Un fait ouvre sa querelle pendant six mois : au-delà, on s'y est fait. */
export const FENETRE_D_UN_FAIT = 26;
/** Une guerre finie depuis moins de vingt ans a laissé des otages (§18.3). */
export const ANS_D_UN_OTAGE = 20;
/** Une défaite pèse sur les alliances pendant cinq ans (point de départ, à régler). */
export const ANS_D_UNE_DEFAITE = 5;
/** En dessous, un enfant ne sert pas de gage. */
const AGE_D_UN_OTAGE = 8;
/** V4-387 — Qui a donné revient quand l'enfant a vingt ans. */
export const AGE_DU_RETOUR = 20;
/** V4-387 — Combien de fois sur cent qui a porté veut garder l'enfant : par don, par contrat, sous la contrainte (choix maison). */
export const VEUT_GARDER = { gift: 8, contract: 20, bondage: 50 } as const;
/** Les querelles de maison actives par ville : une affaire de grandes familles à la fois, deux dans une ville agitée. */
export const BORNE_DES_QUERELLES: Readonly<Record<IntrigueDensity, number>> = { calm: 1, ordinary: 1, turbulent: 2 };

/** Une guerre de l'histoire, vue de la ville. */
export interface GuerreFinie {
  /** L'entrée de la chronique (`history:war_end:…`). */
  id: string;
  /** Depuis combien d'années elle était finie au début de la partie. */
  annees: number;
  camp: "vainqueur" | "vaincu" | "paix_blanche";
  /** Les États du camp d'en face. */
  ennemis: readonly string[];
}

/** Ce que le moteur sait des maisons d'une ville (`liensDeFamille`), et de ce qui leur est arrivé hors des intrigues. */
export interface MaisonsDuRattrapage {
  houses: readonly MaisonDetaillee[];
  voisines?: readonly MaisonVoisine[];
  /** Ceux qu'une querelle peut faire entrer en jeu sans qu'ils soient au vivier (mineurs, enfant caché, gens d'une autre ville). */
  reserve?: readonly CastPerson[];
  guerres?: readonly GuerreFinie[];
  /** V4-387 — les enfants du personnage venus par quelqu'un d'autre, là où il se tient. */
  enfantsDuPersonnage?: readonly EnfantPromis[];
}

export interface EnfantPromis {
  id: string;
  /** Le personnage. */
  parentId: string;
  /** Qui a porté, ou donné. */
  avecId: string;
  voie: "carried" | "donor";
  contrat: boolean;
  /** La semaine de son arrivée. */
  semaine: number;
}

/** Qui a pris la place de qui, par l'issue d'une querelle. */
interface PriseDeTete {
  houseId: string;
  personneId: string;
  remplace: string;
  semaine: number;
}

export interface FaitsDeMaison {
  /** Les morts, et leur semaine ; `null` : morts depuis longtemps, ou on ne sait pas quand. */
  morts: ReadonlyMap<string, number | null>;
  /** Morts, en prison, disparus, en fuite : ils ne mènent ni ne réclament rien. */
  horsJeu: ReadonlySet<string>;
  /** Les ruines et dépossessions : personne → la dernière semaine. */
  ruines: ReadonlyMap<string, number>;
  /** Les torts vivants de la ville. */
  torts: readonly Wrong[];
  /** Les dépossédés d'une querelle : personne → semaine. */
  ecartes: ReadonlyMap<string, number>;
  prises: readonly PriseDeTete[];
  /** Ce qui a déjà ouvert une querelle (`cleDuFait`) : un même fait n'ouvre pas deux fois le même gabarit. */
  ouverts: ReadonlySet<string>;
}

export interface Declencheur {
  templateKey: string;
  houseId: string;
  /** Le fait : la personne, la paire de maisons, la guerre. */
  about: string;
  roles: Record<string, string>;
  /** Une conséquence immédiate (une mort) passe avant une vieille affaire. */
  urgent: boolean;
  /** Le tort dont naît la querelle, quand il y en a un : ceux qu'elle écrit le prennent pour cause. */
  wrongId?: string;
}

export const cleDuFait = (templateKey: string, about: string) => `${templateKey}|${about}`;

/** La paire de deux maisons, dans un ordre stable. */
const paire = (a: string, b: string) => [a, b].sort().join("+");

// ——— Les faits, relus des intrigues et des torts ———

/** Le rôle que chaque gabarit dépossède : [qui prend la place, qui la perd]. */
const QUI_PREND: Readonly<Record<string, readonly [string, string]>> = {
  succession_disputee: ["pretendant", "rival"],
  tutelle_d_un_heritier: ["tuteur", "heritier"],
  enfant_cache_qui_se_revele: ["enfant", "heritier"],
  desherite_qui_revient: ["desherite", "chef"],
  rang_conteste: ["contestataire", "enfant"],
};

/**
 * Ce que les intrigues et la mémoire des torts disent des maisons. `deces` :
 * les morts datées que le serveur lit ailleurs (une fiche, `character.death`).
 */
export function faitsDeMaison(p: { intrigues: readonly IntrigueState[]; bloc: WrongsBlockData; morts: ReadonlyMap<string, number | null>; horsJeu: ReadonlySet<string> }): FaitsDeMaison {
  const morts = new Map(p.morts);
  const ruines = new Map<string, number>();
  for (const t of [...p.bloc.live, ...p.bloc.past]) {
    const semaine = semaineDuTort(t.id);
    if (semaine === null) continue;
    if (t.kind === "death" && (morts.get(t.victimId) ?? null) === null) morts.set(t.victimId, semaine);
    if ((t.kind === "ruin" || t.kind === "dispossession") && semaine >= 0) ruines.set(t.victimId, Math.max(semaine, ruines.get(t.victimId) ?? 0));
  }
  const ecartes = new Map<string, number>();
  const prises: PriseDeTete[] = [];
  const ouverts = new Set<string>();
  for (const s of p.intrigues) {
    if (!s.houseTrigger) continue;
    ouverts.add(cleDuFait(s.templateKey, s.houseTrigger.about));
    const qui = QUI_PREND[s.templateKey];
    if (!qui || s.endedWeek === null) continue;
    const [gagne, perd] = [s.roles[qui[0]] ?? null, s.roles[qui[1]] ?? null];
    if (s.status === "succeeded" && gagne && perd) {
      ecartes.set(perd, s.endedWeek);
      prises.push({ houseId: s.houseTrigger.houseId, personneId: gagne, remplace: perd, semaine: s.endedWeek });
    } else if (s.status === "thwarted" && s.templateKey === "succession_disputee" && gagne) {
      // L'aîné·e l'emporte : c'est l'autre prétendant qui perd sa part.
      ecartes.set(gagne, s.endedWeek);
    }
  }
  return { morts, horsJeu: p.horsJeu, ruines, torts: p.bloc.live, ecartes, prises: prises.sort((a, b) => a.semaine - b.semaine), ouverts };
}

// ——— Qui mène la maison ———

const ageDe = (m: MembreDeMaison, semaine: number) => (m.age === null ? null : ageALaSemaine(m.age, m.naissance, semaine));
const estAdulte = (m: MembreDeMaison, semaine: number) => {
  const a = ageDe(m, semaine);
  return a === null || a >= AGE_ADULTE;
};
const parAge = (a: MembreDeMaison, b: MembreDeMaison) => (b.age ?? 0) - (a.age ?? 0) || a.id.localeCompare(b.id);

/** Ceux qui ont un droit sur la place d'un défunt : ses enfants, puis sa fratrie, l'aîné·e d'abord. */
function heritiersDe(maison: MaisonDetaillee, defunt: string, f: FaitsDeMaison, semaine: number) {
  const foyer = maison.foyers[defunt] ?? [];
  const droit = (m: MembreDeMaison) => m.vivant && !f.horsJeu.has(m.id) && !f.morts.has(m.id) && !maison.desherites.includes(m.id) && (f.ecartes.get(m.id) ?? Infinity) > semaine;
  const de = (lien: MembreDeMaison["lien"]) => foyer.filter((m) => m.lien === lien && droit(m)).sort(parAge);
  // V4-329 : la règle de la ville dit dans quel ordre on les appelle, et qui ne l'est pas.
  const regle = maison.regle ?? null;
  const enfants = enfantsAppeles(de("child"), regle);
  const parLesFilles = (l: MembreDeMaison[]) => (regle?.inheritance === "daughter" ? [...l.filter((m) => m.genre === "f"), ...l.filter((m) => m.genre !== "f")] : l);
  const adopte = maison.heritierId !== null && maison.heritierId !== defunt && !foyer.some((m) => m.id === maison.heritierId) && defunt === maison.chefId && !f.horsJeu.has(maison.heritierId) && !f.morts.has(maison.heritierId) ? maison.heritierId : null;
  return {
    adultes: enfants.filter((m) => estAdulte(m, semaine)),
    mineurs: enfants.filter((m) => !estAdulte(m, semaine)),
    fratrie: parLesFilles(de("sibling").filter((m) => estAdulte(m, semaine))),
    /** V4-329 — la nièce ou le neveu que la maison avait adopté, faute d'enfant. */
    adopte: enfants.length === 0 ? adopte : null,
    conjoint: foyer.find((m) => m.lien === "spouse" && m.vivant && !f.horsJeu.has(m.id) && !f.morts.has(m.id)) ?? null,
  };
}

export interface Regne {
  chefId: string | null;
  /** La dernière mort d'un chef que rien n'a encore tranchée, et sa semaine (`null` : inconnue). */
  mort: { defuntId: string; semaine: number | null } | null;
}

/**
 * Qui mène la maison cette semaine : le chef calculé tant qu'il vit, puis son
 * héritier (l'aînesse), sauf quand une querelle a donné la place à un autre.
 */
export function regneDe(maison: MaisonDetaillee, f: FaitsDeMaison, semaine: number): Regne {
  const prises = f.prises.filter((p) => p.houseId === maison.id && p.semaine <= semaine);
  let chef = maison.chefId;
  let depuis = -Infinity;
  let mort: Regne["mort"] = null;
  // Borné : chaque tour consomme une mort ou une prise de tête.
  for (let i = 0; i < 16; i++) {
    const morte = f.morts.has(chef);
    const semaineDeMort = f.morts.get(chef) ?? -Infinity;
    const prise = prises.find((p) => p.semaine >= depuis && p.remplace === chef);
    if (prise && (!morte || prise.semaine <= semaineDeMort)) {
      chef = prise.personneId;
      depuis = prise.semaine;
      mort = null;
      continue;
    }
    if (!morte) return { chefId: chef, mort };
    // Qui a droit à la place se juge au jour de la mort : une dépossession plus tardive passe par sa prise de tête.
    const h = heritiersDe(maison, chef, f, Number.isFinite(semaineDeMort) ? Math.max(semaineDeMort, 0) : 0);
    mort = { defuntId: chef, semaine: f.morts.get(chef) ?? null };
    depuis = Math.max(depuis, semaineDeMort);
    const suivant = h.adultes[0]?.id ?? h.mineurs[0]?.id ?? h.adopte ?? h.fratrie[0]?.id;
    if (!suivant) return { chefId: null, mort };
    chef = suivant;
  }
  return { chefId: chef, mort };
}

// ——— Les déclencheurs ———

export interface VilleDesMaisons {
  maisons: MaisonsDuRattrapage;
}

/**
 * Les querelles que les faits de la semaine ouvrent pour cette maison (§16.3),
 * la plus pressante d'abord. Un fait compte pendant `FENETRE_D_UN_FAIT`
 * semaines : une ville déjà pleine d'histoires n'oublie pas une mort.
 */
export function declencheursDeMaison(maison: MaisonDetaillee, f: FaitsDeMaison, semaine: number, ville: VilleDesMaisons): Declencheur[] {
  const out: Declencheur[] = [];
  const recent = (s: number | null | undefined): s is number => typeof s === "number" && s <= semaine && s > semaine - FENETRE_D_UN_FAIT;
  const regne = regneDe(maison, f, semaine);
  const chef = regne.chefId;
  const present = (id: string) => !f.horsJeu.has(id) && !f.morts.has(id);
  const { houses, voisines = [], guerres = [] } = ville.maisons;
  const ajoute = (d: Omit<Declencheur, "houseId">) => {
    if (!f.ouverts.has(cleDuFait(d.templateKey, d.about))) out.push({ ...d, houseId: maison.id });
  };

  // 1. La mort du chef : deux héritiers de même degré se disputent la place ; un enfant trop jeune reçoit un tuteur.
  if (regne.mort && recent(regne.mort.semaine)) {
    const about = regne.mort.defuntId;
    const h = heritiersDe(maison, about, f, semaine);
    const dispute = (aine: MembreDeMaison, cadet: MembreDeMaison) => ajoute({ templateKey: "succession_disputee", about, urgent: true, roles: { pretendant: cadet.id, rival: aine.id } });
    // V4-329 : là où la maison se partage ou se garde ensemble, on ne se dispute pas sa tête mais sa part ; là où rien n'est à personne, rien.
    const cran = maison.regle?.inheritance ?? "eldest";
    if (cran === "none") {
      // Il n'y a rien à prendre que le groupe ne tienne déjà.
    } else if (!UN_SEUL_HERITIER.has(cran) && (h.adultes.length >= 2 || (h.adultes.length === 0 && h.mineurs.length === 0 && h.fratrie.length >= 2))) {
      const [tenant, demandeur] = h.adultes.length >= 2 ? h.adultes : h.fratrie;
      ajoute({ templateKey: "part_refusee", about, urgent: true, roles: { demandeur: demandeur!.id, tenant: tenant!.id } });
    } else if (h.adultes.length === 1 && h.adultes[0]!.voie && h.adultes[0]!.horsUnion && h.fratrie[0]) {
      // V4-387 : l'enfant unique est venu par une voie que la ville ne reconnaît pas ; un proche lui conteste son rang.
      ajoute({ templateKey: "rang_conteste", about, urgent: true, roles: { contestataire: h.fratrie[0].id, enfant: h.adultes[0]!.id } });
    } else if (h.adultes.length >= 2) dispute(h.adultes[0]!, h.adultes[1]!);
    else if (h.adultes.length === 0 && h.mineurs.length > 0) {
      if (h.fratrie[0]) ajoute({ templateKey: "tutelle_d_un_heritier", about, urgent: true, roles: { tuteur: h.fratrie[0].id, heritier: h.mineurs[0]!.id, ...(h.conjoint ? { parent_ecarte: h.conjoint.id } : {}) } });
    } else if (h.adultes.length === 0 && !h.adopte && h.fratrie.length >= 2) dispute(h.fratrie[0]!, h.fratrie[1]!);
    // Les torts que la règle fait : qui survit et dépend de l'héritier, l'enfant mis à l'écart. Le cadet ou la cadette sans part a déjà sa querelle.
    const proches = (maison.foyers[about] ?? []).map((m) => ({ ...m, vivant: m.vivant && present(m.id) }));
    for (const t of tortsDeFamille(proches, chef, maison.regle ?? null, (m) => estAdulte(m, semaine))) {
      if (t.kind !== "passed_over") ajoute({ templateKey: "part_refusee", about: t.victimId, urgent: false, roles: { demandeur: t.victimId, tenant: t.tenantId } });
    }
  }

  // 2. L'enfant caché : à dix-huit ans, ou à la mort de son parent s'il les a déjà. Un enfant attend.
  for (const c of maison.enfantsCaches) {
    if (!present(c.id)) continue;
    const majorite = semaineOuAtteint(c.age, c.naissance, AGE_ADULTE);
    const semaineDeMort = f.morts.get(c.parentId);
    if (majorite > semaine || !((majorite > 0 && recent(majorite)) || recent(semaineDeMort))) continue;
    const titre = (maison.foyers[c.parentId] ?? []).filter((m) => m.lien === "child" && m.vivant && present(m.id) && estAdulte(m, semaine) && !maison.desherites.includes(m.id) && !f.ecartes.has(m.id)).sort(parAge)[0];
    if (titre) ajoute({ templateKey: "enfant_cache_qui_se_revele", about: c.id, urgent: true, roles: { enfant: c.id, heritier: titre.id } });
  }

  // 2 bis (V4-387). L'enfant porté par une autre, né depuis peu, qu'elle veut garder ; qui a donné revient vingt ans après.
  if (chef) {
    for (const e of maison.foyers[chef] ?? []) {
      if (e.lien !== "child" || !e.vivant || e.age === null || !present(e.id)) continue;
      if (e.voie === "carried" && recent(semaineOuAtteint(e.age, e.naissance, 0)) && veutGarder(e.id, e.maniere)) ajoute({ templateKey: "enfant_garde", about: e.id, urgent: true, roles: { parent: chef } });
      const retour = e.voie === "donor" ? semaineOuAtteint(e.age, e.naissance, AGE_DU_RETOUR) : null;
      if (retour !== null && retour > 0 && recent(retour)) ajoute({ templateKey: "donneur_revient", about: e.id, urgent: false, roles: { parent: chef, enfant: e.id } });
    }
  }

  // 3. La branche déshéritée revient quand la maison faiblit : son chef est mort, ou un des siens est ruiné.
  const gensDeLaMaison = Object.keys(maison.rangs);
  const ruinee = gensDeLaMaison.some((id) => recent(f.ruines.get(id)));
  if (chef && ((regne.mort && recent(regne.mort.semaine)) || ruinee)) {
    for (const id of maison.desherites) {
      if (id !== chef && present(id)) ajoute({ templateKey: "desherite_qui_revient", about: id, urgent: false, roles: { desherite: id, chef } });
    }
  }

  // 4. L'alliance rompue. Une paire de maisons ne rompt qu'une fois.
  if (chef) {
    for (const a of maison.alliances) {
      const about = paire(maison.id, a.maisonId);
      const alliee = houses.find((h) => h.id === a.maisonId);
      const promis: Record<string, string> = present(a.avecId) ? { promis: a.avecId } : {};
      if (alliee) {
        const autre = regneDe(alliee, f, semaine).chefId;
        if (!autre) continue;
        const sien = f.torts.find((t) => t.week >= 0 && recent(t.week) && t.authorId !== null && t.victimId in maison.rangs && t.authorId in alliee.rangs && !(t.authorId in maison.rangs));
        if (sien) ajoute({ templateKey: "alliance_rompue", about, urgent: false, wrongId: sien.id, roles: { chef, lese: autre, ...promis } });
        // On quitte un allié ruiné.
        else if (Object.keys(alliee.rangs).some((id) => !(id in maison.rangs) && recent(f.ruines.get(id)))) ajoute({ templateKey: "alliance_rompue", about, urgent: false, roles: { chef, lese: autre, ...promis } });
        continue;
      }
      // L'alliée vit dans une autre ville : la querelle germe ici, le tort s'écrira là-bas.
      const voisine = voisines.find((v) => v.id === a.maisonId);
      if (!voisine || !voisine.foyer) continue;
      const defaite = guerres.some((g) => g.camp === "vaincu" && g.annees + semaine / 52 < ANS_D_UNE_DEFAITE);
      if (ruinee || defaite) ajoute({ templateKey: "alliance_rompue", about, urgent: false, roles: { chef, lese: voisine.chefId, ...promis } });
    }
  }

  // 5. Le mariage qui déplaît : quelqu'un de la maison atteint l'âge, on le fiance ; une troisième maison y comptait.
  for (const m of maison.foyers[maison.chefId] ?? []) {
    if (m.lien !== "child" || m.age === null || m.marie || !m.vivant || !present(m.id) || maison.desherites.includes(m.id)) continue;
    const majorite = semaineOuAtteint(m.age, m.naissance, AGE_ADULTE);
    if (majorite <= 0 || !recent(majorite)) continue;
    const autres = houses.filter((h) => h.id !== maison.id && !(m.id in h.rangs));
    const parti = autres.flatMap((h) => (h.foyers[h.chefId] ?? []).filter((x) => (x.lien === "child" || x.lien === "sibling") && x.vivant && !x.marie && present(x.id) && estAdulte(x, semaine) && (ageDe(x, semaine) ?? AGE_ADULTE) <= AGE_ADULTE + 20 && !h.desherites.includes(x.id)).map((x) => ({ h, x })))[0];
    if (!parti) continue;
    const tiers = autres.filter((h) => h.id !== parti.h.id).map((h) => regneDe(h, f, semaine).chefId).find((id): id is string => id !== null && id !== m.id && id !== parti.x.id && present(id));
    if (tiers) ajoute({ templateKey: "mariage_qui_deplait", about: m.id, urgent: false, roles: { tiers, promis: m.id, promise: parti.x.id } });
  }

  // 6. L'otage d'une guerre finie : la maison garde l'enfant d'une maison d'en face. Une guerre n'en laisse qu'un par ville.
  if (chef) {
    for (const g of guerres) {
      if (g.camp === "vaincu" || g.annees + semaine / 52 >= ANS_D_UN_OTAGE) continue;
      const origine = voisines.find((v) => v.foyer && v.stateId && g.ennemis.includes(v.stateId) && v.id !== maison.id);
      if (!origine) continue;
      const pupille = origine.foyer!.proches
        .filter((p) => (p.lien === "child" || p.lien === "sibling") && p.vivant && present(p.id) && p.age !== null && p.age >= AGE_D_UN_OTAGE && p.age <= 40)
        .sort((a, b) => (a.age ?? 0) - (b.age ?? 0) || a.id.localeCompare(b.id))[0];
      if (pupille) ajoute({ templateKey: "otage_ou_pupille", about: g.id, urgent: false, roles: { garde: chef, origine: origine.chefId, pupille: pupille.id } });
    }
  }
  return out;
}

/** Tiré une fois pour toutes avec l'enfant : le même enfant a toujours la même histoire. */
const veutGarder = (enfantId: string, maniere: string | undefined): boolean =>
  new SeededRng(deriveSeed(0, "garder", enfantId)).nextInt(100) < (maniere === "contract" || maniere === "bondage" ? VEUT_GARDER[maniere] : VEUT_GARDER.gift);

/** V4-387 — les mêmes deux histoires, pour un enfant du personnage. */
export function declencheursDuPersonnage(enfants: readonly EnfantPromis[], f: FaitsDeMaison, semaine: number): Declencheur[] {
  const recent = (s: number) => s <= semaine && s > semaine - FENETRE_D_UN_FAIT;
  return enfants.flatMap((e): Declencheur[] => {
    if ([e.avecId, e.parentId].some((id) => f.horsJeu.has(id) || f.morts.has(id))) return [];
    const commun = { houseId: e.parentId, about: e.id };
    const d: Declencheur | null =
      e.voie === "carried" && recent(e.semaine) && veutGarder(e.id, e.contrat ? "contract" : "gift")
        ? { ...commun, templateKey: "enfant_garde", urgent: true, roles: { porteuse: e.avecId, parent: e.parentId } }
        : e.voie === "donor" && recent(e.semaine + AGE_DU_RETOUR * 52)
          ? { ...commun, templateKey: "donneur_revient", urgent: false, roles: { donneur: e.avecId, parent: e.parentId } }
          : null;
    return d && !f.ouverts.has(cleDuFait(d.templateKey, d.about)) ? [d] : [];
  });
}

// ——— L'ouverture ———

export interface ReglageDesQuerelles {
  density: IntrigueDensity;
  semaine: number;
  occupes: ReadonlySet<string>;
  /** Le personnage joué ne tient un rôle posé que si la destinée l'ouvre et que le rôle l'accepte. */
  playerMayTakeRoles: boolean;
}

export interface QuerelleOuverte {
  casting: IntrigueCasting;
  template: IntrigueTemplate;
  declencheur: Declencheur;
}

/**
 * Ouvre la querelle la plus pressante de la ville, ou aucune : les maisons
 * dans leur ordre, les conséquences immédiates d'abord. Passe après les torts
 * et avant le hasard (§18.2). Sa seule borne est `BORNE_DES_QUERELLES` :
 * les suites des petits crimes d'une ville de quelques milliers de
 * personnes occupent en permanence la cible de la ville, et une place de
 * plus ; comptées avec elles, les querelles ne s'ouvriraient jamais.
 */
export function ouvrirUneQuerelle(maisons: MaisonsDuRattrapage, f: FaitsDeMaison, vivier: CastPool, actives: readonly IntrigueState[], reglage: ReglageDesQuerelles, graine: number, gabarits: readonly IntrigueTemplate[] = HOUSE_TEMPLATES): QuerelleOuverte | null {
  const enCours = actives.filter((s) => s.status === "active");
  if (enCours.filter((s) => s.houseTrigger).length >= BORNE_DES_QUERELLES[reglage.density]) return null;
  const tous = [...declencheursDuPersonnage(maisons.enfantsDuPersonnage ?? [], f, reglage.semaine), ...maisons.houses.flatMap((m) => declencheursDeMaison(m, f, reglage.semaine, { maisons }))];
  // Un mort dont seul le tort parle (tué par le personnage) est peut-être encore au vivier : il n'y joue plus.
  const vivants: CastPool = { ...vivier, people: vivier.people.filter((p) => !f.morts.has(p.id)) };
  const ids = new Map(vivants.people.map((p) => [p.id, p]));
  const reserve = new Map((maisons.reserve ?? []).map((p) => [p.id, p]));
  for (const d of [...tous.filter((x) => x.urgent), ...tous.filter((x) => !x.urgent)]) {
    const template = gabarits.find((t) => t.key === d.templateKey);
    if (!template) continue;
    const poses = Object.values(d.roles);
    // Ceux qui n'étaient pas au vivier y entrent le temps de cette querelle.
    const ajoutes = poses.flatMap((id) => (ids.has(id) ? [] : reserve.has(id) ? [reserve.get(id)!] : []));
    const gens = new Map([...ids, ...ajoutes.map((p) => [p.id, p] as const)]);
    if (poses.some((id) => !gens.has(id)) || new Set(poses).size !== poses.length) continue;
    const meneur = d.roles[template.roles[0]!.key];
    if (meneur !== undefined && reglage.occupes.has(meneur)) continue;
    const roleDuJoueur = template.roles.find((r) => gens.get(d.roles[r.key] ?? "")?.isPlayer);
    if (roleDuJoueur && !(reglage.playerMayTakeRoles && roleDuJoueur.playerEligible)) continue;
    const pool = ajoutes.length > 0 ? { ...vivants, people: [...vivants.people, ...ajoutes] } : vivants;
    const distribuer = (fixed: Record<string, string>) => castIntrigue(template, pool, deriveSeed(graine, "querelle", d.templateKey, d.about), { playerMayTakeRoles: reglage.playerMayTakeRoles, busyInstigators: reglage.occupes, fixed });
    // Un rôle facultatif qui ne convient pas (un conjoint trop jeune) n'empêche pas la querelle : il se tire, ou reste vide.
    const casting = distribuer(d.roles) ?? distribuer(Object.fromEntries(Object.entries(d.roles).filter(([k]) => !template.roles.find((r) => r.key === k)?.optional)));
    if (casting) return { casting, template, declencheur: d };
  }
  return null;
}

/**
 * Comment finit une querelle que personne n'arrête. La succession se
 * juge : le cadet part à un contre deux, la légitimité de la ville protège
 * l'aîné·e, et chaque soutien compte (point de départ, à régler). V4-329 : une
 * part refusée s'obtient une fois sur deux, et la légitimité aide qui la
 * demande. V4-387 : un enfant promis se garde, un rang se perd, une fois sur trois. Les autres aboutissent, comme toute intrigue.
 */
export function issueDeLaQuerelle(state: IntrigueState, regime: Partial<Record<RegimeAggregate, number>>): "success" | "failure" {
  if (state.templateKey === "part_refusee") {
    const obtenue = 1 / 2 + (regime.legitimacy ?? 0) / 300;
    return new SeededRng(deriveSeed(state.seed, "part")).nextInt(10_000) / 10_000 < obtenue ? "success" : "failure";
  }
  // V4-387 : l'accord tient deux fois sur trois, et mieux là où l'on respecte le pouvoir ; l'enfant garde son rang de même.
  if (state.templateKey === "enfant_garde" || state.templateKey === "rang_conteste") {
    const rompu = 1 / 3 - (regime.legitimacy ?? 0) / 300;
    return new SeededRng(deriveSeed(state.seed, state.templateKey)).nextInt(10_000) / 10_000 < Math.max(0.1, rompu) ? "success" : "failure";
  }
  if (state.templateKey !== "succession_disputee") return "success";
  const p = 1 / 3 - (regime.legitimacy ?? 0) / 300 + (state.roles.soutien_pretendant ? 0.2 : 0) - (state.roles.soutien_rival ? 0.2 : 0);
  const tirage = new SeededRng(deriveSeed(state.seed, "succession")).nextInt(10_000) / 10_000;
  return tirage < Math.max(0.1, Math.min(0.9, p)) ? "success" : "failure";
}

/**
 * Un tort légendaire dont l'auteur est mort se reporte sur sa maison (§13.3) :
 * c'est désormais son chef qui en répond, et la querelle reste entière. Rend
 * le bloc lui-même quand rien ne change.
 */
export function reporterSurLesMaisons(bloc: WrongsBlockData, maisons: MaisonsDuRattrapage, membres: Readonly<Record<string, string>>, f: FaitsDeMaison, semaine: number): WrongsBlockData {
  let change = false;
  const live = bloc.live.map((t) => {
    if (t.status !== "live" || t.gravity !== "legendaire" || t.authorId === null || !f.morts.has(t.authorId)) return t;
    const houseId = t.authorHouseId ?? membres[t.authorId];
    const maison = maisons.houses.find((h) => h.id === houseId);
    const chef = maison ? regneDe(maison, f, semaine).chefId : null;
    if (!chef || chef === t.authorId || chef === t.victimId) return t;
    change = true;
    return { ...t, authorId: chef, authorHouseId: maison!.id };
  });
  return change ? { ...bloc, live } : bloc;
}

// ——— Les guerres de l'histoire ———

/**
 * Les guerres finies depuis moins de vingt ans où l'État de la ville s'est
 * battu, lues dans la chronique (`history:war_end:<année>:<États>`, dont le
 * titre dit le vainqueur) et le résumé (qui tient la ville, le nom des États).
 * Une paix à plus de deux camps dont on ne sait pas les vaincus est passée :
 * rien ne s'invente.
 */
export function guerresDeLaVille(entries: readonly { id: string; title?: string; date: { year: number } }[], resume: HistorySummary | null, siteId: string | undefined): { stateId: string | null; guerres: GuerreFinie[] } {
  if (!resume || !siteId) return { stateId: null, guerres: [] };
  const stateId = etatDeLaVille(resume, siteId);
  if (!stateId) return { stateId: null, guerres: [] };
  const noms = new Map(resume.states.map((e) => [e[0], etatDuResume(e).name]));
  const guerres: GuerreFinie[] = [];
  for (const e of entries) {
    const m = /^history:war_end:(-?\d+):(.+)$/.exec(e.id);
    if (!m) continue;
    const annees = resume.presentYear - Number(m[1]);
    const etats = m[2]!.split("+");
    if (annees < 0 || annees >= ANS_D_UN_OTAGE || !etats.includes(stateId)) continue;
    const titre = /^Paix : victoire (.+) sur (.+)$/.exec(e.title ?? "");
    if (titre) {
      const vaincus = etats.filter((id) => titre[2]!.includes(noms.get(id) ?? id) && !titre[1]!.includes(noms.get(id) ?? id));
      if (vaincus.length === 0) continue;
      const vaincu = vaincus.includes(stateId);
      guerres.push({ id: e.id, annees, camp: vaincu ? "vaincu" : "vainqueur", ennemis: vaincu ? etats.filter((id) => !vaincus.includes(id)) : vaincus });
    } else if (etats.length === 2) {
      guerres.push({ id: e.id, annees, camp: "paix_blanche", ennemis: etats.filter((id) => id !== stateId) });
    }
  }
  return { stateId, guerres: guerres.sort((a, b) => a.annees - b.annees || a.id.localeCompare(b.id)) };
}

/** L'État qui tient une ville au présent, d'après le résumé de l'histoire. */
export function etatDeLaVille(resume: HistorySummary, siteId: string): string | null {
  const ville = resume.towns.find((v) => v[0] === siteId);
  return ville ? (villeDuResume(ville).masters.at(-1)?.[1] ?? null) : null;
}
