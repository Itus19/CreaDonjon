import { SeededRng } from "../../dice/rng";
import { etatDuResume, villeDuResume, type HistorySummary } from "../../schemas/blocks/historySummary";
import type { TextBlockData } from "../../schemas/blocks/text";
import type { TimelineEntry } from "../../schemas/blocks/timeline";
import { ageAdulte, especesDuMonde, facteurDeVie, VIE_DE_REFERENCE } from "../longevite";
import { decisionDuFait, mobileDe, type Mobile } from "../mobiles";
import { deriveSeed } from "../seed";
import { ambitionDe, RAISONS, graineDuSiege, polesDe, siegeDuResume, type Ambition, type GenreDeSiege, type SiegeTenu } from "../sieges";
import type { AbstractWorld } from "../world";
import type { LigneHistoire } from "./histoire";
import { DECISION_FR, lignesDuMobile, phraseDuCaractere } from "@/src/i18n/mobilesFr";
import { givenName } from "./noms";
import { foisDuResume } from "./present";
import { histoireDeFigure, type FigureDuResume } from "./pagesDesFigures";

/**
 * V4-362 (spec §33.2 bis) — la vie d'une figure, remontée à rebours depuis les
 * faits : sa naissance, une jeunesse marquée par ce que sa ville a vraiment
 * vécu, une union, son siège, sa fin. C'est une explication, pas une cause :
 * elle ne contredit jamais l'histoire, puisqu'elle n'en lit que les faits.
 * Rien n'est gardé : la même vie se recalcule. Module PUR.
 */

export interface MondeDesVies {
  world: AbstractWorld;
  resume: HistorySummary;
}

/** Le siège que la figure tenait : celui que l'histoire a gardé, sinon (un monde d'avant ce ticket) celui que son fait laisse lire, avec les mœurs d'aujourd'hui. */
export function siegeDeLaFigure(f: FigureDuResume, { world, resume }: MondeDesVies): SiegeTenu | null {
  const garde = resume.seats?.find((s) => s[0] === f.id);
  if (garde) return siegeDuResume(garde);
  if (resume.seats) return null;
  const [fait = "", annee = "", ...reste] = f.events[0]!.split(":");
  const genre: GenreDeSiege | null = fait === "band" ? "band" : fait === "schism" ? "faith" : f.stateId === null ? null : f.role === "general" ? "command" : f.role === "fondateur" || fait === "state_birth" ? "throne" : null;
  if (genre === null) return null;
  const id = genre === "band" || genre === "faith" ? reste.join(":") : f.stateId!;
  const mores = f.siteId === null ? null : resume.present?.mores?.towns.find((t) => t[0] === f.siteId)?.[1];
  return { genre, id, rang: 0, prise: Number(annee), acces: "founding", defaite: null, union: null, poles: polesDe(graineDuSiege(world.seed, genre, `${id}:${annee}`, 0), (mores ?? []).map((x) => x / 10)) };
}

export const ambitionDuSiege = (graineDuMonde: number, s: SiegeTenu): Ambition => ambitionDe(graineDuSiege(graineDuMonde, s.genre, s.id, s.rang), s.genre, s.poles, s.defaite !== null);

export interface FaitExplique {
  eventId: string;
  annee: number;
  mobile: Mobile;
}

/** Pourquoi elle a fait ce que l'histoire dit d'elle ; vide pour un fait que personne ne décide, ou pour le camp vaincu. */
export function mobilesDeLaFigure(f: FigureDuResume, siege: SiegeTenu, { world, resume }: MondeDesVies): FaitExplique[] {
  const ambition = ambitionDuSiege(world.seed, siege);
  const espece = f.cultureId === null ? undefined : especesDuMonde(world).get(f.cultureId);
  return f.events.flatMap((eventId) => {
    const decision = eventId.split(":").length > 3 && eventId.startsWith("war_end:") ? null : decisionDuFait(eventId, f.role);
    if (decision === null) return [];
    const annee = Number(eventId.split(":")[1]);
    // V4-268 : la raison que l'histoire a gardée, quand cette personne a vraiment décidé.
    const notee = resume.decided?.find(([id]) => id === eventId)?.[1];
    return [{ eventId, annee, mobile: mobileDe({ graine: world.seed, eventId, annee, aujourdhui: resume.presentYear, decision, siege, ambition, facteurDeVie: facteurDeVie(espece), ...(notee === undefined ? {} : { notee: RAISONS[notee]! }) }) }];
  });
}

const FLEAU: Readonly<Record<string, string>> = { epidemic: "une épidémie", famine: "une famine", flood: "une crue", storm: "une tempête", earthquake: "un séisme", fire: "un incendie", locusts: "des sauterelles", eruption: "une éruption", land_ruined: "une terre à bout", magic_disaster: "un sortilège qui tourne mal" };
/** Au plus tant de souvenirs d'enfance : les premiers marquent le plus. */
const SOUVENIRS_MAX = 2;

const PRISE: Record<GenreDeSiege, string> = {
  throne: "Cette personne monte sur le trône",
  heir: "On reconnaît cette personne pour héritière",
  band: "Cette personne prend la route, et des gens la suivent",
  faith: "Cette personne commence à prêcher",
  house: "Cette personne prend la tête de sa maison",
  institution: "Cette personne prend la tête de son institution",
  body: "Cette personne prend la tête de son ordre",
  command: "On lui confie le commandement des armes",
};
const PAR: Record<SiegeTenu["acces"], string> = { founding: "", succession: "", usurpation: ", par la force, et chasse la maison qui régnait", election: ", choisie devant une autre maison" };

export function vieDeFigure(f: FigureDuResume, siege: SiegeTenu, m: MondeDesVies, frise: readonly TimelineEntry[]): LigneHistoire[] {
  const { world, resume } = m;
  const rng = new SeededRng(deriveSeed(graineDuSiege(world.seed, siege.genre, siege.id, siege.rang), "vie"));
  const espece = f.cultureId === null ? undefined : especesDuMonde(world).get(f.cultureId);
  const rythme = facteurDeVie(espece);
  const adulte = f.birthYear + (espece?.adult ?? ageAdulte(VIE_DE_REFERENCE));
  const fin = f.deathYear ?? resume.presentYear;
  const langue = resume.tongues?.find(([id]) => id === f.cultureId)?.[1] ?? null;
  const nomDe = (id: string) => world.sites.find((s) => s.id === id)?.name ?? resume.ruins.find((r) => r[0] === id)?.[1] ?? null;
  const etatDe = (id: string) => resume.states.find((e) => e[0] === id)?.[1] ?? world.states.find((s) => s.id === id)?.name ?? null;

  // Sa ville d'enfance : la capitale d'alors pour qui règne, celle de son fait pour les autres.
  const etat = siege.genre === "throne" && siege.rang > 1 ? resume.states.find((e) => e[0] === siege.id) : undefined;
  const natale = (etat ? etatDuResume(etat).capitals.filter(([a]) => a <= f.birthYear).at(-1)?.[1] : undefined) ?? f.siteId;
  const ville = natale === null ? undefined : resume.towns.find((v) => v[0] === natale);
  const passe = ville && villeDuResume(ville);
  const nomDeLaVille = natale === null ? null : nomDe(natale);
  const nee = passe && passe.foundedYear !== null && passe.foundedYear <= f.birthYear && nomDeLaVille !== null;

  const [un, deux] = [givenName(rng, langue), givenName(rng, langue)];
  const fratrie = rng.nextInt(5);
  const lignes: LigneHistoire[] = [
    { year: f.birthYear, text: `Naissance${nee ? ` à ${nomDeLaVille}` : ""}${f.houseName ? `, dans la maison ${f.houseName}` : ""}, de ${un} et ${deux}, ${fratrie === 0 ? "sans frère ni sœur" : `parmi ${fratrie + 1} enfants`}.` },
  ];

  if (nee) {
    const enfance = (y: number) => y >= f.birthYear + Math.round(4 * rythme) && y < Math.min(adulte + 1, siege.prise);
    const [force = 0, , , siens = 0] = siege.poles;
    const souvenirs = [
      ...passe.masters.slice(1).filter(([y]) => enfance(y)).map(([y]) => ({ y, quoi: `${nomDeLaVille} change de maître`, reste: force > 0 ? "le goût des armes" : "l'horreur des armes" })),
      ...passe.scourges.filter((x) => enfance(x.year) && FLEAU[x.kind]).map((x) => ({ y: x.year, quoi: `${FLEAU[x.kind]!.charAt(0).toUpperCase()}${FLEAU[x.kind]!.slice(1)} frappe ${nomDeLaVille}`.replace(/^(Des .*) frappe /, "$1 frappent "), reste: siens >= 0 ? "l'habitude de partager" : "l'habitude de ne compter sur personne" })),
    ].sort((a, b) => a.y - b.y);
    for (const s of souvenirs.slice(0, SOUVENIRS_MAX)) lignes.push({ year: s.y, text: `${s.quoi}. À ${s.y - f.birthYear} ans, on en garde ${s.reste}.` });
  }

  if (siege.union && siege.union.annee >= adulte && siege.union.annee <= fin) {
    lignes.push({ year: siege.union.annee, text: `Union avec la maison qui règne sur ${etatDe(siege.union.etat) ?? "un royaume voisin"}.` });
  } else if (!siege.union && rng.nextInt(5) > 0) {
    const y = adulte + Math.round(rng.nextInt(15) * rythme);
    if (y < fin) lignes.push({ year: y, text: `Union avec ${givenName(rng, langue)}.` });
  }

  lignes.push({ year: siege.prise, text: `${PRISE[siege.genre]}${PAR[siege.acces]}.${siege.defaite !== null && siege.defaite < siege.prise ? ` La défaite de l'an ${siege.defaite} est encore dans toutes les têtes.` : ""}` });

  // Ses faits et sa mort, tels que la page les disait déjà.
  lignes.push(...histoireDeFigure(f, frise).slice(1));
  return lignes.map((l, k) => ({ l, k })).sort((a, b) => a.l.year - b.l.year || a.k - b.k).map((x) => x.l);
}

/** Le bloc « Son caractère, ses raisons » de sa page : réservé au MJ, paragraphe par paragraphe (règle 5). */
export function blocDuCaractere(f: FigureDuResume, siege: SiegeTenu, m: MondeDesVies, frise: readonly TimelineEntry[]): TextBlockData {
  const parId = new Map(frise.map((e) => [e.id, e.title]));
  const dieu = f.siteId === null ? null : (foisDuResume(m.resume, f.siteId)[0]?.doctrine?.gods[0]?.[0] ?? null);
  const paragraphes: { titre: string | null; texte: string }[] = [{ titre: null, texte: phraseDuCaractere(siege.poles, ambitionDuSiege(m.world.seed, siege)) }];
  for (const { eventId, annee, mobile } of mobilesDeLaFigure(f, siege, m)) {
    const [genre = "", , ...sujet] = eventId.split(":");
    const titre = parId.get(`history:${eventId}`) ?? (genre === "founding" ? parId.get(`history:founding:${sujet.join(":")}`) : undefined) ?? DECISION_FR[mobile.decision];
    paragraphes.push({ titre: `An ${annee}, ${titre}`, texte: lignesDuMobile(mobile, { annee, dieu }).map((l) => l.texte).join(" ") });
  }
  return {
    __v: 1,
    dropCap: false,
    segments: paragraphes.map((p, k) => ({
      id: `caractere-${k + 1}`,
      blockType: "paragraph" as const,
      visibility: { level: "gm" as const, scopeId: null },
      align: "left" as const,
      content: [...(p.titre === null ? [] : [{ t: "text" as const, v: `${p.titre}. `, marks: ["bold" as const] }]), { t: "text" as const, v: p.texte }],
    })),
  };
}
