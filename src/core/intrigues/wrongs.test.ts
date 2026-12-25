import { describe, expect, it } from "vitest";
import { templateByKey } from "./gabaritsDeSuite";
import { catchUpCity } from "./catchUp";
import { INTRIGUE_TEMPLATES } from "./gabarits";
import { advanceIntrigue, startIntrigue, thwartIntrigue, type IntrigueState } from "./progress";
import type { Grudge } from "./sifting";
import { zIntrigueTemplate, type IntrigueTemplateInput } from "./template";
import { VIVIER_ESSAI } from "./vivierEssai";
import {
  LIVE_MAX,
  PAST_MAX,
  ajouterAuBloc,
  chaineDesTorts,
  entretenirLeBloc,
  eteindre,
  poidsDuTort,
  porteursDuTort,
  renommerLesPersonnes,
  tortDeLEffet,
  tortsDeLEvenement,
  tortsDesRancunes,
  usure,
  zWrongsBlockData,
  DEFAULT_WRONGS_BLOCK_DATA,
  type LienEcrit,
  type Wrong,
} from "./wrongs";

const tpl = (key: string) => INTRIGUE_TEMPLATES.find((t) => t.key === key)!;

const tort = (over: Partial<Wrong> = {}): Wrong => ({
  id: "wrong:10:bram:death",
  kind: "death",
  gravity: "marquant",
  week: 10,
  siteId: "v-hornver",
  victimId: "bram",
  authorId: "orsa",
  knownBy: [],
  cause: { kind: "intrigue", id: "intrigue-1" },
  rank: 0,
  status: "live",
  answers: [],
  ...over,
});

/** Mène une intrigue jusqu'à son issue, à partir d'une distribution écrite à la main. */
function jusquALIssue(key: string, roles: Record<string, string | null>, issue: "success" | "failure" = "success") {
  const template = tpl(key);
  const born = startIntrigue({ templateKey: key, siteId: "v-hornver", roles, seed: 7 }, template, 0);
  const events = [...born.events];
  let state: IntrigueState = born.state;
  if (issue === "success") {
    const step = advanceIntrigue(state, template, { personStates: {} }, 500);
    state = step.state;
    events.push(...step.events);
  } else {
    const step = thwartIntrigue(state, template, 3);
    state = step.state;
    events.push(...step.events);
  }
  return { template, state, events };
}

describe("le tort d'un effet d'intrigue", () => {
  it("une intrigue qui aboutit par une mort écrit un tort porté par les proches de la victime", () => {
    const { template, state, events } = jusquALIssue("complot_contre_le_pouvoir", { instigateur: "conjure", cible: "baron", complice: "garde", temoin: null });
    const fin = events.find((e) => e.kind === "succeeded")!;
    const [t] = tortsDeLEvenement(fin, state, template, "intrigue-1");
    expect(t).toMatchObject({ kind: "death", gravity: "marquant", victimId: "baron", authorId: "conjure", cause: { kind: "intrigue", id: "intrigue-1" }, rank: 0, status: "live" });
    const relations: LienEcrit[] = [
      { from: "baron", type: "parent_of", to: "fille" },
      { from: "baron", type: "married_to", to: "baronne" },
      { from: "frere", type: "sibling_of", to: "baron" },
      { from: "valet", type: "serves", to: "baron" },
      { from: "baron", type: "serves", to: "roi" },
    ];
    const porteurs = porteursDuTort(t!, { relations, morts: new Set(["baron"]) }, fin.week);
    // La victime morte ne porte rien ; le roi, que le baron servait, non plus.
    expect(porteurs.map((p) => [p.id, p.lien])).toEqual([
      ["baronne", "spouse"],
      ["fille", "child"],
      ["frere", "sibling"],
      ["valet", "serves"],
    ]);
    expect(porteurs[0]!.poids).toBeCloseTo(2 * 0.9);
  });

  it("le complice sait qui est l'auteur ; sans complice ni témoin, l'auteur d'une mort est inconnu de tous", () => {
    const avec = jusquALIssue("complot_contre_le_pouvoir", { instigateur: "conjure", cible: "baron", complice: "garde", temoin: "pim" });
    const t1 = tortsDeLEvenement(avec.events.find((e) => e.kind === "succeeded")!, avec.state, avec.template, "i")[0]!;
    expect(t1.knownBy).toEqual(["garde", "pim"]);

    const sans = tortDeLEffet({ kind: "state", person: "baron", state: "dead" }, { template: avec.template, state: { siteId: "v", roles: { instigateur: "conjure", cible: "baron", complice: null, temoin: null } }, outcome: "success", intrigueId: "i" }, 4);
    expect(sans!.knownBy).toEqual([]);
  });

  it("le personnage joué n'entre jamais dans knownBy", () => {
    const { template, state, events } = jusquALIssue("complot_contre_le_pouvoir", { instigateur: "conjure", cible: "baron", complice: "garde", temoin: "pj" });
    const t = tortsDeLEvenement(events.find((e) => e.kind === "succeeded")!, state, template, "i", "pj")[0]!;
    expect(t.knownBy).toEqual(["garde"]);
  });

  it("une ruine voulue : la victime vivante sait qui l'a ruinée", () => {
    const { template, state, events } = jusquALIssue("chantage", { instigateur: "orsa", victime: "bram" });
    const t = tortsDeLEvenement(events.find((e) => e.kind === "succeeded")!, state, template, "i")[0]!;
    expect(t).toMatchObject({ kind: "ruin", victimId: "bram", authorId: "orsa", knownBy: ["bram"] });
  });

  it("à l'échec, seule une mort écrit un tort, et son auteur est la cible", () => {
    // Le chantage échoue : celui qu'on faisait chanter tue le maître chanteur.
    const chantage = jusquALIssue("chantage", { instigateur: "orsa", victime: "bram" }, "failure");
    const t = tortsDeLEvenement(chantage.events.find((e) => e.kind === "thwarted")!, chantage.state, chantage.template, "i")[0]!;
    expect(t).toMatchObject({ kind: "death", victimId: "orsa", authorId: "bram" });
    // Le complot échoue : le conjuré va en prison. La justice n'est pas un tort.
    const complot = jusquALIssue("complot_contre_le_pouvoir", { instigateur: "conjure", cible: "baron", complice: "garde", temoin: null }, "failure");
    expect(tortsDeLEvenement(complot.events.find((e) => e.kind === "thwarted")!, complot.state, complot.template, "i")).toEqual([]);
  });

  it("la fuite ne donne pas de tort, et une intrigue éteinte d'elle-même n'écrit rien", () => {
    const d = { template: tpl("chantage"), state: { siteId: "v", roles: { instigateur: "orsa", victime: "bram" } }, outcome: "success" as const, intrigueId: "i" };
    expect(tortDeLEffet({ kind: "state", person: "bram", state: "fled" }, d, 1)).toBeNull();
    const { template, state } = jusquALIssue("chantage", { instigateur: "orsa", victime: "bram" });
    expect(tortsDeLEvenement({ week: 2, kind: "fizzled", stageKey: null, effects: [{ kind: "state", person: "bram", state: "dead" }], clues: [] }, state, template, "i")).toEqual([]);
  });

  it("l'effet `wrong` d'un gabarit : sa nature, sa victime, son auteur, gravité notable par défaut", () => {
    const raw: IntrigueTemplateInput = {
      key: "promesse_rompue",
      label: "La promesse rompue",
      summary: "Des fiançailles rompues à la veille des noces.",
      roles: [
        { key: "instigateur", kind: "instigator", label: "Celui qui rompt" },
        { key: "promise", kind: "target", label: "La promise" },
      ],
      stages: [
        { key: "a", label: "a", weeks: { min: 1, max: 1 } },
        { key: "b", label: "b", weeks: { min: 1, max: 1 } },
        { key: "c", label: "c", weeks: { min: 1, max: 1 } },
      ],
      outcomes: { success: [{ kind: "wrong", wrong: "broken_oath", victim: "promise", author: "instigateur" }], failure: [] },
    };
    const template = zIntrigueTemplate.parse(raw);
    const born = startIntrigue({ templateKey: template.key, siteId: "v", roles: { instigateur: "ivo", promise: "lena" }, seed: 1 }, template, 0);
    const step = advanceIntrigue(born.state, template, { personStates: {} }, 10);
    const t = tortsDeLEvenement(step.events.find((e) => e.kind === "succeeded")!, step.state, template, "i")[0]!;
    expect(t).toMatchObject({ kind: "broken_oath", gravity: "notable", victimId: "lena", authorId: "ivo", knownBy: ["lena"] });
  });

  it("le langage refuse un effet `wrong` qui cite un rôle inconnu", () => {
    const raw = {
      key: "x",
      label: "x",
      summary: "x",
      roles: [
        { key: "instigateur", kind: "instigator", label: "x" },
        { key: "cible", kind: "target", label: "x" },
      ],
      stages: [1, 2, 3].map((i) => ({ key: `s${i}`, label: "s", weeks: { min: 1, max: 1 } })),
      outcomes: { success: [{ kind: "wrong", wrong: "betrayal", victim: "fantome", author: "instigateur" }], failure: [] },
    };
    expect(zIntrigueTemplate.safeParse(raw).success).toBe(false);
  });
});

describe("le poids, l'usure, les porteurs", () => {
  it("un tort s'use : un meurtre garde la moitié de son poids après dix ans, une humiliation notable après un an", () => {
    expect(usure(tort(), 10)).toBe(1);
    expect(usure(tort(), 10 + 520)).toBeCloseTo(0.5);
    expect(usure(tort({ gravity: "notable" }), 10 + 52)).toBeCloseTo(0.5);
    expect(poidsDuTort(tort({ rank: 2 }), 10)).toBeCloseTo(2 * 0.49);
    expect(poidsDuTort(tort({ status: "orphaned" }), 10)).toBeCloseTo(2 / 3);
  });

  it("la victime vivante porte le tort en premier ; l'auteur et le personnage ne le portent jamais", () => {
    const relations: LienEcrit[] = [
      { from: "bram", type: "parent_of", to: "maelle" },
      { from: "orsa", type: "friend_of", to: "bram" },
      { from: "pj", type: "friend_of", to: "bram" },
      { from: "nyra", type: "loves", to: "bram" },
      { from: "bram", type: "loves", to: "ilse" },
    ];
    const p = porteursDuTort(tort({ kind: "ruin" }), { relations, joueur: "pj" }, 10);
    expect(p.map((x) => x.id)).toEqual(["bram", "maelle", "nyra"]);
    expect(p[0]).toMatchObject({ lien: "victim", poids: 2 });
  });

  it("un tort marquant passe aux enfants d'un porteur mort, à demi-poids ; un tort notable non", () => {
    const relations: LienEcrit[] = [
      { from: "bram", type: "sibling_of", to: "hal" },
      { from: "hal", type: "parent_of", to: "lio" },
    ];
    const morts = new Set(["bram", "hal"]);
    const marquant = porteursDuTort(tort(), { relations, morts }, 10);
    expect(marquant).toEqual([{ id: "lio", lien: "sibling", poids: 2 * 0.7 * 0.5, attend: false, herite: true }]);
    expect(porteursDuTort(tort({ gravity: "notable" }), { relations, morts }, 10)).toEqual([]);
  });

  it("un enfant porteur ne répond pas : il attend", () => {
    const relations: LienEcrit[] = [
      { from: "bram", type: "parent_of", to: "maelle" },
      { from: "bram", type: "parent_of", to: "till" },
    ];
    const p = porteursDuTort(tort(), { relations, morts: new Set(["bram"]), mineurs: new Set(["till"]) }, 10);
    expect(p.find((x) => x.id === "till")).toMatchObject({ attend: true });
    expect(p.find((x) => x.id === "maelle")).toMatchObject({ attend: false });
  });

  it("la même faction et la même maison portent un tort à 0,3", () => {
    const relations: LienEcrit[] = [
      { from: "bram", type: "member_of", to: "guilde" },
      { from: "edda", type: "member_of", to: "guilde" },
    ];
    const p = porteursDuTort(tort({ victimHouseId: "h1" }), { relations, morts: new Set(["bram"]), maisons: { ysolde: "h1", corvin: "h2" } }, 10);
    expect(p.map((x) => [x.id, x.lien])).toEqual([
      ["edda", "faction"],
      ["ysolde", "house"],
    ]);
    expect(p[0]!.poids).toBeCloseTo(0.6);
  });

  it("porteursDuTort tient sous 0,2 ms pour un vivier de deux cents personnes", () => {
    const relations: LienEcrit[] = [];
    for (let i = 0; i < 200; i++) {
      relations.push({ from: `p${i}`, type: "parent_of", to: `p${(i * 7 + 3) % 200}` });
      relations.push({ from: `p${i}`, type: "friend_of", to: `p${(i * 13 + 5) % 200}` });
      relations.push({ from: `p${i}`, type: "member_of", to: `g${i % 10}` });
    }
    const morts = new Set(Array.from({ length: 40 }, (_, i) => `p${i * 5}`));
    const t = tort({ victimId: "p0" });
    porteursDuTort(t, { relations, morts }, 20);
    const n = 500;
    const debut = performance.now();
    for (let i = 0; i < n; i++) porteursDuTort(t, { relations, morts }, 20);
    expect((performance.now() - debut) / n).toBeLessThan(0.2);
  });
});

describe("le bloc et la chaîne", () => {
  it("une réparation éteint un tort, qui passe dans les éteints en forme courte", () => {
    let bloc = ajouterAuBloc(DEFAULT_WRONGS_BLOCK_DATA, tort());
    expect(bloc.live).toHaveLength(1);
    bloc = entretenirLeBloc({ ...bloc, live: bloc.live.map((t) => eteindre(t, "repaired", 30)) }, 30);
    expect(bloc.live).toEqual([]);
    expect(bloc.past).toEqual([{ id: "wrong:10:bram:death", kind: "death", victimId: "bram", authorId: "orsa", cause: { kind: "intrigue", id: "intrigue-1" }, status: "repaired", endedWeek: 30 }]);
  });

  it("un tort éteint ne se rallume pas, et le même tort ne s'ajoute pas deux fois", () => {
    const repare = eteindre(tort(), "repaired", 12);
    expect(eteindre(repare, "avenged", 13)).toBe(repare);
    const bloc = ajouterAuBloc(DEFAULT_WRONGS_BLOCK_DATA, tort());
    expect(ajouterAuBloc(bloc, tort())).toBe(bloc);
  });

  it("l'usure éteint un tort trop vieux ; la mort de l'auteur le rend orphelin", () => {
    const bloc = ajouterAuBloc(ajouterAuBloc(DEFAULT_WRONGS_BLOCK_DATA, tort()), tort({ id: "w2", gravity: "notable", authorId: "kael" }));
    // Trois ans plus tard : l'humiliation notable (1 × 0,125) s'est éteinte ; le meurtre vit.
    const apres = entretenirLeBloc(bloc, 10 + 156, new Set(["orsa"]));
    expect(apres.live.map((t) => [t.id, t.status])).toEqual([["wrong:10:bram:death", "orphaned"]]);
    expect(apres.past.map((t) => [t.id, t.status])).toEqual([["w2", "faded"]]);
    // Rien ne change : le bloc lui-même revient (le serveur n'écrit rien).
    expect(entretenirLeBloc(apres, 10 + 157, new Set(["orsa"]))).toBe(apres);
  });

  it("le bloc ne dépasse jamais ses bornes : les plus légers s'éteignent", () => {
    let bloc = DEFAULT_WRONGS_BLOCK_DATA;
    for (let i = 0; i < LIVE_MAX + PAST_MAX + 30; i++) bloc = ajouterAuBloc(bloc, tort({ id: `w${i}`, week: i, gravity: i % 3 === 0 ? "marquant" : "notable" }), i);
    expect(bloc.live).toHaveLength(LIVE_MAX);
    expect(bloc.past.length).toBeLessThanOrEqual(PAST_MAX);
    expect(zWrongsBlockData.safeParse(bloc).success).toBe(true);
    // Les marquants, plus lourds, sont restés.
    expect(bloc.live.filter((t) => t.gravity === "marquant").length).toBeGreaterThan(bloc.live.length / 3);
  });

  it("la chaîne des causes remonte d'un tort au fait qui l'a causé, à travers les éteints", () => {
    const a = tort({ id: "A", kind: "ruin", victimId: "bram", authorId: "orsa" });
    const b = tort({ id: "B", victimId: "maelle", authorId: "orsa", cause: { kind: "intrigue", id: "i2", wrongId: "A" }, rank: 1 });
    const c = tort({ id: "C", kind: "ruin", victimId: "orsa", authorId: "maelle", cause: { kind: "intrigue", id: "i3", wrongId: "B" }, rank: 2 });
    let bloc = [a, b, c].reduce((acc, t) => ajouterAuBloc(acc, t), DEFAULT_WRONGS_BLOCK_DATA);
    bloc = entretenirLeBloc({ ...bloc, live: bloc.live.map((t) => (t.id === "A" ? eteindre(t, "avenged", 20) : t)) }, 20);
    expect(chaineDesTorts(bloc, "C").map((t) => t.id)).toEqual(["C", "B", "A"]);
    expect(chaineDesTorts(bloc, "inconnu")).toEqual([]);
  });

  it("relire un bloc écrit par une version sans `past` ne casse rien", () => {
    const ancien = { __v: 1, live: [tort()] };
    const lu = zWrongsBlockData.parse(ancien);
    expect(lu.past).toEqual([]);
    expect(ajouterAuBloc(lu, tort({ id: "w2" })).live).toHaveLength(2);
  });

  it("un notable devenu page : ses torts suivent sa page", () => {
    const bloc = ajouterAuBloc(DEFAULT_WRONGS_BLOCK_DATA, tort({ id: "wrong:-520:notable:v:x:dispossession", victimId: "notable:v:x", knownBy: ["notable:v:x"] }));
    const r = renommerLesPersonnes(bloc, new Map([["notable:v:x", "ent-1"]]));
    expect(r.live[0]).toMatchObject({ id: "wrong:-520:ent-1:dispossession", victimId: "ent-1", knownBy: ["ent-1"] });
    expect(renommerLesPersonnes(r, new Map([["notable:v:x", "ent-1"]]))).toBe(r);
  });
});

describe("les rancunes du tamis", () => {
  const rancune = (sinceYear: number): Grudge => ({
    kind: "usurpation",
    seeker: { id: "h-vael", name: "Vael" },
    target: { id: "h-orm", name: "Orm" },
    stateId: "s1",
    exileSiteId: "12",
    sinceYear,
    sourceId: `history:usurpation:${sinceYear}:s1:h-orm:h-vael`,
  });

  it("deviennent des torts anciens : une dépossession légendaire, portée par la maison déchue", () => {
    const [t] = tortsDesRancunes([rancune(1180)], { cityId: "ville", siteId: "12" }, 1200, 5);
    expect(t).toMatchObject({
      kind: "dispossession",
      gravity: "legendaire",
      year: 1180,
      week: -20 * 52,
      siteId: "ville",
      victimId: "notable:ville:rancune:h-vael",
      victimHouseId: "h-vael",
      authorId: "notable:ville:emissaire:h-orm",
      authorHouseId: "h-orm",
      cause: { kind: "history", id: "history:usurpation:1180:s1:h-orm:h-vael" },
    });
    expect(poidsDuTort(t!, 0)).toBeCloseTo(3 * Math.pow(0.5, 20 / 30));
    // Le même tort au passage suivant : même identifiant, il ne s'ajoute pas deux fois.
    expect(tortsDesRancunes([rancune(1180)], { cityId: "ville", siteId: "12" }, 1200, 40)[0]!.id).toBe(t!.id);
  });

  it("une rancune d'une autre ville, ou trop ancienne pour peser, n'en écrit pas", () => {
    expect(tortsDesRancunes([rancune(1180)], { cityId: "ville", siteId: "99" }, 1200, 5)).toEqual([]);
    expect(tortsDesRancunes([rancune(1000)], { cityId: "ville", siteId: "12" }, 1200, 5)).toEqual([]);
  });
});

describe("à graine fixe", () => {
  /** Les torts d'un rattrapage, comme le serveur les écrit. */
  const tortsDuRattrapage = (gameSeed: number) => {
    const out = catchUpCity({ pool: VIVIER_ESSAI, population: 5_000, intrigues: [], density: "turbulent", destiny: "anonymous", gameSeed, lastWeek: 0, toWeek: 26 });
    return out.changed.flatMap((c, i) =>
      c.events.flatMap((ev) => tortsDeLEvenement(ev, c.state, templateByKey(c.state.templateKey)!, `intrigue-${i}`))
    );
  };

  it("le même monde et la même graine donnent les mêmes torts", () => {
    expect(tortsDuRattrapage(42)).toEqual(tortsDuRattrapage(42));
  });

  it("sur vingt graines, le vivier d'essai écrit des torts, tous valides", () => {
    const tous = Array.from({ length: 20 }, (_, g) => tortsDuRattrapage(g + 1)).flat();
    expect(tous.length).toBeGreaterThan(0);
    const bloc = tous.reduce((acc, t) => ajouterAuBloc(acc, t), DEFAULT_WRONGS_BLOCK_DATA);
    expect(zWrongsBlockData.safeParse(bloc).success).toBe(true);
  });
});
