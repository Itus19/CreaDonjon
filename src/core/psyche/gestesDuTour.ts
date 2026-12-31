import { npcNomme } from "../ai/npcAddressed";
import type { DeedGravity, DeedKind } from "../reputation/natures";
import { NATURES } from "../reputation/natures";
import type { Skill } from "../rules/abilities";
import { RESSENTIS_PAR_TOUR, type RessentiPropose } from "./ressentiDuGeste";
import {
  ENTREPRENDRE_FR,
  GESTES_FR,
  MOTS_SACRES_FR,
  OBJET_PAR_DEFAUT_FR,
  PAS_ENCORE_FR,
  SOINS_CONSTATES_FR,
  type EffetDeGeste,
  type GesteDuPersonnage,
  type TermeDeGeste,
} from "@/src/i18n/gestesFr";

/**
 * V4-23 (ADR 0148, point 8) — Les gestes du personnage, lus par le moteur.
 *
 * « Je lui rends sa bourse », « je l'insulte » : un lexique fermé reconnaît le
 * geste, la phrase dit envers qui, le jet du tour en décide l'issue, et la
 * table dit ce que ça change chez la personne qui l'a vu. L'IA n'y est pour rien.
 *
 * Prudent par choix : un geste ignoré vaut mieux qu'un geste inventé. Ne se
 * lisent ni une négation, ni une hypothèse, ni une question, ni une parole
 * citée, ni un geste fait par quelqu'un d'autre, ni un geste sans destinataire
 * sûr. Module PUR.
 */

export interface GesteLu<G extends string = GesteDuPersonnage> {
  geste: G;
  /** Ce que la phrase dit rendre, offrir ou voler, à la deuxième personne (« sa bourse »). */
  objet: string | null;
  /** Où commence la suite du verbe, et où finit la proposition, dans la phrase. */
  debut: number;
  fin: number;
  /** Un pronom désigne la personne (« lui », « l' ») ; `plusieurs` : « leur », « les ». */
  pronom: "un" | "plusieurs" | null;
}

/** La même phrase sans accents ni majuscules, caractère pour caractère : une position vaut dans les deux. */
export function aPlat(phrase: string): string {
  return Array.from(phrase, (c) => {
    if (c === "’") return "'";
    const nu = c.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
    return nu.length === c.length ? nu : c;
  }).join("");
}

export const vide = (s: string) => " ".repeat(s.length);
/** Ce qui est dit n'est pas fait : les paroles citées s'effacent, sans décaler le reste. */
export const sansParoles = (s: string) => s.replace(/«[^»]*(?:»|$)|“[^”]*(?:”|$)|"[^"]*(?:"|$)/g, vide).replace(/ ?:[^]*$/u, vide);

const echapper = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Un mot du lexique, suivi d'autre chose qu'une lettre (une élision finale colle au mot suivant). */
const mot = (x: string) => `${echapper(x)}${x.endsWith("'") ? "" : "(?![\\p{L}-])"}`;
export const alternative = (mots: readonly string[]) => [...mots].sort((a, b) => b.length - a.length).map(mot).join("|");

export const CLITIQUES = "(?:(?:le|la|les|lui|leur|y|en)\\s+|l'\\s*)*";
const AVANT_JE = "(?:^|[^\\p{L}'])";
export const JE = new RegExp(`${AVANT_JE}(?:je\\s+|j'\\s*)`, "u");
export const PAS_ENCORE = new RegExp(`${AVANT_JE}(?:${PAS_ENCORE_FR.map(echapper).join("|")})\\s*$`, "u");
export const AUTRE_SUJET = /^(?:il|elle|on|tu|nous|vous|ils|elles|qui|que|qu'|ce|c')(?![\p{L}-])/u;
export const ENTREPRENDRE = `(?:${ENTREPRENDRE_FR.map(echapper).join("|")})\\s*`;

const DETERMINANT = /^(?:\s*)((?:le|la|les|un|une|des|du|sa|son|ses|ma|mon|mes|leur|leurs|cette|ce|cet|ces|toutes?|tous)\s+|l'\s*)/u;
/** Ce qui ferme le groupe : « sa bourse | à Bram », « la bague | de Mira » reste « la bague ». */
const FIN_D_OBJET = /\s+(?:a|au|aux|de|du|des|d'|avec|sans|pour|sur|sous|dans|en|et|devant|discretement|vers|qui|que|tout|toute|apres|avant|par)(?:\s|$)|\s+[dq]'/u;
const A_LA_DEUXIEME: Record<string, string> = { ma: "ta", mon: "ton", mes: "tes" };

function objetDe(suite: string, plate: string): string | null {
  const det = DETERMINANT.exec(plate);
  if (!det) return null;
  const debut = det[0].length - det[1]!.length;
  const reste = plate.slice(det[0].length);
  const stop = FIN_D_OBJET.exec(reste);
  const nom = suite.slice(det[0].length, det[0].length + (stop ? stop.index : reste.length)).trim();
  if (nom === "" || nom.split(/\s+/).length > 4) return null;
  const d = suite.slice(debut, det[0].length);
  return `${A_LA_DEUXIEME[d.trim().toLowerCase()] ? `${A_LA_DEUXIEME[d.trim().toLowerCase()]} ` : d.toLowerCase()}${nom}`.slice(0, 80);
}

function pronomDe(clitiques: string, suite: string, sorte: "indirect" | "tous"): GesteLu["pronom"] {
  const c = clitiques.split(/\s+|(?<=')/u);
  if (c.includes("lui")) return "un";
  if (c.includes("leur")) return "plusieurs";
  if (sorte === "tous") {
    if (c.some((x) => x === "le" || x === "la" || x === "l'")) return "un";
    if (c.includes("les")) return "plusieurs";
  }
  if (/^\s*(?:(?:au|le) \p{L}+ )?(?:a|de|d'|sur|contre)\s*(?:lui|elle)(?![\p{L}-])/u.test(suite)) return "un";
  if (/^\s*(?:a|de|d'|sur|contre)\s*(?:eux|elles)(?![\p{L}-])/u.test(suite)) return "plusieurs";
  return null;
}

/** Un lexique fermé : pour chaque geste, ses termes et le pronom qui désigne la personne. */
export type LexiqueDeGestes<G extends string> = Readonly<Record<G, { termes: readonly TermeDeGeste[]; pronom: "indirect" | "tous" }>>;

/** V4-388 : la même lecture prudente pour plusieurs lexiques, celui des gestes ordinaires et celui de l'intime. */
export function lecteurDeGestes<G extends string>(lexique: LexiqueDeGestes<G>): (phrase: string) => GesteLu<G>[] {
  const formes = (cle: "present" | "infinitif") => {
    const par = new Map((Object.keys(lexique) as G[]).flatMap((geste) => lexique[geste].termes.map((terme) => [terme[cle], { geste, terme }] as const)));
    return { regle: alternative([...par.keys()]), par };
  };
  const present = formes("present");
  const infinitif = formes("infinitif");
  return (phrase) =>
    lire(phrase, {
      lexique,
      present: present.par,
      infinitif: infinitif.par,
      // « (je) lui rends » ; « (je) vais lui rendre ». Rien d'autre que des pronoms entre « je » et le verbe : « ne » l'arrête.
      verbe: new RegExp(`^(?:(?<c1>${CLITIQUES})(?<present>${present.regle})|${ENTREPRENDRE}(?<c2>${CLITIQUES})(?<infinitif>${infinitif.regle}))`, "u"),
      // « Rendre sa bourse à Bram », en tête de phrase.
      verbeNu: new RegExp(`^(?<c2>${CLITIQUES})(?<infinitif>${infinitif.regle})`, "u"),
    });
}

interface Lecteur<G extends string> {
  lexique: LexiqueDeGestes<G>;
  present: ReadonlyMap<string, { geste: G; terme: TermeDeGeste }>;
  infinitif: ReadonlyMap<string, { geste: G; terme: TermeDeGeste }>;
  verbe: RegExp;
  verbeNu: RegExp;
}

function lire<G extends string>(phrase: string, l: Lecteur<G>): GesteLu<G>[] {
  const originale = phrase.normalize("NFC");
  const plate = sansParoles(aPlat(originale));
  const lus: GesteLu<G>[] = [];
  for (const p of plate.matchAll(/[^.!?;…\n]+[.!?;…\n]*/gu)) {
    // Une question ne fait rien.
    if (p[0].includes("?")) continue;
    let je = false;
    let premiere = true;
    for (const m of p[0].matchAll(/(?:(?!,|\s(?:et|puis|mais|ou)\s)[^])+/gu)) {
      const brut = m[0].replace(/^\s+(?:et|puis|mais|ou)\s+/u, vide);
      const segment = brut.replace(/^\s*(?:(?:alors|ensuite|puis|enfin|et)\s+)+/u, vide);
      const base = p.index + m.index;
      const sujet = JE.exec(segment);
      let corps = segment.length - segment.trimStart().length;
      if (sujet) {
        const avant = segment.slice(0, sujet.index + (/^[^\p{L}]/u.test(sujet[0]) ? 1 : 0));
        je = !PAS_ENCORE.test(avant);
        corps = sujet.index + sujet[0].length;
      } else if (AUTRE_SUJET.test(segment.trimStart())) je = false;
      const corpsTexte = segment.slice(corps);
      const v = je ? l.verbe.exec(corpsTexte) : premiere ? l.verbeNu.exec(corpsTexte) : null;
      if (!je && v) je = true;
      premiere = false;
      if (!v) continue;
      const { c1, present, c2, infinitif } = v.groups!;
      const forme = present !== undefined ? l.present.get(present) : l.infinitif.get(infinitif!);
      if (!forme) continue;
      const suite = corpsTexte.slice(v[0].length);
      const { geste, terme } = forme;
      if (terme.sauf?.some((x) => suite.trimStart().startsWith(x))) continue;
      if (terme.sacre && !new RegExp(`(?<!\\p{L})(?:${alternative(MOTS_SACRES_FR)})`, "u").test(suite)) continue;
      const debut = base + corps + v[0].length;
      if (lus.some((x) => x.geste === geste)) continue;
      lus.push({ geste, objet: objetDe(originale.slice(debut, debut + suite.length), suite), debut, fin: debut + suite.length, pronom: pronomDe(c1 ?? c2 ?? "", suite, l.lexique[geste].pronom) });
    }
  }
  return lus.slice(0, 2);
}

/** Les gestes qu'annonce la phrase, dans l'ordre ; deux au plus. */
export const lireLesGestes = lecteurDeGestes(GESTES_FR);

export type IssueDuJet = "reussi" | "rate" | null;

export interface TemoinDuGeste {
  id: string;
  /** Ses noms possibles pour le personnage : le vrai, le surnom, celui de l'esquisse. */
  noms: readonly string[];
  /** Une fiche du wiki : seule une personne à fiche retient un ressenti. */
  fiche: boolean;
  /** En état de voir et d'entendre. */
  eveille: boolean;
  /** Retenu, ligoté, empoigné. */
  entrave: boolean;
  /** À terre, assommé, rendu ou en fuite. */
  vaincu: boolean;
}

export interface SituationDuGeste {
  phrase: string;
  /** Les gens de la pièce, personnage exclu. */
  presents: readonly TemoinDuGeste[];
  /** Les dernières phrases de la personne qui joue, la plus récente d'abord : « je l'insulte » reprend qui elle nommait. */
  precedentes: readonly string[];
  /** Le jet du tour, s'il y en a eu un. */
  jet: { skill: string | null; issue: IssueDuJet; cibleId: string | null } | null;
  /** Le personnage vient de donner un objet de son sac, et à qui il l'a donné s'il l'a nommé. */
  don: boolean;
  enCombat: boolean;
  /** Les points de vie rendus à quelqu'un pendant ce tour. */
  soins: readonly { id: string; de: number }[];
}

export interface GesteDuTour {
  cle: GesteDuPersonnage | "soin";
  /** V4-24 — envers qui. Vide pour un geste sans destinataire. */
  cibles: string[];
  ressentis: RessentiPropose[];
  hautFait: { kind: DeedKind; gravity: DeedGravity; victimId: string | null; victimLabel: string | null } | null;
  /** Bienveillant et redit à l'identique, il ne compte qu'une fois : au serveur de relire les souvenirs. */
  uneFois: boolean;
}

function viser(g: GesteLu, s: SituationDuGeste): string[] {
  const nomme = quiEstNomme(g, s);
  if (nomme) return [nomme];
  if (GESTES_FR[g.geste].test && s.jet?.cibleId && s.presents.some((p) => p.id === s.jet!.cibleId)) return [s.jet.cibleId];
  // Qui s'excuse le fait devant quelqu'un ; tout autre geste sans nom ni pronom vise peut-être une chose.
  if (g.pronom === null && g.geste !== "excuser" && !(g.geste === "offrir" && s.don)) return [];
  return parLePronom(g, s);
}

type Regard = Pick<SituationDuGeste, "phrase" | "precedentes"> & { presents: readonly Pick<TemoinDuGeste, "id" | "noms">[] };
const nomsDe = (s: Regard) => s.presents.flatMap((p) => p.noms.map((name) => ({ id: p.id, name })));

/** La personne que la suite du verbe nomme ; `null` : personne. */
export const quiEstNomme = (g: Pick<GesteLu, "debut" | "fin">, s: Regard): string | null => npcNomme(s.phrase.normalize("NFC").slice(g.debut, g.fin), nomsDe(s));

/** Qui reprend « lui », « les » : la dernière personne nommée, sinon la seule qui soit là. */
export function parLePronom(g: Pick<GesteLu, "debut" | "pronom">, s: Regard): string[] {
  if (g.pronom === "plusieurs") return s.presents.map((p) => p.id);
  for (const avant of [s.phrase.normalize("NFC").slice(0, g.debut), ...s.precedentes]) {
    const dernier = dernierNomme(avant, nomsDe(s));
    if (dernier) return [dernier];
  }
  return s.presents.length === 1 ? [s.presents[0]!.id] : [];
}

/** La dernière personne présente que nomme ce texte : c'est elle que reprend un pronom. */
function dernierNomme(texte: string, noms: { id: string; name: string }[]): string | null {
  let dernier: string | null = null;
  const mots = [...texte.matchAll(/[\p{L}\p{N}-]+/gu)];
  for (const m of mots) dernier = npcNomme(m[0], noms) ?? dernier;
  return dernier;
}

function effetDe(g: GesteLu, s: SituationDuGeste): EffetDeGeste | null {
  const regle = GESTES_FR[g.geste];
  if (regle.exige === "don" && !s.don) return null;
  // Le jet n'a décidé de ce geste que s'il portait sur la même compétence.
  const issue = regle.test && s.jet?.skill === regle.test ? s.jet.issue : null;
  return (issue === "reussi" ? regle.reussi : issue === "rate" ? regle.rate : regle.sansJet) ?? null;
}

/** V4-274 — ce que le personnage vient de prendre à quelqu'un sans être vu : personne ne s'en souvient, mais la chose manque. */
export function derobesDuTour(s: SituationDuGeste): { id: string; objet: string | null }[] {
  return lireLesGestes(s.phrase)
    .filter((g) => (g.geste === "voler" || g.geste === "escroquer") && s.jet?.skill === GESTES_FR[g.geste].test && s.jet?.issue === "reussi")
    .flatMap((g) => viser(g, s).slice(0, 1).map((id) => ({ id, objet: g.objet })));
}

/** Ce que les gestes du tour changent chez ceux qui les ont vus. */
export function gestesDuTour(s: SituationDuGeste): GesteDuTour[] {
  const parId = new Map(s.presents.map((p) => [p.id, p]));
  const ressentisDe = (e: EffetDeGeste, cause: string, qui: readonly TemoinDuGeste[]): RessentiPropose[] =>
    qui.filter((p) => p.fiche && p.eveille).flatMap((p) => e.ressentis.map((r) => ({ npcId: p.id, axis: r.axis, toward: r.toward, weight: r.weight, cause })));
  const hautFaitDe = (e: EffetDeGeste, p: TemoinDuGeste | null): GesteDuTour["hautFait"] =>
    e.hautFait ? { kind: e.hautFait.kind, gravity: e.hautFait.gravity ?? NATURES[e.hautFait.kind].gravite, victimId: p?.fiche ? p.id : null, victimLabel: p ? (p.noms[0] ?? null) : null } : null;

  const out: GesteDuTour[] = [];
  const soignes = new Set<string>();
  for (const soin of s.soins) {
    const p = parId.get(soin.id);
    if (!p || soignes.has(p.id)) continue;
    soignes.add(p.id);
    const e: EffetDeGeste = soin.de <= 0 ? SOINS_CONSTATES_FR.releve : SOINS_CONSTATES_FR.soigne;
    out.push({ cle: "soin", cibles: [p.id], ressentis: ressentisDe(e, e.cause, [p]), hautFait: hautFaitDe(e, p), uneFois: false });
  }

  for (const g of lireLesGestes(s.phrase)) {
    const regle = GESTES_FR[g.geste];
    const effet = effetDe(g, s);
    if (!effet) continue;
    const cause = effet.cause.replace("{objet}", g.objet ?? OBJET_PAR_DEFAUT_FR[g.geste] ?? "");
    if (regle.sansCible) {
      const temoins = s.presents.filter((p) => p.fiche && p.eveille);
      out.push({ cle: g.geste, cibles: [], ressentis: ressentisDe(effet, cause, temoins), hautFait: hautFaitDe(effet, null), uneFois: false });
      continue;
    }
    const cibles = viser(g, s)
      .map((id) => parId.get(id))
      .filter((p): p is TemoinDuGeste => p !== undefined)
      .filter((p) => (regle.exige === "vaincu" ? p.vaincu : true) && !(g.geste === "soigner" && soignes.has(p.id)));
    if (cibles.length === 0) continue;
    const seul = cibles.length === 1 ? cibles[0]! : null;
    const retenu = regle.hautFaitSi === "combat" ? s.enCombat : regle.hautFaitSi === "entrave" ? cibles.some((p) => p.entrave) : true;
    out.push({ cle: g.geste, cibles: cibles.map((p) => p.id), ressentis: ressentisDe(effet, cause, cibles), hautFait: retenu ? hautFaitDe(effet, seul) : null, uneFois: regle.bienveillant === true });
  }
  // Le plafond du tour vaut pour l'ensemble (`RESSENTIS_PAR_TOUR`) ; les premiers dits passent d'abord.
  let reste = RESSENTIS_PAR_TOUR;
  return out
    .map((x) => {
      const ressentis = x.ressentis.slice(0, reste);
      reste -= ressentis.length;
      return { ...x, ressentis };
    })
    .filter((x) => x.ressentis.length > 0 || x.hautFait !== null);
}

/** Faut-il lire la scène ? La phrase annonce un geste, ou quelqu'un a repris des forces. */
export const unGesteALire = (phrase: string, soins: number): boolean => soins > 0 || lireLesGestes(phrase).length > 0;

/**
 * L'issue d'un tour pour la compétence jetée : le jet encaissé, ou la réussite
 * et l'échec sans dé. Le détail vient du journal (`ResolvedTurnRecord.detail`).
 */
export function jetDuTour(detail: Record<string, unknown>, phrase: string): SituationDuGeste["jet"] {
  const intent = detail.intent as { kind?: unknown; action_id?: unknown; target_id?: unknown } | undefined;
  const check = detail.check as { verdict?: unknown } | null | undefined;
  const cible = typeof intent?.target_id === "string" ? intent.target_id.replace(/^(?:entity|sketch):/, "") : null;
  if (intent?.kind === "skill_check" && typeof intent.action_id === "string") {
    return { skill: intent.action_id, issue: check?.verdict === "success" ? "reussi" : check?.verdict === "fail" ? "rate" : null, cibleId: cible };
  }
  // Sans dé, la compétence n'est plus dans le détail : c'est celle du geste que la phrase annonce.
  const sansDe = detail.resolution === "sans_jet_automatique" || detail.resolution === "sans_jet_evidente" || detail.resolution === "sans_jet_joueur" ? "reussi" : detail.resolution === "sans_jet_echec_automatique" || detail.resolution === "sans_jet_refus" ? "rate" : null;
  if (!sansDe) return null;
  const skill: Skill | undefined = lireLesGestes(phrase).map((g) => GESTES_FR[g.geste].test).find((x) => x !== undefined);
  return skill ? { skill, issue: sansDe, cibleId: cible } : null;
}
