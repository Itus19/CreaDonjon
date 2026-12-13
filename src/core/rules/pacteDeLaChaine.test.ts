import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { zActivationBlockData } from "@/src/core/schemas/rule-blocks/playable";
import { applyRollOperations, eligibleReactions, EMPTY_TURN_USAGE, type PendingRoll } from "@/src/core/rules/rollWindow";
import type { Rng } from "@/src/core/dice/rng";
import type { NpcAttack } from "@/src/core/rules/npcRolls";
import {
  vitesseInvestie,
  ddInvestiDuTexte,
  lancerDepuisDemande,
  ACTIVATION_ATTAQUE_DU_FAMILIER,
  ENGAGEMENT_DU_MAITRE,
  PACTE_DE_LA_CHAINE,
  PERCEPTION_TRANSFEREE,
  attaqueDuFamilierDemandee,
  gesteDeLaPage,
  lancerDepuis,
  attaqueInvestie,
  CHOIX_PAGE_DES_NOMS,
  inscrireSurLaPage,
  pageDesNoms,
  paiementDuFamilier,
  perceptionDemandee,
  placesDeLaPage,
  typeInvestiDemande,
} from "@/src/core/rules/pacteDeLaChaine";

const libre = { pacte: true, engagement: false, attaqueLibre: true, bonusLibre: true, reactionDuFamilier: true };

describe("V4-138 — le paiement de l'attaque du familier", () => {
  it("sans le Pacte de la chaîne, un familier n'attaque pas", () => {
    expect(paiementDuFamilier({ ...libre, pacte: false })).toEqual({ ok: false, raison: "sans_pacte" });
  });
  it("avec le pacte : une attaque cédée, avec la Réaction du familier", () => {
    expect(paiementDuFamilier(libre)).toEqual({ ok: true, paiement: "attaque" });
    expect(paiementDuFamilier({ ...libre, reactionDuFamilier: false })).toEqual({ ok: false, raison: "sans_reaction" });
    expect(paiementDuFamilier({ ...libre, attaqueLibre: false })).toEqual({ ok: false, raison: "sans_attaque" });
  });
  it("l'action Bonus demande l'Engagement du maître des chaînes", () => {
    expect(paiementDuFamilier({ ...libre, demande: "bonus" })).toEqual({ ok: false, raison: "sans_engagement" });
    expect(paiementDuFamilier({ ...libre, engagement: true, demande: "bonus" })).toEqual({ ok: true, paiement: "bonus" });
    expect(paiementDuFamilier({ ...libre, engagement: true, demande: "bonus", bonusLibre: false })).toEqual({ ok: false, raison: "sans_bonus" });
  });
  it("sans demande, l'action Bonus quand plus aucune attaque ne reste (Engagement)", () => {
    expect(paiementDuFamilier({ ...libre, engagement: true, attaqueLibre: false })).toEqual({ ok: true, paiement: "bonus" });
    expect(paiementDuFamilier({ ...libre, engagement: true, attaqueLibre: false, bonusLibre: false })).toEqual({ ok: false, raison: "sans_attaque" });
  });
});

describe("V4-138 — l'attaque investie", () => {
  const morsure: NpcAttack = {
    name: "Morsure",
    melee: true,
    ranged: false,
    attackBonus: 4,
    damage: [{ count: 1, faces: 4, bonus: 2, type: "piercing" }, { count: 1, faces: 6, bonus: 0, type: "poison" }],
    onHit: [{ action: "saving_throw", who: "target", ability: "con", dc: { op: "num", value: 11 }, on_fail: [{ action: "apply_condition", who: "target", key: "poisoned" }] }],
  };
  it("les dégâts physiques deviennent radiants, les autres restent ; la sauvegarde prend le DD de l'occultiste", () => {
    const a = attaqueInvestie(morsure, { type: "radiant", dd: 15 });
    expect(a.damage.map((d) => d.type)).toEqual(["radiant", "poison"]);
    expect(a.onHit?.[0]).toMatchObject({ action: "saving_throw", dc: { op: "num", value: 15 } });
  });
  it("sans choix, rien ne change", () => {
    expect(attaqueInvestie(morsure, { type: null, dd: null })).toEqual(morsure);
  });
});

describe("V4-138 — la phrase du solo", () => {
  it("lit l'attaque du familier, son paiement et son type", () => {
    expect(attaqueDuFamilierDemandee("Mon familier attaque le garde", ["Grisaille"])).toEqual({ paiement: null, type: null });
    expect(attaqueDuFamilierDemandee("Grisaille mord le bandit en action bonus, dégâts nécrotiques", ["Grisaille"])).toEqual({ paiement: "bonus", type: "necrotic" });
    expect(attaqueDuFamilierDemandee("je cède une attaque : mon familier frappe le garde", [])).toEqual({ paiement: "attaque", type: null });
    expect(attaqueDuFamilierDemandee("j'attaque le garde", ["Grisaille"])).toBeNull();
    expect(attaqueDuFamilierDemandee("mon familier va voir la cave", [])).toBeNull();
  });
  it("lit le type investi et la perception transférée", () => {
    expect(typeInvestiDemande("en radiant")).toBe("radiant");
    expect(typeInvestiDemande("rien")).toBeNull();
    expect(perceptionDemandee("je regarde par les yeux de mon corbeau")).toBe(true);
    expect(perceptionDemandee("je regarde la porte")).toBe(false);
  });
});

describe("V4-138 — la page des noms", () => {
  it("autant de places que le Charisme, une au moins", () => {
    expect(placesDeLaPage(4)).toBe(4);
    expect(placesDeLaPage(-1)).toBe(1);
  });
  it("inscrit sans doublon, jusqu'à la page pleine", () => {
    expect(inscrireSurLaPage(["a"], "b", 2)).toEqual({ ok: true, page: ["a", "b"] });
    expect(inscrireSurLaPage(["a"], "a", 2)).toEqual({ ok: false, raison: "deja_inscrit" });
    expect(inscrireSurLaPage(["a", "b"], "c", 2)).toEqual({ ok: false, raison: "page_pleine" });
  });
  it("lit la page dans les choix de la fiche", () => {
    expect(pageDesNoms({ [CHOIX_PAGE_DES_NOMS]: ["a", 3, "b"] })).toEqual(["a", "b"]);
    expect(pageDesNoms({})).toEqual([]);
  });
});

describe("V4-138 — les fiches des manifestations se lisent et se jouent", () => {
  const PLAYABLE = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/playable-2024.json"), "utf-8")) as Record<string, Record<string, unknown>>;
  const bloc = (cle: string) => zActivationBlockData.parse((PLAYABLE[cle] as { activation: unknown }).activation);
  const des = (): Rng => ({ nextInt: () => 0 });
  const degats = (p: Partial<PendingRoll> = {}): PendingRoll => ({
    kind: "damage",
    roller: "participant:orc",
    target: "participant:grisaille",
    natural: null,
    total: 9,
    critRange: 20,
    ac: null,
    dc: null,
    acBonus: 0,
    damage: { base: 9, multiplier: 1 },
    ...p,
  });
  const resistance = bloc(ENGAGEMENT_DU_MAITRE).activations[0]!;
  const candidat = { actorId: "vesper", ruleKey: ENGAGEMENT_DU_MAITRE, activation: resistance, resources: [], used: {}, usage: EMPTY_TURN_USAGE, ownTurnIndex: 0 };
  const offertes = (roll: PendingRoll) =>
    eligibleReactions({ roll, candidates: [candidat], ctx: { actors: { vesper: { conditions: [], features: [], numbers: {} } } }, teams: { vesper: "a", "participant:orc": "b" }, stamp: "1:0", rng: des() }).choices.length;

  it("la Résistance du familier s'offre à son maître seulement, et réduit de moitié", () => {
    expect(offertes(degats({ targetFamiliarOf: "vesper" }))).toBe(1);
    expect(offertes(degats())).toBe(0);
    expect(offertes(degats({ targetFamiliarOf: "autre" }))).toBe(0);
    const r = applyRollOperations(degats({ targetFamiliarOf: "vesper" }), [{ actorId: "vesper", operations: resistance.roll_operations ?? [], numbers: {} }], des());
    expect(r.roll.total).toBe(4);
  });

  it("la Perception transférée pose son effet sur la créature touchée, jusqu'à la fin du prochain tour de l'occultiste", () => {
    const b = bloc(PERCEPTION_TRANSFEREE);
    expect(b.activations[0]!.cost.action).toBe("bonus");
    expect(b.durable_effects[0]!.duration).toEqual({ unit: "until_turn_end", whose: "source", which: "next" });
  });

  it("l'attaque du familier est dite sur la fiche du pacte", () => {
    expect(bloc(PACTE_DE_LA_CHAINE).activations[0]!.id).toBe(ACTIVATION_ATTAQUE_DU_FAMILIER);
  });
});

describe("V4-138 — la phrase de la page des noms", () => {
  const noms = [{ id: "b", name: "Brann Pied-d'Acier" }, { id: "i", name: "Ilyse" }, { id: "v", name: "Vesper" }];
  it("inscrit, efface, ou soi-même", () => {
    expect(gesteDeLaPage("J'inscris le nom de Brann dans mon grimoire", noms, "v")).toEqual({ geste: "inscrire", id: "b" });
    expect(gesteDeLaPage("Ilyse écrit son nom sur la page", noms, "v")).toEqual({ geste: "inscrire", id: "i" });
    expect(gesteDeLaPage("j'efface le nom d'Ilyse de mon codex", noms, "v")).toEqual({ geste: "effacer", id: "i" });
    expect(gesteDeLaPage("j'écris mon nom sur la page des noms", noms, "v")).toEqual({ geste: "inscrire", id: "v" });
    expect(gesteDeLaPage("je lis mon grimoire", noms, "v")).toBeNull();
  });
});

describe("V4-138 — lancer depuis l'espace de la créature liée", () => {
  const effets = [{ ruleKey: "eldritch-invocation-gaze-of-two-minds", effectId: "gaze-of-two-minds", bearer: "participant:grisaille", source: "vesper" }];
  it("lien de l'occultiste et 18 m au plus", () => {
    expect(lancerDepuis({ effets, porteur: "participant:grisaille", lanceur: "vesper", distanceM: 12 })).toEqual({ ok: true });
    expect(lancerDepuis({ effets, porteur: "participant:grisaille", lanceur: "vesper", distanceM: 19.5 })).toEqual({ ok: false, raison: "trop_loin" });
    expect(lancerDepuis({ effets, porteur: "participant:grisaille", lanceur: "autre", distanceM: 3 })).toEqual({ ok: false, raison: "sans_lien" });
    expect(lancerDepuis({ effets, porteur: "participant:grisaille", lanceur: "vesper", distanceM: null })).toEqual({ ok: true });
  });
});

describe("V4-138 — le DD investi lu dans le texte d'une attaque de la table", () => {
  it("dit le DD du lanceur à la place de celui de la fiche", () => {
    expect(ddInvestiDuTexte("Attaque d'arme au corps à corps : +4. Touché : 1 perforant, et la cible doit réussir un jet de sauvegarde de Constitution DD 12 ou être empoisonnée.", 15, "Ysolde")).toBe(
      "Engagement du maître des chaînes : la sauvegarde de cette attaque se fait contre le DD 15 d'Ysolde, pas le DD 12 de la fiche.",
    );
    expect(ddInvestiDuTexte("Hit: 1 piercing. The target must succeed on a DC 10 Constitution saving throw.", 14, "Ysolde")).toContain("DD 14");
  });
  it("ne dit rien sans sauvegarde, ni sans DD de lanceur", () => {
    expect(ddInvestiDuTexte("Touché : 1d4 tranchant.", 15, "Ysolde")).toBeNull();
    expect(ddInvestiDuTexte("sauvegarde de Constitution DD 12", null, "Ysolde")).toBeNull();
  });
});

describe("V4-138 — la phrase qui lance un sort depuis la créature liée", () => {
  it("lit « depuis » suivi du nom, ou « par les yeux »", () => {
    expect(lancerDepuisDemande("je lance trait de feu sur le garde depuis Grisaille", "Grisaille")).toBe(true);
    expect(lancerDepuisDemande("par les yeux de ma chouette, je lance rayon de givre sur le bandit", "Grisaille")).toBe(true);
    expect(lancerDepuisDemande("je lance trait de feu sur le garde", "Grisaille")).toBe(false);
    expect(lancerDepuisDemande("je lance trait de feu depuis le toit", "Grisaille")).toBe(false);
  });
});

describe("V4-138 — le vol ou la nage du familier investi (12 m)", () => {
  it("donne le vol, ou la nage si la forme vole déjà à 12 m ou plus", () => {
    expect(vitesseInvestie({ walk: { value: 6, unit: "m" } })).toEqual({ mode: "fly", metres: 12 });
    expect(vitesseInvestie({ walk: { value: 1.5, unit: "m" }, fly: { value: 18, unit: "m" } })).toEqual({ mode: "swim", metres: 12 });
    expect(vitesseInvestie({ walk: { value: 6, unit: "m" }, fly: { value: 9, unit: "m" } })).toEqual({ mode: "fly", metres: 12 });
  });
  it("rien si la forme vole et nage déjà à 12 m", () => {
    expect(vitesseInvestie({ fly: { value: 12, unit: "m" }, swim: { value: 12, unit: "m" } })).toBeNull();
  });
});
