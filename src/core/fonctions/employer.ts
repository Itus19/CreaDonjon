import { SeededRng } from "../dice/rng";
import { gageDuJour } from "../economie/services";
import { EMPLOI_QUI_DURE } from "../rules/emploiQuiDure";
import { SEUIL_D_AMITIE } from "../rules/releve";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { normaliser } from "../nature/lexique";
import { conditionDe } from "../worldgen/condition";
import { deriveSeed } from "../worldgen/seed";
import type { VieSuivie } from "../worldgen/filDeVieEtat";
import { DU_TALENT, compteDeSaison, graineDeSaison, type CompteDeSaison, type Talent } from "./comptes";
import { cranDe, EMPLOYES_MAX, JOURS_PAR_SAISON, TALENTS, type Employe, type Fonction, type FonctionTenue } from "./fonction";
import { idDeFonction, regler, SAISONS_RATTRAPEES, type PourCompter } from "./registre";
import type { VilleDesFonctions } from "./ville";

/**
 * V4-296 (`specs/societes.md` §12.2, §11.7) — les personnes qu'on emploie : qui
 * accepte, ce qu'elle vaut, ce qui l'attache ou la fait partir. L'argent vient
 * de `compteDeSaison` ; ici, les gens. La même règle pour le personnage et un
 * PNJ. Les nombres sont des choix maison (§12.17). Module PUR.
 */

const DEPART = 50;
export const LOYAUTE = { suit: 60, reclame: 30, trahit: 15 } as const;
/** Trois saisons mal payées, et l'on s'en va, quoi qu'on pense de qui emploie. */
export const SAISONS_MAL_PAYEES = 3;
/** Auprès de quelqu'un de meilleur : un an pour savoir le métier, trois de plus pour y exceller. */
const SAISONS_POUR_APPRENDRE: Readonly<Record<Talent, number>> = { low: 4, fair: 12, high: Infinity };
/** Ce que la saison fait à la loyauté. */
const PESE = {
  gages: { low: -15, usual: 4, high: 12 } as Readonly<Record<string, number>>,
  conditions: { hard: -12, usual: 0, kind: 6 } as Readonly<Record<string, number>>,
  impayee: -35, amitie: 5, refusee: -6,
};
/** Ce qu'une saison ainsi réglée fait à l'attachement d'une personne : l'annonce (V4-300) et le compte sortent d'ici. */
export const ceQuePeseLaSaison = (f: Pick<Fonction, "genre" | "decisions">, e: Pick<Employe, "demande">, p: { payee: boolean; amitie: number }): number =>
  (p.payee ? (PESE.gages[cranDe(f, "wages")] ?? 0) : PESE.impayee) + (PESE.conditions[cranDe(f, "conditions")] ?? 0) + (p.amitie / 100) * PESE.amitie + (e.demande ? PESE.refusee : 0);
/** Un arrêt de travail coûte trois dixièmes de la saison ; il faut être deux à réclamer, et au moins la moitié. */
const PART_DE_L_ARRET = 0.3;
/** Qui part en volant prend un sixième de ses gages d'une saison : une caisse, des outils. */
const PART_DU_VOL = 1 / 6;

export const CAUSES_DE_DEPART = ["death", "gone", "prison", "no_room", "unpaid", "low_wages", "hard_conditions", "illness", "better_place"] as const;
export type CauseDeDepart = (typeof CAUSES_DE_DEPART)[number];

export const fonctionDEmployeur = (cityId: string, nom: string): Fonction => ({ id: idDeFonction("employer", `${cityId}:gens`), genre: "employer", objet: "people", nom, cityId, quartier: "craftsmen", gens: 0, decisions: {} });

/** Le talent d'une équipe : celui du milieu. */
export function talentDe(employes: readonly Pick<Employe, "talent">[]): Talent {
  if (employes.length === 0) return "fair";
  const m = employes.reduce((n, e) => n + TALENTS.indexOf(e.talent), 0) / employes.length;
  return TALENTS[Math.round(m)]!;
}
const avecSesGens = (t: FonctionTenue, employes: Employe[]): FonctionTenue => ({ ...t, employes, fonction: { ...t.fonction, gens: employes.length } });
const borner = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

/** Une personne sans page, qui cherche une place : son talent se tire ; de bons gages en attirent de meilleures. */
export function candidat(graine: number, gages: string): Pick<Employe, "seed" | "talent"> {
  const u = new SeededRng(deriveSeed(graine, "talent")).nextInt(100);
  const [bas, haut] = gages === "high" ? [20, 65] : gages === "low" ? [55, 95] : [35, 85];
  return { seed: graine, talent: u < bas ? "low" : u < haut ? "fair" : "high" };
}

// ——— Embaucher ————————————————————————————————————————————————————————————————

export type RefusDEmploi = "place" | "deja" | "enfant" | "pas_libre" | "hostile" | "en_place";

/** Pourquoi cette personne ne viendra pas ; `null` : elle vient. Qui a déjà une bonne place ne la quitte que par amitié, ou pour de meilleurs gages. */
export function refusDEmploi(p: { condition: ReturnType<typeof conditionDe>; adulte: boolean; amitie: number | null; gages: string }): RefusDEmploi | null {
  if (!p.adulte) return "enfant";
  if (p.condition.statut === "enslaved") return "pas_libre";
  if ((p.amitie ?? 0) <= -SEUIL_D_AMITIE) return "hostile";
  return p.condition.travail === "steady" && (p.amitie ?? 0) < SEUIL_D_AMITIE && p.gages !== "high" ? "en_place" : null;
}

/** Elle entre ; la loyauté part de ce qu'elle pense déjà de qui l'emploie. */
export function embaucher(t: FonctionTenue, e: Pick<Employe, "id" | "nom" | "seed" | "talent">, p: { saison: number; places: number; amitie?: number | null }): FonctionTenue | "place" | "deja" {
  const deja = t.employes ?? [];
  if (e.id !== undefined && deja.some((x) => x.id === e.id)) return "deja";
  if (deja.length >= Math.min(p.places, EMPLOYES_MAX)) return "place";
  return avecSesGens(t, [...deja, { ...e, depuis: p.saison, loyaute: borner(DEPART + (p.amitie ?? 0) / 5), malPayee: 0, apprise: 0 }]);
}
export const renvoyer = (t: FonctionTenue, qui: Employe): FonctionTenue => {
  // Renvoyer quelqu'un inquiète les autres.
  const restent = (t.employes ?? []).filter((e) => e !== qui).map((e) => ({ ...e, loyaute: borner(e.loyaute - 5) }));
  return avecSesGens(t, restent);
};

/** Donner ce qui est réclamé : des gages d'un cran de plus, un rythme d'un cran plus doux ; tout le monde s'en souvient. */
export function accorder(t: FonctionTenue): FonctionTenue | null {
  const demandes = new Set((t.employes ?? []).flatMap((e) => (e.demande ? [e.demande] : [])));
  if (demandes.size === 0) return null;
  const d = { ...t.fonction.decisions };
  if (demandes.has("wages")) d.wages = cranDe(t.fonction, "wages") === "low" ? "usual" : "high";
  if (demandes.has("conditions")) d.conditions = cranDe(t.fonction, "conditions") === "hard" ? "usual" : "kind";
  return avecSesGens(
    { ...t, fonction: { ...t.fonction, decisions: d } },
    (t.employes ?? []).map(({ demande, ...e }) => ({ ...e, malPayee: demandes.has("wages") ? 0 : e.malPayee, loyaute: borner(e.loyaute + (demande ? 20 : 5)) })),
  );
}

// ——— Les saisons d'une équipe ———————————————————————————————————————————————————————

/** Ce que la partie sait de la vie d'une personne à page : `null`, rien de particulier. */
export type VieDEmploye = "death" | "gone" | "prison" | "illness" | null;
export function vieDEmploye(v: VieSuivie | undefined): VieDEmploye {
  if (!v) return null;
  if (v.depart.sante === "dead") return "death";
  if (v.depart.absente !== null) return v.depart.absente === "prison" ? "prison" : "gone";
  return v.depart.sante === "ill" ? "illness" : null;
}

export interface SaisonDesGens {
  restent: Employe[];
  partis: { qui: Employe; cause: CauseDeDepart; voleCp: number }[];
  /** Qui a gagné un cran de talent. */
  formes: Employe[];
  /** Ce que coûte un arrêt de travail ; 0 : on a travaillé. */
  arretCp: number;
}

/**
 * Une saison des gens employés. La loyauté bouge des gages (comparés à ceux du
 * lieu), des conditions et de l'attitude. Sous 30, on réclame ; sous 15, ou
 * après trois saisons mal payées, on part, et qui est dans la gêne sans que sa
 * conscience s'y oppose emporte quelque chose.
 */
export function saisonDesGens(
  employes: readonly Employe[],
  p: { f: Fonction; compte: CompteDeSaison; payee: boolean; places: number; venduCp?: number; ville: VilleDesFonctions; page: SettlementBlockData; graine: number; vies: ReadonlyMap<string, VieSuivie>; amities: ReadonlyMap<string, number> },
): SaisonDesGens {
  const gages = cranDe(p.f, "wages");
  const conditions = cranDe(p.f, "conditions");
  const partis: SaisonDesGens["partis"] = [];
  const formes: Employe[] = [];
  // Le départ que le compte annonce : la personne la moins attachée.
  const lasse = p.compte.incidents.includes("departure") ? [...employes].sort((a, b) => a.loyaute - b.loyaute || a.seed - b.seed)[0] : undefined;
  const meilleur = Math.max(TALENTS.indexOf("fair"), ...employes.map((e) => TALENTS.indexOf(e.talent)));
  const gageDeSaison = gageDuJour(p.ville.services, true) * JOURS_PAR_SAISON;

  const restent = employes.flatMap((e, rang): Employe[] => {
    const part = (cause: CauseDeDepart, voleCp = 0) => (partis.push({ qui: e, cause, voleCp }), []);
    const vie = vieDEmploye(e.id === undefined ? undefined : p.vies.get(e.id));
    if (vie && vie !== "illness") return part(vie);
    if (rang >= p.places) return part("no_room");
    const amitie = (e.id === undefined ? undefined : p.amities.get(e.id)) ?? 0;
    const mal = !p.payee || gages === "low";
    const pese = ceQuePeseLaSaison(p.f, e, { payee: p.payee, amitie });
    const loyaute = borner(e.loyaute + pese);
    const malPayee = mal ? e.malPayee + 1 : 0;
    const grief: CauseDeDepart = !p.payee ? "unpaid" : gages === "low" ? "low_wages" : conditions === "hard" ? "hard_conditions" : "better_place";
    if (malPayee >= SAISONS_MAL_PAYEES || loyaute < LOYAUTE.trahit) return part(grief, volerait({ ...e, malPayee }, p) ? Math.round(gageDeSaison * PART_DU_VOL) : 0);
    if (e === lasse) return part(p.ville.epidemie ? "illness" : grief);
    const apprend = TALENTS.indexOf(e.talent) < meilleur;
    const apprise = apprend ? e.apprise + 1 : e.apprise;
    const monte = apprend && apprise >= SAISONS_POUR_APPRENDRE[e.talent];
    const { demande: _avant, ...reste } = e;
    void _avant;
    const suite: Employe = {
      ...reste, loyaute, malPayee,
      apprise: monte ? 0 : Math.min(100, apprise),
      talent: monte ? TALENTS[TALENTS.indexOf(e.talent) + 1]! : e.talent,
      ...(loyaute < LOYAUTE.reclame ? { demande: conditions === "hard" && !mal ? ("conditions" as const) : ("wages" as const) } : {}),
    };
    if (monte) formes.push(suite);
    return [suite];
  });
  const reclament = restent.filter((e) => e.demande).length;
  const arret = reclament >= 2 && reclament * 2 >= restent.length;
  return { restent, partis, formes, arretCp: arret ? Math.round((p.venduCp ?? p.compte.recettes.reduce((n, l) => n + l.cp, 0)) * PART_DE_L_ARRET) : 0 };
}

/** Elle est dans la gêne (trois saisons mal payées y mettent n'importe qui), et sa conscience ne l'arrête pas : un tiers des gens, à graine fixe, sauf ligne rouge écrite. */
function volerait(e: Employe, p: { page: SettlementBlockData; vies: ReadonlyMap<string, VieSuivie> }): boolean {
  if (e.id !== undefined && p.vies.get(e.id)?.psyche?.jamais.includes("steal")) return false;
  const c = conditionDe({ seed: e.seed, archetype: "artisan" }, p.page);
  const gene = e.malPayee >= SAISONS_MAL_PAYEES || c.aisance === "destitute" || c.aisance === "poor" || c.dette?.poids === "heavy";
  return gene && new SeededRng(deriveSeed(e.seed, "conscience")).nextInt(3) === 0;
}

export interface SuiteDUneEquipe {
  /** `null` : il ne reste personne. */
  tenue: FonctionTenue | null;
  comptes: CompteDeSaison[];
  bourseCp: number;
  partis: SaisonDesGens["partis"];
  formes: Employe[];
  /** Combien de saisons le travail s'est arrêté. */
  arrets: number;
}

/** Ce qu'il reste à payer d'une équipe dont l'ouvrage se vend au commerce : ses gages. */
function gagesSeuls(c: CompteDeSaison): CompteDeSaison {
  const couts = c.couts.filter((l) => l.quoi === "wages_paid");
  return { ...c, recettes: [], couts, incidents: c.incidents.filter((i) => i === "departure"), manqueCp: 0, soldeCp: -couts.reduce((n, l) => n + l.cp, 0) };
}

/** Les saisons passées d'une équipe : son compte, puis ses gens, l'un après l'autre. */
export function vivreUneEquipe(t: FonctionTenue, p: Omit<PourCompter, "talent"> & { bourseCp: number; places: number; page: SettlementBlockData; vies: ReadonlyMap<string, VieSuivie>; amities: ReadonlyMap<string, number>; /** V4-295 : l'équipe travaille au commerce de qui l'emploie ; il a déjà compté ce qu'elle fait, restent ses gages. */ auCommerce?: { absence: number; venduCp: number } }): SuiteDUneEquipe {
  const combien = Math.min(Math.max(0, p.saison - t.aCompter), SAISONS_RATTRAPEES);
  const out: SuiteDUneEquipe = { tenue: t, comptes: [], bourseCp: 0, partis: [], formes: [], arrets: 0 };
  let tenue = t;
  let soldeCp = 0;
  for (let k = 0; k < combien && (tenue.employes?.length ?? 0) > 0; k++) {
    const gens = tenue.employes!;
    const graine = graineDeSaison(p.graine, tenue.fonction, t.aCompter + k);
    const plein = compteDeSaison(tenue.fonction, { talent: talentDe(gens), absence: p.auCommerce?.absence ?? (p.gere ? 0 : k) }, p.ville, graine);
    const compte = p.auCommerce ? gagesSeuls(plein) : plein;
    const s = saisonDesGens(gens, { f: tenue.fonction, compte, payee: p.bourseCp + soldeCp + compte.soldeCp - t.duCp >= 0, places: p.places, ...(p.auCommerce ? { venduCp: p.auCommerce.venduCp } : {}), ville: p.ville, page: p.page, graine, vies: p.vies, amities: p.amities });
    out.comptes.push(compte);
    out.partis.push(...s.partis);
    out.formes.push(...s.formes);
    if (s.arretCp > 0) out.arrets++;
    soldeCp += compte.soldeCp - s.arretCp - s.partis.reduce((n, x) => n + x.voleCp, 0);
    tenue = avecSesGens(tenue, s.restent);
  }
  if (combien === 0) return out;
  const r = regler(tenue, { saison: p.saison, bourseCp: p.bourseCp, soldeCp });
  // Des gages dus à des gens partis : ils ont renoncé, et la ville le sait par eux.
  return { ...out, tenue: (r.tenue.employes?.length ?? 0) > 0 ? r.tenue : null, bourseCp: r.bourseCp };
}

/**
 * L'équipe d'un PNJ qui emploie, à une saison donnée : rien n'est gardé, ses
 * deux dernières années se rejouent, places vides comprises, par la règle
 * même du personnage.
 */
const SAISONS_REJOUEES = 8;
export function equipeDUnPnj(f: Fonction, p: { saison: number; places: number; ville: VilleDesFonctions; page: SettlementBlockData; graine: number; nom: (graine: number) => string }): { tenue: FonctionTenue; partis: SaisonDesGens["partis"] } {
  let t: FonctionTenue = avecSesGens({ fonction: f, depuis: p.saison - SAISONS_REJOUEES, aCompter: p.saison - SAISONS_REJOUEES, duCp: 0, coffreCp: 0 }, []);
  const partis: SaisonDesGens["partis"] = [];
  for (let s = p.saison - SAISONS_REJOUEES; s < p.saison; s++) {
    for (let place = t.employes!.length; place < p.places; place++) {
      const graine = deriveSeed(p.graine, "embauche", f.id, s, place);
      const entre = embaucher(t, { ...candidat(graine, cranDe(f, "wages")), nom: p.nom(graine) }, { saison: s, places: p.places });
      if (typeof entre !== "string") t = entre;
    }
    const r = vivreUneEquipe({ ...t, aCompter: s }, { saison: s + 1, ville: p.ville, page: p.page, graine: p.graine, bourseCp: Number.MAX_SAFE_INTEGER / 4, places: p.places, vies: new Map(), amities: new Map() });
    partis.push(...r.partis);
    t = r.tenue ?? avecSesGens({ ...t, aCompter: s + 1 }, []);
  }
  return { tenue: t, partis };
}

/** Ce que gagne une personne employée ici, par saison, au cran choisi. */
export const gagesDUneSaison = (f: Fonction, v: VilleDesFonctions): number => Math.round(gageDuJour(v.services, true) * JOURS_PAR_SAISON * (cranDe(f, "wages") === "low" ? 0.8 : cranDe(f, "wages") === "high" ? 1.2 : 1));
export const duTalent = (e: Pick<Employe, "talent">): number => DU_TALENT[e.talent];

// ——— Ce que dit le personnage ——————————————————————————————————————————————————————

const GENS = String.raw`(?:mes (?:gens|ouvriers?|ouvrieres?|commis|artisans?|employe\w*)|mon equipe|les gens que j'emploie)`;
const DIT = {
  embaucher: EMPLOI_QUI_DURE,
  accorder: new RegExp(String.raw`\b(?:accord\w*|cede\w*)\b.{0,30}\b${GENS}`),
  renvoyer: /\b(?:renvoi\w*|renvoy\w*|congedi\w*|licenci\w*)\b/,
  augmenter: new RegExp(String.raw`\b(?:augment|mont|hauss)\w*\b.{0,20}\bgages\b.{0,10}\b${GENS}`),
  baisser: new RegExp(String.raw`\b(?:baiss|dimin|redui)\w*\b.{0,20}\bgages\b.{0,10}\b${GENS}`),
  menager: new RegExp(String.raw`\b(?:menag\w*|soulag\w*|allege\w*)\b.{0,30}\b${GENS}`),
  presser: new RegExp(String.raw`\b(?:press\w*|pouss\w*|fais travailler)\b.{0,10}\b${GENS}`),
} as const;
export type GesteDEmploi = keyof typeof DIT;

export function paroleDEmploi(texte: string): GesteDEmploi | null {
  const t = normaliser(texte);
  if (!/\b(?:je|j'|nous)/.test(t) || /\bje m'(?:embauche|engage)/.test(t)) return null;
  return (Object.keys(DIT) as GesteDEmploi[]).find((g) => DIT[g].test(t)) ?? null;
}
/** De quelle personne employée parle la phrase : le nom le plus long qu'elle contient. */
export function employeNomme(texte: string, employes: readonly Employe[]): Employe | null {
  const mots = (s: string) => ` ${normaliser(s).replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
  const t = mots(texte);
  return [...employes].sort((a, b) => b.nom.length - a.nom.length).find((e) => t.includes(mots(e.nom))) ?? null;
}

/** Un cran de plus ou de moins sur les gages ou le rythme ; `null` : on y est déjà. */
export function reglerLEquipe(t: FonctionTenue, g: GesteDEmploi): FonctionTenue | null {
  const crans = { augmenter: ["wages", ["low", "usual", "high"], 1], baisser: ["wages", ["low", "usual", "high"], -1], menager: ["conditions", ["hard", "usual", "kind"], 1], presser: ["conditions", ["hard", "usual", "kind"], -1] } as const;
  if (!(g in crans)) return null;
  const [levier, ordre, pas] = crans[g as keyof typeof crans];
  const vers = ordre[(ordre as readonly string[]).indexOf(cranDe(t.fonction, levier)) + pas];
  return vers ? { ...t, fonction: { ...t.fonction, decisions: { ...t.fonction.decisions, [levier]: vers } } } : null;
}
