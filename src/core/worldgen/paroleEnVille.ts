import { villeDuResume, type HistorySummary } from "../schemas/blocks/historySummary";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { SUPPLIQUE } from "./contestation";
import { formeDeSociete, villeDuPresent } from "./groupes";
import { versionDeLaNouvelle, type DelaisDeNouvelles } from "./nouvelles";
import { direLaCause } from "./politiqueEnVille";
import type { RegimeValues } from "./regime";
import { peupleDIci, savoirsDeLaPage } from "./savoirsEnVille";
import { deriveSeed } from "./seed";
import { AMES_DU_THEATRE, biaisDeLaVoix, etatQuiParleDeLaVille, FACTEUR_DU_TU, regimeDeLaParole, sujetsInterdits, SURVEILLANCES, voixDe, type ContexteDeLaVoix, type InteretDuFait, type RegimeDeLaParole, type SujetInterdit, type VersionParLaVoix, type Voix, type VoixPresente } from "./voix";

/**
 * V4-347 (`specs/societes.md` §9.4 à §9.7) — la parole au présent : par quelle
 * voix une nouvelle arrive dans la ville où l'on est, quand, avec quel biais, et
 * ce qu'on risque à la répéter. Tout se lit sur la page de la ville et dans la
 * scène ; rien n'est gardé qu'une voix choisie. `null` partout au réglage
 * `parole` simple : les nouvelles d'avant. Module PUR.
 */

export interface ParoleDIci {
  cityId: string;
  voix: readonly VoixPresente[];
  regime: RegimeDeLaParole;
  interdits: readonly SujetInterdit[];
  /** La première foi de la ville conteste une loi du pouvoir. */
  foiLesee: boolean;
  /** Les pages des villes du même État, celle-ci comprise. */
  memeEtat: ReadonlySet<string>;
  /** Les villes que son État vient de perdre, et de prendre. */
  perdues: ReadonlySet<string>;
  gagnees: ReadonlySet<string>;
}

/** Les voix de cette ville et ce que son pouvoir en fait ; `null` au réglage simple. */
export function paroleDIci(ville: SettlementBlockData, jour: Pick<RegimeValues, "grip" | "legitimacy">, p: { cityId: string; delais?: DelaisDeNouvelles | undefined; fete?: boolean }): ParoleDIci | null {
  const etat = etatQuiParleDeLaVille(ville, jour);
  if (!etat) return null;
  const h = ville.history_present;
  const foi = h?.faiths?.find((f) => f.status === "first") ?? null;
  const maitre = formeDeSociete(villeDuPresent(ville)) !== "bands";
  const qui = { ...etat, crieur: maitre };
  const regime = regimeDeLaParole(qui);
  // V4-375 : là où chaque peuple a sa langue, une voix parle la sienne ; ailleurs, celle des gens d'ici.
  const l = h?.languages;
  const peuple = l?.people.key ?? peupleDIci(ville);
  const delais = p.delais?.cityId === p.cityId ? p.delais : undefined;
  return {
    cityId: p.cityId,
    voix: voixDe({
      maitre,
      foi: foi?.id ?? null,
      // Hors d'une carte, on ne sait pas : les routes sont ouvertes.
      routeOuverte: !delais || Object.entries(delais.heures).some(([id, x]) => id !== p.cityId && x !== null),
      // Un monde au savoir « simple » ne dit pas qui lit : les métiers dans une ville, quelques-uns ailleurs (choix maison).
      lettres: savoirsDeLaPage(ville)?.lettres ?? (ville.population >= AMES_DU_THEATRE ? "trades" : "few"),
      population: ville.population,
      fete: p.fete ?? false,
      langues: { pouvoir: l?.court?.key ?? peuple, foi: l?.cult?.key ?? peuple, peuple, commerce: l?.trade?.key ?? null },
    }),
    regime,
    interdits: sujetsInterdits(qui, regime),
    foiLesee: foi !== null && (h?.politics?.contests ?? []).some((c) => c.group === `faith:${foi.id}`),
    memeEtat: new Set([p.cityId, ...(delais?.parole?.memeEtat ?? [])]),
    perdues: new Set((delais?.parole?.defaites ?? []).flatMap((d) => (d.perdue ? [d.cityId] : []))),
    gagnees: new Set((delais?.parole?.defaites ?? []).flatMap((d) => (d.gagnee ? [d.cityId] : []))),
  };
}

// ——— L'intérêt d'une nouvelle du présent ———————————————————————————————————

/** Une conquête récente, lue au résumé de l'histoire (`defaitesRecentes`). */
export const GENRE_DE_LA_DEFAITE = "defaite";

const SERT = (sujet: SujetInterdit | null = null): InteretDuFait => ({ pouvoir: "serves", foi: "none", sujet });
const BLESSE = (sujet: SujetInterdit | null = null): InteretDuFait => ({ pouvoir: "wounds", foi: "none", sujet });
const RIEN: InteretDuFait = { pouvoir: "none", foi: "none", sujet: null };
/** Ce que fait au pouvoir d'une ville une chose arrivée chez lui : une ligne par genre d'événement de la semaine ou du présent de l'histoire. */
const CHEZ_LUI: Readonly<Record<string, InteretDuFait>> = {
  emeute: BLESSE("ruler"),
  contestation: BLESSE("ruler"),
  refus_de_l_impot: BLESSE("ruler"),
  complot_decouvert: BLESSE("ruler"),
  mutinerie: BLESSE("ruler"),
  greve: BLESSE(),
  garde_sans_solde: BLESSE(),
  grenier_vide: BLESSE("famine"),
  disette: BLESSE("famine"),
  famine: BLESSE("famine"),
  epidemie: BLESSE(),
  trone: BLESSE("succession"),
  execution_publique: SERT(),
  levee: SERT(),
  foire: SERT(),
  pacte: SERT(),
};

/** V4-379 — ce que fait au pouvoir d'une ville un genre de nouvelle arrivée chez lui. */
export const effetSurLePouvoir = (genre: string) => (CHEZ_LUI[genre] ?? RIEN).pouvoir;

/** Qui une nouvelle sert ou blesse, vu de la ville où on l'entend. */
export function interetDeLaNouvelle(genre: string, cityId: string, p: Pick<ParoleDIci, "memeEtat" | "perdues" | "gagnees">): InteretDuFait {
  if (genre === GENRE_DE_LA_DEFAITE) return p.perdues.has(cityId) ? BLESSE("defeat") : p.gagnees.has(cityId) ? SERT() : RIEN;
  return p.memeEtat.has(cityId) ? (CHEZ_LUI[genre] ?? RIEN) : RIEN;
}

const estTu = (i: InteretDuFait, p: Pick<ParoleDIci, "interdits">): boolean => i.sujet !== null && p.interdits.includes(i.sujet);

/** Combien de fois son délai de route met une nouvelle : le double quand le pouvoir la tait (choix maison). */
export const retardDuTu = (genre: string, cityId: string, p: ParoleDIci | null | undefined): number => (p && estTu(interetDeLaNouvelle(genre, cityId, p), p) ? FACTEUR_DU_TU : 1);

// ——— Par quelle voix ————————————————————————————————————————————————————————

/** Ce qu'un prêche relève d'ailleurs : les malheurs, où il lit un signe. */
const POUR_LE_PRECHE: ReadonlySet<string> = new Set(["famine", "disette", "epidemie", "incendie", "guerre", GENRE_DE_LA_DEFAITE]);

const contexte = (p: ParoleDIci, confiance: boolean): ContexteDeLaVoix => ({ regime: p.regime, interdits: p.interdits, foiLesee: p.foiLesee, confiance });

/** Le poids de chaque voix pour cette nouvelle ; zéro : elle ne la dit pas. */
function poidsDeLaVoix(v: Voix, genre: string, i: InteretDuFait, p: ParoleDIci): number {
  if (biaisDeLaVoix(v, i, contexte(p, false)) === "silent") return 0;
  const tu = estTu(i, p);
  switch (v) {
    case "market":
      return 4;
    case "pedlars":
      return 3;
    // Le crieur ne dit que les affaires du pouvoir, et le théâtre que ce qui le flatte.
    case "crier":
      return p.regime.proclamation !== "none" && i.pouvoir !== "none" ? 4 : 0;
    case "stage":
      return p.regime.proclamation === "official_story" && i.pouvoir === "serves" ? 1 : 0;
    case "letters":
      return tu ? 0 : 1;
    case "sermon":
      return !tu && POUR_LE_PRECHE.has(genre) ? 1 : 0;
    // Un mur ne parle que de sa ville (`placardsDIci`).
    case "placards":
      return 0;
  }
}

/** Le biais d'une voix, sans tournure officielle pour ce qui ne regarde pas le pouvoir d'ici. */
function biaisIci(v: Voix, i: InteretDuFait, p: ParoleDIci, confiance = false) {
  const b = biaisDeLaVoix(v, i, contexte(p, confiance));
  return b === "official" && i.pouvoir === "none" ? "plain" : b;
}

/**
 * La voix par laquelle une nouvelle arrive ici, à graine fixe, et la version
 * qu'elle en rend à qui n'a la confiance de personne.
 */
export function voixDeLaNouvelle(p: ParoleDIci, n: { id: string; genre: string; cityId: string; sauts: number | null }): VersionParLaVoix {
  const interet = interetDeLaNouvelle(n.genre, n.cityId, p);
  const poids = p.voix.map((v) => ({ voix: v.voix, poids: poidsDeLaVoix(v.voix, n.genre, interet, p) }));
  const total = poids.reduce((s, x) => s + x.poids, 0);
  let reste = deriveSeed(0, "voix", n.id, p.cityId) % total;
  const voix = poids.find((x) => (reste -= x.poids) < 0)!.voix;
  const loin = voix === "letters" ? { version: "fidele" as const, corrigeeApres: 0 } : versionDeLaNouvelle(n.id, p.cityId, n.sauts);
  return { voix, biais: biaisIci(voix, interet, p), version: loin.version, corrigeeApres: loin.corrigeeApres, interet };
}

/** Une correction ne passe que par une voix qui dit vrai : rien là où tout est officiel ou tu. */
export const seCorrigeIci = (p: ParoleDIci, d: Pick<VersionParLaVoix, "interet">): boolean => p.voix.some((v) => (v.voix === "market" || v.voix === "pedlars") && biaisIci(v.voix, d.interet, p) === "plain");

/** Ce qu'on ne dirait qu'à qui a la confiance : la version officielle d'une chose qui blesse le pouvoir. */
export const cacheLeVrai = (d: Pick<VersionParLaVoix, "biais" | "interet">): boolean => d.biais === "official" && d.interet.pouvoir === "wounds";

// ——— Les conquêtes récentes ————————————————————————————————————————————————

export interface DefaiteRecente {
  siteId: string;
  an: number;
  perd: string;
  gagne: string;
  /** Le nom de l'État qui la tient désormais. */
  vainqueur: string;
}
/** Au plus tant par ville : les plus récentes. */
export const DEFAITES_GARDEES = 6;

/** Les villes passées d'un État à un autre depuis `depuis` (compris), au résumé de l'histoire. */
export function defaitesRecentes(resume: HistorySummary | null | undefined, depuis: number): DefaiteRecente[] {
  if (!resume) return [];
  const noms = new Map(resume.states.map((e) => [e[0], e[1]]));
  return resume.towns
    .flatMap((brut): DefaiteRecente[] => {
      const { siteId, masters, ruinedYear } = villeDuResume(brut);
      const [avant, apres] = masters.slice(-2);
      if (!avant?.[1] || !apres?.[1] || avant[1] === apres[1] || apres[0] < depuis || ruinedYear !== null || !noms.has(apres[1])) return [];
      return [{ siteId, an: apres[0], perd: avant[1], gagne: apres[1], vainqueur: noms.get(apres[1])! }];
    })
    .sort((a, b) => b.an - a.an || (a.siteId < b.siteId ? -1 : 1));
}

/** Le jour de jeu où une conquête de l'an `an` s'apprend ici : l'année se joue à son terme, puis la route ; `null` : la carte ou le calendrier ne le dit pas. */
export function jourDeLaDefaite(d: { an: number; cityId: string }, delais: DelaisDeNouvelles | undefined, retard: number): number | null {
  const heures = delais?.heures[d.cityId];
  if (!delais?.annee || heures === undefined || heures === null) return null;
  const { an, premierJour, longueur } = delais.annee;
  return premierJour - (an - (d.an + 1)) * longueur + Math.ceil((heures * retard) / 24);
}

// ——— Les groupes d'ici usent des voix (§9.7) ———————————————————————————————

export interface VoixDUnGroupe {
  id: string;
  voix: "placards" | "sermon" | "stage";
  genre: "contestation" | "fete";
  phrase: string;
}

/**
 * Ce que les groupes de la ville font dire, cette semaine : un groupe lésé
 * placarde dès le deuxième degré (la supplique) là où l'on sait lire, une foi
 * lésée prêche contre, un pouvoir au récit officiel paie la fête du jour. Un
 * placard ou un prêche revient au plus une fois par saison pour la même cause.
 */
export function voixDesGroupes(p: ParoleDIci, ville: SettlementBlockData, t: { semaine: number; fete: string | null }): VoixDUnGroupe[] {
  const saison = Math.floor(t.semaine / 13);
  const tient = (v: Voix) => p.voix.some((x) => x.voix === v);
  const griefs = (ville.history_present?.politics?.contests ?? []).flatMap((c): VoixDUnGroupe[] => {
    const cause = c.degree < SUPPLIQUE ? null : direLaCause(c);
    if (cause === null) return [];
    const id = `${c.since}:${c.group}:${saison}`;
    if (c.group.startsWith("faith:") && tient("sermon")) return [{ id: `preche:${id}`, voix: "sermon", genre: "contestation", phrase: cause }];
    return tient("placards") ? [{ id: `placard:${id}`, voix: "placards", genre: "contestation", phrase: cause }] : [];
  });
  const fete = t.fete !== null && p.regime.proclamation === "official_story" ? [{ id: `fete-du-pouvoir:${t.semaine}`, voix: "stage" as const, genre: "fete" as const, phrase: t.fete }] : [];
  return [...griefs, ...fete];
}

// ——— Dire (§9.7) ———————————————————————————————————————————————————————————

/** Le sujet que touche une nouvelle, si on le tait ici ; `null` : on peut la dire. */
export function sujetTuIci(p: ParoleDIci | null | undefined, n: { key: string; cityId: string }): SujetInterdit | null {
  if (!p) return null;
  const i = interetDeLaNouvelle(n.key, n.cityId, p);
  return estTu(i, p) ? i.sujet : null;
}

/** Les chances d'être dénoncé quand personne n'est de confiance, par cran de surveillance. */
const DENONCE = [0, 0.5, 1] as const;

/**
 * La chance, de 0 à 1, d'être dénoncé pour avoir dit cela : nulle si le sujet
 * est permis, sinon le cran de surveillance fois la part de qui écoute sans lui
 * faire confiance. Une lettre ne se paie que là où on les ouvre.
 */
export function risqueDeDire(p: ParoleDIci, sujet: SujetInterdit | null, voix: Voix, mefiants: number): number {
  if (sujet === null || !p.interdits.includes(sujet)) return 0;
  if (voix === "letters" && p.regime.watch !== "opened_letters") return 0;
  return DENONCE[SURVEILLANCES.indexOf(p.regime.watch)]! * (voix === "letters" ? 1 : Math.min(1, Math.max(0, mefiants)));
}

// ——— La renommée du personnage, sous ce pouvoir (§9.6) ————————————————————

export const LIENS_AU_POUVOIR = ["serves", "feared", "none"] as const;
export type LienAuPouvoir = (typeof LIENS_AU_POUVOIR)[number];

/** Ce que le pouvoir d'ici pense du personnage : une affaire chez lui le fait craindre, un service rendu chez lui le fait crier. */
export const lienAuPouvoir = (p: { recherche: boolean; aServi: boolean }): LienAuPouvoir => (p.recherche ? "feared" : p.aServi ? "serves" : "none");

/** La vitesse de sa renommée, en fois le délai des routes : le pouvoir la crie, ou la tait. */
export const RETARD_DE_LA_RENOMMEE: Readonly<Record<LienAuPouvoir, number>> = { serves: 0.5, feared: FACTEUR_DU_TU, none: 1 };
