import { DE_LA_FAMILLE } from "../../economie/familles";
import { nomDuCorps } from "../corps";
import { direLePacte, PHRASE_DE_LA_FIN } from "../pactes";
import { direLaContestationEnCours, direLeRegimeDIci } from "../politiqueEnVille";
import { phraseDuTrone, phraseDuTrouble } from "../succession";
import type { HistorySummary } from "../../schemas/blocks/historySummary";
import { etatDuResume, villeDuResume } from "../../schemas/blocks/historySummary";
import type { TextBlockData } from "../../schemas/blocks/text";
import type { TimelineEntry } from "../../schemas/blocks/timeline";
import { phrasesDesUsages, usagesDeLIntime, usagesMarquants } from "../intime";
import { phraseDesMoeurs } from "../moeurs";
import { origineDeLaTrace, TRACES } from "../reponses";
import type { AbstractWorld } from "../world";
import { marqueEnMots } from "../violenceEnVille";
import { phraseDeLEdit } from "../../economie/politiques";
import { editsDuResume, marquesDuResume, politiqueDuResume, presentDe, presentPourLaVille, tracesDuResume, troneDuResume } from "./present";

/**
 * V3.2-194 (spec §7.3, lignes directrices) — la section « Histoire » d'une
 * page de ville ou d'État : une liste datée, construite depuis le résumé
 * compact (V3.2-193) et la frise déjà tamisée, par une fonction pure. Rien ne
 * se recalcule depuis le journal. La section s'écrit une fois, à la naissance
 * de la page, en bloc `text` titré « Histoire » dont chaque paragraphe est
 * réservé au MJ (règle 5) : la personne qui joue ne la reçoit jamais.
 */

export type SujetHistoire = { kind: "ville"; siteId: string } | { kind: "etat"; stateId: string };

export interface LigneHistoire {
  year: number;
  text: string;
}

/** Au plus tant de lignes : une section se lit d'un coup d'œil. */
export const LIGNES_MAX = 60;

const FLEAUX: Record<string, string> = {
  epidemic: "Épidémie",
  famine: "Famine",
  flood: "Crue",
  storm: "Tempête",
  earthquake: "Séisme",
  fire: "Incendie",
  locusts: "Sauterelles",
  eruption: "Éruption",
  land_ruined: "Terres à bout",
  magic_disaster: "Un sortilège qui tourne mal",
};

const CHUTES: Record<string, string> = {
  conquete: "Chute : ses dernières villes sont conquises.",
  effondrement: "Chute : le royaume se défait.",
  annexion: "Chute : il est rattaché à son suzerain.",
  union: "Fin : sa couronne rejoint celle d'une maison alliée.",
  reglement: "Chute : ses villes se partagent entre ses voisins.",
};

/** Les identifiants qu'une entrée de frise de l'histoire cite (`history:war:120:s-1+s-2` cite `s-1` et `s-2`). */
function citeDans(entry: TimelineEntry, id: string): boolean {
  if (!entry.id.startsWith("history:")) return false;
  return entry.id.split(/[:+>]/).includes(id);
}

/** V3.2-194 — les entrées de la frise du monde qui citent un État ou une ville : la frise propre d'un royaume disparu. */
export function entreesQuiCitent(frise: readonly TimelineEntry[], id: string): TimelineEntry[] {
  return frise.filter((e) => citeDans(e, id));
}

/** V4-35 — les mœurs d'une ville au présent, en mots, et celles dont son peuple le plus nombreux est parti quand elles ne se ressemblent plus. */
function moeursDeLaVille(resume: HistorySummary, siteId: string, peuples: ReadonlyArray<readonly [string, number]>): string | null {
  const mores = resume.present?.mores;
  const ici = mores?.towns.find((t) => t[0] === siteId)?.[1];
  if (!mores || !ici) return null;
  const phrase = phraseDesMoeurs(ici);
  const premier = [...peuples].sort((a, b) => b[1] - a[1])[0]?.[0];
  const origine = mores.peoples.find((p) => p[0] === premier)?.[1];
  const avant = origine ? phraseDesMoeurs(origine) : null;
  if (phrase === null) return avant ? `Une ville aux mœurs mesurées, née d'une société ${avant}.` : null;
  return avant && avant !== phrase ? `Une ville ${phrase}, née d'une société ${avant}.` : `Une ville ${phrase}.`;
}

export function histoireDe(sujet: SujetHistoire, resume: HistorySummary, frise: readonly TimelineEntry[], world: AbstractWorld): LigneHistoire[] {
  const nomsEtats = new Map(resume.states.map((e) => [e[0], e[1]]));
  for (const s of world.states) if (!nomsEtats.has(s.id)) nomsEtats.set(s.id, s.name);
  const nomsVilles = new Map([...world.sites, ...(world.freeSites ?? [])].map((s) => [s.id, s.name]));
  const etat = (id: string | null) => (id === null ? null : (nomsEtats.get(id) ?? id));
  const ville = (id: string) => nomsVilles.get(id) ?? id;

  const lignes: LigneHistoire[] = [];
  const annees = new Set<number>();
  const id = sujet.kind === "ville" ? sujet.siteId : sujet.stateId;
  // La frise d'abord : ses titres disent comment (un siège, un traité) ; le résumé comble ce qu'elle n'a pas gardé.
  const deLaFrise = frise.filter((e) => citeDans(e, id) && !e.id.startsWith("history:founding:") && !e.id.startsWith("history:house:"));
  for (const e of deLaFrise) {
    lignes.push({ year: e.date.year, text: e.title });
    annees.add(e.date.year);
  }

  if (sujet.kind === "ville") {
    const v = resume.towns.map(villeDuResume).find((t) => t.siteId === sujet.siteId);
    if (v) {
      if (v.foundedYear !== null) {
        const premier = etat(v.masters[0]?.[1] ?? null);
        const ne = world.cultures.find((c) => c.cradleSiteId === v.siteId);
        // V5-81 : un berceau est plus vieux que la chronique ; son année n'est que celle où elle commence.
        const origine = ne ? `Déjà là avant la mémoire : berceau du peuple ${ne.name}` : "Fondation";
        lignes.push({ year: v.foundedYear, text: premier ? `${origine}, sous ${premier}.` : `${origine}.` });
      }
      v.masters.forEach(([annee, maitre], k) => {
        if (k === 0 || annees.has(annee)) return;
        const nom = etat(maitre);
        lignes.push({ year: annee, text: nom ? `Passe à ${nom}.` : "Devient une ville libre." });
      });
      if (v.peakYear !== null && v.peakPopulation > 0) lignes.push({ year: v.peakYear, text: `Sa population culmine : ${v.peakPopulation.toLocaleString("fr-FR")} âmes.` });
      for (const f of v.scourges) {
        const nom = FLEAUX[f.kind];
        if (nom && !annees.has(f.year)) lignes.push({ year: f.year, text: `${nom}.` });
      }
      if (v.ruinedYear !== null) lignes.push({ year: v.ruinedYear, text: "La ville est désertée." });
      if (v.refoundedYear !== null) lignes.push({ year: v.refoundedYear, text: "La ville est refondée." });
      // V4-37 : ses noms d'avant, dans la langue de qui la tenait, sauf si la frise dit déjà ce changement (un autre fait de la même année ne le dit pas).
      for (const [site, annee, nom] of resume.oldNames ?? []) if (site === v.siteId && !lignes.some((l) => l.year === annee && l.text.startsWith(`${nom} devient `))) lignes.push({ year: annee, text: `Jusque-là, la ville s'appelait ${nom}.` });
      // V4-50 : les violences qui l'ont marquée, sobrement, si la frise ne les dit pas déjà.
      for (const m of marquesDuResume(resume, v.siteId)) if (!annees.has(m.year)) lignes.push({ year: m.year, text: `${marqueEnMots(m)}.` });
      const moeurs = moeursDeLaVille(resume, v.siteId, v.peoples);
      if (moeurs) lignes.push({ year: resume.presentYear, text: moeurs });
      // V4-49 : ce que l'on y admet des unions, quand cela frappe.
      const usages = usagesDeLIntime({ intimates: resume.present?.intimates?.find((t) => t[0] === v.siteId)?.[1], mores: resume.present?.mores?.towns.find((t) => t[0] === v.siteId)?.[1], traces: tracesDuResume(resume, v.siteId) ?? [] });
      const marquants = usages === null ? [] : phrasesDesUsages(usages, usagesMarquants(usages));
      if (marquants.length > 0) lignes.push({ year: resume.presentYear, text: marquants.join(" ") });
      // V4-277 : les lois qu'on y conteste.
      for (const c of politiqueDuResume(resume, v.masters.at(-1)?.[1], v.siteId)?.contests ?? []) {
        const dit = direLaContestationEnCours(c);
        if (dit) lignes.push({ year: resume.presentYear, text: dit });
      }
      // V4-279 : les corps de plusieurs pays qui y ont leur siège ou une maison.
      for (const [genre, siege, maisons, depuis] of resume.present?.bodies ?? []) {
        if (!maisons.includes(v.siteId)) continue;
        const nom = nomDuCorps(genre, ville(siege));
        lignes.push({ year: resume.presentYear, text: siege === v.siteId ? `${nom} y a son siège (depuis ${depuis}).` : `${nom} y tient une maison.` });
      }
      // V4-36 : ce qu'elle garde de ses crises.
      for (const x of tracesDuResume(resume, v.siteId) ?? []) lignes.push({ year: resume.presentYear, text: `${TRACES[x.key].nom} (${origineDeLaTrace(x)}).` });
    }
  } else {
    const e = resume.states.map(etatDuResume).find((s) => s.stateId === sujet.stateId);
    if (e) {
      const capitale = e.capitals[0];
      if (e.bornYear !== null) lignes.push({ year: e.bornYear, text: capitale ? `Naissance, capitale ${ville(capitale[1])}.` : "Naissance." });
      e.capitals.forEach(([annee, site], k) => {
        if (k > 0 && !annees.has(annee)) lignes.push({ year: annee, text: `La capitale passe à ${ville(site)}.` });
      });
      if (e.peakYear !== null && e.peakTowns > 0) lignes.push({ year: e.peakYear, text: `Plus grande étendue : ${e.peakTowns} villes.` });
      if (e.endYear !== null && !annees.has(e.endYear)) lignes.push({ year: e.endYear, text: CHUTES[e.endCause ?? ""] ?? "Chute." });
      // V4-35 : la capitale donne le ton du royaume, tant qu'il vit.
      const siege = e.endYear === null ? e.capitals.at(-1)?.[1] : undefined;
      const mores = resume.present?.mores?.towns.find((t) => t[0] === siege)?.[1];
      const phrase = mores ? phraseDesMoeurs(mores) : null;
      if (siege !== undefined && phrase) lignes.push({ year: resume.presentYear, text: `Sa capitale, ${ville(siege)}, est ${phrase}.` });
      // V4-44 : comment on y monte sur le trône, et ce qui s'y passe.
      const trone = e.endYear === null ? troneDuResume(resume, e.stateId) : null;
      if (trone) lignes.push({ year: resume.presentYear, text: [phraseDuTrone(trone), phraseDuTrouble(trone)].filter((x) => x !== null).join(" ") });
      // V4-277 : qui fait la loi, qui a voix, et ce qu'on y conteste, ville par ville.
      const auSiege = siege === undefined ? null : presentDe(siege, resume);
      const regime = auSiege && direLeRegimeDIci(presentPourLaVille(auSiege));
      if (regime) lignes.push({ year: resume.presentYear, text: regime });
      if (e.endYear === null) {
        for (const r of resume.present?.regimes ?? []) {
          if (r[0] !== e.stateId) continue;
          for (const [site, group, name, law, degree, since] of r[3]) {
            const dit = direLaContestationEnCours({ group, name, law, degree, since });
            if (dit) lignes.push({ year: resume.presentYear, text: `À ${ville(site)}, ${dit[0]!.toLowerCase()}${dit.slice(1)}` });
          }
        }
      }
      // V4-279 : ce qui le lie à d'autres États, ou ce qui se noue contre lui.
      if (e.endYear === null) {
        for (const [genre, membres, contre, depuis] of resume.present?.pacts ?? []) {
          if (!membres.includes(e.stateId) && contre !== e.stateId) continue;
          lignes.push({ year: resume.presentYear, text: `${direLePacte(genre, membres.map((x) => etat(x) ?? x), etat(contre))} (depuis ${depuis}).` });
        }
      }
      // V4-279 : les ligues dont il est, et la compagnie qui tient sa charte.
      if (e.endYear === null) for (const [genre, siteDuSiege, , depuis, , etats] of resume.present?.bodies ?? []) if (etats.includes(e.stateId)) lignes.push({ year: resume.presentYear, text: `${nomDuCorps(genre, ville(siteDuSiege))}${etats.length > 1 ? `, avec ${etats.filter((x) => x !== e.stateId).map((x) => etat(x) ?? x).join(", ")}` : ""} (depuis ${depuis}).` });
      // V4-279 : ce qu'on lui livre ou qu'il livre, et les convois qui n'arrivent plus.
      if (e.endYear === null) {
        for (const [famille, acheteur, vendeur, , depuis] of resume.present?.supplies ?? []) {
          if (acheteur === e.stateId || vendeur === e.stateId) lignes.push({ year: resume.presentYear, text: `${direLePacte("supply", [etat(acheteur) ?? acheteur, etat(vendeur) ?? vendeur], null, famille)} (depuis ${depuis}).` });
        }
        for (const [famille, acheteur, vendeur, , annee, raison] of resume.present?.brokenSupplies ?? []) {
          if (acheteur === e.stateId) lignes.push({ year: resume.presentYear, text: `${etat(vendeur) ?? vendeur} ne livre plus ${DE_LA_FAMILLE[famille][1]} depuis ${annee} : ${PHRASE_DE_LA_FIN[raison][0]!.toLowerCase()}${PHRASE_DE_LA_FIN[raison].slice(1)}` });
        }
      }
      // V4-87 : ce qu'il règle du commerce.
      if (e.endYear === null) for (const p of editsDuResume(resume, e.stateId)) lignes.push({ year: resume.presentYear, text: phraseDeLEdit(p) });
      // V4-36 : ses lois, celles que sa capitale tient.
      const lois = siege === undefined ? [] : (tracesDuResume(resume, siege) ?? []).filter((x) => TRACES[x.key].loi);
      if (lois.length > 0) lignes.push({ year: resume.presentYear, text: `Ses lois : ${lois.map((x) => `${TRACES[x.key].nom.toLowerCase()} (${origineDeLaTrace(x)})`).join(", ")}.` });
    }
  }

  // Une ligne par fait : même année, même texte, une fois.
  const vus = new Set<string>();
  const uniques = lignes
    .filter((l) => {
      const cle = `${l.year}|${l.text}`;
      if (vus.has(cle)) return false;
      vus.add(cle);
      return true;
    })
    .sort((a, b) => a.year - b.year);
  if (uniques.length <= LIGNES_MAX) return uniques;
  // Trop long : les fins de règne partent d'abord, puis les plus anciennes lignes.
  const sansRegnes = uniques.filter((l) => !/^Fin du .* règne/.test(l.text));
  return sansRegnes.slice(-LIGNES_MAX);
}

/** Le titre du bloc de la section : celui qu'un humain donnerait (le type `text` ne présuppose pas de rôle). */
export const TITRE_HISTOIRE = "Histoire";

/** La section en bloc `text` : un paragraphe par ligne, chacun réservé au MJ, l'année en gras. */
export function blocHistoire(lignes: readonly LigneHistoire[]): TextBlockData {
  return {
    __v: 1,
    dropCap: false,
    segments: lignes.map((l, k) => ({
      id: `histoire-${k + 1}`,
      blockType: "paragraph" as const,
      visibility: { level: "gm" as const, scopeId: null },
      align: "left" as const,
      content: [
        { t: "text" as const, v: `An ${l.year}`, marks: ["bold" as const] },
        { t: "text" as const, v: ` : ${l.text}` },
      ],
    })),
  };
}

/**
 * V3.2-196 — après le présent : les lignes nouvelles de la section d'une
 * page déjà née, tirées des entrées de frise d'une absence ou d'une année de
 * jeu qui citent sa ville ou son État.
 */
export function lignesDesEntrees(entrees: readonly TimelineEntry[], id: string): LigneHistoire[] {
  return entrees
    .filter((e) => citeDans(e, id) && !e.id.startsWith("history:founding:") && !e.id.startsWith("history:house:"))
    .map((e) => ({ year: e.date.year, text: e.title }))
    .sort((a, b) => a.year - b.year);
}

function texteDuSegment(segment: TextBlockData["segments"][number]): string {
  const contenu = (segment as { content?: unknown }).content;
  return Array.isArray(contenu) ? contenu.map((c) => (typeof (c as { v?: unknown }).v === "string" ? (c as { v: string }).v : "")).join("") : "";
}

/** V4-22 — les lignes datées d'une section « Histoire » déjà écrite ; un paragraphe ajouté à la main sans année n'en est pas une. */
export function lignesDuBloc(data: TextBlockData): LigneHistoire[] {
  return data.segments.flatMap((s) => {
    const lu = /^An (-?\d+) : (.+)$/.exec(texteDuSegment(s));
    return lu ? [{ year: Number(lu[1]), text: lu[2]! }] : [];
  });
}

/**
 * Ajoute des lignes à la fin d'une section « Histoire » (réservées au MJ, comme
 * les autres) ; une ligne déjà écrite (même année, même texte) ne revient pas.
 * Rend `null` s'il n'y a rien à ajouter.
 */
export function ajouterAuBlocHistoire(data: TextBlockData, lignes: readonly LigneHistoire[]): TextBlockData | null {
  const deja = new Set(data.segments.map(texteDuSegment));
  const ids = new Set(data.segments.map((s) => s.id));
  const nouvelles = blocHistoire(lignes).segments.filter((s) => !deja.has(texteDuSegment(s)));
  if (nouvelles.length === 0) return null;
  let k = data.segments.length;
  const renumerotees = nouvelles.map((s) => {
    let id = `histoire-${++k}`;
    while (ids.has(id)) id = `histoire-${++k}`;
    ids.add(id);
    return { ...s, id };
  });
  return { ...data, segments: [...data.segments, ...renumerotees] };
}
