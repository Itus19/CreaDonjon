import type { PersonalityPoleKey, WorldviewPoleKey } from "../psyche/keys";
import { eteindre, type Wrong, type WrongKind } from "./wrongs";
import { cleDeLaCible } from "./germination";
import type { IntrigueEvent, IntrigueState, ResolvedEffect } from "./progress";
import type { IntrigueTemplate } from "./template";

/**
 * V4-237 (specs/intrigues.md §15.3 et §15.4) — Comment une histoire née d'un
 * acte du personnage vient à lui, et ce qu'il peut y répondre.
 *
 * Une intrigue de suite qui vise le personnage joué ne se dénoue jamais hors
 * de sa présence : personne ne meurt d'une vengeance réglée sur le papier.
 * Ses étapes d'approche sont des faits du moteur donnés à raconter (on pose
 * des questions, on le suit, une lettre) ; à l'étape où l'on vient à lui (la
 * « face »), elle s'arrête et l'attend. Le serveur fait alors entrer le
 * porteur dans la scène ; la réponse du personnage, lue dans sa phrase, est
 * notée sur l'intrigue, et le prochain passage du moteur la dénoue ici.
 *
 * Les phrases sont celles du moteur : elles servent telles quelles au cran
 * « sans récit » (V4-225), et ne nomment jamais qui se cache derrière une
 * approche (règle 5) ; seule la face nomme le porteur, puisqu'il est là.
 *
 * Module PUR.
 */

export const GESTES_DE_REPONSE = ["reparer", "avouer", "mentir", "refuser", "attaquer", "fuir"] as const;
export type GesteDeReponse = (typeof GESTES_DE_REPONSE)[number];

/**
 * - `embuscade` : la vengeance frappe ; le combat s'ouvre aussitôt ;
 * - `demande` : on lui demande réparation (le prix du sang) ;
 * - `jugement` : la plainte arrive au tribunal, une amende est demandée ;
 * - `chantage` : le témoin veut être payé pour se taire ;
 * - `affront` : on le prend à partie en public (les représailles).
 */
export const SORTES_DE_FACE = ["embuscade", "demande", "jugement", "chantage", "affront"] as const;
export type SorteDeFace = (typeof SORTES_DE_FACE)[number];

export type Approche =
  | { kind: "signe"; fait: string }
  /** Un test de Perception passive, choisi par le moteur (ADR 0104) : le fait n'est dit que s'il le passe. */
  | { kind: "filature"; dd: number; fait: string }
  | { kind: "face"; sorte: SorteDeFace };

/**
 * Les étapes d'approche des cinq gabarits de suite, quand leur cible est le
 * personnage. Une étape absente ne se voit pas de lui (on rumine, on s'arme) ;
 * ses indices restent posés comme d'habitude.
 */
export const APPROCHES: Readonly<Record<string, Readonly<Record<string, Approche>>>> = {
  vengeance_de_sang: {
    renseigner: { kind: "signe", fait: "Quelqu'un pose des questions sur vous en ville, avec insistance : où vous logez, d'où vous venez." },
    epier: { kind: "filature", dd: 14, fait: "Depuis quelques rues, la même silhouette marche dans vos pas : on vous suit." },
    embuscade: { kind: "face", sorte: "embuscade" },
  },
  represailles: {
    preparer: { kind: "signe", fait: "Des regards se détournent sur votre passage : quelqu'un vous en veut, et ne s'en cache plus." },
    coup: { kind: "face", sorte: "affront" },
  },
  plainte_devant_la_justice: {
    plainte: { kind: "signe", fait: "Une convocation à votre nom est clouée à la porte du tribunal : une plainte a été déposée contre vous." },
    temoins: { kind: "signe", fait: "En ville, on ne parle que du procès qui vous attend ; des témoins ont été entendus." },
    jugement: { kind: "face", sorte: "jugement" },
  },
  prix_du_sang: {
    demande: { kind: "face", sorte: "demande" },
  },
  chantage_du_temoin: {
    lettre: { kind: "signe", fait: "Une lettre sans signature vous attend : quelqu'un sait ce que vous avez fait, et le fera savoir." },
    premier_paiement: { kind: "face", sorte: "chantage" },
  },
};

/** L'approche de l'étape en cours d'une intrigue, ou `null`. */
export function approcheDeLEtape(state: IntrigueState, template: IntrigueTemplate): Approche | null {
  const stage = template.stages[state.stage];
  return stage ? (APPROCHES[template.key]?.[stage.key] ?? null) : null;
}

/** L'intrigue de suite vise-t-elle le personnage joué ? */
export function visePersonnage(state: IntrigueState, template: IntrigueTemplate, joueurId: string | null): boolean {
  if (!joueurId || !template.follows || !APPROCHES[template.key]) return false;
  return state.roles[cleDeLaCible(template)] === joueurId;
}

/** Le fait d'une étape d'approche, tel que le personnage le perçoit ; `null` s'il ne perçoit rien (une filature qu'il ne remarque pas). */
export function faitDApproche(approche: Approche, perceptionPassive: number | null): string | null {
  if (approche.kind === "signe") return approche.fait;
  if (approche.kind === "filature") return perceptionPassive !== null && perceptionPassive >= approche.dd ? approche.fait : null;
  return null;
}

// ——— La face : ce qu'on lui dit (§15.3) ———

const CE_QU_IL_A_FAIT: Readonly<Partial<Record<WrongKind, (victime: string) => string>>> = {
  death: (v) => `la mort de ${v}`,
  injury: (v) => `les coups portés à ${v}`,
  theft: (v) => `ce qui a été pris à ${v}`,
  betrayal: (v) => `la trahison de ${v}`,
  dispossession: (v) => `ce qui revenait à ${v}`,
  humiliation: (v) => `l'affront fait à ${v}`,
};

/** Ce que le personnage a fait, dit par celui qui vient le lui reprocher. */
export function ceQuIlAFait(kind: WrongKind, victime: string): string {
  return CE_QU_IL_A_FAIT[kind]?.(victime) ?? `le tort fait à ${victime}`;
}

/**
 * La phrase du moteur quand le porteur vient à lui. `prix` : déjà écrit
 * (« 365 po »), pour la demande, le jugement et le chantage.
 */
export function faitDeLaFace(sorte: SorteDeFace, p: { porteur: string; tort: Pick<Wrong, "kind">; victime: string; prix: string | null }): string {
  const quoi = ceQuIlAFait(p.tort.kind, p.victime);
  switch (sorte) {
    case "embuscade":
      return `${p.porteur} surgit, arme au poing : c'est pour ${quoi}.`;
    case "demande":
      return `${p.porteur} vient à vous et demande réparation pour ${quoi} : ${p.prix ?? "un dédommagement"}. Payer, avouer, mentir ou refuser.`;
    case "jugement":
      return `Au tribunal, ${p.porteur} vous accuse de ${quoi}. L'amende demandée est de ${p.prix ?? "un dédommagement"} : payer, avouer, mentir ou refuser.`;
    case "chantage":
      return `${p.porteur} sait, pour ${quoi}. Son silence coûte ${p.prix ?? "une somme"} : payer ou refuser.`;
    case "affront":
      return `${p.porteur} vous prend à partie devant tout le monde pour ${quoi}. Réparer, avouer, mentir ou refuser.`;
  }
}

// ——— La réponse du personnage (§15.4) ———

/** Ce que le moteur lit du porteur pour juger une réponse. */
export interface PorteurDeLaFace {
  id: string;
  motive: string | null;
  poles: Partial<Record<PersonalityPoleKey, number>>;
  /** Ses convictions (bloc `worldview`), quand il en a. */
  valeurs?: Partial<Record<WorldviewPoleKey, number>>;
}

/** Au-delà de cette clémence, un aveu suffit (§13.3). */
export const CLEMENCE = 30;

/**
 * Le porteur pardonne-t-il un aveu ? Sa clémence (`mercy_justice`) quand on
 * connaît ses convictions (sur une fiche, la miséricorde est du côté négatif) ; sinon, son empathie (`empathy_hardness`), même seuil.
 */
export function pardonneLAveu(porteur: PorteurDeLaFace): boolean {
  const justice = porteur.valeurs?.mercy_justice;
  return (justice === undefined ? (porteur.poles.empathy_hardness ?? 0) : -justice) > CLEMENCE;
}
/** Au-dessous de ce pôle de dureté (`empathy_hardness`), une mort ne se rachète pas (§13.2). */
const DURETE = -30;

/**
 * Le porteur accepte-t-il qu'on répare ? Celui qui demande réparation
 * l'accepte toujours (c'est sa demande). Les autres la refusent pour une mort
 * quand ils sont durs ou veulent vengeance ; le maître chanteur prend l'argent.
 */
export function accepteLaReparation(sorte: SorteDeFace, porteur: PorteurDeLaFace, tort: Pick<Wrong, "kind">): boolean {
  if (sorte === "demande" || sorte === "chantage") return true;
  if (sorte === "embuscade") return false;
  if (tort.kind !== "death") return true;
  return (porteur.poles.empathy_hardness ?? 0) >= DURETE && porteur.motive !== "revenge";
}

/** Les gestes qui veulent dire quelque chose devant cette face : on ne ment pas à qui a la preuve. */
export function gesteRecevable(sorte: SorteDeFace, geste: GesteDeReponse): GesteDeReponse {
  if (sorte === "chantage" && (geste === "mentir" || geste === "avouer")) return "refuser";
  return geste;
}

/** Combien de fois il peut se dérober avant que la fuite ne compte comme un refus. */
export const DEROBADES = 2;

export interface DenouementDeLaFace {
  state: IntrigueState;
  events: IntrigueEvent[];
  /**
   * Le tort d'origine après la réponse, quand elle le change hors du
   * dénouement ordinaire (`apresLeDenouement`) : réparé, un porteur qui
   * entre dans `knownBy` ou en sort. `null` : rien de plus.
   */
  tort: Wrong | null;
  /** Le fait du moteur, à raconter. */
  fait: string;
}

const finir = (state: IntrigueState, kind: "succeeded" | "thwarted", effects: ResolvedEffect[], week: number): { state: IntrigueState; events: IntrigueEvent[] } => {
  const { face: _f, ...reste } = state;
  void _f;
  return { state: { ...reste, status: kind, endedWeek: week }, events: [{ week, kind, stageKey: null, effects, clues: [] }] };
};

/** Les effets d'une issue, moins ce qui frapperait le personnage hors de la scène : une geôle, un bien ruiné sur le papier. */
function sansLePersonnage(effects: readonly ResolvedEffect[], pcId: string): ResolvedEffect[] {
  return effects.filter((e) => !(e.kind === "state" && e.person === pcId) && !(e.kind === "wrong" && e.victim === pcId));
}

const avecSavoir = (tort: Wrong, ids: readonly string[]): Wrong => ({ ...tort, knownBy: [...new Set([...tort.knownBy, ...ids])].filter((id) => id !== tort.authorId).slice(0, 12) });

/**
 * Dénoue la réponse que le personnage a donnée à la face (`state.face.answer`).
 *
 * - **attaquer** : le combat l'a remplacée ; l'intrigue est jouée (contrecarrée,
 *   sans effet : ce que le combat fait s'écrit par ses hauts faits).
 * - **fuir** : elle l'attend ; à la deuxième dérobade, c'est un refus.
 * - **réparer** : payé et accepté, le tort est réparé, l'intrigue aboutit sans
 *   rien qui frappe le personnage ; refusé, elle échoue et le tort reste.
 * - **avouer** : le porteur sait ; s'il est clément, cela suffit (réparé) ;
 *   sinon il demande toujours (la face reste).
 * - **mentir** : réussi, le porteur doute et repart chercher, moitié moins
 *   sûr ; raté, c'est un refus.
 * - **refuser** : la demande échoue (le tort s'alourdit, `apresLeDenouement`) ;
 *   le jugement passe sans lui (la plainte n'aboutit pas ; la loi vient avec
 *   V4-47) ; le maître chanteur parle (les porteurs savent) ; l'affront est
 *   rendu (l'issue des représailles).
 *
 * `porteurs` : ceux qui portent le tort, pour le maître chanteur qui parle.
 */
export function denouerLaFace(
  state: IntrigueState,
  template: IntrigueTemplate,
  tort: Wrong | null,
  ctx: { semaine: number; pcId: string; porteur: PorteurDeLaFace; porteurs?: readonly string[]; resolve: (outcome: "success" | "failure") => ResolvedEffect[] },
): DenouementDeLaFace | null {
  const face = state.face;
  const approche = approcheDeLEtape(state, template);
  if (!face?.answer || approche?.kind !== "face") return null;
  const sorte = approche.sorte;
  const week = ctx.semaine;
  let geste = gesteRecevable(sorte, face.answer.geste);
  const sansReponse: IntrigueState = { ...state, face: { since: face.since, ...(face.tries ? { tries: face.tries } : {}) } };

  if (geste === "fuir") {
    const tries = (face.tries ?? 0) + 1;
    if (tries < DEROBADES) return { state: { ...state, face: { since: face.since, tries } }, events: [], tort: null, fait: "Vous vous dérobez : on vous attendra." };
    geste = "refuser";
  }
  if (geste === "mentir" && !face.answer.reussi) geste = "refuser";

  switch (geste) {
    case "attaquer": {
      const f = finir(state, "thwarted", [], week);
      return { ...f, tort: null, fait: "L'affaire se règle par les armes." };
    }
    case "reparer": {
      if (!face.answer.paye) {
        const f = finir(state, "thwarted", [], week);
        return { ...f, tort: null, fait: "On refuse votre argent : ce tort-là ne s'achète pas." };
      }
      const f = finir(state, "succeeded", sansLePersonnage(ctx.resolve("success"), ctx.pcId), week);
      // Le maître chanteur payé n'a rien réparé : il s'est tu, pour l'instant.
      if (sorte === "chantage") return { ...f, tort: null, fait: "Vous payez : le silence est acheté, pour l'instant." };
      return { ...f, tort: tort ? eteindre(tort, "repaired", week) : null, fait: "Vous payez réparation : l'affaire est close." };
    }
    case "avouer": {
      const su = tort ? avecSavoir(tort, [ctx.porteur.id]) : null;
      if (pardonneLAveu(ctx.porteur)) {
        const f = finir(state, "succeeded", sansLePersonnage(ctx.resolve("success"), ctx.pcId), week);
        return { ...f, tort: su ? eteindre(su, "repaired", week) : null, fait: "Vous avouez. Un long silence, puis on vous pardonne : l'affaire est close." };
      }
      return { state: sansReponse, events: [], tort: su, fait: "Vous avouez. On vous écoute, mais on exige toujours réparation." };
    }
    case "mentir": {
      const cle = cleDeLaCible(template);
      const { face: _f, ...reste } = state;
      void _f;
      const cherche: IntrigueState = { ...reste, roles: { ...state.roles, [cle]: null }, stage: 0, stageEndsWeek: week + 1, seeking: { since: week, malus: true } };
      const doute = tort ? { ...tort, knownBy: tort.knownBy.filter((id) => id !== ctx.porteur.id) } : null;
      return { state: cherche, events: [], tort: doute, fait: "Vous niez, avec aplomb : on hésite, puis on s'éloigne. Pour l'instant." };
    }
    default: {
      // Refuser.
      if (sorte === "affront") {
        const f = finir(state, "succeeded", ctx.resolve("success"), week);
        return { ...f, tort: null, fait: "Vous refusez : l'affront vous est rendu, devant tout le monde." };
      }
      if (sorte === "chantage") {
        const f = finir(state, "thwarted", [], week);
        return { ...f, tort: tort ? avecSavoir(tort, ctx.porteurs ?? []) : null, fait: "Vous refusez de payer : ce que vous avez fait se sait, à présent." };
      }
      if (sorte === "jugement") {
        const f = finir(state, "thwarted", [], week);
        return { ...f, tort: null, fait: "Vous ne reconnaissez pas ce tribunal : l'affaire reste pendante, et la rancune avec elle." };
      }
      const f = finir(state, "thwarted", ctx.resolve("failure"), week);
      return { ...f, tort: null, fait: "Vous refusez : on repart les mains vides, et la rancune s'alourdit." };
    }
  }
}

// ——— La phrase du personnage (§15.4) ———

const ATTAQUER = /\b(j'attaque|on attaque|nous attaquons|je frappe|je d[eé]gaine|je tire (mon|ma|l')|je charge|je bande mon arc|je lance un sort|je le tue|je la tue|je l'abats)\b/;
const MENTIR = /\b(je mens|je nie|je d[eé]mens|je pr[eé]tends|je jure que ce n'[eé]tait pas moi)\b|\bce n'(est|[eé]tait) pas moi\b|\bje n'y suis pour rien\b|\bje n'ai rien fait\b|\bvous vous trompez de personne\b/;
const AVOUER = /\bj'(avoue|admets|assume)\b|\bje (confesse|reconnais|plaide coupable)\b|\bc'[eé]tait moi\b|\bc'est moi qui\b/;
const REPARER = /\b(je|on|nous) (paie|paye|payons|verse|versons|r[eé]pare|d[eé]dommage|rembourse|indemnise|donne|tends?)\b|\bje (lui|leur) (tends|donne|verse|remets)\b|\bj'(accepte|indemnise)\b|\bje m'acquitte\b/;
const FUIR = /\b(je fuis|je m'enfuis|je prends la fuite|je m'en vais|je pars|je quitte la ville|je tourne les talons|je m'esquive|je file)\b/;
const REFUSER = /\b(je refuse|on refuse|nous refusons|jamais|je ne (paierai|donnerai|verserai) rien|je l'ignore|je les ignore|allez au diable)\b|^non\b/;

/**
 * Ce que le personnage répond à la face, lu dans sa phrase ; `null` : rien de
 * tout cela, la face attend. Même manière que la réponse au racket des
 * brigands (`reponseAuRacket`) : une liste fermée de tournures, sans tirage.
 */
export function reponseALaFace(texte: string): GesteDeReponse | null {
  const t = texte.toLowerCase().replace(/[’]/g, "'").replace(/[«»"“”]/g, " ").trim();
  if (ATTAQUER.test(t)) return "attaquer";
  if (MENTIR.test(t)) return "mentir";
  if (AVOUER.test(t)) return "avouer";
  if (REPARER.test(t)) return "reparer";
  if (FUIR.test(t)) return "fuir";
  if (REFUSER.test(t)) return "refuser";
  return null;
}

/** Le porteur d'une face, lu dans le vivier de la ville (un inconnu : sans pôle ni motif). */
export function porteurDeLaFace(vivier: { people: readonly { id: string; motive: string | null; poles: PorteurDeLaFace["poles"]; valeurs?: PorteurDeLaFace["valeurs"] }[] }, id: string): PorteurDeLaFace {
  const x = vivier.people.find((p) => p.id === id);
  return { id, motive: x?.motive ?? null, poles: x?.poles ?? {}, ...(x?.valeurs ? { valeurs: x.valeurs } : {}) };
}

/**
 * Le DD d'un mensonge au porteur : sa Perspicacité passive d'habitant
 * ordinaire (10, Sagesse moyenne), plus 2 parce qu'il est venu sûr de lui.
 */
export const DD_DU_MENSONGE = 12;
