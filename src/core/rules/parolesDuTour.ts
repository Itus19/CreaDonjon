import type { Genre } from "../plume/fait";
import { SeededRng } from "../dice/rng";
import { contientParole, estQuestionDirecte } from "../ai/npcAddressed";
import type { Confidence } from "../psyche/aveux";
import { dispositionEnvers } from "../psyche/disposition";
import { archetypeParCle, type PlaceKind } from "../worldgen/archetypes";
import { enHeures, type LigneAgenda, type RendezVousPropose } from "../worldgen/agenda";
import { deriveSeed } from "../worldgen/seed";
import type { LigneHistoire } from "../worldgen/history/histoire";
import type { Legende } from "../worldgen/history/legendes";
import type { Absent } from "../worldgen/testimony";
import type { KnowledgeFact } from "./npcKnowledge";
import type { PresentATirer } from "./presentsDuTour";
import { fauxTemoignage, rumeurFausse } from "./versionsFausses";
import {
  DEFORMATIONS_DE_LEGENDE,
  DEMANDER_OU_FR,
  DEMANDER_SA_REPUTATION_FR,
  DEMANDER_UNE_LEGENDE_FR,
  DONNER_RENDEZ_VOUS_FR,
  EMPECHEMENTS_FR,
  HEURES_DITES_FR,
  MOMENTS_DU_JOUR,
  OU_L_ON_TROUVE,
} from "@/src/i18n/parolesFr";

/**
 * V4-22 (ADR 0148, points 1 et 7) — Ce que les présents savent et disent,
 * décidé avant le récit : se confier, répéter, inventer, annoncer ou accepter
 * un rendez-vous, dire où trouver quelqu'un, raconter une légende. L'IA le fait
 * dire avec ses mots ; elle ne choisit ni qui parle, ni ce qu'il sait.
 *
 * Une parole au plus par tour : le récit ne reçoit que le secret qui agit.
 * Ce que la phrase demande passe d'abord, puis ce qui vient de la personne à
 * qui l'on parle, puis ce que deux présents se disent.
 *
 * La « question directe » sur le reste (son métier, un lieu, une affaire) est la
 * conversation par sujets (V4-228).
 *
 * Module PUR : tout se tire à graine fixe.
 */
export interface PresentQuiParle extends PresentATirer {
  /** Ce que sa fiche lui fait garder pour lui, et que le personnage ignore. */
  confidences: readonly Confidence[];
  /** Ce qu'il sait ou croit du personnage (`npc_knowledge`). */
  sait: readonly KnowledgeFact[];
  /** Son métier, écrit en clair sur sa page. */
  metier?: string | null;
  /** V4-377 : la ligne « Langues » de sa fiche. */
  langues?: string | null;
  /** V4-306 : ce que sa page montre déjà à la personne qui joue, pour le nommer autrement (« l'aubergiste », « elle »). */
  su?: { genre: Genre; metier: string | null };
}

export interface TirageDeLaParole {
  graine: number;
  tour: string;
  day: number;
  hour: number;
  phrase: string;
  adresseId: string | null;
  presents: readonly PresentQuiParle[];
  /** L'agenda de la vie (`scene.life.agenda`). */
  agenda: readonly LigneAgenda[];
  /** Les lieux où l'on peut se retrouver : celui-ci d'abord, puis les lieux accessibles. */
  lieux: readonly { id: string; name: string }[];
  /** Les hauts faits dont le personnage a déjà entendu parler ici. */
  dejaEntendus: ReadonlySet<string>;
  /** Les rendez-vous déjà annoncés dans les derniers tours (`cleDuRendezVous`). */
  dejaAnnonces: ReadonlySet<string>;
}

export type Parole =
  | { sorte: "confidence"; id: string; repere: string; texte: string }
  | { sorte: "reputation"; id: string; deedId: string; texte: string }
  | { sorte: "repetition"; id: string; versId: string; fait: KnowledgeFact; texte: string }
  | { sorte: "rumeur_fausse"; id: string; versId: string; claim: string; texte: string }
  | { sorte: "annonce"; id: string; cle: string; texte: string }
  | { sorte: "rendez_vous"; id: string; propose: RendezVousPropose; texte: string }
  /** Laquelle se lit après (`raconterLaLegende`) : les légendes ne se chargent que dites. */
  | { sorte: "legende"; id: string }
  /** Rien à dire : refus, ignorance. Le récit ne doit pas inventer la réponse. */
  | { sorte: "silence"; id: string; texte: string };

/** Un penchant ou un trait compte à partir de là. */
const FORT = 34;
const CHANCE_DE_SE_CONFIER = 25;
const CHANCE_DE_RACONTER = 25;
const CHANCE_D_ANNONCER = 40;
const CHANCE_DE_LEGENDE = 5;
const CHANCE_DE_REPETER = 12;
const CHANCE_D_INVENTER = 8;
/** Un rendez-vous s'annonce deux jours à l'avance au plus. */
const ANNONCE_HEURES_MAX = 48;
const DUREE_DU_RENDEZ_VOUS = 2;

const tirer = <T>(rng: SeededRng, liste: readonly T[]): T => liste[rng.nextInt(liste.length)]!;

const net = (s: string) =>
  s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, " ").trim();
const echapper = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const contientUn = (texte: string, mots: readonly string[]) => new RegExp(`(?<![\\p{L}-])(?:${mots.map(echapper).join("|")})(?![\\p{L}])`, "u").test(texte);

const penche = (p: PresentQuiParle, versLaDissimulation: boolean) =>
  p.poles.some((x) => x.key === "frankness_concealment" && (versLaDissimulation ? x.value <= -FORT : x.value >= FORT));

/** Un mensonge vient de qui feint envers le personnage, ou dissimule par tempérament. */
const peutMentir = (p: PresentQuiParle) => p.facade !== null || penche(p, true);

export const cleDuRendezVous = (id: string, l: Pick<LigneAgenda, "startsAt" | "placeId">) => `${id}|${l.startsAt}|${l.placeId ?? ""}`;

const heureDite = (h: number) => (h === 0 ? "minuit" : h === 12 ? "midi" : `${h} heures`);

function quandDit(startsAt: number, maintenant: { day: number }): string {
  const jours = Math.floor(startsAt / 24) - maintenant.day;
  const quand = jours === 0 ? "aujourd'hui" : jours === 1 ? "demain" : jours === 2 ? "après-demain" : `dans ${jours} jours`;
  return `${quand}, à ${heureDite(startsAt % 24)}`;
}

/** Ce qu'il peut répéter à voix haute : un fait en mots, jamais un chiffre de fiche ni un objet caché. */
function repetable(f: KnowledgeFact): string | null {
  if (!f.claim || (f.facet !== null && !/^(item|mark|rumour|asked):/.test(f.facet)) || /\((?:caché)\)$/.test(f.claim)) return null;
  const dit = sansPoint(f.claim.replace(/^par ouï-dire : /, ""));
  if (f.facet?.startsWith("rumour:")) return `on raconte ceci : « ${dit}. »`;
  if (f.facet?.startsWith("mark:")) return `le personnage a un ${dit}`;
  if (f.facet?.startsWith("item:")) return /^porte /.test(dit) ? `le personnage ${dit}` : `le personnage a sur soi : ${dit}`;
  return `le personnage ${dit}`;
}
const sansPoint = (s: string) => s.replace(/[.\s]+$/, "");
const memeFait = (a: KnowledgeFact, b: KnowledgeFact) => (a.facet !== null ? a.facet === b.facet : b.facet === null && a.claim === b.claim);

/** Les rumeurs sur le personnage que cette personne a entendues, moins celles qu'il connaît déjà. */
export const rumeursConnues = (p: PresentQuiParle, dejaEntendus: ReadonlySet<string>) =>
  p.sait.flatMap((k) => {
    const deedId = k.facet?.startsWith("rumour:") ? k.facet.slice("rumour:".length) : null;
    return deedId !== null && k.claim && !dejaEntendus.has(deedId) ? [{ deedId, claim: sansPoint(k.claim.replace(/^par ouï-dire : /, "")) }] : [];
  });

function raconter(p: PresentQuiParle, rng: SeededRng, dejaEntendus: ReadonlySet<string>): Parole | null {
  const connues = rumeursConnues(p, dejaEntendus);
  if (connues.length === 0) return null;
  const r = tirer(rng, connues);
  return { sorte: "reputation", id: p.id, deedId: r.deedId, texte: `${p.name} répète au personnage ce qu'on raconte à son sujet : « ${r.claim}. »` };
}

function seConfier(p: PresentQuiParle, rng: SeededRng): Parole | null {
  if (p.confidences.length === 0) return null;
  const c = tirer(rng, p.confidences);
  const quoi = c.repere.startsWith("aspiration:") ? "ce que son cœur désire" : c.repere.startsWith("line:") ? "ce que jamais cette personne ne fera" : "ce que cette personne ne supporte pas";
  return { sorte: "confidence", id: p.id, repere: c.repere, texte: `${p.name} se confie au personnage et lui dit ${quoi} : « ${c.texte} »` };
}

function aVenir(t: TirageDeLaParole, id: string): LigneAgenda[] {
  const maintenant = enHeures(t);
  const seed = /^calc-(\d+)$/.exec(id)?.[1];
  return t.agenda.filter(
    (l) =>
      l.kind === "agenda" &&
      ("entityId" in l.who ? l.who.entityId === id : seed !== undefined && l.who.seed === Number(seed)) &&
      l.startsAt > maintenant &&
      l.startsAt <= maintenant + ANNONCE_HEURES_MAX
  );
}

/** Le lieu et l'heure, jamais la raison : elle a pu être écrite pour le seul MJ. */
function annoncer(t: TirageDeLaParole, p: PresentQuiParle): Parole | null {
  for (const l of aVenir(t, p.id)) {
    const cle = cleDuRendezVous(p.id, l);
    const lieu = t.lieux.find((x) => x.id === l.placeId);
    if (!lieu || t.dejaAnnonces.has(cle)) continue;
    return { sorte: "annonce", id: p.id, cle, texte: `${p.name} annonce un rendez-vous, ${quandDit(l.startsAt, t)} : ${lieu.name}.` };
  }
  return null;
}

/** L'heure et le jour que dit la phrase ; sans rien, le soir, aujourd'hui s'il est encore temps. */
export function heureDemandee(phrase: string, maintenant: { hour: number }): { day_offset: number; hour: number } {
  const texte = net(phrase);
  const chiffre = /(?<!\p{L})(?:a|vers)\s+(\d{1,2})\s*(?:h(?!\p{L})|heures?)/u.exec(texte);
  const lue = chiffre && Number(chiffre[1]) < 24 ? Number(chiffre[1]) : HEURES_DITES_FR.find((h) => contientUn(texte, h.mots))?.heure;
  const hour = lue ?? 19;
  if (contientUn(texte, ["apres-demain", "apres demain"])) return { day_offset: 2, hour };
  if (contientUn(texte, ["demain"])) return { day_offset: hour === 0 ? 2 : 1, hour };
  return { day_offset: hour > maintenant.hour ? 0 : 1, hour };
}

function convenir(t: TirageDeLaParole, p: PresentQuiParle): Parole {
  const { day_offset, hour } = heureDemandee(t.phrase, t);
  const texte = net(t.phrase);
  const ici = t.lieux[0];
  const lieu = [...t.lieux].sort((a, b) => b.name.length - a.name.length).find((l) => contientUn(texte, [net(l.name), net(l.name).replace(/^(?:le|la|les|l') ?/, "")].filter((m) => m.length > 2))) ?? ici;
  const debut = (t.day + day_offset) * 24 + hour;
  const pris = t.agenda.some(
    (l) => ("entityId" in l.who ? l.who.entityId === p.id : `calc-${l.who.seed}` === p.id) && l.startsAt < debut + DUREE_DU_RENDEZ_VOUS && (l.endsAt === null || l.endsAt > debut)
  );
  if (!lieu || pris || dispositionEnvers(p.ressenti) === "fermee") {
    return { sorte: "silence", id: p.id, texte: `${p.name} refuse le rendez-vous${pris ? " : quelque chose occupe déjà ce moment" : ""}.` };
  }
  return {
    sorte: "rendez_vous",
    id: p.id,
    propose: { who: p.id, place_id: lieu.id, day_offset, hour, hours: DUREE_DU_RENDEZ_VOUS, reason: "Rendez-vous avec le personnage" },
    texte: `${p.name} accepte le rendez-vous : ${lieu.name}, ${quandDit(debut, t)}.`,
  };
}

/** Deux présents à fiche dont l'un parle du personnage à l'autre, assez près pour être entendus. */
function entreEux(t: TirageDeLaParole, rng: SeededRng): Parole | null {
  const gens = t.presents.filter((p) => p.aUneFiche && p.id !== t.adresseId);
  if (gens.length < 2) return null;
  const de = tirer(rng, gens);
  const autres = gens.filter((p) => p.id !== de.id);
  const vers = tirer(rng, autres);
  const jet = rng.nextInt(100);
  const amitie = de.ressenti.friendship_hostility ?? 0;
  if (jet < CHANCE_D_INVENTER && amitie <= -FORT) {
    const dites = new Set([...de.sait, ...vers.sait].flatMap((k) => (k.claim ? [k.claim] : [])));
    const claim = rumeurFausse(rng, dites);
    if (claim) return { sorte: "rumeur_fausse", id: de.id, versId: vers.id, claim, texte: `${de.name} glisse à ${vers.name}, assez fort pour qu'on l'entende, que le personnage ${claim}.` };
  }
  if (jet >= CHANCE_DE_REPETER) return null;
  const neufs = de.sait.filter((f) => repetable(f) !== null && !vers.sait.some((k) => memeFait(k, f)));
  if (neufs.length === 0) return null;
  // Ce qu'on a demandé sur quelqu'un se répète d'abord à cette personne.
  const surElle = neufs.filter((f) => f.facet?.startsWith(`asked:ent-${vers.id}`));
  const fait = tirer(rng, surElle.length > 0 ? surElle : neufs);
  // Une personne qui se défie parle bas : le personnage voit le geste, pas les mots.
  const bas = ["fermee", "reservee"].includes(dispositionEnvers(de.ressenti));
  return {
    sorte: "repetition",
    id: de.id,
    versId: vers.id,
    fait,
    texte: bas ? `${de.name} dit quelques mots à voix basse à ${vers.name}, avec un regard vers le personnage, qui n'entend pas.` : `${de.name} dit à ${vers.name} ceci : ${repetable(fait)}.`.replace(/ »\.$/, " »"),
  };
}

export function tirerLaParole(t: TirageDeLaParole): Parole | null {
  const texte = net(t.phrase);
  const adresse = t.presents.find((p) => p.id === t.adresseId) ?? null;
  if (adresse) {
    if (contientUn(texte, DONNER_RENDEZ_VOUS_FR)) return convenir(t, adresse);
    const rng = new SeededRng(deriveSeed(t.graine, "parole", t.tour, adresse.id));
    const disposition = dispositionEnvers(adresse.ressenti);
    if (contientUn(texte, DEMANDER_SA_REPUTATION_FR)) {
      if (disposition === "fermee") return { sorte: "silence", id: adresse.id, texte: `${adresse.name} refuse de dire ce qu'on raconte du personnage.` };
      const connues = rumeursConnues(adresse, new Set());
      return raconter(adresse, rng, connues.some((r) => !t.dejaEntendus.has(r.deedId)) ? t.dejaEntendus : new Set()) ?? { sorte: "silence", id: adresse.id, texte: `${adresse.name} n'a rien entendu dire du personnage.` };
    }
    if (contientUn(texte, DEMANDER_UNE_LEGENDE_FR)) return { sorte: "legende", id: adresse.id };
    // De soi-même : le ressenti vrai compte, jamais la façade.
    const confiance = adresse.ressenti.trust_distrust ?? 0;
    const chanceDeSeConfier = confiance < FORT ? 0 : CHANCE_DE_SE_CONFIER + (penche(adresse, false) ? 10 : penche(adresse, true) ? -15 : 0);
    if (rng.nextInt(100) < chanceDeSeConfier) {
      const aveu = seConfier(adresse, rng);
      if (aveu) return aveu;
    }
    if (disposition !== "fermee") {
      if (rng.nextInt(100) < CHANCE_D_ANNONCER && !penche(adresse, true)) {
        const annonce = annoncer(t, adresse);
        if (annonce) return annonce;
      }
      if (rng.nextInt(100) < CHANCE_DE_RACONTER) {
        const rumeur = raconter(adresse, rng, t.dejaEntendus);
        if (rumeur) return rumeur;
      }
      if (rng.nextInt(100) < CHANCE_DE_LEGENDE && !estQuestionDirecte(t.phrase)) return { sorte: "legende", id: adresse.id };
    }
  }
  return entreEux(t, new SeededRng(deriveSeed(t.graine, "entre-eux", t.tour)));
}

/** La phrase propose-t-elle de se revoir ? */
export const demandeUnRendezVous = (phrase: string): boolean => contientUn(net(phrase), DONNER_RENDEZ_VOUS_FR);

/** La phrase demande-t-elle où trouver quelqu'un ? */
export function demandeOu(phrase: string): boolean {
  if (!contientParole(phrase)) return false;
  // « où » se lit avant de perdre son accent : « ou » seul ne demande rien.
  return /(?<!\p{L})où(?!\p{L})/iu.test(phrase) || contientUn(net(phrase), DEMANDER_OU_FR);
}

/** Les mots qui désignent cette personne : son nom, sans ce qui vient après « , » ou « de ». */
function motsDuNom(label: string): string[] {
  const tete = net(label).split(/,|\s(?:de|du|des)\s|\sd'/)[0]!;
  return tete.split(/[^\p{L}\p{N}]+/u).filter((m) => m.length >= 3 && !["les", "dit", "dite", "von", "van"].includes(m));
}

/** L'absent que la phrase nomme ; `null` si personne, ou si deux personnes se valent. Un présent nommé n'est pas un absent. */
export function absentNomme(phrase: string, absents: readonly Absent[], presents: readonly { name: string }[]): Absent | null {
  const texte = net(phrase);
  const desPresents = new Set(presents.flatMap((p) => motsDuNom(p.name)));
  const notes = absents
    .map((a) => {
      const entier = net(a.label).split(",")[0]!;
      const mots = motsDuNom(a.label).filter((m) => !desPresents.has(m) && contientUn(texte, [m]));
      // « la sœur de Bran » en entier vaut mieux que « la sœur » : le nom complet l'emporte.
      return { a, note: mots.length === 0 ? 0 : mots.length + (contientUn(texte, [entier]) ? 10 : 0) };
    })
    .filter((x) => x.note > 0)
    .sort((x, y) => y.note - x.note);
  if (notes.length === 0 || notes[1]?.note === notes[0]!.note) return null;
  return notes[0]!.a;
}

export interface VieDeLAbsent {
  archetype: string | null;
  /** Son agenda et ses états, s'il en a. */
  agenda: readonly LigneAgenda[];
}

export type Temoignage = { issue: "dit" | "ment"; claim: string; texte: string } | { issue: "refuse" | "ignore"; claim: null; texte: string };

/** Les métiers où l'on voit passer tout le monde. */
export const CARREFOURS: ReadonlySet<string> = new Set(["personnel_de_lieu", "garde", "marchand_etabli", "marchand_ambulant", "pretre"]);

/** Le lieu où l'on trouve d'habitude cet archétype à ce moment : le créneau le plus probable. */
export function lieuHabituel(archetype: string | null, hour: number): PlaceKind {
  const creneaux = (archetype ? archetypeParCle(archetype)?.routine : undefined) ?? [];
  const bons = creneaux.filter((s) => (s.from < s.to ? hour >= s.from && hour < s.to : hour >= s.from || hour < s.to) && s.days !== "restday");
  return [...bons].sort((a, b) => b.chance - a.chance)[0]?.where ?? "home";
}

export const momentDuJour = (hour: number): string => MOMENTS_DU_JOUR.filter((m) => m.depuis <= hour).at(-1)!.texte;

/** Où trouver quelqu'un, d'après la simulation : un état qui l'empêche, sinon sa routine à cette heure. */
export function ouLaTrouver(p: { day: number; hour: number; vie: VieDeLAbsent }): string {
  const maintenant = enHeures(p);
  const etat = p.vie.agenda.find((l) => l.kind !== "agenda" && l.startsAt <= maintenant && (l.endsAt === null || l.endsAt > maintenant));
  if (etat && etat.kind !== "agenda") return EMPECHEMENTS_FR[etat.kind];
  return `${momentDuJour(p.hour)}, on trouve d'habitude cette personne ${OU_L_ON_TROUVE[lieuHabituel(p.vie.archetype, p.hour)]}.`;
}

/**
 * Ce qu'un présent répond quand on lui demande où est un absent : ce qu'il en
 * sait d'après la simulation, un refus, un mensonge, ou « il ne sait pas ».
 */
export function temoigner(p: { graine: number; day: number; hour: number; informateur: PresentQuiParle; absent: Absent; vie: VieDeLAbsent }): Temoignage {
  const { informateur: i, absent } = p;
  const rng = new SeededRng(deriveSeed(p.graine, "temoignage", i.id, absent.id));
  const de = absent.label;
  const proche = absent.deQui === i.id;
  const moment = momentDuJour(p.hour);
  const chance = proche || absent.enVue ? 100 : (absent.deLaVille ? 50 : 25) + (i.archetype && CARREFOURS.has(i.archetype) ? 35 : 0);
  if (rng.nextInt(100) >= chance) return { issue: "ignore", claim: null, texte: `${i.name} ne sait pas où trouver ${de}.` };

  const disposition = dispositionEnvers(i.ressenti);
  const vrai = lieuHabituel(p.vie.archetype, p.hour);
  // Quelqu'un à protéger : un proche ne se livre qu'à qui l'on fait assez confiance.
  const protege = proche && (disposition === "fermee" || disposition === "reservee");
  if (disposition === "fermee" || protege) {
    if (!(protege && peutMentir(i))) return { issue: "refuse", claim: null, texte: `${i.name} refuse de dire où trouver ${de}.` };
    const claim = fauxTemoignage(rng, { vrai, moment });
    return { issue: "ment", claim, texte: phraseDuTemoignage(i.name, de, claim) };
  }
  const claim = ouLaTrouver({ day: p.day, hour: p.hour, vie: p.vie });
  return { issue: "dit", claim, texte: phraseDuTemoignage(i.name, de, claim) };
}

/** Le mensonge se donne comme une vérité : rien ne le distingue pour le récit. */
const phraseDuTemoignage = (qui: string, de: string, claim: string) => `${qui} répond au personnage au sujet de ${de} : « ${claim} »`;

/** Une ligne d'histoire de la ville (« An 412 », le fait) et la légende que la simulation en a gardée. */
export interface LegendeDeLaVille {
  year: number;
  texte: string;
  genre: string;
  grossi: number;
  vainqueur: "intact" | "magnifie" | "inverse";
  dieu: boolean;
  decalage: number;
}

/** Comment commence la ligne d'histoire de chaque genre de fait : une légende de la même année n'est pas forcément la sienne. */
const LIGNE_DU_GENRE: Readonly<Record<string, RegExp>> = {
  epidemic: /^Épidémie/,
  war_end: /^Paix/,
  town_taken: /^Siège/,
  famine: /^Famine/,
  flood: /^Crue/,
  storm: /^Tempête/,
  earthquake: /^Séisme/,
  fire: /^Incendie/,
  exodus: /^Exode/,
  ruin: /désertée/,
  refounding: /^Refondation|refondée/,
  uprising: /^Soulèvement/,
  treaty: /^Traité/,
  state_birth: /^Naissance/,
  state_fall: /^Chute/,
};

/** Les lignes de l'histoire d'une ville que la simulation a gardées en légende. */
export function legendesDeLHistoire(lignes: readonly LigneHistoire[], legendes: readonly Legende[]): LegendeDeLaVille[] {
  return lignes.flatMap((ligne) => {
    const l = legendes.find((x) => x.year === ligne.year && LIGNE_DU_GENRE[x.factId.split(":")[0]!]?.test(ligne.text));
    return l ? [{ year: ligne.year, texte: ligne.text, genre: l.factId.split(":")[0]!, grossi: l.grossi, vainqueur: l.vainqueur, dieu: l.religionId !== null, decalage: l.decalage }] : [];
  });
}

/** La légende que cette personne raconte, toujours la même ; `null` sans légende. */
export function legendeDite(p: { graine: number; informateurId: string; presentYear: number; legendes: readonly LegendeDeLaVille[] }): string | null {
  if (p.legendes.length === 0) return null;
  const l = tirer(new SeededRng(deriveSeed(p.graine, "legende", p.informateurId)), p.legendes);
  const siecles = Math.max(2, Math.round((p.presentYear - (l.year + l.decalage)) / 100));
  const suite = [
    l.grossi >= 2 && ["epidemic", "war_end", "famine"].includes(l.genre) ? DEFORMATIONS_DE_LEGENDE.grossi : null,
    l.vainqueur === "intact" ? null : DEFORMATIONS_DE_LEGENDE[l.vainqueur],
    l.dieu ? DEFORMATIONS_DE_LEGENDE.dieu : null,
  ].filter((x): x is Exclude<typeof x, null> => x !== null);
  return `Il y a ${siecles} siècles : ${sansPoint(l.texte)}. ${suite.join(" ")}`.trimEnd();
}

export function raconterLaLegende(p: { graine: number; informateur: { id: string; name: string }; presentYear: number; legendes: readonly LegendeDeLaVille[] }): string {
  const dite = legendeDite({ ...p, informateurId: p.informateur.id });
  return dite === null ? `${p.informateur.name} ne connaît pas d'histoire d'autrefois à raconter.` : `${p.informateur.name} raconte une vieille légende du pays : « ${dite} »`;
}
