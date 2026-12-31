import { describe, expect, it } from "vitest";
import type { CastPerson, CastPool, CastRelation } from "./casting";
import { catchUpCity, idProvisoire, type CityCatchUpInput } from "./catchUp";
import { APPROCHES, accepteLaReparation, denouerLaFace, faitDApproche, faitDeLaFace, gesteRecevable, porteurDeLaFace, reponseALaFace, visePersonnage } from "./approche";
import { chanceDeTrouver } from "./germination";
import { templateByKey } from "./gabaritsDeSuite";
import { innocentDeLaRumeur, palierDeLaVictime, pisteDuTort, prixDeLaReparation, tortAuquelIlRepond, tortDuHautFait, type HautFaitDuTort } from "./personnage";
import { outcomeEffects, startIntrigue, type IntrigueState } from "./progress";
import { VIVIER_ESSAI } from "./vivierEssai";
import { avecLaFamille, liensDeFamille } from "../family/links";
import { porteursDuTort } from "./wrongs";
import { DEFAULT_WRONGS_BLOCK_DATA, zWrong, type Wrong, type WrongsBlockData } from "./wrongs";
describe("V4-237 + V4-238 : une victime sans famille connue en reçoit une", () => {
  /** La ville d'essai, sans le fils : la victime n'a aucun proche écrit. Sa famille est calculée, comme au serveur (`familleDeLaVille`). */
  function villeCalculee(graine: number): CastPool {
    const nue = ville();
    const pool: CastPool = { ...nue, people: nue.people.filter((x) => x.id !== "fils_de_bram"), relations: nue.relations.filter((r) => r.type !== "parent_of") };
    const liens = liensDeFamille({
      graine,
      cityId: SITE,
      population: 800,
      semaine: 1,
      ancres: pool.people.filter((x) => !x.isPlayer).map((x) => ({ id: x.id, archetype: x.archetype })),
      relations: pool.relations,
      dejaAuVivier: new Set(pool.people.map((x) => x.id)),
    });
    return avecLaFamille(pool, liens.people, liens.relations);
  }

  it("ses proches sont calculés, les mêmes pour la même graine, et l'un d'eux porte le tort", () => {
    const t = tortDuHautFait(meurtre(), { semaine: 0, siteId: SITE, pcId: PJ })!;
    const a = villeCalculee(7);
    expect(villeCalculee(7)).toEqual(a);
    const proches = a.people.filter((x) => x.id.startsWith("kin:bram:"));
    expect(proches.length).toBeGreaterThan(0);
    const porteurs = porteursDuTort(t, { relations: a.relations, morts: new Set(["bram"]), mineurs: new Set(), joueur: PJ }, 1);
    expect(porteurs.some((x) => x.id.startsWith("kin:bram:"))).toBe(true);
  });

  it("un proche calculé peut ouvrir la suite qui vise le personnage", () => {
    const t = tortDuHautFait(meurtre(), { semaine: 0, siteId: SITE, pcId: PJ })!;
    let vu = false;
    for (let g = 1; g <= 12 && !vu; g++) {
      const { intrigues } = simuler(villeCalculee(g), bloc(t), 16, {}, g);
      const suite = suiteDe(intrigues, t.id);
      if (!suite) continue;
      const template = templateByKey(suite.templateKey)!;
      if (suite.roles[template.roles[0]!.key]?.startsWith("kin:bram:") && visePersonnage(suite, template, PJ)) vu = true;
    }
    expect(vu).toBe(true);
  });
});

// ——— Outils ———

const SITE = "v-essai";
const PJ = "pj";

const p = (id: string, over: Partial<CastPerson> = {}): CastPerson => ({ id, siteId: SITE, motive: null, archetype: "artisan", poles: {}, isPlayer: false, ...over });
const rel = (from: string, type: CastRelation["type"], to: string): CastRelation => ({ from, type, to });

/** Une petite ville : la victime, son enfant rancunier, une aubergiste témoin, quelques passants. */
const VENGEUR: Partial<CastPerson> = { motive: "revenge", archetype: "journalier", poles: { impulse_prudence: 50, empathy_hardness: -50 } };
function ville(over: { vengeur?: Partial<CastPerson>; autres?: CastPerson[] } = {}): CastPool {
  return {
    siteId: SITE,
    regime: { legitimacy: -10, corruption: 10, crime: 10 },
    people: [
      p(PJ, { isPlayer: true, archetype: null }),
      p("bram", { archetype: "artisan" }),
      p("fils_de_bram", { ...VENGEUR, ...over.vengeur }),
      p("greta", { archetype: "personnel_de_lieu" }),
      p("passant_ulf", { archetype: "voyageur" }),
      p("passante_ida", { archetype: "journalier" }),
      ...(over.autres ?? []),
    ],
    relations: [rel("bram", "parent_of", "fils_de_bram"), rel("greta", "knows", "bram")],
  };
}

const meurtre = (over: Partial<HautFaitDuTort> = {}): HautFaitDuTort => ({
  id: "deed-1",
  kind: "meurtre",
  gravity: "marquant",
  victimId: "bram",
  witnessIds: ["greta"],
  anonymousWitnesses: 0,
  named: true,
  isTrue: true,
  ...over,
});

const bloc = (...live: Wrong[]): WrongsBlockData => ({ __v: 1, live, past: [] });

/** Fait vivre la ville semaine après semaine, comme le serveur d'un passage à l'autre. */
function simuler(pool: CastPool, depart: WrongsBlockData, semaines: number, over: Partial<CityCatchUpInput> = {}, gameSeed = 7) {
  let intrigues: IntrigueState[] = [];
  let ids: string[] = [];
  let wrongs = depart;
  const approches: { week: number; fait: string }[] = [];
  const historique: IntrigueState[][] = [];
  for (let w = 1; w <= semaines; w++) {
    const out = catchUpCity({ pool, population: 800, intrigues, density: "ordinary", destiny: "anonymous", gameSeed, lastWeek: w - 1, toWeek: w, intrigueIds: ids, templates: [], ...over, wrongs });
    for (const c of out.changed) {
      if (c.index === null) {
        intrigues = [...intrigues, c.state];
        ids = [...ids, c.id ?? idProvisoire(c.state)];
      } else intrigues = intrigues.map((s, i) => (i === c.index ? c.state : s));
    }
    wrongs = out.wrongs;
    approches.push(...out.approches);
    historique.push(intrigues);
  }
  return { intrigues, ids, wrongs, approches, historique };
}

const suiteDe = (intrigues: readonly IntrigueState[], wrongId: string) => intrigues.find((s) => s.wrongId === wrongId);

// ——— Un haut fait écrit un tort (§15.1) ———

describe("tortDuHautFait", () => {
  it("un meurtre devant un témoin qui sait son nom : une mort marquante, dont le témoin connaît l'auteur", () => {
    const t = tortDuHautFait(meurtre(), { semaine: 3, siteId: SITE, pcId: PJ })!;
    expect(zWrong.parse(t)).toEqual(t);
    expect(t).toMatchObject({ kind: "death", gravity: "marquant", victimId: "bram", authorId: PJ, knownBy: ["greta"], cause: { kind: "deed", id: "deed-1" }, rank: 0, status: "live" });
    expect(t.seenBy).toBeUndefined();
  });

  it("des témoins qui ne savent pas son nom ne savent pas qui : ils comptent pour la recherche", () => {
    const t = tortDuHautFait(meurtre({ named: false, anonymousWitnesses: 2 }), { semaine: 3, siteId: SITE, pcId: PJ })!;
    expect(t.knownBy).toEqual([]);
    expect(t.seenBy).toBe(3);
  });

  it("un témoin qui connaissait déjà le personnage sait, même sans nom dit", () => {
    const t = tortDuHautFait(meurtre({ named: false, witnessIds: ["greta", "passant_ulf"] }), { semaine: 3, siteId: SITE, pcId: PJ, connaissentLePersonnage: new Set(["greta"]) })!;
    expect(t.knownBy).toEqual(["greta"]);
    expect(t.seenBy).toBe(1);
  });

  it("victoire écrit une mort comme un meurtre ; la personne trahie sait toujours qui ; une agression mineure, un fait faux, un monstre n'écrivent rien", () => {
    expect(tortDuHautFait(meurtre({ kind: "victoire", gravity: "notable" }), { semaine: 1, siteId: SITE, pcId: PJ })?.kind).toBe("death");
    const trahison = tortDuHautFait(meurtre({ kind: "trahison", witnessIds: [], named: false }), { semaine: 1, siteId: SITE, pcId: PJ })!;
    expect(trahison.knownBy).toEqual(["bram"]);
    expect(tortDuHautFait(meurtre({ kind: "agression", gravity: "mineur" }), { semaine: 1, siteId: SITE, pcId: PJ })).toBeNull();
    expect(tortDuHautFait(meurtre({ isTrue: false }), { semaine: 1, siteId: SITE, pcId: PJ })).toBeNull();
    expect(tortDuHautFait(meurtre({ kind: "monstre_vaincu", victimId: null }), { semaine: 1, siteId: SITE, pcId: PJ })).toBeNull();
    expect(tortDuHautFait(meurtre({ kind: "sauvetage" }), { semaine: 1, siteId: SITE, pcId: PJ })).toBeNull();
  });

  it("un vol : la victime vivante ne sait pas qui l'a volée ; une agression : elle le sait si elle connaît son nom", () => {
    const vol = tortDuHautFait(meurtre({ kind: "vol", gravity: "notable", witnessIds: ["bram"] }), { semaine: 1, siteId: SITE, pcId: PJ })!;
    expect(vol.knownBy).toEqual([]);
    const coups = tortDuHautFait(meurtre({ kind: "agression", gravity: "notable", witnessIds: ["bram"] }), { semaine: 1, siteId: SITE, pcId: PJ })!;
    expect(coups.knownBy).toEqual(["bram"]);
  });

  it("tuer le vengeur écrit un tort de rang supérieur, qui répond au premier ; le premier reste vivant", () => {
    const premier = tortDuHautFait(meurtre(), { semaine: 1, siteId: SITE, pcId: PJ })!;
    const template = templateByKey("vengeance_de_sang")!;
    const state: IntrigueState = { ...startIntrigue({ templateKey: template.key, siteId: SITE, roles: { instigateur: "fils_de_bram", cible: PJ, complice: null, temoin: null }, seed: 5 }, template, 2).state, wrongId: premier.id };
    const repond = tortAuquelIlRepond("fils_de_bram", [{ state, template }], bloc(premier), PJ);
    expect(repond?.id).toBe(premier.id);
    const second = tortDuHautFait(meurtre({ id: "deed-2", victimId: "fils_de_bram", kind: "victoire", gravity: "notable" }), { semaine: 6, siteId: SITE, pcId: PJ, repondA: repond })!;
    expect(second).toMatchObject({ kind: "death", victimId: "fils_de_bram", rank: 1, cause: { kind: "deed", id: "deed-2", wrongId: premier.id } });
    expect(tortAuquelIlRepond("greta", [{ state, template }], bloc(premier), PJ)).toBeNull();
  });
});

// ——— La recherche (§14) ———

describe("la recherche d'un auteur inconnu", () => {
  const t = tortDuHautFait(meurtre({ named: false, witnessIds: [], anonymousWitnesses: 0 }), { semaine: 1, siteId: SITE, pcId: PJ })!;

  it("des témoins sans nom, un indice, un mensonge réussi changent la chance de trouver", () => {
    const base = chanceDeTrouver(t, { archetype: "journalier" });
    expect(base).toBeCloseTo(0.1);
    expect(chanceDeTrouver({ ...t, seenBy: 2 }, { archetype: "journalier" })).toBeCloseTo(0.2);
    expect(chanceDeTrouver({ ...t, clue: true }, { archetype: "journalier" })).toBeCloseTo(0.3);
    expect(chanceDeTrouver(t, { archetype: "journalier" }, { malus: true })).toBeCloseTo(0.05);
  });

  it("la rumeur du haut fait donne sa portée ; déformée en mauvais coupable, elle désigne un passant", () => {
    const pool = ville();
    const fidele = pisteDuTort(t, [{ deedId: "deed-1", deedKind: "meurtre", victimId: "bram", isTrue: true, portee: 0.6, kind: "fidele" }], { pcId: PJ, vivier: pool, graine: 3 });
    expect(fidele).toEqual({ portee: 0.6 });
    const faux = pisteDuTort(t, [{ deedId: "deed-1", deedKind: "meurtre", victimId: "bram", isTrue: true, portee: 0.6, kind: "mauvais_coupable" }], { pcId: PJ, vivier: pool, exclus: new Set(["fils_de_bram"]), graine: 3 });
    expect(faux.innocentId).toBeDefined();
    expect(["passant_ulf", "passante_ida"]).toContain(faux.innocentId);
    expect(innocentDeLaRumeur(t, pool, new Set(["fils_de_bram"]), 3)).toBe(faux.innocentId);
  });

  it("une rumeur fausse qui prête au personnage le meurtre d'un autre le désigne à tort", () => {
    const autre: Wrong = { ...t, id: "wrong:1:bram:death", authorId: "passant_ulf", cause: { kind: "intrigue", id: "i-1" } };
    const piste = pisteDuTort(autre, [{ deedId: "deed-faux", deedKind: "meurtre", victimId: "bram", isTrue: false, portee: 0.4, kind: "fidele" }], { pcId: PJ, vivier: ville(), graine: 3 });
    expect(piste).toEqual({ portee: 0.4, innocentId: PJ });
  });
});

// ——— Le prix de la réparation (§15.4) ———

describe("prixDeLaReparation", () => {
  it("le train de vie de la victime, un mois, un an ou dix ans selon la gravité", () => {
    expect(palierDeLaVictime("artisan")).toBe("modeste");
    expect(palierDeLaVictime(null)).toBe("modeste");
    expect(palierDeLaVictime("noble")).toBe("aristocratique");
    const modeste = prixDeLaReparation({ gravity: "notable" }, "modeste");
    expect(prixDeLaReparation({ gravity: "marquant" }, "modeste")).toBe((modeste / 30) * 365);
    expect(prixDeLaReparation({ gravity: "legendaire" }, "modeste")).toBe((modeste / 30) * 3650);
  });
});

// ——— Les critères du ticket, par le rattrapage ———

describe("V4-237 : le personnage à l'origine d'une intrigue", () => {
  it("il tue un passant devant témoin : l'enfant de la victime porte le tort, et une intrigue naît qui le prend pour cible", () => {
    const t = tortDuHautFait(meurtre(), { semaine: 0, siteId: SITE, pcId: PJ })!;
    const { intrigues, approches, historique } = simuler(ville(), bloc(t), 16);
    const suite = suiteDe(intrigues, t.id)!;
    expect(suite).toBeDefined();
    const template = templateByKey(suite.templateKey)!;
    expect(suite.roles[template.roles[0]!.key]).toBe("fils_de_bram");
    expect(visePersonnage(suite, template, PJ)).toBe(true);
    // Elle vient à lui par étapes : quelqu'un pose des questions.
    expect(approches.map((a) => a.fait)).toContain(APPROCHES.vengeance_de_sang!.renseigner!.kind === "signe" ? (APPROCHES.vengeance_de_sang!.renseigner as { fait: string }).fait : "");
    // Et ne se dénoue jamais hors de sa présence : elle l'attend.
    expect(suite.status).toBe("active");
    expect(suite.face).toBeDefined();
    expect(historique.flat().some((s) => s.wrongId === t.id && s.status === "succeeded")).toBe(false);
  });

  it("même en destinée anonyme, l'intrigue née de son acte le vise : c'est une conséquence, pas une destinée", () => {
    const t = tortDuHautFait(meurtre(), { semaine: 0, siteId: SITE, pcId: PJ })!;
    const { intrigues } = simuler(ville(), bloc(t), 6, { destiny: "anonymous" });
    const suite = suiteDe(intrigues, t.id)!;
    expect(suite.roles[templateByKey(suite.templateKey)!.roles[1]!.key]).toBe(PJ);
  });

  it("le même meurtre sans témoin ni indice : le proche cherche, et l'intrigue ne vise le personnage qu'une fois l'auteur trouvé", () => {
    const t = tortDuHautFait(meurtre({ named: false, witnessIds: [], anonymousWitnesses: 0 }), { semaine: 0, siteId: SITE, pcId: PJ })!;
    let vu = false;
    for (let g = 1; g <= 12 && !vu; g++) {
      const { historique } = simuler(ville(), bloc(t), 14, {}, g);
      const etats = historique.map((ss) => suiteDe(ss, t.id)).filter((s): s is IntrigueState => s !== undefined);
      expect(etats[0]?.seeking).toBeDefined();
      for (const s of etats) {
        const cible = s.roles[templateByKey(s.templateKey)!.roles[1]!.key];
        if (s.seeking) expect(cible).toBeNull();
        else if (s.status === "active") {
          expect(cible).toBe(PJ);
          vu = true;
        }
      }
    }
    expect(vu).toBe(true);
  });

  it("un meurtre devant des témoins qui ne savent pas son nom ouvre une recherche", () => {
    const t = tortDuHautFait(meurtre({ named: false, anonymousWitnesses: 3 }), { semaine: 0, siteId: SITE, pcId: PJ })!;
    const { historique } = simuler(ville(), bloc(t), 2);
    expect(historique.map((ss) => suiteDe(ss, t.id)).find((s) => s)?.seeking).toBeDefined();
  });

  it("parti de la ville, il est attendu : la suite ne bouge pas pendant son absence", () => {
    const t = tortDuHautFait(meurtre(), { semaine: 0, siteId: SITE, pcId: PJ })!;
    const template = templateByKey("vengeance_de_sang")!;
    const state: IntrigueState = { ...startIntrigue({ templateKey: template.key, siteId: SITE, roles: { instigateur: "fils_de_bram", cible: PJ, complice: null, temoin: null }, seed: 5 }, template, 1).state, wrongId: t.id };
    const out = catchUpCity({ pool: ville(), population: 800, intrigues: [state], density: "ordinary", destiny: "anonymous", gameSeed: 1, lastWeek: 1, toWeek: 11, templates: [], wrongs: bloc(t), joueur: { absentJusqua: 11 } });
    const apres = out.changed.find((c) => c.index === 0)!.state;
    expect(apres.stage).toBe(0);
    expect(apres.stageEndsWeek).toBe(state.stageEndsWeek + 10);
    expect(out.changed.find((c) => c.index === 0)!.events).toEqual([]);
  });

  it("une filature ne se dit que s'il la remarque (Perception passive)", () => {
    const filature = APPROCHES.vengeance_de_sang!.epier!;
    expect(faitDApproche(filature, 10)).toBeNull();
    expect(faitDApproche(filature, 16)).toMatch(/on vous suit/);
    expect(faitDApproche(filature, null)).toBeNull();
  });
});

// ——— Ce qu'il peut répondre (§15.4) ———

describe("ses réponses à la face", () => {
  const t = tortDuHautFait(meurtre({ kind: "vol", gravity: "notable" }), { semaine: 0, siteId: SITE, pcId: PJ })!;
  const templatePrix = templateByKey("prix_du_sang")!;
  const enFace = (geste: NonNullable<NonNullable<IntrigueState["face"]>["answer"]>, template = templatePrix, roles: Record<string, string | null> = { instigateur: "fils_de_bram", cible: PJ }): IntrigueState => {
    const born = startIntrigue({ templateKey: template.key, siteId: SITE, roles, seed: 9 }, template, 2).state;
    const stage = template.stages.findIndex((s) => APPROCHES[template.key]?.[s.key]?.kind === "face");
    return { ...born, stage, wrongId: t.id, face: { since: 2, answer: geste } };
  };
  const dans = (state: IntrigueState, over: Partial<CityCatchUpInput> = {}, wrongs = bloc({ ...t, knownBy: ["fils_de_bram"] })) =>
    catchUpCity({ pool: ville(), population: 800, intrigues: [state], density: "calm", destiny: "anonymous", gameSeed: 1, lastWeek: 3, toWeek: 3, templates: [], wrongs, ...over });

  it("réparer, payé : le tort est réparé, l'intrigue aboutit sans rien qui le frappe", () => {
    const out = dans(enFace({ geste: "reparer", paye: true, week: 3 }));
    expect(out.changed[0]!.state.status).toBe("succeeded");
    expect(out.wrongs.live.find((w) => w.id === t.id)).toBeUndefined();
    expect(out.wrongs.past.find((w) => w.id === t.id)?.status).toBe("repaired");
    expect(out.approches.at(-1)?.fait).toMatch(/réparation/);
  });

  it("réparer, refusé par le porteur : l'intrigue échoue et le tort reste", () => {
    const out = dans(enFace({ geste: "reparer", paye: false, week: 3 }));
    expect(out.changed[0]!.state.status).toBe("thwarted");
    expect(out.wrongs.live.find((w) => w.id === t.id)?.status).toBe("live");
  });

  it("avouer à un porteur clément suffit ; à un porteur dur, on exige toujours", () => {
    const clement = dans(enFace({ geste: "avouer", week: 3 }), { pool: ville({ vengeur: { poles: { empathy_hardness: 50 } } }) });
    expect(clement.wrongs.past.find((w) => w.id === t.id)?.status).toBe("repaired");
    const dur = dans(enFace({ geste: "avouer", week: 3 }));
    expect(dur.changed[0]!.state.status).toBe("active");
    expect(dur.changed[0]!.state.face?.answer).toBeUndefined();
    const parSesValeurs = dans(enFace({ geste: "avouer", week: 3 }), { pool: ville({ vengeur: { valeurs: { mercy_justice: -60 } } }) });
    expect(parSesValeurs.wrongs.past.find((w) => w.id === t.id)?.status).toBe("repaired");
    const justicier = dans(enFace({ geste: "avouer", week: 3 }), { pool: ville({ vengeur: { valeurs: { mercy_justice: 60 } } }) });
    expect(justicier.changed[0]!.state.status).toBe("active");
  });

  it("mentir avec succès relance la recherche, moitié moins sûre ; le porteur ne sait plus", () => {
    const out = dans(enFace({ geste: "mentir", reussi: true, week: 3 }));
    const s = out.changed[0]!.state;
    expect(s.status).toBe("active");
    expect(s.seeking).toEqual({ since: 3, malus: true });
    expect(s.roles.cible).toBeNull();
    expect(s.face).toBeUndefined();
    expect(out.wrongs.live.find((w) => w.id === t.id)?.knownBy).not.toContain("fils_de_bram");
  });

  it("mentir sans succès, ou refuser : la demande échoue et le tort s'alourdit", () => {
    for (const geste of [{ geste: "mentir" as const, reussi: false, week: 3 }, { geste: "refuser" as const, week: 3 }]) {
      const out = dans(enFace(geste));
      expect(out.changed[0]!.state.status).toBe("thwarted");
      expect(out.wrongs.live.find((w) => w.id === t.id)?.aggravation).toBe(1.5);
    }
  });

  it("se dérober une fois : on l'attend ; deux fois : c'est un refus", () => {
    const une = dans(enFace({ geste: "fuir", week: 3 }));
    expect(une.changed[0]!.state).toMatchObject({ status: "active", face: { since: 2, tries: 1 } });
    const deux = dans({ ...enFace({ geste: "fuir", week: 3 }), face: { since: 2, tries: 1, answer: { geste: "fuir", week: 3 } } });
    expect(deux.changed[0]!.state.status).toBe("thwarted");
  });

  it("attaquer : l'affaire se règle par les armes, sans effet écrit par l'intrigue", () => {
    const out = dans(enFace({ geste: "attaquer", week: 3 }, templateByKey("vengeance_de_sang")!, { instigateur: "fils_de_bram", cible: PJ, complice: null, temoin: null }));
    expect(out.changed[0]!.state.status).toBe("thwarted");
    expect(out.changed[0]!.events.at(-1)!.effects).toEqual([]);
  });

  it("refuser le maître chanteur : il parle, et les porteurs du tort savent qui", () => {
    const chantage = templateByKey("chantage_du_temoin")!;
    const out = dans(enFace({ geste: "refuser", week: 3 }, chantage, { instigateur: "greta", cible: PJ }), {}, bloc({ ...t, victimId: "bram", knownBy: ["greta"] }));
    expect(out.changed[0]!.state.status).toBe("thwarted");
    const apres = out.wrongs.live.find((w) => w.id === t.id)!;
    expect(apres.knownBy).toEqual(expect.arrayContaining(["greta", "bram", "fils_de_bram"]));
  });

  it("on ne ment pas au maître chanteur ; il prend l'argent ; un porteur dur refuse le prix d'une mort", () => {
    expect(gesteRecevable("chantage", "mentir")).toBe("refuser");
    expect(accepteLaReparation("chantage", { id: "x", motive: null, poles: {} }, { kind: "death" })).toBe(true);
    expect(accepteLaReparation("affront", { id: "x", motive: "revenge", poles: {} }, { kind: "death" })).toBe(false);
    expect(accepteLaReparation("jugement", { id: "x", motive: null, poles: { empathy_hardness: -50 } }, { kind: "death" })).toBe(false);
    expect(accepteLaReparation("jugement", { id: "x", motive: null, poles: {} }, { kind: "death" })).toBe(true);
  });

  it("la face payée d'un jugement ne jette pas le personnage en prison sur le papier", () => {
    const plainte = templateByKey("plainte_devant_la_justice")!;
    const state = enFace({ geste: "reparer", paye: true, week: 3 }, plainte, { instigateur: "fils_de_bram", cible: PJ, temoin: null });
    const res = denouerLaFace(state, plainte, t, { semaine: 3, pcId: PJ, porteur: { id: "fils_de_bram", motive: null, poles: {} }, resolve: (o) => outcomeEffects(state, plainte, o) })!;
    expect(res.events[0]!.effects.some((e) => e.kind === "state" && e.person === PJ)).toBe(false);
    expect(res.tort?.status).toBe("repaired");
  });

  it("les phrases de la face nomment le porteur, ce qu'il reproche et le prix", () => {
    expect(faitDeLaFace("demande", { porteur: "Tam", tort: { kind: "death" }, victime: "Bram", prix: "365 po" })).toBe("Tam vient à vous et demande réparation pour la mort de Bram : 365 po. Payer, avouer, mentir ou refuser.");
    expect(faitDeLaFace("embuscade", { porteur: "Tam", tort: { kind: "death" }, victime: "Bram", prix: null })).toMatch(/^Tam surgit/);
  });
});

describe("le vivier d'essai reste lisible avec le personnage", () => {
  it("un tort du personnage dans Hornver ne casse pas le rattrapage", () => {
    const pool: CastPool = { ...VIVIER_ESSAI, people: [...VIVIER_ESSAI.people, { id: PJ, siteId: VIVIER_ESSAI.siteId, motive: null, archetype: null, poles: {}, isPlayer: true }] };
    const t = tortDuHautFait(meurtre({ victimId: "marchand_osric", witnessIds: ["aubergiste_greta"] }), { semaine: 0, siteId: VIVIER_ESSAI.siteId, pcId: PJ })!;
    const { wrongs } = simuler(pool, { ...DEFAULT_WRONGS_BLOCK_DATA, live: [t] }, 20, { templates: undefined });
    expect(wrongs.live.length + wrongs.past.length).toBeGreaterThan(0);
  });
});

describe("reponseALaFace : la phrase du personnage", () => {
  it.each([
    ["J'attaque le frère de Bram.", "attaquer"],
    ["Je dégaine sans un mot.", "attaquer"],
    ["Ce n'était pas moi, vous vous trompez de personne.", "mentir"],
    ["Je nie tout en bloc.", "mentir"],
    ["J'avoue, c'était moi.", "avouer"],
    ["Je reconnais ce que j'ai fait.", "avouer"],
    ["Je paie ce qu'il demande.", "reparer"],
    ["Je lui tends la bourse.", "reparer"],
    ["Je tourne les talons.", "fuir"],
    ["Je quitte la ville sur-le-champ.", "fuir"],
    ["Je refuse.", "refuser"],
    ["Non.", "refuser"],
  ])("« %s » → %s", (phrase, geste) => {
    expect(reponseALaFace(phrase)).toBe(geste);
  });

  it("une phrase qui n'y répond pas laisse la face attendre", () => {
    expect(reponseALaFace("Je regarde autour de moi.")).toBeNull();
    expect(reponseALaFace("Je lui demande son nom.")).toBeNull();
  });

  it("un mensonge qui se dit en payant reste un mensonge (l'ordre des tournures)", () => {
    expect(reponseALaFace("Je n'y suis pour rien, mais je paie pour la paix.")).toBe("mentir");
  });
});

describe("porteurDeLaFace", () => {
  it("lit le porteur dans le vivier, un inconnu sans pôle ni motif", () => {
    const vivier = { people: [{ id: "a", motive: "revenge", poles: { empathy_hardness: 40 }, valeurs: { mercy_justice: 20 } }] };
    expect(porteurDeLaFace(vivier, "a")).toEqual({ id: "a", motive: "revenge", poles: { empathy_hardness: 40 }, valeurs: { mercy_justice: 20 } });
    expect(porteurDeLaFace(vivier, "b")).toEqual({ id: "b", motive: null, poles: {} });
  });
});
