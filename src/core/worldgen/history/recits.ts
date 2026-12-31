import { foisDuResume } from "./present";
import { SeededRng } from "../../dice/rng";
import type { HistorySummary, ResumeEfface, ResumeRecit } from "../../schemas/blocks/historySummary";
import type { TextBlockData } from "../../schemas/blocks/text";
import { deriveSeed } from "../seed";
import type { AbstractWorld } from "../world";
import { artefactDuResume, avecArticle, type Artefact } from "./artefacts";
import { legendeDuResume, type Legende } from "./legendes";
import { deNom, type LieuDAventure } from "./lieuxAventure";
import { ilYA, lieuxDuResume } from "./pagesDesLieux";

/**
 * V4-45 (spec `histoire-du-monde.md` §20) — Ce qu'on raconte du passé, et qui
 * le raconte. Un même fait a une version par peuple : qui a commencé, qui a
 * gagné, combien de morts. La vérité reste au résumé, lue par le seul MJ ;
 * elle ne se dit que par une preuve (les inscriptions d'un lieu, V4-43).
 *
 * Rien n'est stocké (règle 16) : la même version se redéduit, à graine fixe,
 * du fait et de qui la garde. Module PUR ; les mots français sont les siens,
 * le récit de l'IA les redit sans rien y ajouter (ADR 0148).
 */

/** De quoi parle un récit : c'est ce qui dit quel métier a une raison de le connaître. */
export type SujetDeRecit = "guerre" | "foi" | "fleau" | "royaume" | "efface";
export const FORMES_DE_RECIT = ["veillee", "chanson", "livre", "inscription"] as const;
export type FormeDeRecit = (typeof FORMES_DE_RECIT)[number];

export interface Recit {
  /** L'identifiant du fait (`idOf`), ou `efface:` + l'État et l'année. Stable. */
  id: string;
  sujet: SujetDeRecit;
  year: number;
  /** Le fait touche cette ville, sa région ou son État : chacun ici peut le connaître. */
  dIci: boolean;
  fait: ResumeRecit | null;
  legende: Legende | null;
  efface: ResumeEfface | null;
  /** Ce à quoi il mène : un lieu d'aventure né du même fait, l'objet d'une de ses figures. */
  lieu: LieuDAventure | null;
  artefact: Artefact | null;
}

export interface Conteur {
  id: string;
  name: string;
  /** Son archétype de vie ; `null` : une personne de la ville, sans plus. */
  archetype: string | null;
  /** Son peuple (la culture de la carte), quand on le connaît. */
  people: string | null;
}

export interface MondeDesRecits {
  world: AbstractWorld;
  resume: HistorySummary;
}

export interface Version {
  /** Qui garde cette version (`etat:…`, `foi:…`, `loin`, `efface`, `trace`, `preuve`). Deux personnes du même peuple disent la même. */
  tenant: string;
  /** Le nom de ce peuple, pour « selon … » ; `null` : un ouï-dire. */
  de: string | null;
  /** Qui a commencé et qui a gagné d'après elle (1 : le premier camp du fait, 2 : le second) ; `null` : elle ne le dit pas. */
  commence: 1 | 2 | null;
  gagne: 1 | 2 | null;
  /** Les morts qu'elle compte, dans l'ordre des camps du fait. */
  morts: [number, number] | null;
  texte: string;
}

// ——— Les noms ———

interface Noms {
  etat(id: string): string;
  ville(id: string): string;
  foi(id: string): string;
  region(id: string): string;
}

/** Les noms d'un monde se relisent à chaque version : une fois suffit. */
const nomsConnus = new WeakMap<HistorySummary, Noms>();

function nomsDe({ world, resume }: MondeDesRecits): Noms {
  const connus = nomsConnus.get(resume);
  if (connus) return connus;
  const etats = new Map([...resume.states.map((e) => [e[0], e[1]] as const), ...world.states.map((s) => [s.id, s.name] as const)]);
  const villes = new Map([...world.sites, ...(world.freeSites ?? [])].map((s) => [s.id, s.name]));
  const fois = new Map((world.religions ?? []).map((r) => [r.id, r.name]));
  const regions = new Map((world.regions ?? []).map((r) => [r.id, r.name]));
  const noms: Noms = {
    etat: (id) => etats.get(id) ?? "un royaume oublié",
    ville: (id) => villes.get(id) ?? "une ville oubliée",
    foi: (id) => fois.get(id) ?? "un culte oublié",
    // Sans province, une région est une ville seule.
    region: (id) => regions.get(id) ?? villes.get(id) ?? "un pays oublié",
  };
  nomsConnus.set(resume, noms);
  return noms;
}

/** « le Royaume de… », « la Marche de… », « l'Empire de… » ; un autre nom reste tel quel. */
function leNom(name: string): string {
  if (/^(Royaume|Duché|Comté|Rite|Culte|Clan|Chemin|Nouveau rite|Vieux rite) /.test(name)) return `le ${name}`;
  if (/^(Cité|Marche|République|Principauté) /.test(name)) return `la ${name}`;
  if (/^(Empire|Église|Ordre|Union) /.test(name)) return `l'${name}`;
  return name;
}
/** « au Royaume de… », « à la Marche de… », « à l'Empire de… », « à Anteau ». */
const aNom = (name: string) => `à ${leNom(name)}`.replace(/^à le /, "au ");
const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Un nombre comme on le dit : deux chiffres qui comptent, le reste en zéros. */
function rond(n: number): number {
  if (n < 100) return Math.max(1, Math.round(n));
  const pas = 10 ** (Math.floor(Math.log10(n)) - 1);
  return Math.round(n / pas) * pas;
}
const nombre = (n: number) => n.toLocaleString("fr-FR");

// ——— Les récits d'une ville ———

const anneeDe = (factId: string) => Number(factId.split(":")[1]);
const genreDe = (factId: string) => factId.split(":")[0]!;
const cites = (factId: string) => factId.split(/[:+>]/).slice(2);

const SUJET_DU_GENRE: Readonly<Record<string, SujetDeRecit>> = {
  war_end: "guerre", town_taken: "guerre", uprising: "guerre", tax_revolt: "guerre", servile_revolt: "guerre", mutiny: "guerre",
  schism: "foi", state_religion: "foi", faith: "foi",
  epidemic: "fleau", famine: "fleau", drought: "fleau", flood: "fleau", storm: "fleau", earthquake: "fleau", locusts: "fleau", eruption: "fleau", fire: "fleau", exodus: "fleau", ruin: "fleau",
  state_birth: "royaume", abolition: "royaume", servitude_restored: "royaume", state_fall: "royaume", treaty: "royaume", capital_moved: "royaume", refounding: "royaume", independence: "royaume", rallying: "royaume",
};

/** L'État qui tenait la ville cette année-là, d'après ses maîtres successifs. */
function maitreAlors(resume: HistorySummary, siteId: string, year: number): string | null {
  const maitres = resume.towns.find((t) => t[0] === siteId)?.[2] ?? [];
  let out: string | null = null;
  for (const [annee, etat] of maitres) if (annee <= year) out = etat;
  return out;
}

/** Les récits qu'on peut entendre dans cette ville : les siens (`dIci`), puis ceux du reste du monde, que portent les gens de passage. */
export function recitsDeLaVille({ world, resume }: MondeDesRecits, siteId: string): Recit[] {
  const site = world.sites.find((s) => s.id === siteId);
  if (!site) return [];
  const lieux = new Map(lieuxDuResume(resume).map((l) => [l.factId, l]));
  const artefacts = (resume.artefacts ?? []).map(artefactDuResume);
  const legendes = new Map((resume.legends ?? []).map(legendeDuResume).map((l) => [l.factId, l]));
  const out: Recit[] = [];
  const sujetsDe = new Map<Recit, string[]>();
  const ajouter = (id: string, fait: ResumeRecit | null, legende: Legende | null) => {
    const sujet = SUJET_DU_GENRE[genreDe(id)];
    const year = anneeDe(id);
    if (!sujet) return;
    const sujets = [...cites(id), ...(fait ? [...fait[1], ...fait[2], ...(fait[5] ? [fait[5]] : []), ...(fait[6]?.[0] ? [fait[6][0]] : [])] : [])];
    const artefact = artefacts.find((a) => (a.figureId !== null && (a.figureId === `figure:${id}` || a.figureId === legende?.figureId)) || (genreDe(id) === "state_fall" && a.stateId === cites(id)[0] && a.genre === "couronne")) ?? null;
    const recit: Recit = { id, sujet, year, dIci: false, fait, legende, efface: null, lieu: lieux.get(id) ?? null, artefact };
    out.push(recit);
    sujetsDe.set(recit, sujets);
  };
  for (const f of resume.accounts ?? []) ajouter(f[0], f, legendes.get(f[0]) ?? null);
  const deja = new Set((resume.accounts ?? []).map((f) => f[0]));
  for (const l of legendes.values()) if (!deja.has(l.factId)) ajouter(l.factId, null, l);
  // Une ville libre que l'histoire a épargnée se raconte ce qui est arrivé à la plus proche, le long des routes.
  const vues = new Set([siteId]);
  let vagues = [site];
  while (vagues.length > 0 && !out.some((r) => r.dIci)) {
    for (const s of vagues) {
      const ici = new Set([s.id, s.regionId, s.stateId]);
      for (const [r, sujets] of sujetsDe) if (sujets.some((x) => ici.has(x)) || sujets.includes(maitreAlors(resume, s.id, r.year) ?? "")) r.dIci = true;
    }
    const suivantes = new Set(world.links.flatMap((l) => vagues.flatMap((s) => (l.a === s.id ? [l.b] : l.b === s.id ? [l.a] : []))).filter((id) => !vues.has(id)));
    for (const id of suivantes) vues.add(id);
    vagues = world.sites.filter((s) => suivantes.has(s.id));
  }
  for (const e of resume.erased ?? []) {
    // Un nom effacé ne se raconte que là où on l'a effacé, et là où l'on s'en souvient.
    const [, , , stateId, year, trace] = e;
    if (site.stateId !== stateId && trace !== siteId) continue;
    out.push({ id: `efface:${year}:${stateId}`, sujet: "efface", year, dIci: true, fait: null, legende: null, efface: e, lieu: null, artefact: null });
  }
  return out;
}

// ——— Qui a une raison de le connaître ———

const DE_PASSAGE = new Set(["marchand_ambulant", "voyageur", "messager", "pelerin", "marchand_etabli"]);

export interface Porteur {
  forme: FormeDeRecit;
  /** Pourquoi cette personne le connaît, pour le récit. */
  raison: string;
}

/** La raison qu'a cette personne de connaître ce récit, et la forme qu'il a chez elle ; `null` : elle n'en a pas. */
export function porteurDe(p: Pick<Conteur, "archetype">, r: Pick<Recit, "sujet" | "dIci">): Porteur | null {
  const a = p.archetype;
  if (a === "pretre" && (r.dIci || r.sujet === "foi" || r.sujet === "fleau")) return { forme: "livre", raison: "les registres de son temple le gardent" };
  if (a === "noble" && (r.dIci || r.sujet === "royaume")) return { forme: "livre", raison: "sa famille en garde le livre" };
  if (a === "garde" && (r.dIci || r.sujet === "guerre")) return { forme: "veillee", raison: "la garde se raconte les vieilles batailles" };
  if (a !== null && DE_PASSAGE.has(a) && r.sujet !== "efface") return { forme: "veillee", raison: "on l'entend raconter sur les routes" };
  if (!r.dIci) return null;
  if (a === "personnel_de_lieu" || a === "pilier_de_bar" || a === "joueur" || a === "enfant") return r.sujet === "efface" ? { forme: "veillee", raison: "cela se dit à voix basse" } : { forme: "chanson", raison: "c'est une chanson d'ici" };
  if (a === "vieillard") return { forme: "veillee", raison: "ses grands-parents le racontaient" };
  return { forme: "veillee", raison: "on le raconte ici aux veillées" };
}

// ——— Les versions ———

/** Le camp dont cette personne garde la version : celui de son peuple, sinon celui de l'État qui tenait la ville, sinon celui de son État. */
export function campDe(m: MondeDesRecits, fait: ResumeRecit, qui: { siteId: string; people: string | null }): { camp: 1 | 2; id: string } | null {
  const [factId, un, deux, , , , schisme] = fait;
  const site = m.world.sites.find((s) => s.id === qui.siteId);
  if (!site) return null;
  if (schisme) {
    // V4-52 : ce que la ville suit aujourd'hui, sinon la religion de la carte.
    const foi = foisDuResume(m.resume, qui.siteId)[0]?.id;
    if (foi !== undefined && un.includes(foi)) return { camp: 1, id: foi };
    if (foi !== undefined && deux.includes(foi)) return { camp: 2, id: foi };
    if (site.religionId && un.includes(site.religionId)) return { camp: 1, id: site.religionId };
    if (site.religionId && deux.includes(site.religionId)) return { camp: 2, id: site.religionId };
    return site.stateId === schisme[0] ? { camp: 1, id: un[0]! } : null;
  }
  const camp = (etat: string | null): { camp: 1 | 2; id: string } | null => (etat === null ? null : un.includes(etat) ? { camp: 1, id: etat } : deux.includes(etat) ? { camp: 2, id: etat } : null);
  if (qui.people !== null && qui.people !== site.cultureId) {
    const siens = m.world.states.filter((s) => s.cultureId === qui.people).flatMap((s) => camp(s.id) ?? []);
    if (siens.length > 0 && siens.every((c) => c.camp === siens[0]!.camp)) return siens[0]!;
  }
  return camp(maitreAlors(m.resume, qui.siteId, anneeDe(factId))) ?? camp(site.stateId);
}

const liste = (noms: readonly string[]) => (noms.length <= 1 ? (noms[0] ?? "") : `${noms.slice(0, 2).join(" et ")}${noms.length > 2 ? " et leurs alliés" : ""}`);

function versionDUnCamp(m: MondeDesRecits, r: Recit, fait: ResumeRecit, moi: { camp: 1 | 2; id: string }, noms: Noms): Version {
  const [factId, un, deux, issue, morts, villeId, schisme] = fait;
  const rng = new SeededRng(deriveSeed(m.world.seed, "history:version", factId, moi.id));
  const autre: 1 | 2 = moi.camp === 1 ? 2 : 1;
  const quand = ilYA(m.resume.presentYear - r.year);
  if (schisme) {
    const [, rite, mere] = schisme;
    const texte =
      moi.camp === 1
        ? `${majuscule(quand)}, le clergé ${deNom(mere)} s'est vendu aux puissants. Les nôtres ont sauvé la vraie foi : c'est ${leNom(rite)}.`
        : `${majuscule(quand)}, des égarés ont quitté ${leNom(mere)} pour ${leNom(rite)}. On prie encore pour leur retour.`;
    return { tenant: `foi:${moi.id}`, de: moi.camp === 1 ? rite : mere, commence: autre, gagne: null, morts: null, texte };
  }
  const nomDEux = noms.etat((moi.camp === 1 ? deux : un)[0]!);
  const eux = leNom(nomDEux);
  const commun = { tenant: `etat:${moi.id}`, de: noms.etat(moi.id) };
  if (genreDe(factId) === "town_taken") {
    const ville = noms.ville(villeId ?? "");
    return moi.camp === 1
      ? { ...commun, commence: 2, gagne: 1, morts: null, texte: `${ville} était à nous de droit. ${majuscule(quand)}, nous l'avons reprise ${aNom(nomDEux)}, et ses portes se sont ouvertes d'elles-mêmes.` }
      : { ...commun, commence: 1, gagne: 1, morts: null, texte: `${majuscule(quand)}, ${eux} nous a volé ${ville}. On s'y est battu jusqu'au dernier mur, et tout y a été pillé.` };
  }
  // Chacun jure que l'autre a commencé : le défenseur dit vrai, l'attaquant non.
  const debut = moi.camp === 1 ? `${eux} nous cherchait querelle depuis des années` : `${eux} a fondu sur nous sans raison`;
  const gagne: 1 | 2 = issue === 0 ? moi.camp : issue === moi.camp ? moi.camp : r.legende?.vainqueur === "inverse" || rng.nextInt(3) === 0 ? moi.camp : autre;
  const fin =
    issue === 0
      ? "et c'est en face qu'on a demandé la paix"
      : issue === moi.camp
        ? "et nous l'avons fait plier"
        : gagne === moi.camp
          ? "et la victoire est à nous, quoi qu'on en dise là-bas"
          : "et sans une trahison nous tenions bon";
  // On grossit ses propres morts quand on a perdu, ceux d'en face quand on a gagné. La légende grossit encore.
  let compte: [number, number] | null = null;
  let deuil = "";
  if (morts && morts[0] + morts[1] > 0) {
    const grossi = Math.max(1, r.legende?.grossi ?? 1);
    const plus = 1.5 + rng.nextInt(16) / 10;
    const moins = 0.3 + rng.nextInt(5) / 10;
    const gloire = gagne === moi.camp;
    const nous = rond(Math.max(1, morts[moi.camp - 1]! * (gloire ? moins : plus * grossi)));
    const enFace = rond(Math.max(1, morts[autre - 1]! * (gloire ? plus * grossi : moins)));
    compte = moi.camp === 1 ? [nous, enFace] : [enFace, nous];
    deuil = ` On compte ${nombre(nous)} mort${nous > 1 ? "s" : ""} chez nous, ${nombre(enFace)} en face.`;
  }
  return { ...commun, commence: autre, gagne, morts: compte, texte: `${majuscule(quand)}, ${debut}, ${fin}.${deuil}` };
}

/** Ce que dit d'un fait qui n'en était pas : ni qui a commencé, ni qui a gagné, ni combien de morts. */
function versionDeLoin(r: Recit, fait: ResumeRecit, noms: Noms, presentYear: number): Version {
  const [factId, un, deux, , , villeId, schisme] = fait;
  const quand = majuscule(ilYA(presentYear - r.year));
  const texte = schisme
    ? `${quand}, une partie des fidèles a quitté ${leNom(schisme[2])} : c'est ${leNom(schisme[1])}. Qui avait raison, cela dépend à qui l'on demande.`
    : genreDe(factId) === "town_taken"
      ? `${quand}, ${leNom(noms.etat(un[0]!))} a pris ${noms.ville(villeId ?? "")} après un siège. Les gens d'en face le racontent autrement.`
      : `${quand}, ${liste(un.map((id) => leNom(noms.etat(id))))} et ${liste(deux.map((id) => leNom(noms.etat(id))))} se sont fait la guerre. Chacun jure que l'autre a commencé.`;
  return { tenant: "loin", de: null, commence: null, gagne: null, morts: null, texte };
}

/** Le fait en quelques mots, d'après son seul identifiant : une légende n'est pas toujours dans la frise. */
function faitEnMots(factId: string, noms: Noms): string {
  const [un, deux, trois] = cites(factId);
  const etat = leNom(noms.etat(un ?? ""));
  const deLEtat = deNom(noms.etat(un ?? ""));
  const region = noms.region(un ?? "");
  switch (genreDe(factId)) {
    case "epidemic": return `une peste est partie ${deNom(noms.ville(un ?? ""))} et a couru le pays`;
    case "famine": return `on est mort de faim, du côté ${deNom(region)}`;
    case "drought": return `il n'a plus plu, du côté ${deNom(region)}`;
    case "flood": return `les eaux ont tout pris, du côté ${deNom(region)}`;
    case "storm": return `une tempête a tout couché, du côté ${deNom(region)}`;
    case "earthquake": return `la terre a tremblé, du côté ${deNom(region)}`;
    case "locusts": return `les sauterelles ont tout mangé, du côté ${deNom(region)}`;
    case "eruption": return "une montagne a craché le feu, et l'été n'est pas venu";
    case "fire": return `${noms.ville(un ?? "")} a brûlé`;
    case "exodus": return `des gens ont tout quitté, du côté ${deNom(region)}`;
    case "ruin": return `${noms.ville(un ?? "")} s'est vidée de ses gens`;
    case "refounding": return `${noms.ville(un ?? "")} est revenue à la vie`;
    case "state_birth": return `une seule ville a donné ${etat}`;
    case "state_fall": return `c'en a été fini ${deLEtat}`;
    case "capital_moved": return `la cour ${deLEtat} a changé de ville`;
    case "independence": return `${noms.ville(un ?? "")} a chassé ses maîtres`;
    case "rallying": return `${noms.ville(un ?? "")} s'est donné des maîtres`;
    case "state_religion": return `${etat} a changé de foi`;
    case "tax_revolt": return `l'impôt a soulevé le peuple ${deLEtat}`;
    case "mutiny": return `les soldats ${deLEtat} se sont mutinés pour leur solde`;
    case "servile_revolt": return `les esclaves de ${noms.ville(un ?? "")} se sont soulevés`;
    case "pact_signed": return un === "supply" ? `${leNom(noms.etat(trois ?? ""))} a promis des convois à ${leNom(noms.etat(deux ?? ""))}` : `${leNom(noms.etat(deux ?? ""))} et ${leNom(noms.etat(trois ?? ""))} ${un === "defence" ? "ont juré de se défendre l'un l'autre" : un === "truce" ? "ont juré la trêve" : "se sont donné parole"}`;
    case "pact_broken": return un === "supply" ? `les convois ${deNom(noms.etat(trois ?? ""))} n'arrivent plus chez ${leNom(noms.etat(deux ?? ""))}` : `le pacte ${deNom(noms.etat(deux ?? ""))} et ${deNom(noms.etat(trois ?? ""))} n'a pas tenu`;
    case "body_founded": return `des maisons de plusieurs pays se sont donné une tête, à ${noms.ville(deux ?? "")}`;
    case "body_ended": return `les maisons qui obéissaient à ${noms.ville(deux ?? "")} se sont fermées`;
    case "contest": return `on a tenu tête au pouvoir, à ${noms.ville(un ?? "")}`;
    case "law_demand": return `on a réclamé une loi, à ${noms.ville(un ?? "")}`;
    case "regime_change": return `on ne fait plus la loi comme avant, dans le pays ${deLEtat}`;
    case "abolition": return `${etat} a aboli l'esclavage`;
    case "institution_founded": return `${noms.ville(un ?? "")} s'est donné une institution nouvelle`;
    case "kinship_shift": return `les maisons de ${noms.ville(un ?? "")} ont changé d'usage`;
    case "language_shift": return `on ne parle plus la même langue à ${noms.ville(un ?? "")}`;
    case "language_born": return "une langue nouvelle est née";
    case "language_law": return `${etat} a changé de loi sur les langues`;
    case "language_revived": return `une langue longtemps interdite se reparle à ${noms.ville(un ?? "")}`;
    case "language_died": return "une langue s'est éteinte";
    case "labour_shift": return `on ne travaille plus de la même façon à ${noms.ville(un ?? "")}`;
    case "knowledge_passed": return `un savoir est arrivé à ${noms.ville(un ?? "")}`;
    case "knowledge_lost": return `un savoir s'est perdu à ${noms.ville(un ?? "")}`;
    case "ruler_raised": return `la magie a rappelé d'entre les morts le souverain ${deLEtat}`;
    case "knowledge_recovered": return `un savoir perdu a été retrouvé à ${noms.ville(un ?? "")}`;
    case "crackdown": return `on a raflé et jugé, à ${noms.ville(un ?? "")}`;
    case "coming_to_light": return `ce qu'on cachait est sorti au jour, à ${noms.ville(un ?? "")}`;
    case "shadow_feud": return `on s'est réglé des comptes, à ${noms.ville(un ?? "")}`;
    case "institution_ended": return `une vieille institution de ${noms.ville(un ?? "")} a disparu`;
    case "servitude_restored": return `${etat} a ramené l'esclavage`;
    case "treaty": return `${etat} et ${leNom(noms.etat(deux ?? ""))} ont signé la paix${trois ? ` pour ${noms.ville(trois)}` : ""}`;
    case "uprising": return `${trois ? noms.ville(trois) : "une ville"} s'est soulevée contre ${etat}`;
    case "war_end": return `une grande guerre s'est finie`;
    case "town_taken": return `${noms.ville(un ?? "")} est tombée`;
    default: return "les croyances se sont déchirées";
  }
}

/** Une légende sans deux camps : l'époque dérive, les morts grossissent, et chaque ville y voit la main de son propre dieu. */
function versionDeLaLegende(m: MondeDesRecits, r: Recit, l: Legende, siteId: string, noms: Noms): Version {
  const site = m.world.sites.find((s) => s.id === siteId);
  const age = Math.max(1, m.resume.presentYear - (l.year + l.decalage));
  const foi = l.religionId === null ? null : (site?.religionId ?? l.religionId);
  const figure = l.figureId === null ? undefined : (m.resume.figures ?? []).find((f) => `figure:${f[9][0]}` === l.figureId)?.[0];
  const morceaux = [
    `${majuscule(ilYA(age))}, ${faitEnMots(r.id, noms)}.`,
    l.grossi >= 2 && r.sujet === "fleau" ? "On parle de morts par milliers." : "",
    foi ? `C'était la colère ${deNom(noms.foi(foi))}.` : "",
    figure ? `Sans ${figure}, il ne resterait personne pour le dire.` : "",
  ].filter((x) => x !== "");
  return { tenant: foi ? `foi:${foi}` : site?.stateId ? `etat:${site.stateId}` : "loin", de: site?.stateId ? noms.etat(site.stateId) : null, commence: null, gagne: null, morts: null, texte: morceaux.join(" ") };
}

function versionDUnNomEfface(m: MondeDesRecits, e: ResumeEfface, siteId: string, noms: Noms): Version {
  const [genre, , nom, stateId, year] = e;
  const site = m.world.sites.find((s) => s.id === siteId);
  const quand = ilYA(m.resume.presentYear - year);
  const rien = { commence: null, gagne: null, morts: null } as const;
  if (site?.stateId === stateId) {
    const texte = genre === 0 ? `Une autre maison régnait ici, ${quand}. On a martelé son nom sur les pierres, et il ne se dit plus.` : `On priait autrement ici, ${quand}. Les livres ont brûlé, et le nom de ce culte ne se dit plus.`;
    return { ...rien, tenant: "efface", de: noms.etat(stateId), texte };
  }
  const eux = leNom(noms.etat(stateId));
  const texte =
    genre === 0
      ? `La maison ${nom} régnait, avant d'être chassée du trône ${deNom(noms.etat(stateId))}, ${quand}. Elle a fini ses jours ici. Là-bas, on a effacé son nom ; pas chez nous.`
      : `${majuscule(leNom(nom))} : ${eux} l'a interdit ${quand}, et en a brûlé les livres. Ici, on prie encore ainsi.`;
  return { ...rien, tenant: "trace", de: site ? site.name : null, texte };
}

/** Ce que cette personne raconte de ce fait, d'après son peuple. */
export function versionDe(m: MondeDesRecits, r: Recit, qui: { siteId: string; people: string | null }): Version {
  const noms = nomsDe(m);
  if (r.efface) return versionDUnNomEfface(m, r.efface, qui.siteId, noms);
  if (r.fait) {
    const camp = campDe(m, r.fait, qui);
    return camp ? versionDUnCamp(m, r, r.fait, camp, noms) : versionDeLoin(r, r.fait, noms, m.resume.presentYear);
  }
  return versionDeLaLegende(m, r, r.legende!, qui.siteId, noms);
}

/** Ce qui s'est vraiment passé : réservé au MJ, ou lu sur une preuve. */
export function veriteDe(m: MondeDesRecits, r: Recit): string {
  const noms = nomsDe(m);
  if (r.efface) {
    const [genre, , nom, stateId, year] = r.efface;
    return genre === 0 ? `An ${year} : la maison ${nom} est chassée du trône ${deNom(noms.etat(stateId))}, et son nom effacé.` : `An ${year} : ${leNom(noms.etat(stateId))} quitte ${leNom(nom)} et en interdit le nom.`;
  }
  if (!r.fait) return `An ${r.year} : ${faitEnMots(r.id, noms)}.`;
  const [factId, un, deux, issue, morts, villeId, schisme] = r.fait;
  if (schisme) return `An ${r.year} : ${leNom(schisme[1])} se sépare ${deNom(schisme[2])}${schisme[0] === null ? "" : `, chez ${leNom(noms.etat(schisme[0]))}`}.`;
  const [a, b] = [un, deux].map((ids) => liste(ids.map((id) => leNom(noms.etat(id)))));
  if (genreDe(factId) === "town_taken") return `An ${r.year} : ${a} assiège et prend ${noms.ville(villeId ?? "")}, que tenait ${b}.`;
  const fin = issue === 0 ? "Paix blanche." : `Victoire ${issue === 1 ? "de l'attaque" : "de la défense"}.`;
  const compte = morts && morts[0] + morts[1] > 0 ? ` Morts : ${nombre(morts[0])} d'un côté, ${nombre(morts[1])} de l'autre.` : "";
  return `An ${r.year}, fin d'une guerre. Attaque : ${a}. Défense : ${b}. ${fin}${compte}`;
}

/** Ce à quoi le récit mène : un objet perdu, un lieu où l'on peut aller. */
export function pisteDe(m: MondeDesRecits, r: Recit): string | null {
  const noms = nomsDe(m);
  if (r.lieu) return `Il en reste un lieu : ${r.lieu.name}, à ${r.lieu.km} km ${deNom(noms.ville(r.lieu.anchorSiteId))}.`;
  if (!r.artefact) return null;
  return `On dit que ${avecArticle(r.artefact)} est encore à ${noms.ville(r.artefact.siteId)}.`;
}

// ——— Choisir ———

export interface RecitChoisi {
  recit: Recit;
  conteur: Conteur;
  porteur: Porteur;
  version: Version;
}

const net = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[’`]/g, "'");

/** Les noms propres que ce récit met en jeu : la phrase qui en dit un demande celui-là. */
function nomme(phrase: string, r: Recit, noms: Noms): boolean {
  const propres = [
    ...(r.fait && !r.fait[6] ? [...r.fait[1], ...r.fait[2]].map((id) => noms.etat(id)) : []),
    ...(r.fait?.[6] ? [r.fait[6][1], r.fait[6][2]] : []),
    ...(r.fait?.[5] ? [noms.ville(r.fait[5])] : []),
    ...(r.artefact ? [r.artefact.name] : []),
    ...(r.fait ? [] : cites(r.id).flatMap((id) => [noms.etat(id), noms.ville(id), noms.region(id)]).filter((n) => !/oublié/.test(n))),
    ...(r.efface && r.efface[0] === 1 ? [r.efface[2]] : []),
  ];
  return propres.some((n) => new RegExp(`(?<![\\p{L}\\p{N}])${net(n).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "u").test(phrase));
}

const DEMANDE_DU_SUJET: ReadonlyArray<readonly [SujetDeRecit, RegExp]> = [
  ["guerre", /\b(?:guerres?|batailles?|sieges?|soulevement|revolte)\b/],
  ["foi", /\b(?:schismes?|cultes?|religions?|heresies?|vraie foi)\b/],
  ["fleau", /\b(?:pestes?|epidemies?|famines?|fleaux?|incendie|catastrophes?)\b/],
  ["efface", /\bnoms? (?:efface|martele|oublie|interdit)s?\b/],
];

/** La clé d'une version déjà entendue : la page du récit la garde sous cet identifiant de paragraphe. */
export const cleDeVersion = (recitId: string, tenant: string) => `${recitId}|${idDeVersion(tenant)}`;

/**
 * Le récit qu'une de ces personnes raconte : celui que la phrase nomme
 * d'abord, puis une version que le personnage n'a jamais entendue, une
 * histoire d'ici, une piste vers un lieu ou un objet. `null` : personne n'a de
 * raison d'en connaître un.
 */
export function choisirUnRecit(m: MondeDesRecits, p: { siteId: string; conteurs: readonly Conteur[]; phrase: string | null; jour: number; entendus: ReadonlySet<string> }): RecitChoisi | null {
  const noms = nomsDe(m);
  const phrase = p.phrase === null ? "" : net(p.phrase);
  const sujets = new Set(DEMANDE_DU_SUJET.filter(([, re]) => re.test(phrase)).map(([s]) => s));
  const recits = recitsDeLaVille(m, p.siteId);
  let meilleurs: RecitChoisi[] = [];
  let note = -1;
  for (const recit of recits) {
    const duRecit = (phrase !== "" && nomme(phrase, recit, noms) ? 200 : 0) + (sujets.has(recit.sujet) ? 100 : 0) + (recit.dIci ? 10 : 0) + (recit.lieu || recit.artefact || recit.efface ? 5 : 0);
    for (const conteur of p.conteurs) {
      const porteur = porteurDe(conteur, recit);
      if (!porteur || duRecit + 50 < note) continue;
      const version = versionDe(m, recit, { siteId: p.siteId, people: conteur.people });
      const n = duRecit + (p.entendus.has(cleDeVersion(recit.id, version.tenant)) ? 0 : 50);
      if (n < note) continue;
      if (n > note) meilleurs = [];
      note = n;
      meilleurs.push({ recit, conteur, porteur, version });
    }
  }
  if (meilleurs.length === 0) return null;
  return meilleurs[new SeededRng(deriveSeed(m.world.seed, "recit", p.siteId, p.jour, p.conteurs.map((c) => c.id).join("+"))).nextInt(meilleurs.length)]!;
}

const HISTOIRE = /\b(?:legendes?|chansons?|ballades?|veillees?|autrefois|ancien temps|temps anciens|vieilles? histoires?|histoires? (?:de la ville|du pays|de ce pays|d'ici|du royaume)|(?:la|cette|derniere|vieille|grande) guerre|le siege|schismes?|noms? (?:efface|martele|interdit)s?)\b/;
const PARLER = /\?|\b(?:racontes?|raconter|racontez|parles?|parler|parlez|connais|connaissez|sais|savez|demandes?|demander|interroges?|interroger|dis|dites|chantes?|chanter|chantez|ecoutes?|ecouter)\b/;

/** « Connais-tu une vieille légende ? », « parle-moi de la guerre » : on demande une histoire d'autrefois. */
export function demandeUneHistoire(phrase: string): boolean {
  const t = net(phrase);
  return HISTOIRE.test(t) && PARLER.test(t);
}

// ——— Ce que le récit de l'IA et le wiki en reçoivent ———

/** Le fait établi donné au récit : qui raconte, pourquoi cette personne le sait, et sa version. `sansPiste` : une nouvelle du lieu est courte. */
export function phraseDuRecit(m: MondeDesRecits, c: RecitChoisi, sansPiste = false): string {
  const piste = sansPiste ? null : pisteDe(m, c.recit);
  const dit = `« ${c.version.texte}${piste ? ` ${piste}` : ""} »`;
  const verbe = c.porteur.forme === "chanson" ? "chante une vieille chanson" : c.porteur.forme === "livre" ? "le sait par les livres" : "raconte une vieille histoire";
  return `${c.conteur.name} ${verbe} (${c.porteur.raison}) : ${dit}`;
}

/** Le titre de la page du récit : il ne tranche rien, et ne dit jamais un nom effacé. */
export function titreDuRecit(m: MondeDesRecits, r: Recit): string {
  const noms = nomsDe(m);
  if (r.efface) return `${r.efface[0] === 0 ? "La maison sans nom" : "Le culte sans nom"} ${deNom(noms.etat(r.efface[3]))}`.slice(0, 120);
  if (r.fait?.[6]) return `Le schisme ${deNom(r.fait[6][2])}`.slice(0, 120);
  if (r.fait && genreDe(r.id) === "town_taken") return `Le siège ${deNom(noms.ville(r.fait[5] ?? ""))}`.slice(0, 120);
  if (r.fait) return `La guerre entre ${leNom(noms.etat(r.fait[1][0]!))} et ${leNom(noms.etat(r.fait[2][0]!))}`.slice(0, 120);
  return `Légende : ${faitEnMots(r.id, noms)}`.slice(0, 120);
}

const FORME_DITE: Readonly<Record<FormeDeRecit, string>> = { veillee: "", chanson: ", dans une chanson", livre: ", d'après ses livres", inscription: "" };

type Segment = TextBlockData["segments"][number];
const slug = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
/** L'identifiant du paragraphe d'une version : la même version, entendue deux fois, ne s'écrit qu'une. */
export const idDeVersion = (tenant: string) => `selon-${slug(tenant)}`;

function paragraphe(id: string, selon: string, texte: string): Segment {
  return { id, blockType: "paragraph", visibility: { level: "public", scopeId: null }, align: "left", content: [{ t: "text", v: `Selon ${selon}`, marks: ["bold"] }, { t: "text", v: ` : ${texte}` }] };
}

export function segmentDeVersion(m: MondeDesRecits, c: RecitChoisi): Segment {
  const piste = pisteDe(m, c.recit);
  const peuple = c.version.de ? ` (${c.version.de})` : "";
  return paragraphe(idDeVersion(c.version.tenant), `${c.conteur.name}${peuple}${FORME_DITE[c.porteur.forme]}`, `« ${c.version.texte}${piste ? ` ${piste}` : ""} »`);
}

/** Ce qui reste sur place, dans un lieu né de ce fait, tranche : on y lit ce qui s'est vraiment passé. */
export const segmentDeLaPreuve = (m: MondeDesRecits, r: Recit, lieu: string): Segment => paragraphe("preuve", `les traces sur place (${lieu})`, `${veriteDe(m, r)} Ceci tranche.`);

/** Ajoute une version à la page ; `null` si elle y est déjà. */
export function avecLaVersion(data: TextBlockData | null, segment: Segment): TextBlockData | null {
  const base: TextBlockData = data ?? { __v: 1, dropCap: false, segments: [] };
  return base.segments.some((s) => s.id === segment.id) ? null : { ...base, segments: [...base.segments, segment] };
}

/** Le récit qu'un lieu d'aventure prouve : le fait qui l'a vidé, ou le nom dont il garde la trace. */
export function recitDuLieu(m: MondeDesRecits, lieu: LieuDAventure): Recit | null {
  const efface = (m.resume.erased ?? []).find((e) => e[6] === lieu.id);
  const site = efface ? m.world.sites.find((s) => s.stateId === efface[3])?.id : lieu.anchorSiteId;
  if (!site) return null;
  return recitsDeLaVille(m, site).find((r) => (efface ? r.efface === efface : r.id === lieu.factId)) ?? null;
}
