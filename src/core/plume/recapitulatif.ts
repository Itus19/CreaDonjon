import { SeededRng } from "../dice/rng";
import type { RecitPersonne } from "../campaigns/recit";
import { momentDuJour } from "../rules/texteDeScene";
import type { GameTime } from "../rules/scene";
import { deriveSeed } from "../worldgen/seed";
import { TOURNURES_DU_RECAPITULATIF } from "@/src/i18n/plume";
import { accordable, accordableDe, nomme, pronom, type Accordable } from "./accord";
import { conditionsVraies, type Situation } from "./conditions";
import { majuscule } from "./duree";
import { relireLesFaits, type FaitNarrable, type Genre, type Ref } from "./fait";
import { grammairesParPersonne } from "./gesteDuPersonnage";
import { developper } from "./grammaire";
import { apresJours, ilYA, type ActeVecu } from "./memoire";
import { attaqueDe, sEnchaine } from "./plan";
import type { SymboleDuRecapitulatif } from "./symboles";

/**
 * V4-322 (`specs/plume-du-moteur.md` §10) — Ce qui s'est passé, redit après coup :
 * le rappel quand on rouvre la partie, et le résumé de chaque journée finie.
 *
 * Rien n'est gardé : tout se relit du journal, des hauts faits et des rencontres.
 * N'entre ici que ce que le personnage a vécu : ses tours, ses actes, ceux qu'il a
 * rencontrés, sous les noms qu'il leur connaît. Module PUR.
 */

/** Un événement du journal, réduit à ce qui sert ici. */
export interface EvenementVecu {
  id: string;
  seq: number;
  /** L'instant réel, pour situer une rencontre dans le journal. */
  ecritLe: string;
  /** Au début d'un tour : quand, où, dans quel combat, avec qui, avec combien d'argent (en cuivre). */
  debut: { moment: GameTime; lieuId: string; combatId: string | null; presents: readonly string[]; bourse: number | null } | null;
  faits: readonly FaitNarrable[];
}
export interface Rencontre { id: string; nom: string; decouverteLe: string }

export type SorteDeMoment = "acte" | "combat" | "capture" | "mal" | "quete_prise" | "quete_etape" | "quete_reussie" | "quete_perdue" | "quete_laissee" | "rencontre" | "lieu" | "gain" | "perte";
export interface Moment {
  sorte: SorteDeMoment;
  jour: number;
  /** L'ordre dans la journée. */
  rang: number;
  poids: number;
  situation?: Situation;
  cases?: Readonly<Record<string, string>>;
  noms?: Readonly<Record<string, Accordable>>;
}
export interface Journee {
  jour: number;
  /** Les lieux où l'on a été, dans l'ordre, chacun une fois. */
  lieux: readonly string[];
  moments: readonly Moment[];
}

const POIDS: Readonly<Record<SorteDeMoment, number>> = { capture: 95, quete_reussie: 85, quete_perdue: 80, combat: 70, mal: 60, quete_prise: 55, quete_laissee: 50, rencontre: 45, quete_etape: 40, gain: 25, perte: 20, lieu: 15, acte: 0 };
/** Un acte pèse par sa gravité, de mineur à légendaire. */
const POIDS_D_UN_ACTE = [35, 65, 90, 100];

/** Une bourse qui bouge de moins d'une pièce d'or, ou d'un dixième, n'est pas un fait. */
const SOMME_QUI_COMPTE = 100;

const DE_QUETE: Partial<Record<FaitNarrable["sorte"], SorteDeMoment>> = {
  quete_acceptee: "quete_prise", etape_accomplie: "quete_etape", quete_reussie: "quete_reussie", quete_abandonnee: "quete_laissee",
  quete_perdue_donneur_mort: "quete_perdue", quete_perdue_delai: "quete_perdue",
};
const phraseNue = (t: string) => t.trim().replace(/[.!\s]+$/u, "");
const NOMS_DITS = 3;
/** « Bran », « Bran et Mabelle », « Bran, Mabelle et d'autres ». */
export function listeDeNoms(noms: readonly string[]): string {
  // Un inconnu porte un titre, « Une femme au manteau gris » : son article perd sa majuscule.
  const tous = noms.map((n) => n.replace(/^(?:(?:Les?|La|Une?)(?= )|L['’])/u, (article) => article.toLowerCase()));
  const dits = tous.length > NOMS_DITS ? [...tous.slice(0, NOMS_DITS - 1), "d'autres"] : tous;
  return dits.length < 2 ? (dits[0] ?? "") : `${dits.slice(0, -1).join(", ")} et ${dits.at(-1)}`;
}
const enMinutes = (t: GameTime) => (t.day * 24 + t.hour) * 60 + t.minute;

/** L'adversaire qu'on a le plus eu en face. */
class Combat {
  private readonly compte = new Map<string, { ref: Ref; n: number }>();
  gagne = false;
  constructor(readonly jour: number, readonly rang: number) {}
  lire(f: FaitNarrable): void {
    if (f.sorte === "fin_du_combat") this.gagne = true;
    const autre = f.sorte !== "coup" ? null : f.acteur?.estLePersonnage ? f.cible : f.cible?.estLePersonnage ? f.acteur : null;
    if (!autre) return;
    this.compte.set(autre.nom, { ref: autre, n: (this.compte.get(autre.nom)?.n ?? 0) + 1 });
  }
  get ennemi(): Ref | null {
    return [...this.compte.values()].sort((a, b) => b.n - a.n)[0]?.ref ?? null;
  }
}

/**
 * Les journées du journal, la plus ancienne d'abord. `noms` : les fiches citées,
 * sous le nom que le personnage leur connaît ; ce qui n'y est pas ne se dit pas.
 */
export function journeesDe(p: {
  pcId: string;
  evenements: readonly EvenementVecu[];
  actes: readonly ActeVecu[];
  rencontres: readonly Rencontre[];
  noms: ReadonlyMap<string, string>;
  dire: (cuivre: number) => string;
}): Journee[] {
  const journees = new Map<number, { lieux: string[]; moments: Moment[]; bourses: number[] }>();
  const du = (jour: number) => {
    const j = journees.get(jour) ?? { lieux: [], moments: [], bourses: [] };
    journees.set(jour, j);
    return j;
  };
  const ordonnes = [...p.evenements].sort((a, b) => a.seq - b.seq);
  const vus = new Set(ordonnes.flatMap((e) => e.debut?.presents ?? []));
  const combats: Combat[] = [];
  let combat: Combat | null = null;
  let ici: { jour: number; lieuId: string } | null = null;
  const repere: { ecritLe: string; jour: number; seq: number }[] = [];

  for (const e of ordonnes) {
    if (e.debut) {
      const { moment, lieuId } = e.debut;
      const jour = moment.day;
      const j = du(jour);
      if (e.debut.combatId === null) combat = null;
      if (ici !== null && ici.lieuId !== lieuId) j.moments.push({ sorte: "lieu", jour, rang: e.seq - 0.5, poids: POIDS.lieu, noms: nomDuLieu(p.noms, lieuId) });
      if (!j.lieux.includes(lieuId)) j.lieux.push(lieuId);
      // La bourse d'un début de tour clôt la journée d'avant autant qu'elle ouvre la sienne.
      if (e.debut.bourse !== null) {
        if (ici && ici.jour !== jour) du(ici.jour).bourses.push(e.debut.bourse);
        j.bourses.push(e.debut.bourse);
      }
      ici = { jour, lieuId };
    }
    // Un journal pris en route : ce qui précède le premier tour daté ne se situe pas.
    if (!ici) continue;
    const { jour } = ici;
    repere.push({ ecritLe: e.ecritLe, jour, seq: e.seq });
    for (const f of e.faits) {
      if (f.sorte === "coup") {
        if (!combat) combats.push((combat = new Combat(jour, e.seq)));
        combat.lire(f);
      } else if (f.sorte === "fin_du_combat") combat?.lire(f);
      const quete = DE_QUETE[f.sorte];
      if (quete && f.moyen) {
        const cases: Record<string, string> = { quete: f.moyen.nom };
        if (quete === "quete_etape" && f.texte) cases.etape = phraseNue(f.texte);
        du(jour).moments.push({ sorte: quete, jour, rang: e.seq, poids: POIDS[quete], cases });
      }
      if (f.sorte === "capture" && f.cible?.estLePersonnage) du(jour).moments.push({ sorte: "capture", jour, rang: e.seq, poids: POIDS.capture });
      if (f.sorte === "tombe_malade" && f.acteur?.id === p.pcId && f.moyen?.nom) du(jour).moments.push({ sorte: "mal", jour, rang: e.seq, poids: POIDS.mal, cases: { mal: f.moyen.nom } });
    }
  }

  const premiereHeure = ordonnes.find((e) => e.debut)?.debut;
  const victimes = new Set<string>();
  for (const a of p.actes) {
    const jour = Math.floor(a.occurredHour / 24);
    // Une rumeur fausse n'est pas un acte ; ce qui tombe hors du journal lu n'a pas sa place ici.
    if (!a.isTrue || !journees.has(jour) || (premiereHeure && a.occurredHour < Math.floor(enMinutes(premiereHeure.moment) / 60))) continue;
    const victime = a.victimEntityId ? p.noms.get(a.victimEntityId) : undefined;
    if (victime && ["meurtre", "victoire", "monstre_vaincu", "clemence"].includes(a.kind)) victimes.add(`${jour}:${victime}`);
    const rang = rangALHeure(ordonnes, a.occurredHour);
    du(jour).moments.push({ sorte: "acte", jour, rang, poids: POIDS_D_UN_ACTE[a.gravite] ?? 35, situation: { acte: a.kind }, ...(victime ? { noms: { victime: accordable(victime) } } : {}) });
  }
  for (const c of combats) {
    const ennemi = c.ennemi;
    // « a abattu Bran » dit déjà le combat contre Bran.
    if (ennemi && victimes.has(`${c.jour}:${ennemi.nom}`)) continue;
    du(c.jour).moments.push({ sorte: "combat", jour: c.jour, rang: c.rang, poids: POIDS.combat, situation: { issue: c.gagne ? "reussite" : null }, ...(ennemi ? { noms: { ennemi: accordableDe(ennemi) } } : {}) });
  }

  const parJour = new Map<number, { rang: number; noms: string[] }>();
  for (const r of [...p.rencontres].sort((a, b) => a.decouverteLe.localeCompare(b.decouverteLe))) {
    // Apprise de loin, elle n'a pas été rencontrée.
    if (!vus.has(r.id)) continue;
    const ou = repere.findLast((x) => x.ecritLe <= r.decouverteLe);
    if (!ou) continue;
    const m = parJour.get(ou.jour) ?? { rang: ou.seq, noms: [] };
    m.noms.push(r.nom);
    parJour.set(ou.jour, m);
  }
  for (const [jour, { rang, noms }] of parJour) du(jour).moments.push({ sorte: "rencontre", jour, rang, poids: POIDS.rencontre, cases: { noms: listeDeNoms(noms) } });

  for (const [jour, { bourses, moments }] of journees) {
    const [avant, apres] = [bourses[0], bourses.at(-1)];
    if (avant === undefined || apres === undefined) continue;
    const ecart = apres - avant;
    if (Math.abs(ecart) < Math.max(SOMME_QUI_COMPTE, avant / 10)) continue;
    const sorte = ecart > 0 ? "gain" : "perte";
    moments.push({ sorte, jour, rang: Infinity, poids: POIDS[sorte], cases: { somme: p.dire(Math.abs(ecart)) } });
  }

  return [...journees]
    .sort(([a], [b]) => a - b)
    .map(([jour, { lieux, moments }]) => ({ jour, lieux: lieux.flatMap((id) => p.noms.get(id) ?? []), moments: moments.filter((m) => m.sorte !== "lieu" || m.noms).sort((a, b) => a.rang - b.rang) }));
}

const nomDuLieu = (noms: ReadonlyMap<string, string>, id: string): Moment["noms"] => (noms.has(id) ? { lieu: accordable(noms.get(id)!) } : undefined);
/** Le dernier tour commencé à cette heure-là ou avant. */
const rangALHeure = (evenements: readonly EvenementVecu[], heure: number): number => evenements.findLast((e) => e.debut && Math.floor(enMinutes(e.debut.moment) / 60) <= heure)?.seq ?? 0;

// --- les phrases ----------------------------------------------------------------

export interface QuiEtComment {
  graine: number;
  personne: RecitPersonne;
  /** Le nom du personnage, pour un récit à la troisième personne, et son genre. */
  nom: string;
  genre: Genre;
}
const GRAMMAIRES = grammairesParPersonne<SymboleDuRecapitulatif>(TOURNURES_DU_RECAPITULATIF);

interface ADire {
  symbole: SymboleDuRecapitulatif;
  situation?: Situation;
  cases?: Readonly<Record<string, string>>;
  noms?: Readonly<Record<string, Accordable>>;
  /** Où ce fait se place dans le temps ; `null` : le même jour que la phrase d'avant. Absent : la phrase ne se date pas. */
  quand?: string | null;
}

/** Met des phrases bout à bout, sans redire une tournure. */
function enPhrases(q: QuiEtComment, cle: string, aDire: readonly ADire[], dejaDites = new Set<string>()): { texte: string; tournures: string[] } {
  const pj = accordable(q.nom, { genre: q.genre });
  const dites: string[] = [];
  const tournures: string[] = [];
  let avant: { texte: string; attaque: string } | null = null;
  let nommeDeja = false;
  for (const [i, d] of aDire.entries()) {
    const sujet = q.personne !== "il" ? q.personne : ((nommeDeja ? pronom(pj) : null) ?? q.nom);
    const noms = Object.values(d.noms ?? {}).map((x) => x.texte);
    const rng = new SeededRng(deriveSeed(q.graine, "recapitulatif", cle, i, d.symbole));
    const acte = d.situation?.acte;
    const dit = developper(GRAMMAIRES[q.personne], {
      symbole: d.symbole,
      vraies: conditionsVraies(d.situation ?? {}),
      cases: { sujet, ...(d.quand ? { quand: d.quand } : {}), ...d.cases },
      noms: d.noms ?? {},
      dejaDites,
      rng,
      garder: (t) =>
        (d.quand === undefined || t.texte.includes("{quand}") === (d.quand !== null)) &&
        // Un acte se nomme toujours, et sa victime ou son adversaire aussi, quand on les connaît.
        (acte === undefined || t.si.length > 0) &&
        (d.situation?.issue !== "reussite" || t.si.length > 0) &&
        Object.keys(d.noms ?? {}).every((n) => !["victime", "ennemi"].includes(n) || SANS_VICTIME.has(acte ?? "") || t.texte.includes(`:${n}}`)),
      convient: (texte) => sEnchaine(avant, texte, [...noms, ...(q.personne === "il" ? [q.nom] : [])]),
    });
    if (!dit) continue;
    for (const x of dit.tournures) dejaDites.add(x);
    tournures.push(...dit.tournures);
    if (dit.texte.includes(sujet)) nommeDeja = true;
    const texte = dit.texte.replace(/(^|[.!?] )(\p{Ll})/gu, (_, debut: string, lettre: string) => debut + majuscule(lettre));
    avant = { texte, attaque: attaqueDe(texte, noms) };
    dites.push(texte);
  }
  return { texte: dites.join(" "), tournures };
}
/** Ces actes-là ne visent personne. */
const SANS_VICTIME: ReadonlySet<string> = new Set(["profanation", "complot_dejoue", "prodige"]);

const versADire = (m: Moment, quand: string | null): ADire => ({ symbole: `pc_moment_${m.sorte}`, quand, ...(m.situation ? { situation: m.situation } : {}), ...(m.cases ? { cases: m.cases } : {}), ...(m.noms ? { noms: m.noms } : {}) });

/** Les plus lourds, le plus récent à égalité, remis dans l'ordre. */
function lesPlusLourds(moments: readonly Moment[], combien: number): Moment[] {
  return [...moments]
    .sort((a, b) => b.poids - a.poids || b.jour - a.jour || b.rang - a.rang)
    .slice(0, combien)
    .sort((a, b) => a.jour - b.jour || a.rang - b.rang);
}

export interface OuLOnEnEst {
  moment: GameTime;
  lieu: string;
  /** Ceux qui sont là, sous les noms que l'écran montre. */
  avec: readonly string[];
  enCombat: boolean;
  /** En route vers ce lieu. */
  enRoute: string | null;
  /** La quête qui attendait : son titre, et sa prochaine étape (`null` : tout est fait). */
  quete: { titre: string; etape: string | null } | null;
}

/** Trois moments au plus, puis où, avec qui, et ce qui pressait : six phrases au plus. */
const MOMENTS_DU_RAPPEL = 3;
const PHRASES_AU_PLUS = 6;
/** Les phrases d'un texte ; un titre cité n'en est pas une. */
export const compterLesPhrases = (texte: string): number => (texte.replace(/«[^»]*»/g, "«»").match(/[.!?](?= |$)/g) ?? []).length;
/** Au-delà, ce n'est plus « la dernière fois ». */
const JOURS_DU_RAPPEL = 10;

/** Le rappel d'ouverture : de trois à six phrases. */
export function rappelDOuverture(q: QuiEtComment, journees: readonly Journee[], ou: OuLOnEnEst): string {
  const recents = journees.filter((j) => j.jour >= ou.moment.day - JOURS_DU_RAPPEL).flatMap((j) => j.moments);
  // Le lieu où l'on est se dit plus bas ; une étape de quête, si elle n'est pas suivie de sa fin.
  const finies = new Set(recents.flatMap((m) => (["quete_reussie", "quete_perdue", "quete_laissee"].includes(m.sorte) ? [m.cases!.quete] : [])));
  const candidats = recents.filter((m) => !(m.sorte === "lieu" && m.noms?.lieu?.texte === accordable(ou.lieu).texte) && !(["quete_etape", "quete_prise"].includes(m.sorte) && finies.has(m.cases!.quete)));
  const passes = (combien: number) => {
    let jour: number | null = null;
    return lesPlusLourds(candidats, combien).map((m) => {
      const quand = jour === null ? ilYA(ou.moment.hour + (ou.moment.day - m.jour) * 24, ou.moment.hour) : m.jour === jour ? null : apresJours(m.jour - jour);
      jour = m.jour;
      return versADire(m, quand);
    });
  };
  const lieu = { lieu: accordable(ou.enRoute ?? ou.lieu) };
  const etaient: ADire[] = [
    ou.enRoute ? { symbole: "pc_rappel_route", noms: lieu } : { symbole: "pc_rappel_lieu", noms: lieu, situation: { moment: momentDuJour(ou.moment.hour) } },
    ou.avec.length > 0 ? { symbole: "pc_rappel_avec", cases: { noms: listeDeNoms(ou.avec) } } : { symbole: "pc_rappel_seul" },
    ou.enCombat
      ? { symbole: "pc_rappel_combat" }
      : ou.quete
        ? ou.quete.etape
          ? { symbole: "pc_rappel_quete", cases: { quete: ou.quete.titre, etape: phraseNue(ou.quete.etape) } }
          : { symbole: "pc_rappel_quete_finie", cases: { quete: ou.quete.titre } }
        : { symbole: "pc_rappel_calme" },
  ];
  // Une tournure compte parfois deux phrases : le fait le plus léger s'efface alors.
  const composer = (combien: number) => enPhrases(q, `rappel-${enMinutes(ou.moment)}`, [...passes(combien), ...etaient]).texte;
  let texte = composer(MOMENTS_DU_RAPPEL);
  for (let n = MOMENTS_DU_RAPPEL - 1; n >= 0 && compterLesPhrases(texte) > PHRASES_AU_PLUS; n--) texte = composer(n);
  return texte;
}

const MOMENTS_D_UNE_JOURNEE = 4;
/** Le résumé d'une journée finie. `depuis` : le jour raconté juste avant. Le même jour redonne le même texte. */
export function resumeDeJournee(q: QuiEtComment, j: Journee, depuis: number | null, dejaDites: ReadonlySet<string> = new Set()): { texte: string; tournures: string[] } {
  // Les lieux ouvrent déjà la page ; et un combat ou un acte dit mieux la journée qu'un déplacement.
  const moments = lesPlusLourds(j.moments.filter((m) => m.sorte !== "lieu"), MOMENTS_D_UNE_JOURNEE);
  const quand = depuis === null ? "ce jour-là" : apresJours(j.jour - depuis);
  const [premier, ...autres] = j.lieux;
  const lieux = j.lieux.map((l) => nomme(accordable(l)) ?? l);
  const debut: ADire[] =
    premier === undefined ? [] : autres.length === 0 ? [{ symbole: "pc_journee_ici", quand, noms: { lieu: accordable(premier) } }] : [{ symbole: "pc_journee_ailleurs", quand, cases: { lieux: suiteDeLieux(lieux) } }];
  const suite = moments.length > 0 ? moments.map((m, i) => versADire(m, i === 0 && debut.length === 0 ? quand : null)) : [{ symbole: "pc_journee_calme" as const }];
  const { texte, tournures } = enPhrases(q, `journee-${j.jour}`, [...debut, ...suite], new Set(dejaDites));
  return { texte, tournures };
}
const LIEUX_DITS = 4;
/** « le Fanal, puis les quais et la halle ». */
function suiteDeLieux([premier, ...autres]: readonly string[]): string {
  const dits = autres.length >= LIEUX_DITS ? [...autres.slice(0, LIEUX_DITS - 2), "d'autres endroits"] : autres;
  return `${premier}, puis ${dits.length < 2 ? dits[0] : `${dits.slice(0, -1).join(", ")} et ${dits.at(-1)}`}`;
}

/** Les journées finies, la plus récente d'abord, chacune avec son texte. */
export function carnetDesJournees(q: QuiEtComment, journees: readonly Journee[], aujourdhui: number): { jour: number; texte: string }[] {
  const finies = journees.filter((j) => j.jour < aujourdhui);
  return finies
    .map((j, i) => {
      const avant = finies[i - 1];
      // Deux pages voisines ne s'ouvrent pas sur la même tournure ; la page d'avant se compose seule, sans remonter plus loin.
      const lues = avant ? new Set(resumeDeJournee(q, avant, finies[i - 2]?.jour ?? null).tournures) : new Set<string>();
      return { jour: j.jour, texte: resumeDeJournee(q, j, avant?.jour ?? null, lues).texte };
    })
    .filter((j) => j.texte !== "")
    .reverse();
}

// --- relire le journal -----------------------------------------------------------

const estObjet = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** Une ligne allégée du journal (`listEvenementsVecus`). Une forme inattendue compte comme absente. */
export function lireLEvenement(l: { id: string; seq: number; created_at: string; temps: unknown; lieu: unknown; combat: unknown; presents: unknown; bourse: unknown; types: unknown }, enCuivre: (bourse: unknown) => number | null): EvenementVecu {
  const t = estObjet(l.temps) ? l.temps : null;
  const debut =
    t && typeof t.day === "number" && typeof t.hour === "number" && typeof t.minute === "number" && typeof l.lieu === "string"
      ? {
          moment: { day: t.day, hour: t.hour, minute: t.minute },
          lieuId: l.lieu,
          combatId: typeof l.combat === "string" && l.combat !== "" ? l.combat : null,
          presents: Array.isArray(l.presents) ? l.presents.flatMap((x) => (estObjet(x) && typeof x.entityId === "string" ? [x.entityId] : [])) : [],
          bourse: enCuivre(l.bourse),
        }
      : null;
  return { id: l.id, seq: l.seq, ecritLe: l.created_at, debut, faits: relireLesFaits(l.types) };
}
