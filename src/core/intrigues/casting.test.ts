import { describe, expect, it } from "vitest";
import { castIntrigue, chooseIntrigue, type CastPerson, type CastPool } from "./casting";
import { INTRIGUE_TEMPLATES } from "./gabarits";
import { VIVIER_DES_GABARITS } from "./vivierEssai";
import { zIntrigueTemplate, type IntrigueTemplate, type IntrigueTemplateInput } from "./template";

/** Trois étapes minimales : le casting ne les lit pas, le schéma les exige. */
const STAGES: IntrigueTemplateInput["stages"] = [
  { key: "un", label: "Un", weeks: { min: 1, max: 2 } },
  { key: "deux", label: "Deux", weeks: { min: 1, max: 2 } },
  { key: "trois", label: "Trois", weeks: { min: 1, max: 2 } },
];

function gabarit(input: Omit<IntrigueTemplateInput, "stages" | "outcomes" | "summary" | "label"> & Partial<IntrigueTemplateInput>): IntrigueTemplate {
  return zIntrigueTemplate.parse({
    label: input.key,
    summary: "Un gabarit de test.",
    stages: STAGES,
    outcomes: { success: [], failure: [] },
    ...input,
  });
}

function personne(id: string, extra: Partial<CastPerson> = {}): CastPerson {
  return { id, siteId: "v1", motive: null, archetype: null, poles: {}, isPlayer: false, ...extra };
}

const VENGEANCE = gabarit({
  key: "vengeance",
  roles: [
    { key: "vengeur", kind: "instigator", label: "Vengeur", conditions: [{ kind: "motive", in: ["revenge"] }] },
    { key: "cible", kind: "target", label: "Cible", conditions: [{ kind: "relation", types: ["hates"], to: "vengeur", direction: "in" }] },
  ],
});

const POOL: CastPool = {
  siteId: "v1",
  regime: {},
  people: [
    personne("aldo", { motive: "revenge" }),
    personne("bera", { motive: "revenge" }),
    personne("cole"),
    personne("dina"),
    personne("eli"),
  ],
  relations: [
    { from: "aldo", type: "hates", to: "cole" },
    { from: "aldo", type: "hates", to: "dina" },
    { from: "bera", type: "hates", to: "eli" },
  ],
};

const OPTS = { playerMayTakeRoles: false };

describe("castIntrigue", () => {
  it("même vivier, même graine : même distribution", () => {
    const a = castIntrigue(VENGEANCE, POOL, 42, OPTS);
    const b = castIntrigue(VENGEANCE, POOL, 42, OPTS);
    expect(a).not.toBeNull();
    expect(a).toEqual(b);
  });

  it("la graine change la distribution, toujours parmi les candidats valables", () => {
    const vues = new Set<string>();
    for (let seed = 0; seed < 40; seed++) {
      const c = castIntrigue(VENGEANCE, POOL, seed, OPTS);
      expect(c).not.toBeNull();
      const { vengeur, cible } = c!.roles;
      expect(POOL.relations.some((r) => r.from === vengeur && r.type === "hates" && r.to === cible)).toBe(true);
      vues.add(`${vengeur}>${cible}`);
    }
    expect(vues.size).toBeGreaterThan(1);
  });

  it("un rôle que personne ne remplit écarte le gabarit", () => {
    const sansVengeur: CastPool = { ...POOL, people: POOL.people.map((p) => ({ ...p, motive: null })) };
    expect(castIntrigue(VENGEANCE, sansVengeur, 1, OPTS)).toBeNull();
  });

  it("une personne ne tient pas deux rôles dans la même intrigue", () => {
    const narcisse: CastPool = {
      siteId: "v1",
      regime: {},
      people: [personne("solo", { motive: "revenge" })],
      relations: [{ from: "solo", type: "hates", to: "solo" }],
    };
    expect(castIntrigue(VENGEANCE, narcisse, 1, OPTS)).toBeNull();
  });

  it("le sens de la relation compte", () => {
    const aRebours = gabarit({
      key: "a_rebours",
      roles: [
        { key: "vengeur", kind: "instigator", label: "Vengeur", conditions: [{ kind: "motive", in: ["revenge"] }] },
        { key: "cible", kind: "target", label: "Cible", conditions: [{ kind: "relation", types: ["hates"], to: "vengeur", direction: "out" }] },
      ],
    });
    // Personne ne hait aldo ni bera : la cible qui « hait le vengeur » n'existe pas.
    expect(castIntrigue(aRebours, POOL, 1, OPTS)).toBeNull();
  });

  it("revient en arrière quand le premier choix mène à une impasse", () => {
    const complice = gabarit({
      key: "avec_complice",
      roles: [
        { key: "vengeur", kind: "instigator", label: "Vengeur", conditions: [{ kind: "motive", in: ["revenge"] }] },
        { key: "cible", kind: "target", label: "Cible", conditions: [{ kind: "relation", types: ["hates"], to: "vengeur", direction: "in" }] },
        { key: "complice", kind: "accomplice", label: "Complice", conditions: [{ kind: "relation", types: ["serves"], to: "vengeur", direction: "out" }] },
      ],
    });
    // Seul bera a un serviteur : quel que soit le premier vengeur tiré, la distribution finit sur bera.
    const pool: CastPool = { ...POOL, relations: [...POOL.relations, { from: "dina", type: "serves", to: "bera" }] };
    for (let seed = 0; seed < 20; seed++) {
      const c = castIntrigue(complice, pool, seed, OPTS);
      expect(c?.roles).toEqual({ vengeur: "bera", cible: "eli", complice: "dina" });
    }
  });

  it("un rôle facultatif reste vide sans empêcher l'intrigue", () => {
    const avecTemoin = gabarit({
      key: "avec_temoin",
      roles: [
        ...VENGEANCE.roles,
        { key: "temoin", kind: "witness", label: "Témoin", optional: true, conditions: [{ kind: "archetype", in: ["pretre"] }] },
      ],
    });
    const c = castIntrigue(avecTemoin, POOL, 3, OPTS);
    expect(c).not.toBeNull();
    expect(c!.roles.temoin).toBeNull();
  });

  it("le personnage joué ne tient un rôle que s'il y est ouvert et que la destinée le permet", () => {
    const joueur = personne("pj", { isPlayer: true });
    const pool: CastPool = {
      siteId: "v1",
      regime: {},
      people: [personne("aldo", { motive: "revenge" }), joueur],
      relations: [{ from: "aldo", type: "hates", to: "pj" }],
    };
    const ouvert = gabarit({
      key: "ouvert",
      roles: [VENGEANCE.roles[0]!, { ...VENGEANCE.roles[1]!, playerEligible: true }],
    });
    expect(castIntrigue(VENGEANCE, pool, 1, { playerMayTakeRoles: true })).toBeNull();
    expect(castIntrigue(ouvert, pool, 1, { playerMayTakeRoles: false })).toBeNull();
    expect(castIntrigue(ouvert, pool, 1, { playerMayTakeRoles: true })?.roles.cible).toBe("pj");
  });

  it("l'instigateur vit dans la ville où l'intrigue germe, et n'est pas déjà occupé", () => {
    const ailleurs: CastPool = { ...POOL, people: POOL.people.map((p) => (p.id === "bera" ? { ...p, siteId: "v2" } : p)) };
    for (let seed = 0; seed < 20; seed++) {
      expect(castIntrigue(VENGEANCE, ailleurs, seed, OPTS)?.roles.vengeur).toBe("aldo");
      expect(castIntrigue(VENGEANCE, POOL, seed, { ...OPTS, busyInstigators: new Set(["aldo"]) })?.roles.vengeur).toBe("bera");
    }
  });

  it("les conditions de pôle et de ville se lisent ; un agrégat absent vaut 0", () => {
    const crise = gabarit({
      key: "crise",
      siteConditions: [{ kind: "regime", aggregate: "legitimacy", max: -30 }],
      roles: [
        { key: "meneur", kind: "instigator", label: "Meneur", conditions: [{ kind: "pole", key: "impulse_prudence", min: 40 }] },
        { key: "cible", kind: "target", label: "Cible", conditions: [] },
      ],
    });
    const pool: CastPool = { ...POOL, people: [...POOL.people, personne("fougue", { poles: { impulse_prudence: 60 } })] };
    expect(castIntrigue(crise, pool, 1, OPTS)).toBeNull();
    const enCrise = { ...pool, regime: { legitimacy: -50 } };
    expect(castIntrigue(crise, enCrise, 1, OPTS)?.roles.meneur).toBe("fougue");
  });

  it("same_site et other_site comparent les villes", () => {
    const loin = gabarit({
      key: "loin",
      roles: [
        { key: "vengeur", kind: "instigator", label: "Vengeur", conditions: [{ kind: "motive", in: ["revenge"] }] },
        { key: "agent", kind: "accomplice", label: "Agent", conditions: [{ kind: "other_site", as: "vengeur" }] },
      ],
    });
    const pool: CastPool = { ...POOL, people: [...POOL.people, personne("exil", { siteId: "v9" })] };
    expect(castIntrigue(loin, pool, 5, OPTS)?.roles.agent).toBe("exil");
  });
});

describe("chooseIntrigue", () => {
  const IMPOSSIBLE = gabarit({
    key: "impossible",
    roles: [
      { key: "x", kind: "instigator", label: "X", conditions: [{ kind: "motive", in: ["faith"] }] },
      { key: "y", kind: "target", label: "Y", conditions: [] },
    ],
  });

  it("ne tire que parmi les gabarits distribuables, de façon reproductible", () => {
    const a = chooseIntrigue([IMPOSSIBLE, VENGEANCE], POOL, 7, OPTS);
    expect(a?.templateKey).toBe("vengeance");
    expect(chooseIntrigue([IMPOSSIBLE, VENGEANCE], POOL, 7, OPTS)).toEqual(a);
  });

  it("rend null quand aucun gabarit ne trouve preneur", () => {
    expect(chooseIntrigue([IMPOSSIBLE], POOL, 7, OPTS)).toBeNull();
  });
});

describe("le schéma du gabarit", () => {
  it("refuse un rôle qui cite un rôle distribué après lui", () => {
    const r = zIntrigueTemplate.safeParse({
      key: "en_avant",
      label: "En avant",
      summary: "Test.",
      stages: STAGES,
      outcomes: { success: [], failure: [] },
      roles: [
        { key: "a", kind: "instigator", label: "A", conditions: [{ kind: "relation", types: ["hates"], to: "b", direction: "out" }] },
        { key: "b", kind: "target", label: "B" },
      ],
    });
    expect(r.success).toBe(false);
  });

  it("exige que le premier rôle soit un instigateur obligatoire", () => {
    const r = zIntrigueTemplate.safeParse({
      key: "sans_tete",
      label: "Sans tête",
      summary: "Test.",
      stages: STAGES,
      outcomes: { success: [], failure: [] },
      roles: [
        { key: "a", kind: "target", label: "A" },
        { key: "b", kind: "instigator", label: "B" },
      ],
    });
    expect(r.success).toBe(false);
  });

  it("refuse un effet qui cite un rôle inconnu", () => {
    const r = zIntrigueTemplate.safeParse({
      key: "effet_perdu",
      label: "Effet perdu",
      summary: "Test.",
      stages: STAGES,
      outcomes: { success: [{ kind: "state", role: "fantome", state: "dead" }], failure: [] },
      roles: [
        { key: "a", kind: "instigator", label: "A" },
        { key: "b", kind: "target", label: "B" },
      ],
    });
    expect(r.success).toBe(false);
  });
});

describe("une personne dans le besoin (V4-221)", () => {
  const besogne = INTRIGUE_TEMPLATES.find((t) => t.key === "besogne_du_manque")!;
  const sansManque = { ...VIVIER_DES_GABARITS, people: VIVIER_DES_GABARITS.people.map((p) => ({ ...p, pression: 0 })) };

  it("une intrigue peut demander un rôle « dans le besoin » et le trouver", () => {
    for (let seed = 1; seed <= 10; seed++) expect(castIntrigue(besogne, VIVIER_DES_GABARITS, seed, { playerMayTakeRoles: false })?.roles.demuni).toBe("demunie_rena");
  });

  it("personne dans le besoin, pas d'intrigue ; un enfant n'est jamais pris", () => {
    expect(castIntrigue(besogne, sansManque, 1, { playerMayTakeRoles: false })).toBeNull();
    const enfant = { ...sansManque, people: sansManque.people.map((p) => (p.id === "demunie_rena" ? { ...p, pression: 90, age: 11 } : p)) };
    expect(castIntrigue(besogne, enfant, 1, { playerMayTakeRoles: false })).toBeNull();
  });
});
