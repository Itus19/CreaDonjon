import { SeededRng } from "../dice/rng";
import { npcAddressedBy, contientParole } from "../ai/npcAddressed";
import { normalizeForMatching } from "../linker/normalize";
import type { Disposition } from "../psyche/disposition";
import { deriveSeed } from "../worldgen/seed";
import { ENJEU_DUNE_QUETE_LIBRE, type EtapeProposee, type QuestStakes } from "./soloQuests";
import { COMMISSIONS_FR, DEMANDER_DU_TRAVAIL_FR, ETAPES_FR, LIRE_FR, MESSAGES_FR, PANNEAU_FR, PAS_UNE_DEMANDE_FR, RAISONS_DU_LIEU_FR, TITRES_FR, nomEnPhrase } from "@/src/i18n/quetesFr";

/**
 * V4-24 (ADR 0148, points 1 et 8) — Les quêtes d'un tour, décidées par le
 * moteur avant le récit : qui en offre une, laquelle, et ce qu'on lit sur un
 * panneau. Une petite quête libre se tire de tables, sur les gens et les lieux
 * du monde, avec des étapes que le moteur sait constater
 * (`etapesConstatees`). L'IA la raconte ; elle ne la choisit ni ne la coche.
 *
 * Module PUR : tout se tire à graine fixe.
 */

const net = (s: string) => normalizeForMatching(s).replace(/[’`]/g, "'").replace(/\s+/g, " ");
const echapper = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const contientUn = (texte: string, mots: readonly string[]) => new RegExp(`(?<![\\p{L}-])(?:${mots.map(echapper).join("|")})(?![\\p{L}])`, "u").test(texte);

/** « Tu as du travail pour moi ? », « je propose mes services » : la phrase demande une tâche. */
export function demandeDuTravail(phrase: string): boolean {
  const texte = net(phrase);
  return contientUn(texte, DEMANDER_DU_TRAVAIL_FR) && !contientUn(texte, PAS_UNE_DEMANDE_FR);
}

/** « Je lis les annonces du panneau » : la phrase lit ce qui est affiché. */
export function litUnPanneau(phrase: string): boolean {
  const texte = net(phrase);
  return contientUn(texte, LIRE_FR) && contientUn(texte, PANNEAU_FR);
}

/** « Je m'inscris à la guilde », « je demande une plaque » : la phrase donne son nom au registre. */
export function veutSInscrire(phrase: string): boolean {
  const texte = net(phrase);
  return /\b(m'inscri(?:s|re)|inscrire mon nom|rejoin(?:s|dre)|demander? (?:une|ma) plaque)\b/.test(texte) && /\b(guilde|registre|plaque)\b/.test(texte);
}

/** V4-355 — « Je cherche les annonces qui passent sous le manteau » : celles d'une guilde interdite. */
export const chercheSousLeManteau = (phrase: string): boolean => /\bsous le manteau\b|\ben cachette\b|\bclandestin/.test(net(phrase));
/** Ce qui se passe sous le manteau passe là où l'on boit. */
const LIEUX_DU_MANTEAU = new Set(["inn", "tavern"]);
export const seLitSousLeManteau = (placeType: string | null): boolean => placeType !== null && LIEUX_DU_MANTEAU.has(placeType);

/** L'affiche que la phrase nomme par son titre, ou par un mot long qui n'est que dans le sien. */
export function afficheNommee(phrase: string, titres: readonly string[]): number | null {
  const texte = net(phrase);
  const entier = titres.findIndex((t) => texte.includes(net(t)));
  if (entier >= 0) return entier;
  const mots = titres.map((t) => new Set(net(t).match(/[\p{L}]{5,}/gu) ?? []));
  const vises = mots.flatMap((m, i) => ([...m].some((x) => contientUn(texte, [x]) && mots.filter((autre) => autre.has(x)).length === 1) ? [i] : []));
  return vises.length === 1 ? vises[0]! : null;
}

/** Les lieux où l'on affiche : là où passe du monde. Dehors, dans la ville, il y en a toujours un, même quand son plan n'est pas dessiné. */
const LIEUX_A_PANNEAU = new Set(["street", "inn", "tavern", "market", "barracks", "temple"]);
export const aUnPanneau = (lieu: { placeType: string | null; dansLaVille: boolean }): boolean => lieu.dansLaVille || (lieu.placeType !== null && LIEUX_A_PANNEAU.has(lieu.placeType));

/**
 * À qui la phrase parle : la personne qu'elle nomme avec un signe de parole,
 * celle que vise un jet, ou la seule présente quand la phrase parle sans nommer
 * personne (« je lui transmets le message » n'a qu'un sens à deux).
 */
export function aQuiParle(phrase: string, presents: readonly { id: string; name: string }[], cibleDuJet: string | null = null): string | null {
  const nomme = npcAddressedBy(phrase, [...presents]);
  if (nomme) return nomme;
  if (cibleDuJet !== null && presents.some((p) => p.id === cibleDuJet)) return cibleDuJet;
  return presents.length === 1 && (contientParole(phrase) || demandeDuTravail(phrase) || TRANSMETTRE.test(net(phrase))) ? presents[0]!.id : null;
}
const TRANSMETTRE = /\b(transmets?|transmettre|rapporte|raconte|previens|prevenir|annonce|parle|reponds|informe|explique)\b/;

// ——— Qui offre ———

export interface QueteDuWiki {
  blockId: string;
  title: string;
  giverId: string | null;
  state: string;
}

export interface SituationDOffre {
  graine: number;
  tour: string;
  phrase: string;
  /** À qui le personnage parle, et ce que cette personne ressent. */
  adresse: { id: string; name: string; disposition: Disposition; parle: boolean } | null;
  quetes: readonly QueteDuWiki[];
  /** Les cartes sans réponse, et toutes les quêtes déjà offertes pendant cette séance. */
  enAttente: readonly { blockId: string; title: string }[];
  dejaOffertes: ReadonlySet<string>;
}

export type OffreDuTour =
  /** Une quête du wiki que cette personne porte. */
  | { kind: "wiki"; blockId: string }
  /** Une petite quête à tirer pour cette personne. */
  | { kind: "libre" }
  /** Une demande de travail sans suite : la raison se raconte. */
  | { kind: "rien"; raison: "refuse" | "deja" | "en_cours"; title?: string }
  | null;

/** Au-delà, personne ne confie plus rien de soi-même : le carnet est plein. */
const EN_COURS_MAX = 3;
/** Sur cent échanges, combien amènent de soi-même une petite tâche. */
const CHANCE_DE_CONFIER = 6;

/** Une disposition qui laisse confier quelque chose ; quand on le demande, la réserve ne suffit pas à l'empêcher pour une quête écrite. */
export const confierait = (d: Disposition, demande: boolean): boolean => d !== "fermee" && (demande || d !== "reservee");

/**
 * Ce que la personne à qui l'on parle offre ce tour. Sa quête du wiki d'abord :
 * elle la confie dès qu'on lui parle, une fois par séance ; refusée, elle ne
 * revient que si l'on redemande du travail. Une petite quête libre vient quand
 * on demande du travail, et rarement d'elle-même.
 */
export function offreDuTour(s: SituationDOffre): OffreDuTour {
  const { adresse } = s;
  if (!adresse) return null;
  const demande = demandeDuTravail(s.phrase);
  const siennes = s.quetes.filter((q) => q.giverId === adresse.id);
  const attend = s.enAttente.find((o) => siennes.some((q) => q.blockId === o.blockId));
  if (attend) return demande ? { kind: "rien", raison: "deja", title: attend.title } : null;
  if (!confierait(adresse.disposition, demande)) return demande ? { kind: "rien", raison: "refuse" } : null;
  const ecrite = siennes.find((q) => q.state === "not_started" && (demande || !s.dejaOffertes.has(q.blockId)));
  if (ecrite) return { kind: "wiki", blockId: ecrite.blockId };
  if (!adresse.parle) return null;
  // Une tâche à la fois par personne : la finir d'abord.
  const enCours = siennes.find((q) => q.state === "in_progress");
  if (demande && enCours) return { kind: "rien", raison: "en_cours", title: enCours.title };
  if (demande) return adresse.disposition === "reservee" ? { kind: "rien", raison: "refuse" } : { kind: "libre" };
  if (s.enAttente.length > 0 || enCours || s.quetes.filter((q) => q.state === "in_progress").length >= EN_COURS_MAX) return null;
  return new SeededRng(deriveSeed(s.graine, "confier", s.tour, adresse.id)).nextInt(100) < CHANCE_DE_CONFIER ? { kind: "libre" } : null;
}

// ——— La petite quête libre ———

export interface MondeDeLaQuete {
  /** Les personnes qui ont une page, et que l'on peut trouver ; jamais la personne qui confie. */
  personnes: readonly { id: string; name: string }[];
  /** Les lieux où l'on peut aller d'ici ; jamais celui où l'on est. */
  lieux: readonly { id: string; name: string }[];
}

export interface QueteLibre {
  giverId: string | null;
  title: string;
  objectives: EtapeProposee[];
  stakes: QuestStakes;
}

const TITRE_MAX = 80;

/**
 * Une petite quête, à graine fixe : porter un message à quelqu'un, prendre des
 * nouvelles d'un lieu, trouver une chose ordinaire. Toutes ses étapes se
 * constatent. Sans donneur, c'est une annonce : ce qu'on trouve se donne à la
 * personne qu'elle nomme. `null` quand le monde n'a plus rien de neuf à offrir.
 */
export function tirerQueteLibre(p: { graine: number; cle: string; donneur: { id: string; name: string } | null; monde: MondeDeLaQuete; titresConnus: readonly string[] }): QueteLibre | null {
  const { donneur, monde } = p;
  const rng = new SeededRng(deriveSeed(p.graine, "quete-libre", p.cle, donneur?.id ?? "panneau"));
  const tirer = <T>(liste: readonly T[]): T => liste[rng.nextInt(liste.length)]!;
  const connus = new Set(p.titresConnus.map((t) => net(t.trim())));
  const neuve = (title: string) => title.length <= TITRE_MAX && !connus.has(net(title));
  const personnes = monde.personnes.filter((x) => x.id !== donneur?.id);
  const revenir: EtapeProposee[] = donneur ? [{ text: ETAPES_FR.revenir(nomEnPhrase(donneur.name)), check: { kind: "talked_to", entity_id: donneur.id } }] : [];

  const candidates: (() => Omit<QueteLibre, "giverId" | "stakes">[])[] = [
    () =>
      personnes.map((vers) => ({
        title: TITRES_FR.message(nomEnPhrase(vers.name)),
        objectives: [{ text: ETAPES_FR.porter(nomEnPhrase(vers.name), tirer(MESSAGES_FR)), check: { kind: "talked_to", entity_id: vers.id } }, ...revenir],
      })),
    () =>
      monde.lieux.map((lieu) => ({
        title: TITRES_FR.lieu(lieu.name),
        objectives: [{ text: ETAPES_FR.aller(lieu.name, tirer(RAISONS_DU_LIEU_FR)), check: { kind: "reach_location", entity_id: lieu.id } }, ...revenir],
      })),
    () =>
      (donneur ? [donneur] : personnes).flatMap((vers) =>
        COMMISSIONS_FR.map((c) => ({
          title: TITRES_FR.commission(c.un, nomEnPhrase(vers.name)),
          objectives: [
            { text: ETAPES_FR.trouver(c.un), check: { kind: "have_item" as const, name: c.mot } },
            { text: ETAPES_FR.remettre(c.un, nomEnPhrase(vers.name)), check: { kind: "item_given" as const, name: c.mot, entity_id: vers.id } },
          ],
        }))
      ),
  ];
  // Un genre au hasard, puis les autres : un monde sans lieu voisin offre quand même un message ou une commission.
  const depart = rng.nextInt(candidates.length);
  for (let i = 0; i < candidates.length; i++) {
    const neuves = candidates[(depart + i) % candidates.length]!().filter((q) => neuve(q.title));
    if (neuves.length > 0) return { ...tirer(neuves), giverId: donneur?.id ?? null, stakes: ENJEU_DUNE_QUETE_LIBRE };
  }
  return null;
}
