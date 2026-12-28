import { afterEach, describe, expect, it, vi } from "vitest";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import type { PlayerCombatParticipant } from "@/src/core/rules/combatPlayerView";
import { conversionDesPastilles, PREFIXE_CONVERSION, PREFIXE_TECHNIQUE, pastilleDuDelai, preReglageCible, techniquesPourLaFrappe, type ParametresJetCible, type TextesJetCible } from "@/lib/ui/jetCibleOutil";

const textes: TextesJetCible = {
  libelle: (cle, cible) => `${cle} — ${cible}`,
  erreurJet: "Jet impossible",
  allie: "Allié",
  adversaire: "Adversaire",
  lancerDegats: (formule) => (formule ? `Lancer les dégâts · ${formule}` : "Lancer les dégâts"),
  validerDegats: "Valider · dégâts",
  faireEchouer: "Faire échouer",
  refusMj: "Raté (MJ) — aucun dégât",
  blessure: (etat) => ({ unhurt: "Indemne", hurt: "Blessé", bloodied: "En sang", down: "Hors de combat" })[etat],
};

function participant(id: string, label: string, estAllie: boolean): CombatParticipantRow {
  return { id, label, is_ally: estAllie, hp_max: 20, hp_current: 20, temp_hp: 0 } as unknown as CombatParticipantRow;
}

const participants = [participant("worg", "Worg", false), participant("leonie", "Léonie", true)];
const reponseTouche = (cibleId: string) => ({
  ok: true,
  verdict: "hit",
  amount: null,
  facts: [],
  changes: [],
  hints: [],
  ignored: [],
  targetOutOfFight: false,
  chained: { kind: "damage", actor: { kind: "participant", participantId: "worg" }, action: { kind: "monster_action", name: "Morsure" }, targetId: cibleId, critical: false },
  rollEventId: "r",
  saveRequestId: null,
  dice: { total: 17, trace: [{ text: "1d20 (12)", value: 12 }, { text: "+5", value: 5 }], pair: null, naturalD20: 12 },
});

function parametres(extra: Partial<ParametresJetCible>): ParametresJetCible {
  return {
    titre: "Morsure · Touche",
    titreDegats: "Morsure · Dégâts",
    kind: "attack",
    action: { kind: "monster_action", name: "Morsure" },
    acteur: { kind: "participant", participantId: "worg" },
    nomActeur: "Worg",
    formule: "1d6 + 2",
    modifier: 5,
    touche: true,
    participants,
    campaignId: "c",
    combatId: "k",
    textes,
    apresJet: () => {},
    ...extra,
  };
}

afterEach(() => vi.unstubAllGlobals());

function reponduPar(corps: unknown) {
  const fetchSimule = vi.fn(async () => new Response(JSON.stringify(corps), { status: 200 }));
  vi.stubGlobal("fetch", fetchSimule);
  return fetchSimule;
}

describe("preReglageCible", () => {
  it("liste les participants, avec leur camp", () => {
    const preset = preReglageCible(parametres({}));
    expect(preset.cibles?.map((c) => c.label)).toEqual(["Worg", "Léonie"]);
    expect(preset.cibles?.[1].info).toContain("Allié");
    expect(preset.avantageLibre).toBe(true);
    expect(preset.dice).toEqual({ d20: 1 });
  });

  it("une touche d'un monstre sur un adversaire propose directement les dégâts, avec la formule et les dés des dégâts", async () => {
    reponduPar(reponseTouche("worg"));
    const sortie = await preReglageCible(parametres({})).lancer?.("worg", { avantage: "normal" });
    expect(sortie?.suite?.libelle).toBe("Lancer les dégâts · 1d6 + 2");
    expect(sortie?.suite?.refus).toBeUndefined();
    expect(sortie?.suite?.preReglage?.label).toBe("Morsure · Dégâts");
    expect(sortie?.suite?.preReglage?.dice).toEqual({ d6: 1 });
    expect(sortie?.suite?.preReglage?.modifier).toBe(2);
  });

  it("une touche d'un monstre sur un allié demande la validation du MJ, sans rien lancer pour le refus", async () => {
    const fetchSimule = reponduPar(reponseTouche("leonie"));
    const sortie = await preReglageCible(parametres({})).lancer?.("leonie", { avantage: "normal" });
    expect(sortie?.suite?.libelle).toBe("Valider · dégâts");
    expect(sortie?.suite?.refus?.libelle).toBe("Faire échouer");
    expect(sortie?.suite?.refus?.sortie).toMatchObject({ what: "Raté (MJ) — aucun dégât", sansTotal: true });
    expect(fetchSimule).toHaveBeenCalledTimes(1);
  });

  it("un personnage qui touche un allié n'a pas de validation du MJ", async () => {
    reponduPar({ ...reponseTouche("leonie"), chained: { ...reponseTouche("leonie").chained, actor: { kind: "character", entityId: "e" } } });
    const sortie = await preReglageCible(parametres({ acteur: { kind: "character", entityId: "e" } })).lancer?.("leonie", { avantage: "normal" });
    expect(sortie?.suite?.refus).toBeUndefined();
  });

  it("lancer la suite relance les dégâts sur la même cible et affiche l'effet", async () => {
    const fetchSimule = reponduPar(reponseTouche("worg"));
    const sortie = await preReglageCible(parametres({})).lancer?.("worg", { avantage: "normal" });
    fetchSimule.mockImplementationOnce(async () =>
      new Response(JSON.stringify({ ...reponseTouche("worg"), verdict: null, chained: null, amount: 4, changes: ["Worg : 20 → 16 PV (note)"], dice: { total: 4, trace: [{ text: "1d6 (2)", value: 2 }, { text: "+2", value: 2 }], pair: null, naturalD20: null } }), { status: 200 })
    );
    const degats = await sortie?.suite?.lancer();
    expect(degats).toMatchObject({ what: "Worg : 20 → 16 PV", total: 4, verdict: null });
    const corps = JSON.parse((fetchSimule.mock.calls[1] as unknown as [string, RequestInit])[1].body as string);
    expect(corps).toMatchObject({ kind: "damage", targetId: "worg", critical: false });
  });

  it("sans cible choisie, rien n'est lancé", async () => {
    const fetchSimule = reponduPar({});
    expect(await preReglageCible(parametres({})).lancer?.(null, { avantage: "normal" })).toBeNull();
    expect(fetchSimule).not.toHaveBeenCalled();
  });
});

describe("preReglageCible · joueuse (V3.1-107)", () => {
  const vue = [
    { id: "worg", label: "Worg", side: "enemy", wound: "bloodied", hp: null },
    { id: "leonie", label: "Léonie", side: "ally", wound: null, hp: { current: 15, max: 20, temp: 2 } },
  ] as unknown as PlayerCombatParticipant[];
  const acteur = { kind: "character", entityId: "e" } as const;
  const joueuse = () => parametres({ acteur, nomActeur: "Léonie", action: { kind: "weapon", itemId: "epee" }, participants: [], joueur: vue });
  const touche = (jeton?: string) => ({
    ...reponseTouche("worg"),
    changes: [],
    chained: { kind: "damage", actor: acteur, action: { kind: "weapon", itemId: "epee" }, targetId: "worg", critical: false, ...(jeton ? { token: jeton } : {}) },
  });

  it("liste la vue filtrée : état de blessure d'un adversaire, PV d'un allié", () => {
    expect(preReglageCible(joueuse()).cibles).toEqual([
      { id: "worg", label: "Worg", info: "Adversaire · En sang" },
      // V4-171 : les PV chiffrés d'un allié, pour l'aperçu d'une réserve de soins (jamais ceux d'un adversaire).
      { id: "leonie", label: "Léonie", info: "Allié · 17/20", pv: { current: 15, max: 20 } },
    ]);
  });

  it("lance par la route de la joueuse, sans critique ni secret, puis renvoie le jeton avec les dégâts", async () => {
    const fetchSimule = reponduPar(touche("jeton-signe"));
    const sortie = await preReglageCible(joueuse()).lancer?.("worg", { avantage: "advantage" });
    const [url, init] = fetchSimule.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/campaigns/c/combats/k/player-targeted-roll");
    const corps = JSON.parse(init.body as string);
    expect(corps).toEqual({ kind: "attack", actor: acteur, action: { kind: "weapon", itemId: "epee" }, targetId: "worg", advantage: "advantage" });

    fetchSimule.mockImplementationOnce(async () => new Response(JSON.stringify({ ...touche(), verdict: null, chained: null, amount: 4, changes: ["Un adversaire est blessé"], dice: null }), { status: 200 }));
    await sortie?.suite?.lancer();
    const degats = JSON.parse((fetchSimule.mock.calls[1] as unknown as [string, RequestInit])[1].body as string);
    expect(degats).toMatchObject({ kind: "damage", targetId: "worg", damageToken: "jeton-signe" });
    expect(degats).not.toHaveProperty("critical");
  });

  it("un refus du serveur (503) est affiché tel quel", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: "Le moteur n'a pas pu résoudre ce jet. Prévenez le MJ." }), { status: 503 })));
    await expect(preReglageCible(joueuse()).lancer?.("worg", { avantage: "normal" })).rejects.toThrow("Le moteur n'a pas pu résoudre ce jet. Prévenez le MJ.");
  });
});


describe("preReglageCible — Métamagie (V4-134, esquisses 1A et 2A)", () => {
  const sort = { kind: "spell" as const, spellKey: "fire-bolt", slotLevel: 0 };
  const rate = { ...reponseTouche("worg"), verdict: "miss", chained: null };
  const corpsEnvoye = (f: ReturnType<typeof vi.fn>, n: number) => JSON.parse((f.mock.calls[n] as unknown as [unknown, { body: string }])[1].body);

  it("les pastilles cochées partent en `metamagic` et `transmuteTo`", async () => {
    const f = reponduPar(rate);
    await preReglageCible(parametres({ kind: "spell_attack", action: sort })).lancer?.("worg", { avantage: "normal", pastilles: ["mm:heightened", "mm:transmuted:cold"] });
    expect(corpsEnvoye(f, 0).action).toMatchObject({ metamagic: ["heightened", "transmuted"], transmuteTo: "cold" });
  });

  it("un raté propose la relance de Sort ciblé, sans les autres options ; la relance ne la repropose pas", async () => {
    const f = reponduPar(rate);
    const sortie = await preReglageCible(parametres({ kind: "spell_attack", action: sort, relanceCiblee: "Relancer l'attaque · Sort ciblé · 1 pt" })).lancer?.("worg", { avantage: "normal", pastilles: ["mm:subtle"] });
    expect(sortie?.suite?.libelle).toBe("Relancer l'attaque · Sort ciblé · 1 pt");
    const relance = await sortie?.suite?.lancer();
    expect(corpsEnvoye(f, 1).action).toEqual({ kind: "spell", spellKey: "fire-bolt", slotLevel: 0, seekingReroll: true });
    expect(relance?.suite).toBeUndefined();
  });

  it("sans Sort ciblé choisi, un raté ne propose rien", async () => {
    reponduPar(rate);
    const sortie = await preReglageCible(parametres({ kind: "spell_attack", action: sort })).lancer?.("worg", { avantage: "normal" });
    expect(sortie?.suite).toBeUndefined();
  });
});

describe("preReglageCible — sort de zone d'un PJ (V4-144, esquisse A)", () => {
  const sphere = { shape: "sphere" as const, size: 6, origin: "point" as const };
  const sort = { kind: "spell" as const, spellKey: "fireball", slotLevel: 3 };
  const pos = (id: string, label: string, x: number, allie: boolean, extra: Record<string, unknown> = {}) =>
    ({ id, label, is_ally: allie, hp_max: 20, hp_current: 20, temp_hp: 0, pos_x: x, pos_y: 0, entity_id: null, ...extra }) as unknown as CombatParticipantRow;
  const lignes = [pos("kaelis", "Kaëlis", 0, true, { entity_id: "e-kaelis" }), pos("worg", "Worg", 20, false), pos("gobelin", "Gobelin", 23, false), pos("loin", "Loin", 50, false)];
  const zone = (extra: Partial<ParametresJetCible> = {}) =>
    parametres({ kind: "spell_save", action: sort, acteur: { kind: "character", entityId: "e-kaelis" }, nomActeur: "Kaëlis", participants: lignes, touche: false, formule: "8d6", zone: sphere, ...extra });

  it("la première cochée entraîne celles que la zone couvre sur le plan", () => {
    expect(preReglageCible(zone()).ciblesMultiples?.("worg")).toEqual(["worg", "gobelin"]);
  });

  it("sans zone, ou pour une attaque, une seule cible comme avant", () => {
    expect(preReglageCible(zone({ zone: null })).ciblesMultiples).toBeUndefined();
    expect(preReglageCible(zone({ kind: "spell_attack" })).ciblesMultiples).toBeUndefined();
  });

  it("les autres cibles cochées partent en `extraTargetIds`", async () => {
    const f = reponduPar({ ...reponseTouche("worg"), verdict: null, chained: null, dice: null });
    await preReglageCible(zone()).lancer?.("worg", { avantage: "normal", autresCibles: ["gobelin", "worg"] });
    const corps = JSON.parse((f.mock.calls[0] as unknown as [unknown, { body: string }])[1].body);
    expect(corps).toMatchObject({ kind: "spell_save", targetId: "worg", extraTargetIds: ["gobelin"] });
  });

  it("depuis la vue de la joueuse : positions et camps, le lanceur trouvé par sa fiche", async () => {
    const vue = [
      { id: "kaelis", label: "Kaëlis", side: "ally", entityId: "e-kaelis", position: { x: 0, y: 0 }, wound: null, hp: { current: 20, max: 20, temp: 0 } },
      { id: "worg", label: "Worg", side: "enemy", entityId: null, position: { x: 20, y: 0 }, wound: "hurt", hp: null },
      { id: "gobelin", label: "Gobelin", side: "enemy", entityId: null, position: { x: 23, y: 0 }, wound: "down", hp: null },
      { id: "ours", label: "Ours", side: "enemy", entityId: null, position: { x: 21, y: 0 }, wound: "unhurt", hp: null },
    ] as unknown as PlayerCombatParticipant[];
    const pre = preReglageCible(zone({ participants: [], joueur: vue }));
    expect(pre.ciblesMultiples?.("worg")).toEqual(["worg", "ours"]);
    const f = reponduPar({ ...reponseTouche("worg"), verdict: null, chained: null, dice: null });
    await pre.lancer?.("worg", { avantage: "normal", autresCibles: ["ours"] });
    const [url, init] = f.mock.calls[0] as unknown as [string, { body: string }];
    expect(url).toBe("/api/campaigns/c/combats/k/player-targeted-roll");
    expect(JSON.parse(init.body)).toMatchObject({ targetId: "worg", extraTargetIds: ["ours"] });
  });
});

describe("preReglageCible — épargner des cibles cochées (V4-144, esquisse A)", () => {
  const sphere = { shape: "sphere" as const, size: 6, origin: "point" as const };
  const sort = { kind: "spell" as const, spellKey: "fireball", slotLevel: 3 };
  const zone = () => parametres({ kind: "spell_save", action: sort, acteur: { kind: "character", entityId: "e" }, touche: false, formule: "8d6", zone: sphere });

  it("propose l'épargne avec le Façonneur ou le Sort prudent", () => {
    expect(preReglageCible(zone()).epargnePar).toEqual(["spared", "mm:careful"]);
  });

  it("les cibles marquées « Épargné » partent en `protectedIds`, seulement à plusieurs cibles", async () => {
    const f = reponduPar({ ...reponseTouche("worg"), verdict: null, chained: null, dice: null });
    await preReglageCible(zone()).lancer?.("worg", { avantage: "normal", pastilles: ["spared"], autresCibles: ["leonie"], protegees: ["leonie"] });
    expect(JSON.parse((f.mock.calls[0] as unknown as [unknown, { body: string }])[1].body).action).toMatchObject({ spared: true, protectedIds: ["leonie"] });
    await preReglageCible(zone()).lancer?.("worg", { avantage: "normal", pastilles: ["spared"], protegees: ["worg"] });
    expect(JSON.parse((f.mock.calls[1] as unknown as [unknown, { body: string }])[1].body).action).not.toHaveProperty("protectedIds");
  });
});

describe("preReglageCible — prononcer un mot de pouvoir (V4-151, esquisse A)", () => {
  const mot = { kind: "spell" as const, spellKey: "power-word-kill", slotLevel: 9 };
  const ligne = (id: string, label: string) => ({ id, label, is_ally: false, hp_max: 7, hp_current: 7, temp_hp: 0, pos_x: null, pos_y: null, entity_id: null }) as unknown as CombatParticipantRow;
  const lignes = [ligne("g1", "Gobelin"), ligne("g2", "Gobelin 2")];
  const prononcer = (extra: Partial<ParametresJetCible> = {}) => parametres({ kind: "spell_effect", action: mot, participants: lignes, touche: false, formule: null, ...extra });

  it("sous le Verbe de la création, deux cases à cocher au plus, sans entraîner personne", () => {
    const pre = preReglageCible(prononcer({ ciblesMax: 2 }));
    expect(pre.ciblesMax).toBe(2);
    expect(pre.ciblesMultiples?.("g1")).toEqual(["g1"]);
  });

  it("sans le Verbe, une cible comme avant", () => {
    expect(preReglageCible(prononcer({ ciblesMax: 1 })).ciblesMultiples).toBeUndefined();
    expect(preReglageCible(prononcer()).ciblesMultiples).toBeUndefined();
  });

  it("la seconde cible part en `extraTargetIds`, le genre en `spell_effect`", async () => {
    const f = reponduPar({ ...reponseTouche("g1"), verdict: null, chained: null, dice: null });
    await preReglageCible(prononcer({ ciblesMax: 2 })).lancer?.("g1", { avantage: "normal", autresCibles: ["g2"] });
    const corps = JSON.parse((f.mock.calls[0] as unknown as [unknown, { body: string }])[1].body);
    expect(corps).toMatchObject({ kind: "spell_effect", targetId: "g1", extraTargetIds: ["g2"] });
  });
});

describe("techniquesPourLaFrappe (V4-172, esquisse 2A)", () => {
  const p = (x: string) => ({ id: `${PREFIXE_TECHNIQUE}${x}`, libelle: x });
  const toutes = ["stunning", "addle", "push", "topple", "quivering"].map(p);
  const ids = (l: { id: string }[]) => l.map((x) => x.id.slice(PREFIXE_TECHNIQUE.length));

  it("la Paume ne suit qu'une frappe du Déluge, la Paume vibratoire qu'une frappe à mains nues", () => {
    expect(ids(techniquesPourLaFrappe(toutes, { kind: "weapon", itemId: "unarmed", monkStrike: "flurry" }))).toEqual(["stunning", "addle", "push", "topple", "quivering"]);
    expect(ids(techniquesPourLaFrappe(toutes, { kind: "weapon", itemId: "unarmed" }))).toEqual(["stunning", "quivering"]);
    expect(ids(techniquesPourLaFrappe(toutes, { kind: "weapon", itemId: "baton" }))).toEqual(["stunning"]);
  });

  it("rien pour un sort ou sans pastilles", () => {
    expect(techniquesPourLaFrappe(toutes, { kind: "spell", spellKey: "x", slotLevel: 0 } as never)).toEqual([]);
    expect(techniquesPourLaFrappe(undefined, { kind: "weapon", itemId: "unarmed" })).toEqual([]);
  });
});

describe("preReglageCible — l'abri du plan (V4-161)", () => {
  const posee = (id: string, label: string, x: number, y: number, allie: boolean) => ({ ...participant(id, label, allie), pos_x: x, pos_y: y }) as unknown as CombatParticipantRow;
  const sur = [posee("worg", "Worg", 0.75, 0.75, false), posee("leonie", "Léonie", 6.75, 0.75, true)];
  const caisse = [{ c: 2, r: 0, k: "half" as const }];

  it("lit l'abri entre l'attaquant et la cible, seulement pour une attaque du MJ", () => {
    expect(preReglageCible(parametres({ participants: sur, obstacles: caisse })).abri?.("leonie")).toBe("half");
    expect(preReglageCible(parametres({ participants: sur, obstacles: [{ c: 2, r: 0, k: "wall" }] })).abri?.("leonie")).toBe("total");
    expect(preReglageCible(parametres({ participants: sur })).abri).toBeUndefined();
    expect(preReglageCible(parametres({ participants: sur, obstacles: caisse, kind: "damage", touche: false })).abri).toBeUndefined();
  });

  it("un jeton non posé : rien à lire", () => {
    const nonPosees = participants.map((x) => ({ ...x, pos_x: null, pos_y: null }));
    expect(preReglageCible(parametres({ participants: nonPosees, obstacles: caisse })).abri?.("leonie")).toBeNull();
  });

  it("sans réglage, le corps n'a pas de cover ; avec, il le porte", async () => {
    const f = reponduPar({ ...reponseTouche("leonie"), chained: null });
    await preReglageCible(parametres({ participants: sur, obstacles: caisse })).lancer?.("leonie", { avantage: "normal" });
    const corps = (n: number) => JSON.parse(String((f.mock.calls[n] as unknown as [string, RequestInit])[1].body)) as Record<string, unknown>;
    expect(corps(0)).not.toHaveProperty("cover");
    await preReglageCible(parametres({ participants: sur, obstacles: caisse })).lancer?.("leonie", { avantage: "normal", cover: "none" });
    expect(corps(1).cover).toBe("none");
  });
});

describe("preReglageCible — rôdeur Chasseur (V4-173, esquisses 2A, 3A et 4A)", () => {
  const rodeur = { briseur: true, proieSuperieure: true, briseurTitre: "Briseur de hordes · une fois par tour", proieTitre: "Proie supérieure" };
  const vue = [
    { id: "gob1", label: "Gobelin 1", side: "enemy", wound: null, hp: null, position: { x: 0, y: 0 } },
    { id: "gob2", label: "Gobelin 2", side: "enemy", wound: null, hp: null, position: { x: 1.5, y: 0 } },
    { id: "hob", label: "Hobgobelin", side: "enemy", wound: null, hp: null, position: { x: 6, y: 0 } },
    { id: "loin", label: "Loup", side: "enemy", wound: null, hp: null, position: { x: 30, y: 0 } },
    { id: "ilyane", label: "Ilyane", side: "ally", wound: null, hp: { current: 20, max: 20, temp: 0 }, position: { x: -1, y: 0 } },
  ] as unknown as PlayerCombatParticipant[];
  const acteur = { kind: "character", entityId: "e" } as const;
  const arc = { kind: "weapon", itemId: "arc" } as const;
  const rodeuse = (extra: Partial<ParametresJetCible> = {}) => parametres({ acteur, nomActeur: "Ilyane", action: arc, participants: [], joueur: vue, rodeur, ...extra });
  const touche = {
    ...reponseTouche("gob1"),
    chained: { kind: "damage", actor: acteur, action: arc, targetId: "gob1", critical: false, token: "jeton" },
  };

  it("Briseur de hordes : une pastille par adversaire à 1,5 m, qui ouvre la même arme avec hordeBreaker", async () => {
    reponduPar(touche);
    const sortie = await preReglageCible(rodeuse()).lancer?.("gob1", { avantage: "normal" });
    expect(sortie?.ouvertures?.titre).toBe("Briseur de hordes · une fois par tour");
    expect(sortie?.ouvertures?.choix.map((c) => c.cibleId)).toEqual(["gob2"]);

    const fetchSimule = reponduPar(touche);
    await sortie?.ouvertures?.choix[0]?.preReglage.lancer?.("gob2", { avantage: "normal" });
    const [, init] = fetchSimule.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toMatchObject({ targetId: "gob2", action: { kind: "weapon", itemId: "arc", hordeBreaker: true } });
  });

  it("l'attaque du Briseur de hordes n'en propose pas une autre", async () => {
    reponduPar(touche);
    const sortie = await preReglageCible(rodeuse({ action: { ...arc, hordeBreaker: true } })).lancer?.("gob1", { avantage: "normal" });
    expect(sortie?.ouvertures).toBeUndefined();
  });

  it("sans l'option, rien n'est proposé", async () => {
    reponduPar(touche);
    const sortie = await preReglageCible(rodeuse({ rodeur: undefined })).lancer?.("gob1", { avantage: "normal" });
    expect(sortie?.ouvertures).toBeUndefined();
  });

  it("Proie supérieure : les dégâts proposent les adversaires à 9 m, la pastille choisie part sur l'action d'arme", async () => {
    reponduPar(touche);
    const sortie = await preReglageCible(rodeuse()).lancer?.("gob1", { avantage: "normal" });
    const pastilles = sortie?.suite?.preReglage?.pastilles;
    expect(pastilles?.map((p) => p.id)).toEqual(["proie:gob2", "proie:hob"]);
    expect(pastilles?.[0]).toMatchObject({ groupe: "proie", titreGroupe: "Proie supérieure" });

    const fetchSimule = reponduPar({ ...touche, verdict: null, chained: null });
    await sortie?.suite?.lancer({ pastilles: ["proie:hob"] });
    const [, init] = fetchSimule.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toMatchObject({ kind: "damage", action: { kind: "weapon", itemId: "arc", proieSuperieure: "hob" } });
  });

  it("Proie supérieure et dé de la table : les dés saisis partent avec la pastille (V4-159)", async () => {
    reponduPar(touche);
    const sortie = await preReglageCible(rodeuse()).lancer?.("gob1", { avantage: "normal" });
    const fetchSimule = reponduPar({ ...touche, verdict: null, chained: null });
    await sortie?.suite?.lancer({ pastilles: ["proie:hob"], des: [{ faces: 8, value: 6 }] });
    const [, init] = fetchSimule.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toMatchObject({ kind: "damage", action: { proieSuperieure: "hob" }, tableDice: [{ faces: 8, value: 6 }] });
  });

  it("Savoir du chasseur : une étiquette dans la liste des cibles de la joueuse", () => {
    const cibles = preReglageCible(rodeuse({ savoir: { gob1: "Résiste : froid" } })).cibles;
    expect(cibles?.find((c) => c.id === "gob1")?.savoir).toBe("Résiste : froid");
    expect(cibles?.find((c) => c.id === "gob2")).not.toHaveProperty("savoir");
  });
});

describe("preReglageCible — l'abri en aperçu chez la joueuse (V4-161)", () => {
  const vue = [
    { id: "moi", label: "Ilyane", side: "ally", entityId: "e", conditions: [], wound: null, hp: null, position: { x: 0.75, y: 0.75 } },
    { id: "worg", label: "Worg", side: "enemy", entityId: null, conditions: [], wound: null, hp: null, position: { x: 6.75, y: 0.75 } },
  ] as unknown as PlayerCombatParticipant[];
  const joueuse = (extra: Partial<ParametresJetCible> = {}) => parametres({ acteur: { kind: "character", entityId: "e" }, nomActeur: "Ilyane", action: { kind: "weapon", itemId: "arc" }, participants: [], joueur: vue, ...extra });

  it("lu sur sa vue, figé (ni ignorer, ni ajouter)", () => {
    const r = preReglageCible(joueuse({ obstacles: [{ c: 2, r: 0, k: "half" }] }));
    expect(r.abriFige).toBe(true);
    expect(r.abri?.("worg")).toBe("half");
  });

  it("sans obstacles lus, ou pour des dégâts : rien", () => {
    expect(preReglageCible(joueuse()).abri).toBeUndefined();
    expect(preReglageCible(joueuse({ obstacles: [], kind: "damage", touche: false })).abri).toBeUndefined();
  });
});

describe("preReglageCible · Déceler vise qui lance (V4-175)", () => {
  const sort = { kind: "spell", spellKey: "detect-evil-and-good", slotLevel: 1 } as const;
  it("le MJ : la seule cible est la ligne du lanceur, posée d'office", () => {
    const pre = preReglageCible(parametres({ kind: "spell_effect", action: sort, acteur: { kind: "participant", participantId: "leonie" }, touche: false, formule: null, soiSeul: true }));
    expect(pre.cibles?.map((c) => c.id)).toEqual(["leonie"]);
    expect(pre.cibleImposee).toBe("leonie");
  });
  it("la joueuse : sa propre ligne, lue dans sa vue du combat", () => {
    const vue = [
      { id: "worg", label: "Worg", side: "enemy", wound: "bloodied", hp: null },
      { id: "p-leonie", entityId: "e", label: "Léonie", side: "ally", wound: null, hp: { current: 15, max: 20, temp: 0 } },
    ] as unknown as PlayerCombatParticipant[];
    const pre = preReglageCible(parametres({ kind: "spell_effect", action: sort, acteur: { kind: "character", entityId: "e" }, participants: [], joueur: vue, touche: false, formule: null, soiSeul: true }));
    expect(pre.cibleImposee).toBe("p-leonie");
    expect(pre.cibles?.map((c) => c.id)).toEqual(["p-leonie"]);
  });
  it("sans soiSeul, rien n'est imposé", () => {
    expect(preReglageCible(parametres({})).cibleImposee).toBeUndefined();
  });
});

describe("V4-175 (esquisse A) — la pastille du délai d'un sort qui relève", () => {
  const delai = { dansLeDelai: "dans le délai", depasse: "délai dépassé", inconnu: "moment inconnu", enVie: "en vie", encore: (n: number, u: string) => `encore ${n} ${u}` };
  it("Retour à la vie (1 minute) : mort il y a 3 rounds, encore 7 rounds", () => {
    expect(pastilleDuDelai({ minutes: 0.3 }, 1, delai)).toEqual({ pastille: { texte: "dans le délai", ton: "ok" }, reste: "encore 7 round" });
  });
  it("dépassé, inconnu, en vie", () => {
    expect(pastilleDuDelai({ minutes: 1.1 }, 1, delai).pastille).toEqual({ texte: "délai dépassé", ton: "ko" });
    expect(pastilleDuDelai({ minutes: null }, 1, delai).pastille).toEqual({ texte: "moment inconnu", ton: "neutre" });
    expect(pastilleDuDelai(undefined, 1, delai).pastille.texte).toBe("en vie");
  });
  it("Rappel à la vie (10 jours) : mort la veille, encore 9 jours", () => {
    expect(pastilleDuDelai({ minutes: 1440 }, 14400, delai).reste).toBe("encore 9 jour");
  });
  it("la joueuse : la pastille vient de sa vue du combat, le reste s'ajoute sous le nom", () => {
    const vue = [
      { id: "aldric", label: "Aldric", side: "ally", wound: null, hp: { current: 0, max: 20, temp: 0 }, mort: { minutes: 0.2 } },
      { id: "leonie", label: "Léonie", side: "ally", wound: null, hp: { current: 15, max: 20, temp: 0 } },
    ] as unknown as PlayerCombatParticipant[];
    const pre = preReglageCible(parametres({ kind: "spell_effect", action: { kind: "spell", spellKey: "revivify", slotLevel: 3 }, acteur: { kind: "character", entityId: "e" }, participants: [], joueur: vue, touche: false, formule: null, delaiMinutes: 1, textes: { ...textes, delai } }));
    expect(pre.cibles?.[0]?.pastille?.ton).toBe("ok");
    expect(pre.cibles?.[0]?.info).toContain("encore 8 round");
    expect(pre.cibles?.[1]?.pastille?.texte).toBe("en vie");
  });
  it("le MJ : la mort lue sur la ligne du détail du combat", () => {
    const morts = [{ ...participant("worg", "Worg", false), hp_current: 0, mort: { minutes: 2 } }, participant("leonie", "Léonie", true)];
    const pre = preReglageCible(parametres({ kind: "spell_effect", action: { kind: "spell", spellKey: "revivify", slotLevel: 3 }, participants: morts, touche: false, formule: null, delaiMinutes: 1, textes: { ...textes, delai } }));
    expect(pre.cibles?.[0]?.pastille).toEqual({ texte: "délai dépassé", ton: "ko" });
  });
});

describe("preReglageCible — bouclier maudit à la table sans positions (V4-95, esquisse A)", () => {
  const boucliers = { porteurs: [{ id: "leonie", label: "Léonie" }], libelle: (nom: string) => `Bouclier de ${nom} : à 3 m de la cible ?` };
  const rate = { ...reponseTouche("worg"), verdict: "miss", chained: null };
  const corpsEnvoye = (f: ReturnType<typeof vi.fn>) => JSON.parse((f.mock.calls[0] as unknown as [unknown, { body: string }])[1].body);

  it("une attaque du MJ propose une pastille par porteur sans position ; cochée, le tir part avec `attirePar`", async () => {
    const preset = preReglageCible(parametres({ boucliers }));
    expect(preset.pastilles?.map((p) => p.libelle)).toEqual(["Bouclier de Léonie : à 3 m de la cible ?"]);
    const f = reponduPar(rate);
    await preset.lancer?.("worg", { avantage: "normal", pastilles: ["bouclier:leonie"] });
    expect(corpsEnvoye(f).attirePar).toBe("leonie");
  });

  it("pas de pastille quand le porteur a une position sur le plan, ni hors d'une attaque", () => {
    const places = [participant("worg", "Worg", false), { ...participant("leonie", "Léonie", true), pos_x: 2, pos_y: 3 }];
    expect(preReglageCible(parametres({ boucliers, participants: places })).pastilles).toBeUndefined();
    expect(preReglageCible(parametres({ boucliers, kind: "damage" })).pastilles).toBeUndefined();
  });

  it("sans pastille cochée, rien ne part en `attirePar`", async () => {
    const f = reponduPar(rate);
    await preReglageCible(parametres({ boucliers })).lancer?.("worg", { avantage: "normal" });
    expect(corpsEnvoye(f).attirePar).toBeUndefined();
  });
});

describe("preReglageCible — bouclier maudit, créature pilotée par une joueuse (V4-95, esquisse A)", () => {
  const vue = [
    { id: "worg", label: "Worg", side: "enemy", wound: "bloodied", hp: null, position: null },
    { id: "leonie", label: "Léonie", side: "ally", wound: null, hp: { current: 15, max: 20, temp: 0 }, position: null },
    { id: "loup", label: "Loup", side: "ally", wound: null, hp: { current: 11, max: 11, temp: 0 }, position: null },
  ] as unknown as PlayerCombatParticipant[];
  const boucliers = { porteurs: [{ id: "leonie", label: "Léonie" }], libelle: (nom: string) => `Bouclier de ${nom} : à 3 m de la cible ?` };
  const pilote = (extra: Partial<ParametresJetCible> = {}) => parametres({ acteur: { kind: "participant", participantId: "loup" }, nomActeur: "Loup", participants: [], joueur: vue, boucliers, ...extra });

  it("la pastille de son personnage part en `attirePar` par la route de la joueuse", async () => {
    expect(preReglageCible(pilote()).pastilles?.map((p) => p.id)).toEqual(["bouclier:leonie"]);
    const f = reponduPar({ ...reponseTouche("worg"), verdict: "miss", chained: null });
    await preReglageCible(pilote()).lancer?.("worg", { avantage: "normal", pastilles: ["bouclier:leonie"] });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/campaigns/c/combats/k/player-targeted-roll");
    expect(JSON.parse(init.body as string).attirePar).toBe("leonie");
  });

  it("son personnage posé sur le plan : pas de pastille (le moteur mesure)", () => {
    const placee = vue.map((x) => (x.id === "leonie" ? { ...x, position: { x: 1, y: 1 } } : x));
    expect(preReglageCible(pilote({ joueur: placee })).pastilles).toBeUndefined();
  });
});

describe("preReglageCible — portée et munitions d'un tir (V4-189, esquisse A)", () => {
  const pos = (id: string, label: string, x: number, allie: boolean, extra: Record<string, unknown> = {}) =>
    ({ id, label, is_ally: allie, hp_max: 20, hp_current: 20, temp_hp: 0, pos_x: x, pos_y: 0, entity_id: null, ...extra }) as unknown as CombatParticipantRow;
  const lignes = [pos("kaelis", "Kaëlis", 0, true, { entity_id: "e-kaelis" }), pos("worg", "Worg", 20, false), pos("loin", "Loin", 50, false), pos("horizon", "Horizon", 120, false)];
  const arc = { damageDice: "1d6", damageType: "piercing", versatileDamageDice: null, properties: ["ammunition"], isRanged: true, masteryKey: null, range: { normalFt: 80, longFt: 320 } };
  const tir = {
    distance: (m: number, etat: "normale" | "longue" | "hors") => `${m} m ${etat}`,
    contact: "ennemi au contact",
    munitions: (n: number) => `Munitions : ${n}`,
    assommer: "Assommer",
  };
  const tirer = (extra: Partial<ParametresJetCible> = {}) =>
    parametres({
      action: { kind: "weapon", itemId: "arc" },
      acteur: { kind: "character", entityId: "e-kaelis" },
      nomActeur: "Kaëlis",
      participants: lignes,
      textes: { ...textes, tir },
      arme: { donnees: arc, munitions: 12 },
      ...extra,
    });

  it("chaque cible dit sa distance, la longue portée et le hors de portée, qui ne se choisit pas", () => {
    const cibles = preReglageCible(tirer()).cibles ?? [];
    const de = (id: string) => cibles.find((c) => c.id === id)?.portee;
    expect(de("worg")).toEqual({ texte: "20 m normale", hors: false });
    expect(de("loin")).toEqual({ texte: "50 m longue", hors: false });
    expect(de("horizon")).toEqual({ texte: "120 m hors", hors: true });
  });

  it("sans arme décrite, aucune distance", () => {
    const cibles = preReglageCible(tirer({ arme: undefined })).cibles ?? [];
    expect(cibles.every((c) => c.portee === undefined)).toBe(true);
  });
});

describe("V4-197 (Sorts psychiques) : la pastille de conversion", () => {
  it("rend le type coché, et rien d'autre", () => {
    expect(conversionDesPastilles([`${PREFIXE_CONVERSION}psychic`, "overchannel"])).toBe("psychic");
    expect(conversionDesPastilles(["overchannel"])).toBeUndefined();
    expect(conversionDesPastilles([`${PREFIXE_CONVERSION}Psychic!`])).toBeUndefined();
  });
});
