import type { ResolvedClue } from "../intrigues/progress";
import { clueFitsArrival, type ClueWorld, type PlaceKind } from "../intrigues/clues";
import type { Destiny } from "../intrigues/settings";
import { porteursDuTort, type LiensDuTort, type Wrong } from "../intrigues/wrongs";
import type { FaitProche } from "../rules/tamisDuPresent";
import type { AnnonceProposee, EtapeProposee, NouvelleQueteProposee } from "../rules/soloQuests";
import { THREAT_STAGES, type ThreatEvent, type ThreatKind, type ThreatState, type TownResponse } from "./threats";

/**
 * V4-240 — Ce qu'une menace laisse voir (specs/intrigues.md §17.2) : la
 * rumeur publique, les indices à découvrir, la demande d'aide d'un proche de
 * victime, la prime de la ville. Tout passe par les chemins des intrigues
 * (`clueSegment`, offres de quête).
 *
 * Ce qu'est la menace et où elle a sa source restent des secrets du MJ
 * (règles 5 et 11) : une quête ne les nomme jamais ; seul un indice que le
 * personnage découvre dit vers où chercher.
 *
 * Module PUR.
 */

/** Le nom de chaque genre, pour la page du MJ. */
export const NOM_DU_GENRE: Record<ThreatKind, string> = {
  risen_dead: "Morts qui se relèvent",
  lair: "Bête installée",
  spreading_cult: "Culte qui s'étend",
  cursed_place: "Lieu maudit",
  blight: "Fléau",
};

/** Le libellé de chaque étape, pour la page du MJ et la partie secrète du récit. */
export const NOM_DE_L_ETAPE = ["les signes", "les premières victimes", "les routes coupées", "le lieu perdu"] as const;

export const nomDeLaMenace = (state: Pick<ThreatState, "kind">, cityName: string) => `${NOM_DU_GENRE[state.kind]} (${cityName})`;

// ——— La rumeur publique ———

/** Ce que tout le monde voit ou répète, étape par étape. Jamais la source. */
const RUMEURS: Record<ThreatKind, readonly [string, string, string, string]> = {
  risen_dead: [
    "Des tombes ont été retrouvées ouvertes, et les chiens hurlent toute la nuit.",
    "On a trouvé un corps au matin ; des témoins jurent avoir vu marcher quelqu'un qu'on avait enterré.",
    "Plus personne ne voyage après le coucher du soleil : des morts marchent sur les routes.",
    "Un quartier entier a été abandonné aux morts.",
  ],
  lair: [
    "Du bétail a été retrouvé égorgé aux abords de la ville.",
    "Quelqu'un n'est pas revenu des champs ; on n'a trouvé que des traces énormes.",
    "Les convois n'arrivent plus : quelque chose chasse le long des routes.",
    "Les dernières fermes sont vides, la bête règne aux portes de la ville.",
  ],
  spreading_cult: [
    "Des signes inconnus sont apparus sur des portes, tracés à la cendre.",
    "Quelqu'un a disparu en pleine nuit, sa porte marquée d'un signe.",
    "Des silhouettes en robe arrêtent les voyageurs, et certains ne repartent pas.",
    "Un quartier n'obéit plus qu'au culte.",
  ],
  cursed_place: [
    "Des gens font tous le même cauchemar, et le lait tourne dans la journée.",
    "Quelqu'un s'est éteint sans blessure, le visage figé de terreur.",
    "Les voyageurs évitent la région : on dit que le lieu rend fou.",
    "Un quartier s'est vidé, plus personne n'y supporte la nuit.",
  ],
  blight: [
    "Des bêtes mortes flottent dans les puits et les mouches pullulent.",
    "Une première mort ; la chair portait des marques que personne ne connaît.",
    "Les villes voisines renvoient les voyageurs d'ici : les routes sont fermées.",
    "Un quartier a été muré avec ceux qui s'y trouvaient.",
  ],
};

const RUMEUR_DE_LA_REPONSE: Record<TownResponse, string> = {
  militia: "La ville lève une milice et arme des volontaires.",
  bounty: "La ville offre une prime à qui mettra fin aux malheurs qui la frappent.",
  temple: "Le clergé appelle à l'aide et veille chaque nuit.",
  flight: "Des familles chargent leurs charrettes et quittent la ville.",
  denial: "Les autorités assurent qu'il ne se passe rien et font taire les bavards.",
};

/** Une nouvelle qui court dans la ville. */
export interface NouvelleDeLaVille {
  id: string;
  phrase: string;
}

/** La nouvelle qu'un événement de la menace fait courir dans la ville ; `null` s'il ne se voit pas. */
export function rumeurDeLaMenace(state: Pick<ThreatState, "kind" | "seed">, ev: ThreatEvent): NouvelleDeLaVille | null {
  const id = `menace:${state.seed}:${ev.week}:${ev.kind}`;
  if (ev.kind === "stage_started") return { id, phrase: RUMEURS[state.kind][ev.stage as 0 | 1 | 2 | 3] };
  if (ev.kind === "responded" && ev.response) return { id, phrase: RUMEUR_DE_LA_REPONSE[ev.response] };
  if (ev.kind === "destroyed") return { id, phrase: "Les malheurs qui frappaient la ville ont cessé." };
  return null;
}

/** Ce que pèse chaque étape d'une menace, des signes au lieu perdu. */
const GRAVITE_DE_L_ETAPE = [0.5, 0.7, 0.85, 1] as const;

const sujetDe = (state: Pick<ThreatState, "seed">) => `menace:${state.seed}`;

/** V4-222 — Une nouvelle de la menace, vue du tamis du présent : on la répète, on ne l'a pas sous les yeux. */
export function faitDeLaMenace(state: ThreatState, ev: ThreatEvent, p: { villeId: string; jour: number }): FaitProche | null {
  const nouvelle = rumeurDeLaMenace(state, ev);
  if (!nouvelle) return null;
  return { id: nouvelle.id, villeId: p.villeId, jour: p.jour, genre: "menace", gravite: GRAVITE_DE_L_ETAPE[ev.stage ?? state.stage] ?? 1, sauts: 0, cache: true, sujets: [sujetDe(state)], phrase: nouvelle.phrase };
}

/** V4-222 — Le proche d'une victime qui cherche de l'aide : un secret, sans phrase, que lui seul peut amener au personnage. */
export function demandeDeLaMenace(state: ThreatState, p: { villeId: string; jour: number; destiny: Destiny }): FaitProche | null {
  if (p.destiny === "anonymous" || state.status !== "active" || state.questBlockId || !state.petitionerId) return null;
  return { id: `${sujetDe(state)}:demande`, villeId: p.villeId, jour: p.jour, genre: "menace", gravite: GRAVITE_DE_L_ETAPE[state.stage] ?? 1, sauts: 0, cache: true, sujets: [sujetDe(state)], personnes: [state.petitionerId], aide: [state.petitionerId], affaire: state.seed };
}

// ——— Les indices ———

type Modele = (source: string) => Pick<ResolvedClue, "label" | "place" | "difficulty">;

/** Un indice par étape, du plus vague au plus net ; la source ne se nomme qu'à partir de la deuxième. */
const INDICES: Record<ThreatKind, readonly [Modele, Modele, Modele]> = {
  risen_dead: [
    () => ({ label: "De la terre de sépulture, encore humide, marque le pavé par traînées, comme des pas qui raclent.", place: "street", difficulty: "medium" }),
    (s) => ({ label: `Le registre des sépultures note des tombes rouvertes de l'intérieur, toutes de gens morts à ${s}.`, place: "temple", difficulty: "medium" }),
    (s) => ({ label: `Quelqu'un a vu les morts marcher en file, la nuit, et tous venaient de ${s}.`, place: "tavern", difficulty: "easy" }),
  ],
  lair: [
    () => ({ label: "Une carcasse vendue au rabais porte des morsures bien trop larges pour un loup.", place: "market", difficulty: "medium" }),
    (s) => ({ label: `Des traces de griffes et du sang séché ; la piste part vers ${s}.`, place: "street", difficulty: "medium" }),
    (s) => ({ label: `Un trappeur a suivi la bête jusqu'à ${s} et n'est pas entré.`, place: "tavern", difficulty: "easy" }),
  ],
  spreading_cult: [
    () => ({ label: "Sous le bord d'une table, un signe tracé à la cendre, refait chaque soir.", place: "tavern", difficulty: "medium" }),
    (s) => ({ label: `Un billet fixe un rendez-vous de nuit : « ${s}, sous la terre, quand les cloches se taisent ».`, place: "temple", difficulty: "hard" }),
    (s) => ({ label: `Des vivres et des cierges partent chaque semaine vers le même endroit caché de ${s}.`, place: "market", difficulty: "medium" }),
  ],
  cursed_place: [
    () => ({ label: "Sur un mur, quelqu'un a gravé cent fois le même mot, jusqu'à s'arracher les ongles.", place: "street", difficulty: "medium" }),
    (s) => ({ label: `Un vieux texte parle d'un objet qu'il ne fallait pas réveiller, resté à ${s}.`, place: "temple", difficulty: "medium" }),
    (s) => ({ label: `Tous ceux qui font le cauchemar décrivent le même lieu : ${s}.`, place: "tavern", difficulty: "easy" }),
  ],
  blight: [
    () => ({ label: "Sous les étals, des rats morts sur le dos, le ventre noir.", place: "market", difficulty: "easy" }),
    (s) => ({ label: `Toutes les personnes frappées ont bu ou mangé la même chose, venue de ${s}.`, place: "tavern", difficulty: "medium" }),
    (s) => ({ label: `L'eau sale remonte d'un même conduit : quelque chose pourrit dessous, à ${s}.`, place: "street", difficulty: "medium" }),
  ],
};

/** Les indices des étapes ouvertes : posés un à un quand on arrive dans un lieu qui leur convient. */
export function indicesOuverts(state: ThreatState): ResolvedClue[] {
  if (state.status !== "active") return [];
  return INDICES[state.kind].slice(0, state.stage + 1).map((modele, i) => ({ key: `menace_${THREAT_STAGES[i]!}`, ...modele(state.source.name) }));
}

/** Les indices à poser en arrivant dans un lieu (comme `cluesOnArrival` pour une intrigue). */
export function indicesALArrivee(menaces: readonly ThreatState[], arrival: { id: string; kind: PlaceKind | null }, world: ClueWorld): { index: number; seed: number; clue: ResolvedClue }[] {
  return menaces.flatMap((state, index) =>
    indicesOuverts(state)
      .filter((clue) => state.placedClues?.[clue.key] === undefined && clueFitsArrival(clue, arrival, world))
      .map((clue) => ({ index, seed: state.seed, clue })),
  );
}

// ——— Les quêtes ———

const MAX_TITLE = 80;
const court = (t: string) => (t.length > MAX_TITLE ? `${t.slice(0, MAX_TITLE - 1).trimEnd()}…` : t);
/** V4-24 — la source détruite emporte les étapes d'avant (`etapesConstatees`) : le moteur le sait, il l'a détruite. */
const etapes = (seed: number): EtapeProposee[] => [{ text: "Trouver d'où vient le mal" }, { text: "Se rendre à sa source" }, { text: "Détruire la source", check: { kind: "threat_destroyed", seed } }];

/** L'offre née d'un indice découvert : elle ne dit que l'indice. */
export function queteDUnIndice(clueLabel: string, cityName: string, seed: number): AnnonceProposee {
  return { title: court(`Une menace sur ${cityName} : ${clueLabel.trim().replace(/[.!]+$/, "")}`), stakes: "serieux", objectives: etapes(seed) };
}

/** L'offre d'un proche de victime. */
export function queteDUnProche(npcId: string, npcName: string, seed: number): NouvelleQueteProposee {
  return { giverId: npcId, title: court(`${npcName} cherche de l'aide pour les siens`), stakes: "serieux", objectives: [{ text: `Écouter ce que ${npcName} a à dire`, check: { kind: "talked_to", entity_id: npcId } }, ...etapes(seed)] };
}

/** La prime de la ville, affichée à la vue de tous. */
export function queteDeLaPrime(cityName: string, seed: number): AnnonceProposee {
  return { title: court(`La prime de ${cityName}`), stakes: "serieux", objectives: etapes(seed) };
}

/**
 * Le proche d'une victime qui demandera de l'aide : le premier porteur d'un
 * tort de cette menace (`porteursDuTort`), adulte, qui vit et qui est de la
 * ville. `null` tant que personne ne convient.
 */
export function procheQuiDemande(
  state: ThreatState,
  threatId: string,
  torts: readonly Wrong[],
  liens: LiensDuTort,
  gens: ReadonlySet<string>,
  semaine: number,
): string | null {
  if (state.status !== "active" || state.petitionerId || state.questBlockId) return null;
  for (const t of torts) {
    if (t.threatId !== threatId) continue;
    const porteur = porteursDuTort(t, liens, semaine).find((p) => !p.attend && p.lien !== "victim" && gens.has(p.id));
    if (porteur) return porteur.id;
  }
  return null;
}

/** Le proche présent qui vient demander de l'aide, selon la destinée, comme `helpSeeker` : jamais en anonyme. */
export function demandeurPresent(menaces: readonly ThreatState[], presents: readonly { id: string; name: string }[], destiny: Destiny): { seed: number; npcId: string; npcName: string } | null {
  if (destiny === "anonymous") return null;
  for (const m of menaces) {
    if (m.status !== "active" || m.questBlockId || !m.petitionerId) continue;
    const npc = presents.find((p) => p.id === m.petitionerId);
    if (npc) return { seed: m.seed, npcId: npc.id, npcName: npc.name };
  }
  return null;
}

/** La menace pour laquelle la ville où l'on se trouve offre une prime encore à prendre. Une affiche se lit quelle que soit la destinée. */
export function primeOfferte(menaces: readonly ThreatState[], cityId: string | null): ThreatState | null {
  if (cityId === null) return null;
  return menaces.find((m) => m.siteId === cityId && m.status === "active" && !m.questBlockId && m.responses.some((r) => r.response === "bounty")) ?? null;
}

/**
 * Ce que la narration reçoit, dans la partie réservée au MJ (ADR 0117) : les
 * menaces de la ville où l'on se trouve, et celles dont une quête est née ;
 * et le proche présent qui a perdu quelqu'un. L'IA le joue sans le dire.
 */
export function secretsDesMenaces(menaces: readonly ThreatState[], presents: readonly { id: string; name: string }[], cityId: string | null): { name: string; text: string }[] {
  return menaces.flatMap((m) => {
    if (m.status !== "active") return [];
    const nom = NOM_DU_GENRE[m.kind];
    const out: { name: string; text: string }[] = [];
    if (m.siteId === cityId || m.questBlockId) out.push({ name: `Menace : ${nom}`, text: `Une menace pèse sur la ville. Sa source : ${m.source.name}. Étape en cours : ${NOM_DE_L_ETAPE[m.stage]!}.` });
    const proche = presents.find((p) => p.id === m.petitionerId);
    if (proche) out.push({ name: proche.name, text: "A perdu quelqu'un de sa famille à cause de cette menace et cherche de l'aide." });
    return out;
  });
}
