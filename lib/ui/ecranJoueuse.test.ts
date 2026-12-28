import { describe, expect, it } from "vitest";
import type { PlayerCombatParticipant } from "@/src/core/rules/combatPlayerView";
import type { VueCombatJoueur } from "./combatJoueur";
import {
  BORNES_JOUEUSE_REPOS,
  BORNES_JOUEUSE_TABLETTE,
  BORNES_JOUEUSE_TOUR,
  CLES_POIGNEE_JOUEUSE,
  cleDeMonTour,
  etatsDuRuleset,
  reactionDepenseeDeMaLigne,
  jetonsDeplacables,
  lignesCompactesJoueuse,
  ongletValide,
  ongletsDeLaZone,
  statutPourLaBarre,
  zonesEtEffetsJoueuse,
} from "./ecranJoueuse";

function p(extra: Partial<PlayerCombatParticipant>): PlayerCombatParticipant {
  return {
    id: "p1", label: "Lyra", initiative: 15, displayOrder: 0, side: "ally", entityId: "e1", conditions: [], hp: { current: 22, max: 28, temp: 5 }, wound: null,
    budget: null, position: null, mine: false, formLabel: null, opportunites: [], order: 1, isCurrent: false, ...extra,
  };
}
function vue(participants: PlayerCombatParticipant[], status = "running", round = 2, turnIndex = 0): VueCombatJoueur {
  return { kind: "ok", combat: { id: "c1", name: null, status, round, turnIndex, updatedAt: "2026-12-12T10:00:00Z" }, participants };
}
const blessure = (w: string) => `blessure:${w}`;

describe("lignesCompactesJoueuse (V4-163)", () => {
  it("ne rend jamais de CA, ni les PV chiffrés d'un autre, ni les PV d'un adversaire", () => {
    const l = lignesCompactesJoueuse(
      [
        p({ id: "moi", isCurrent: true, order: 1 }),
        p({ id: "bruna", label: "Bruna", entityId: "e2", order: 2, hp: { current: 5, max: 30, temp: 0 } }),
        p({ id: "g1", label: "Gobelin 1", side: "enemy", entityId: null, hp: null, wound: "bloodied", order: 3 }),
      ],
      "moi",
      blessure
    );
    expect(l.every((x) => x.ca === null)).toBe(true);
    expect(l[0]).toMatchObject({ id: "moi", rang: 1, actif: true, pv: "22/28" });
    expect(l[1]).toMatchObject({ id: "bruna", pv: null });
    expect(l[1]!.anneau).not.toBeNull();
    expect(l[2]).toMatchObject({ id: "g1", pv: null, anneau: null, premierEtat: "blessure:bloodied", autresEtats: 0 });
  });

  it("met l'état de blessure d'un adversaire avant ses états, et compte le reste", () => {
    const [g] = lignesCompactesJoueuse([p({ id: "g1", side: "enemy", hp: null, wound: "hurt", conditions: ["Empoigné", "À terre"] })], "moi", blessure);
    expect(g).toMatchObject({ premierEtat: "blessure:hurt", autresEtats: 2 });
  });

  it("marque hors de combat un adversaire abattu et un allié à 0 PV", () => {
    const l = lignesCompactesJoueuse([p({ id: "g1", side: "enemy", hp: null, wound: "down" }), p({ id: "a", hp: { current: 0, max: 20, temp: 0 } })], "moi", blessure);
    expect(l.map((x) => x.horsCombat)).toEqual([true, true]);
  });

  it("n'invente pas de PV quand le MJ ne les a pas saisis", () => {
    const [moi] = lignesCompactesJoueuse([p({ id: "moi", hp: { current: null, max: null, temp: 0 } })], "moi", blessure);
    expect(moi).toMatchObject({ pv: null, anneau: null, horsCombat: false });
  });
});

describe("jetonsDeplacables", () => {
  const liste = [p({ id: "moi" }), p({ id: "bruna", entityId: "e2" }), p({ id: "loup", mine: true }), p({ id: "g1", side: "enemy", entityId: null })];
  it("n'accorde que son jeton et les créatures qu'elle pilote", () => {
    const peut = jetonsDeplacables(liste, "moi");
    expect(peut("moi")).toBe(true);
    expect(peut("loup")).toBe(true);
    expect(peut("bruna")).toBe(false);
    expect(peut("g1")).toBe(false);
  });
  it("sans participant à elle, rien ne se déplace", () => {
    expect(jetonsDeplacables([p({ id: "bruna" })], null)("bruna")).toBe(false);
  });
});

describe("cleDeMonTour et statutPourLaBarre", () => {
  const moi = p({ id: "moi", entityId: "e1", isCurrent: true });
  it("donne une clé quand le tour est le sien, dans un combat en cours", () => {
    expect(cleDeMonTour(vue([moi]), "e1")).toBe("c1:2:0");
    expect(statutPourLaBarre(vue([moi]), "e1")).toEqual({ enCombat: true, monTour: true });
  });
  it("ne donne rien quand le tour est à un autre, ou hors combat en cours", () => {
    expect(cleDeMonTour(vue([p({ id: "moi", isCurrent: false })]), "e1")).toBeNull();
    expect(cleDeMonTour(vue([moi], "rolling"), "e1")).toBeNull();
    expect(cleDeMonTour({ kind: "none" }, "e1")).toBeNull();
    expect(cleDeMonTour(vue([moi]), null)).toBeNull();
  });
  it("la clé change à chaque tour et à chaque round", () => {
    expect(cleDeMonTour(vue([moi], "running", 3, 0), "e1")).not.toBe(cleDeMonTour(vue([moi], "running", 2, 0), "e1"));
  });
  it("en combat mais pas son tour : la barre le sait, sans « à toi »", () => {
    expect(statutPourLaBarre(vue([p({ id: "moi" })]), "e1")).toEqual({ enCombat: true, monTour: false });
  });
  it("pas de participant à elle : pas de combat pour la barre", () => {
    expect(statutPourLaBarre(vue([p({ id: "x", entityId: "e9" })]), "e1")).toEqual({ enCombat: false, monTour: false });
    expect(statutPourLaBarre({ kind: "none" }, "e1")).toEqual({ enCombat: false, monTour: false });
  });
});

describe("ongletsDeLaZone", () => {
  it("garde les quatre onglets du MJ, dans l'ordre", () => {
    expect(ongletsDeLaZone({ mode: "mj", avecCombat: false })).toEqual(["journal", "zones", "attente", "regles"]);
  });
  it("joueuse sans « En attente » : l'historique, les zones, les règles", () => {
    expect(ongletsDeLaZone({ mode: "joueuse", avecCombat: false })).toEqual(["journal", "zones", "regles"]);
  });
  it("téléphone, à son tour : « Combat » en tête, l'historique cède la place", () => {
    expect(ongletsDeLaZone({ mode: "joueuse", avecCombat: true })).toEqual(["combat", "zones", "regles"]);
  });
  it("à distance, « Fil » remplace le journal ; le MJ garde « En attente »", () => {
    expect(ongletsDeLaZone({ mode: "mj", avecCombat: false, distance: true })).toEqual(["fil", "zones", "attente", "regles"]);
    expect(ongletsDeLaZone({ mode: "joueuse", avecCombat: false, distance: true })).toEqual(["fil", "zones", "regles"]);
  });
  it("à distance, sur téléphone : Combat, Fil, Zones, Règles", () => {
    expect(ongletsDeLaZone({ mode: "joueuse", avecCombat: true, distance: true })).toEqual(["combat", "fil", "zones", "regles"]);
  });
  it("un onglet disparu (le tour a changé) retombe sur le premier", () => {
    expect(ongletValide("combat", ["journal", "zones", "regles"])).toBe("journal");
    expect(ongletValide("zones", ["combat", "zones", "regles"])).toBe("zones");
  });
});

describe("bornes de la poignée des joueuses", () => {
  it("laissent toujours de la place aux deux zones", () => {
    for (const b of [BORNES_JOUEUSE_TOUR, BORNES_JOUEUSE_REPOS, BORNES_JOUEUSE_TABLETTE]) {
      expect(b.min).toBeGreaterThanOrEqual(0.15);
      expect(b.max).toBeLessThanOrEqual(0.85);
      expect(b.defaut).toBeGreaterThanOrEqual(b.min);
      expect(b.defaut).toBeLessThanOrEqual(b.max);
    }
    // À son tour, la fiche a besoin de plus de place que le plan ; au repos, c'est l'inverse.
    expect(BORNES_JOUEUSE_TOUR.defaut).toBeLessThan(BORNES_JOUEUSE_REPOS.defaut);
  });
  it("retiennent la position sous des clés distinctes entre elles et de celle du MJ", () => {
    const cles = Object.values(CLES_POIGNEE_JOUEUSE);
    expect(new Set([...cles, "creadonjon:poignee:bataille-mj"]).size).toBe(cles.length + 1);
  });
});

describe("zonesEtEffetsJoueuse", () => {
  it("liste les zones, les auras (une fois par porteur) et les états, avec leur porteur", () => {
    const liste = [p({ id: "moi", conditions: ["Empoigné"], dansLAuraDe: ["pal"] }), p({ id: "pal", label: "Paladin", entityId: "e2", dansLAuraDe: ["pal"] })];
    const l = zonesEtEffetsJoueuse({ zones: [{ id: "z1", label: "Toile", forme: "cercle", taille: 6, ancreId: "pal", opaque: false }], participants: liste });
    expect(l.map((x) => x.genre)).toEqual(["zone", "aura", "etat"]);
    expect(l[0]).toMatchObject({ titre: "Toile", detail: "Paladin · 6 m" });
    expect(l[1]).toMatchObject({ titre: "Paladin" });
    expect(l[2]).toMatchObject({ titre: "Empoigné", detail: "Lyra" });
  });

  it("V4-166 : une aura posée sur le plan se liste avec son rayon, même sans « dans l'aura de » dit par le MJ", () => {
    const liste = [p({ id: "moi" }), p({ id: "pal", label: "Paladin", entityId: "e2" })];
    const l = zonesEtEffetsJoueuse({ zones: [], participants: liste, auras: [{ porteurId: "pal", rayonM: 3 }] });
    expect(l).toEqual([{ id: "a:pal", genre: "aura", titre: "Paladin", detail: "3 m", duree: [] }]);
  });
});

describe("zonesEtEffetsJoueuse, la lumière et le Savoir du chasseur (V4-166)", () => {
  it("nomme la lumière portée sans la répéter en état, et liste ce que le chasseur sait", () => {
    const liste = [p({ id: "gob", label: "Gobelin", side: "enemy", conditions: ["lumiere:torch", "prone"] })];
    const l = zonesEtEffetsJoueuse({ zones: [{ id: "halo:gob", label: "", forme: "cercle", taille: 12, ancreId: "gob", opaque: false, halo: { vive: 6, faible: 6 } }], participants: liste, savoir: { gob: "aucune immunité" } });
    expect(l).toEqual([
      { id: "z:halo:gob", genre: "lumiere", titre: "Gobelin", detail: "6 m + 6 m", duree: [] },
      { id: "e:gob:prone", genre: "etat", titre: "À terre", detail: "Gobelin", duree: [] },
      { id: "s:gob", genre: "savoir", titre: "Gobelin", detail: "aucune immunité", duree: [] },
    ]);
  });
});

describe("etatsDuRuleset", () => {
  it("ne garde que les noms des états, sans doublon ni nom vide", () => {
    const entrees = [
      { entryType: "condition", name: "Aveuglé" },
      { entryType: "spell", name: "Boule de feu" },
      { entryType: "condition", name: "Empoisonné" },
      { entryType: "condition", name: "Aveuglé" },
      { entryType: "condition", name: "  " },
    ];
    expect(etatsDuRuleset(entrees)).toEqual(["Aveuglé", "Empoisonné"]);
  });

  it("rend une liste vide tant que les règles ne sont pas arrivées", () => {
    expect(etatsDuRuleset([])).toEqual([]);
  });
});

describe("reactionDepenseeDeMaLigne (V4-163)", () => {
  const combat = { round: 2, turnIndex: 1 };
  it("masque le point quand la vue ne dit rien", () => {
    expect(reactionDepenseeDeMaLigne({ order: 2 }, combat)).toBeUndefined();
  });
  it("jamais dépensée : disponible", () => {
    expect(reactionDepenseeDeMaLigne({ order: 2, reactionAt: null }, combat)).toBe(false);
  });
  it("dépensée ce round : indisponible jusqu'à son prochain tour", () => {
    expect(reactionDepenseeDeMaLigne({ order: 3, reactionAt: "2:0" }, combat)).toBe(true);
  });
  it("dépensée au round précédent : de nouveau disponible", () => {
    expect(reactionDepenseeDeMaLigne({ order: 2, reactionAt: "1:0" }, combat)).toBe(false);
  });
});
