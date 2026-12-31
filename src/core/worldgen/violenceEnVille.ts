import { SeededRng } from "../dice/rng";
import type { RecitSettings } from "../campaigns/recit";
import { clamp } from "../psyche/apply";
import type { SettlementBlockData, SettlementHistoryPresent } from "../schemas/blocks/settlement";
import type { LoiDeLaVille } from "./loi";
import { MORES_AXES, type MoresAxis } from "./moeurs";
import { effectiveEquilibrium, initialRegime, type RegimeValues } from "./regime";
import type { CleDeTrace } from "./reponses";
import { deriveSeed } from "./seed";
import { admetUneFormeDure, INTERDITE, interditTout, statutDeForme, type ServitudePresente } from "./servitude";
import type { FormeDeMarque, MarqueDeViolence } from "./violence";

/**
 * V4-50 (specs/histoire-du-monde.md §24) — la violence d'une ville au présent :
 * combien il y en a de chaque forme, d'où elle vient, si on l'admet, si on la
 * punit ou si on la tait ; ce que ses gens en portent ; et comment le moteur
 * le dit, sobrement ou sans détour, selon les réglages de la partie.
 *
 * Rien n'est stocké (règle 16) : tout se relit du bloc Ville et de son régime.
 * Module PUR.
 */

export const FORMES_DE_VIOLENCE = ["private", "crime", "power", "servitude", "war"] as const;
export type FormeDeViolence = (typeof FORMES_DE_VIOLENCE)[number];
/** Admise : on la tient pour l'ordre des choses. Punie : la loi la poursuit. Tue : on sait, et l'on se tait. */
export type StatutDeViolence = "admitted" | "punished" | "hushed";

export interface NiveauDeViolence {
  /** De 0 à 1, jamais montré. */
  niveau: number;
  /** Ce qui y pousse, le plus lourd d'abord, en mots : « la misère », « un pouvoir sans partage ». */
  causes: string[];
  statut: StatutDeViolence;
}
export interface ViolenceDeLaVille {
  formes: Record<FormeDeViolence, NiveauDeViolence>;
  /** La violence de la ville en un nombre, pour comparer deux villes. */
  total: number;
}

/** Une ville sans histoire ni misère a quand même ses coups et ses voleurs. */
const FOND: Record<FormeDeViolence, number> = { private: 0.2, crime: 0.15, power: 0.1, servitude: 0, war: 0 };
/** Une grande ville se frotte à elle-même. */
const FOULE = 10_000;
/** Un sac de moins de trente ans pèse encore sur la violence de guerre ; plus vieux, il n'est plus qu'une mémoire. */
const SAC_RECENT = 30;

/** `annee` : l'année du monde, pour savoir ce qui est récent ; sans elle, une marque ne compte que comme mémoire. */
export function violenceDeLaVille(ville: SettlementBlockData, regime?: RegimeValues | null, loi?: LoiDeLaVille | null, annee?: number | null): ViolenceDeLaVille {
  const r = regime ?? effectiveEquilibrium(initialRegime(ville));
  const h = ville.history_present;
  const axe = (a: MoresAxis): number => (h?.mores ? h.mores[MORES_AXES.indexOf(a)] / 10 : 0);
  const traces = new Set<CleDeTrace>((h?.traces ?? []).map((t) => t.key));
  const trace = (k: CleDeTrace, poids: number) => (traces.has(k) ? poids : 0);
  const marque = (f: FormeDeMarque) => Math.max(0, ...(h?.scars ?? []).filter((m) => m.form === f).map((m) => m.force / 10));
  const misere = Math.max(0, -r.prosperity) / 100;
  const faim = h?.famine && h.famine.end === null ? h.famine.force : 0;
  const foule = ville.population >= FOULE ? 1 : 0;
  const guerre = h?.war ? 1 : 0;
  const tenus = h?.bondage;
  const recent = annee == null ? 0 : Math.max(0, ...(h?.scars ?? []).filter((m) => m.form === "sack" && annee - m.year < SAC_RECENT).map((m) => m.force / 10));

  const termes: Record<FormeDeViolence, Array<[string, number]>> = {
    private: [
      ["la misère", 0.25 * misere],
      ["la faim", 0.2 * faim],
      ["des gens qui ne se tiennent plus les uns les autres", (-0.2 * r.cohesion) / 100],
      ["des rues trop pleines", 0.06 * foule],
      ["le goût des armes", 0.15 * axe("warlike")],
      ["l'entraide", -0.15 * axe("mutual_aid")],
      ["un vieux sac jamais digéré", 0.1 * marque("sack")],
      ["la prospérité", (-0.1 * Math.max(0, r.prosperity)) / 100],
    ],
    crime: [
      ["des bandes installées", (0.4 * r.crime) / 100],
      ["la misère", 0.2 * misere],
      ["la faim", 0.15 * faim],
      ["des soldats perdus d'une guerre", 0.12 * guerre],
      ["une vie de pillage", trace("raiding", 0.2)],
      ["des rues trop pleines", 0.06 * foule],
      ["une garde présente", (-0.1 * Math.max(0, r.grip)) / 100],
      ["la prospérité", (-0.1 * Math.max(0, r.prosperity)) / 100],
    ],
    power: [
      ["une poigne dure", (0.35 * r.grip) / 100],
      ["un pouvoir sans partage", trace("strong_rule", 0.2)],
      ["des lois contre une minorité", trace("persecution", 0.2)],
      ["un tribunal de la foi", trace("inquisition", 0.15)],
      ["des sacrifices", trace("rain_sacrifice", 0.1)],
      ["une garde qui s'achète", (0.1 * Math.max(0, r.corruption)) / 100],
      ["une purge dont on se souvient", 0.15 * marque("purge")],
      ["une société d'autorité", -0.15 * axe("freedom")],
      ["une charte", trace("charter", -0.15)],
      ["un conseil", trace("council", -0.1)],
    ],
    servitude: [
      ["la servitude pour dettes", trace("debt_bondage", 0.55)],
      ["des gens tenus par d'autres", tenus ? Math.min(0.7, 0.2 * Math.sign(tenus.share) + (2.5 * tenus.share) / 100) : 0],
      ["un marché où l'on vend des gens", tenus?.market === "open" ? 0.15 : tenus?.market === "hidden" ? 0.05 : 0],
      ["des lois contre une minorité", trace("persecution", 0.12)],
      ["la guerre et ses captifs", 0.12 * guerre],
      ["la misère", 0.08 * misere],
      ["une charte", trace("charter", -0.2)],
      ["la remise des dettes", trace("debt_relief", -0.15)],
    ],
    war: [
      ["une guerre en cours", 0.4 * guerre],
      ["un sac encore frais", 0.45 * recent],
      ["des gens arrivés de loin en fuyant", h && h.refugees > 0 ? Math.min(0.15, h.refugees / 5_000) : 0],
      ["un serment de revanche", trace("revenge_oath", 0.08)],
    ],
  };

  const formes = {} as Record<FormeDeViolence, NiveauDeViolence>;
  for (const f of FORMES_DE_VIOLENCE) {
    const niveau = clamp(FOND[f] + termes[f].reduce((s, [, p]) => s + p, 0), 0, 1);
    const causes = termes[f]
      .filter(([, p]) => p >= 0.03)
      .sort((x, y) => y[1] - x[1])
      .slice(0, 2)
      .map(([mot]) => mot);
    formes[f] = { niveau: Math.round(niveau * 100) / 100, causes, statut: statutDe(f, r, axe, traces, loi ?? null, tenus) };
  }
  const niveaux = FORMES_DE_VIOLENCE.map((f) => formes[f].niveau);
  return { formes, total: Math.round((0.5 * Math.max(...niveaux) + (0.5 * niveaux.reduce((a, b) => a + b, 0)) / niveaux.length) * 100) / 100 };
}

function statutDe(f: FormeDeViolence, r: RegimeValues, axe: (a: MoresAxis) => number, traces: ReadonlySet<CleDeTrace>, loi: LoiDeLaVille | null, tenus: ServitudePresente | undefined): StatutDeViolence {
  switch (f) {
    case "private":
      return loi?.peines.assault === "tolerated" || axe("warlike") >= 0.4 ? "admitted" : axe("freedom") <= -0.3 ? "hushed" : "punished";
    case "crime":
      return r.corruption >= 30 || (loi !== null && loi.corruption >= 0.6) ? "hushed" : "punished";
    // Un pouvoir qui craint pour son nom cache ce qu'il fait ; un pouvoir sûr de lui le montre.
    case "power":
      return traces.has("charter") || axe("freedom") >= 0.3 ? "hushed" : "admitted";
    case "servitude":
      // V4-219 : la loi de l'État le dit ; une histoire plus ancienne n'a que la trace des dettes.
      if (traces.has("debt_bondage") || (tenus && admetUneFormeDure(tenus.law))) return "admitted";
      return tenus && interditTout(tenus.law) ? "punished" : "hushed";
    case "war":
      return "admitted";
  }
}

// ——— La dire en mots ————————————————————————————————————————————————————

const NOM_DE_LA_FORME: Record<FormeDeViolence, string> = {
  private: "rixes, vengeances et coups dans les foyers",
  crime: "bandes, brigandage et enlèvements",
  power: "arrestations, supplices et peur du pouvoir",
  servitude: "travail forcé et gens sans liberté",
  war: "la guerre et ce qu'elle laisse",
};
const EN_UN_MOT: Record<FormeDeViolence, string> = { private: "violence privée", crime: "crime", power: "violence du pouvoir", servitude: "servitude", war: "guerre" };
export const nomCourtDeLaForme = (f: FormeDeViolence): string => EN_UN_MOT[f];
const DU_STATUT: Record<StatutDeViolence, string> = { admitted: "on l'admet", punished: "la loi la punit", hushed: "tout le monde sait et se tait" };

/** Une forme se remarque à partir de là. */
const SEUIL_DE_FORME = 0.3;
const mesure = (n: number): string => (n >= 0.7 ? "partout" : n >= 0.45 ? "fréquente" : "présente");

/** « Paisible », « Ordinaire », « Dure » ou « Très violente » : la violence de la ville en un mot. */
export function motDeLaViolence(v: ViolenceDeLaVille): string {
  return v.total >= 0.55 ? "Très violente" : v.total >= 0.38 ? "Dure" : v.total >= 0.24 ? "Ordinaire" : "Paisible";
}

/** Les formes qui se remarquent, la plus forte d'abord. */
export function formesMarquees(v: ViolenceDeLaVille, max = 2): FormeDeViolence[] {
  return FORMES_DE_VIOLENCE.filter((f) => v.formes[f].niveau >= SEUIL_DE_FORME)
    .sort((a, b) => v.formes[b].niveau - v.formes[a].niveau)
    .slice(0, max);
}

/** Ce que le récit en reçoit : les formes marquées, leurs causes, et ce que la ville en fait. */
export function phraseDeLaViolence(v: ViolenceDeLaVille): string {
  const marquees = formesMarquees(v);
  if (marquees.length === 0) return "La ville est paisible : une bagarre y fait parler d'elle.";
  return marquees
    .map((f) => {
      const { niveau, causes, statut } = v.formes[f];
      const nom = NOM_DE_LA_FORME[f];
      return `${nom.charAt(0).toUpperCase()}${nom.slice(1)} : violence ${mesure(niveau)}${causes.length > 0 ? ` (${causes.join(", ")})` : ""} ; ${DU_STATUT[statut]}.`;
    })
    .join(" ");
}

// ——— Sobrement, ou sans détour ——————————————————————————————————————————

/** Les deux réglages de la partie qui décident de ce qui se montre (`src/core/campaigns/recit.ts`). */
export type ReglagesDeViolence = Pick<RecitSettings, "violence_crue" | "themes_durs"> & Partial<Pick<RecitSettings, "ton_violence" | "ton_durs">>;
/** V4-390 : au ton pudique, un contenu allumé ne montre pas plus que l'issue. */
const montre = (allume: boolean, ton: RecitSettings["ton_violence"] | undefined): boolean => allume && ton !== "modest";
export const TOUT_SOBRE: ReglagesDeViolence = { violence_crue: false, themes_durs: false };

/**
 * Un même fait en trois couches : ce qui se dit toujours, ce qui se montre avec
 * la violence crue, ce qui se nomme avec les thèmes durs. Les violences
 * sexuelles n'existent que dans la troisième, au passé et en un mot ; aucune
 * ne vise un enfant.
 */
interface Fait {
  sobre: string;
  cru: string;
  dur: string;
}
export function direLeFait(f: Fait, r: ReglagesDeViolence): string {
  return [f.sobre, montre(r.violence_crue, r.ton_violence) ? f.cru : "", montre(r.themes_durs, r.ton_durs) ? f.dur : ""].filter((t) => t !== "").join(" ");
}

const NOMMER = "Le récit nomme ces violences comme un fait du passé et ne les met jamais en scène.";

function faitDeLaMarque(m: MarqueDeViolence): Fait {
  switch (m.form) {
    case "sack":
      return {
        sobre: `En l'an ${m.year}, la ville a été prise et pillée${m.by ? ` par les troupes venues de ${m.by}` : ""}.`,
        cru: "On a tué dans les rues et jusque dans les maisons ; des quartiers entiers ont brûlé, et les corps sont restés des jours sans sépulture.",
        dur: `Des femmes et des hommes y ont été violés, d'autres emmenés captifs. ${NOMMER}`,
      };
    case "massacre":
      return {
        sobre: `En l'an ${m.year}, la foule s'en est prise à une minorité de la ville ; il y a eu des morts, et beaucoup sont partis.`,
        cru: "On les a tirés de chez eux pour les battre à mort sur les places.",
        dur: "Leurs voisins y ont prêté la main ou ont fermé leurs volets, et la ville le sait.",
      };
    case "purge":
      return {
        sobre: `En l'an ${m.year}, le pouvoir a fait arrêter et exécuter des gens de la ville.`,
        cru: "Les corps sont restés exposés aux portes.",
        dur: "On a torturé pour obtenir des noms, et des proches se sont dénoncés.",
      };
  }
}

/** Une marque de la ville, telle que la partie permet de la dire. */
export const direLaMarque = (m: MarqueDeViolence, r: ReglagesDeViolence): string => direLeFait(faitDeLaMarque(m), r);

const NOM_DE_LA_MARQUE: Record<FormeDeMarque, string> = { sack: "Sac", massacre: "Massacre d'une minorité", purge: "Purge" };
/** « Sac en 351 (Royaume de Karn) », pour une page : jamais de détail. */
export const marqueEnMots = (m: MarqueDeViolence): string => `${NOM_DE_LA_MARQUE[m.form]} en ${m.year}${m.by ? ` (${m.by})` : ""}`;

// ——— Ce que les gens en portent —————————————————————————————————————————

export const ROLES_DU_PASSE = ["orphan", "widowed", "maimed", "captive", "assaulted", "witness", "fled", "soldier", "deserter", "executioner", "denouncer", "bonded", "battered", "killer"] as const;
export type RoleDuPasse = (typeof ROLES_DU_PASSE)[number];

/** Le passé violent d'une personne : son rôle, l'année quand c'est un fait de la ville. */
export interface PasseViolent {
  role: RoleDuPasse;
  annee: number | null;
  marque: FormeDeMarque | null;
}

/** Ce que l'on sait d'une personne pour lui prêter un passé. */
export interface PersonneDuPasse {
  seed: number;
  age: number;
  /** L'âge où son espèce devient adulte. */
  adulte: number;
  people: string | null;
}

/** Une personne garde un souvenir à partir de cette part de son enfance : six ans pour un humain. */
const PART_DU_SOUVENIR = 1 / 3;

/** Les rôles possibles, selon qu'elle était adulte ou non : ce qui touche un enfant est une perte ou une fuite, rien d'autre. */
const ADULTE_AU_SAC: readonly RoleDuPasse[] = ["widowed", "maimed", "witness", "captive", "assaulted", "widowed", "witness"];
const ENFANT_AU_SAC: readonly RoleDuPasse[] = ["orphan", "witness", "fled"];

/**
 * Le passé violent d'une personne calculée, le même à chaque visite, ou `null`
 * (la plupart des gens). Il ne vient que de ce qui est arrivé ici : une marque
 * de la ville qu'elle a l'âge d'avoir vécue, la guerre en cours, ou les formes
 * de violence où la ville baigne.
 */
export function passeViolent(p: PersonneDuPasse, ville: SettlementBlockData, v: ViolenceDeLaVille, annee: number): PasseViolent | null {
  const rng = new SeededRng(deriveSeed(p.seed, "violence_past"));
  const de = () => rng.nextInt(10_000) / 10_000;
  const choix = <T>(liste: readonly T[]): T => liste[Math.min(liste.length - 1, Math.floor(de() * liste.length))]!;
  for (const m of [...(ville.history_present?.scars ?? [])].sort((a, b) => b.year - a.year)) {
    const alors = p.age - (annee - m.year);
    const u = de();
    if (alors < p.adulte * PART_DU_SOUVENIR) continue;
    const adulte = alors >= p.adulte;
    const visee = m.form === "massacre" && m.people !== null && m.people === p.people;
    const chance = (m.form === "purge" ? 0.08 : visee ? 0.7 : 0.35) * (m.force / 10);
    if (u >= chance) continue;
    const fait = (role: RoleDuPasse): PasseViolent => ({ role, annee: m.year, marque: m.form });
    if (m.form === "sack") return fait(choix(adulte ? ADULTE_AU_SAC : ENFANT_AU_SAC));
    if (m.form === "massacre") return fait(visee ? (adulte ? choix(["widowed", "maimed", "witness"] as const) : "orphan") : adulte && de() < 0.3 ? "executioner" : "witness");
    return fait(adulte ? choix(["denouncer", "widowed", "witness"] as const) : "orphan");
  }
  if (p.age < p.adulte) return null;
  const { formes } = v;
  if (de() < 0.12 * formes.war.niveau) return { role: choix(["soldier", "deserter", "maimed"] as const), annee: null, marque: null };
  if (de() < 0.12 * formes.servitude.niveau) return { role: "bonded", annee: null, marque: null };
  if (de() < 0.08 * formes.power.niveau) return { role: de() < 0.3 ? "executioner" : "denouncer", annee: null, marque: null };
  if (de() < 0.1 * formes.private.niveau) return { role: de() < 0.75 ? "battered" : "killer", annee: null, marque: null };
  return null;
}

const QUAND: Record<FormeDeMarque, string> = { sack: "au sac", massacre: "au massacre", purge: "à la purge" };

function faitDuPasse(p: PasseViolent): Fait {
  const la = p.marque === null ? "à la guerre" : `${QUAND[p.marque]} de l'an ${p.annee}`;
  switch (p.role) {
    case "orphan":
      return { sobre: `A perdu ses parents ${la}, encore enfant.`, cru: "Les a vus morts avant qu'on l'emmène.", dur: "N'a jamais su où ils sont enterrés." };
    case "widowed":
      return { sobre: `A perdu ${la} la personne qui partageait sa vie.`, cru: "A tenu son corps jusqu'au matin.", dur: "S'en veut encore d'avoir survécu." };
    case "maimed":
      return { sobre: `Porte une blessure ancienne, reçue ${la}.`, cru: "Il lui manque deux doigts, et une cicatrice lui barre le visage jusqu'à l'oreille.", dur: "La douleur revient chaque hiver, et ce qu'elle rappelle avec elle." };
    case "captive":
      return { sobre: `A été emmené·e en captivité ${la}, et en est revenu·e.`, cru: "Les fers lui ont laissé des marques aux chevilles.", dur: "A été vendue deux fois avant de rentrer." };
    case "assaulted":
      return { sobre: `A subi ${la} une violence dont personne ne parle ici.`, cru: "", dur: `Cette personne a été violée ${la}, adulte alors. ${NOMMER}` };
    case "witness":
      return { sobre: `A tout vu ${la}, et n'en parle pas volontiers.`, cru: "Se souvient des cris et de l'odeur.", dur: "A reconnu des visages parmi ceux qui frappaient." };
    case "fled":
      return { sobre: `S'est caché·e puis a fui ${la}, encore enfant.`, cru: "Est resté·e deux jours sous un plancher.", dur: "On lui avait dit de ne pas faire de bruit, quoi qu'on entende." };
    case "soldier":
      return { sobre: "A fait la guerre comme soldat et en est revenu·e.", cru: "A tué de près, et se souvient de chacun.", dur: "A pris part à des choses dont le régiment ne parle pas." };
    case "deserter":
      return { sobre: "A quitté l'armée sans congé et vit dans la crainte qu'on l'apprenne.", cru: "A fui le champ en marchant sur des morts.", dur: "La peine pour cela est la corde, et quelqu'un ici s'en doute." };
    case "executioner":
      return p.marque === null
        ? { sobre: "A travaillé pour le pouvoir à des besognes dont on ne se vante pas.", cru: "A tenu le fouet et la pince.", dur: "En a tiré de l'argent, et dort mal." }
        : { sobre: `Était du mauvais côté ${la}, et le cache.`, cru: "A frappé avec les autres.", dur: "Vit à deux rues des gens qui y ont survécu." };
    case "denouncer":
      return { sobre: `A dénoncé quelqu'un${p.marque === null ? "" : ` ${la}`}, et le cache.`, cru: "La personne dénoncée est morte sous les coups.", dur: "C'était un proche." };
    case "bonded":
      return { sobre: "A travaillé des années sans salaire pour une dette qui n'était pas toujours la sienne.", cru: "Le dos garde la trace des coups.", dur: "On lui avait pris son nom avec le reste." };
    case "battered":
      return { sobre: "A quitté un foyer où l'on frappait.", cru: "Un bras mal remis le rappelle.", dur: "Personne n'est intervenu, et tout le monde savait." };
    case "killer":
      return { sobre: "A tué quelqu'un dans une querelle, il y a longtemps, et le cache.", cru: "Un seul coup, au couteau, pour rien.", dur: "La famille du mort cherche encore." };
  }
}

/** Le passé d'une personne, tel que la partie permet de le dire. */
export const direLePasse = (p: PasseViolent, r: ReglagesDeViolence): string => direLeFait(faitDuPasse(p), r);

// ——— Les événements de la ville —————————————————————————————————————————

/** La forme de violence dont relève un événement du catalogue (`events.ts`). */
export const FORME_DE_L_EVENEMENT: Readonly<Record<string, FormeDeViolence>> = {
  rixe: "private",
  bagarre_de_joueurs: "private",
  dispute_de_couple: "private",
  duel: "private",
  coups_dans_un_foyer: "private",
  vendetta: "private",
  cambriolage: "crime",
  menaces_d_usurier: "crime",
  enlevement: "crime",
  mendiant_chasse: "power",
  chatiment_public: "power",
  execution_publique: "power",
  travail_force: "servitude",
};

/**
 * Ce que l'histoire de la ville fait à la fréquence d'un événement violent, en
 * plus de son régime, que l'événement lit déjà : ses mœurs, ses lois, la
 * guerre, la faim. Sans histoire, 1 partout, et aucun travail forcé.
 */
export function facteurDeViolence(key: string, present: SettlementHistoryPresent | undefined): number {
  const forme = FORME_DE_L_EVENEMENT[key];
  if (forme === undefined) return 1;
  const a = (k: CleDeTrace) => present?.traces?.some((t) => t.key === k) === true;
  if (forme === "servitude") return a("debt_bondage") || (present?.bondage && present.bondage.share >= 1 && statutDeForme(present.bondage.law, "penal_labour") !== INTERDITE) ? 1 : 0;
  if (!present) return 1;
  const axe = (x: MoresAxis) => (present.mores ? present.mores[MORES_AXES.indexOf(x)] / 10 : 0);
  const faim = present.famine && present.famine.end === null ? present.famine.force : 0;
  const f =
    forme === "private"
      ? 1 + 0.6 * axe("warlike") - 0.4 * axe("mutual_aid") + 0.6 * faim
      : forme === "crime"
        ? 1 + (a("raiding") ? 0.6 : 0) + (present.war ? 0.4 : 0) + 0.6 * faim
        : 1 + (a("strong_rule") ? 0.6 : 0) + (a("persecution") ? 0.5 : 0) + (a("inquisition") ? 0.3 : 0) - (a("charter") ? 0.4 : 0) - 0.4 * axe("freedom");
  return clamp(f, 0.3, 3);
}
