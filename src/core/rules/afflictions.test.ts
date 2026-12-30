import { describe, expect, it } from "vitest";
import donnees from "../../../data/srd/afflictions-2024.json";
import {
  AFFLICTIONS_SRD,
  afflictionPourLeJoueur,
  avancerLesAfflictions,
  contagionDuSrd,
  dejaAtteint,
  coupEnduit,
  effetProlonge,
  effrayer,
  enduire,
  entraveDuRepos,
  exposerALaContagion,
  exposerAuPoison,
  grandStress,
  lireAfflictions,
  nommeDansLaPhrase,
  poisonsDuSac,
  viseDesProjectiles,
  MINUTES_PAR_JOUR,
  minuteDeJeu,
  poisonDuSrd,
  prixDeLaDoseCp,
  propagationParEmanation,
  consequenceVide,
  deguiser,
  noterUnReposEnAttente,
  avancerApresLesReposEnAttente,
  rejouerLesReposEnAttente,
  devoiler,
  estDeguise,
  convalescenceFaite,
  propagationParContact,
  prochaineAube,
  pvNonSoignables,
  recoltePossible,
  recolterPoison,
  recuperer,
  type Consequence,
  type ContexteDAvance,
  type Jets,
  type Poison,
} from "./afflictions";
import { effectFromRow, effectToRow, type ActiveDurableEffect } from "./durableEffects";

/** Des jets écrits d'avance : chaque sauvegarde rend le total suivant, chaque dé sa face suivante (sinon 1). */
function jets(sauvegardes: number[], des: number[] = []): Jets & { avantages: string[] } {
  const s = [...sauvegardes];
  const d = [...des];
  const avantages: string[] = [];
  return {
    avantages,
    sauvegarde: (_c, a) => {
      avantages.push(a);
      const v = s.shift();
      if (v === undefined) throw new Error("jet de sauvegarde inattendu");
      return v;
    },
    de: () => d.shift() ?? 1,
  };
}
const pose = { porteur: "pj", source: "pnj", qui: "Aube", round: null, maintenant: minuteDeJeu({ day: 3, hour: 20, minute: 0 }) };
const ctx: ContexteDAvance = { qui: () => "Aube", epuisement: () => 0 };
const P = (cle: string): Poison => poisonDuSrd(cle)!;
const appliquer = (effets: ActiveDurableEffect[], c: Consequence): ActiveDurableEffect[] =>
  [...effets.filter((e) => !c.retirer.includes(e.instanceId)).map((e) => c.remplacer.find((r) => r.instanceId === e.instanceId) ?? e), ...c.poser];

describe("les données des afflictions (SRD 5.2.1)", () => {
  it("lit les quatorze poisons du SRD, le poison basique, trois contagions, la peur et le grand stress", () => {
    expect(AFFLICTIONS_SRD.poisons.filter((p) => !p.basique)).toHaveLength(14);
    expect(AFFLICTIONS_SRD.contagions.exemples.map((c) => c.cle)).toEqual(["cackle-fever", "sewer-plague", "sight-rot"]);
    expect(AFFLICTIONS_SRD.peur.exemples.map((e) => e.dd)).toEqual([10, 15, 20]);
    expect(AFFLICTIONS_SRD.tension.exemples.map((e) => [e.dd, e.degats.nombre, e.degats.faces])).toEqual([[10, 1, 6], [15, 3, 6], [20, 9, 6]]);
  });
  it("chaque poison du SRD a sa voie, son DD et son prix, lus dans les données", () => {
    expect(P("serpent-venom")).toMatchObject({ voie: "blessure", sauvegarde: { caracteristique: "con", dd: 11 } });
    expect(P("essence-of-ether").voie).toBe("inhalation");
    expect(P("oil-of-taggit").voie).toBe("contact");
    expect(P("truth-serum").voie).toBe("ingestion");
    expect(prixDeLaDoseCp(P("purple-worm-poison"))).toBe(200000);
  });
  it("refuse une donnée mal saisie au chargement", () => {
    const casse = structuredClone(donnees) as { poisons: { sauvegarde?: unknown }[] };
    delete casse.poisons[1]!.sauvegarde;
    expect(() => lireAfflictions(casse)).toThrow();
    const recolte = structuredClone(donnees) as { recolte: { creatures: Record<string, string> } };
    recolte.recolte.creatures["rat"] = "inexistant";
    expect(() => lireAfflictions(recolte)).toThrow(/inconnu/);
  });
});

describe("exposer à un poison", () => {
  it("dégâts sur un échec, moitié sur une réussite (Venin de serpent)", () => {
    const rate = exposerAuPoison(P("serpent-venom"), pose, jets([10], [4, 4, 4]));
    expect(rate.degats).toEqual([{ porteur: "pj", montant: 12, type: "poison" }]);
    expect(rate.poser).toHaveLength(0);
    const reussi = exposerAuPoison(P("serpent-venom"), pose, jets([11], [4, 4, 4]));
    expect(reussi.degats).toEqual([{ porteur: "pj", montant: 6, type: "poison" }]);
  });
  it("Sang d'assassin : Empoisonné 24 heures sur un échec", () => {
    const c = exposerAuPoison(P("assassins-blood"), pose, jets([5], [7]));
    expect(c.degats[0]!.montant).toBe(7);
    expect(c.poser[0]).toMatchObject({ conditions: ["poisoned"], remainingRounds: 24 * 600 });
  });
  it("Mucus de rampant : Paralysé tant qu'Empoisonné, un JS refait à la fin du tour", () => {
    const e = exposerAuPoison(P("crawler-mucus"), pose, jets([3])).poser[0]!;
    expect(e).toMatchObject({ conditions: ["poisoned", "paralyzed"], remainingRounds: 10, repeatSave: { ability: "con", dc: 13 } });
  });
  it("Dard de l'Araignée : raté de 5, Inconscient en plus, réveillé par des dégâts", () => {
    const rateDe4 = exposerAuPoison(P("spiders-sting"), pose, jets([9])).poser[0]!;
    expect(rateDe4.conditions).toEqual(["poisoned"]);
    const rateDe5 = exposerAuPoison(P("spiders-sting"), pose, jets([8])).poser[0]!;
    expect(rateDe5.conditions).toEqual(["poisoned", "unconscious"]);
    const reveil = avancerLesAfflictions([rateDe5], { kind: "degats", porteur: "pj", type: "slashing", maintenant: pose.maintenant, round: 1 }, jets([]), ctx);
    expect(reveil.remplacer[0]!.conditions).toEqual(["poisoned"]);
  });
  it("Torpeur : 4d6 heures, Vitesse réduite de moitié", () => {
    const e = exposerAuPoison(P("torpor"), pose, jets([1], [1, 2, 3, 4])).poser[0]!;
    expect(e.remainingRounds).toBe(10 * 600);
    expect(e.modifiers[0]).toMatchObject({ target: "speed_halved" });
  });
  it("Fumées d'othur : un JS au début de chaque tour, 1d6 par échec, fin après trois réussites", () => {
    const c0 = exposerAuPoison(P("burnt-othur-fumes"), pose, jets([2], [3, 3, 4]));
    expect(c0.degats[0]!.montant).toBe(10);
    let effets = c0.poser;
    const tour = (total: number) => {
      const c = avancerLesAfflictions(effets, { kind: "debut_tour", acteur: "pj" }, jets([total], [5]), ctx);
      effets = appliquer(effets, c);
      return c;
    };
    expect(tour(4).degats[0]!.montant).toBe(5);
    tour(13);
    tour(14);
    expect(effets).toHaveLength(1);
    const dernier = tour(20);
    expect(dernier.retirer).toHaveLength(1);
    expect(effets).toHaveLength(0);
  });
  it("Teinture pâle : un JS toutes les 24 heures, des dégâts qui ne se soignent pas, fin après sept réussites", () => {
    let effets = exposerAuPoison(P("pale-tincture"), pose, jets([1], [3])).poser;
    expect(pvNonSoignables(effets, "pj")).toBe(3);
    const c1 = avancerLesAfflictions(effets, { kind: "temps", jusqua: pose.maintenant + 2 * MINUTES_PAR_JOUR }, jets([1, 20], [6]), ctx);
    effets = appliquer(effets, c1);
    expect(c1.degats[0]!.montant).toBe(6);
    expect(pvNonSoignables(effets, "pj")).toBe(9);
    expect(effets[0]!.affliction!.reussites).toBe(1);
    const c2 = avancerLesAfflictions(effets, { kind: "temps", jusqua: pose.maintenant + 8 * MINUTES_PAR_JOUR }, jets([20, 20, 20, 20, 20, 20]), ctx);
    expect(c2.retirer).toHaveLength(1);
  });
  it("Larmes de minuit : rien avant minuit, alors le jet ; un remède à l'empoisonnement le neutralise", () => {
    const e = exposerAuPoison(P("midnight-tears"), pose, jets([])).poser[0]!;
    expect(e.conditions).toEqual([]);
    expect(avancerLesAfflictions([e], { kind: "temps", jusqua: pose.maintenant + 60 }, jets([]), ctx).faits).toEqual([]);
    const minuit = avancerLesAfflictions([e], { kind: "temps", jusqua: minuteDeJeu({ day: 4, hour: 0, minute: 0 }) }, jets([5], Array(9).fill(2)), ctx);
    expect(minuit.degats[0]!.montant).toBe(18);
    expect(minuit.retirer).toEqual([e.instanceId]);
    const soigne = avancerLesAfflictions([e], { kind: "remede", porteur: "pj", remede: "lesser-restoration", maintenant: pose.maintenant }, jets([]), ctx);
    expect(soigne.retirer).toEqual([e.instanceId]);
  });
  it("une dose partielle donne l'Avantage au jet ; une créature immunisée ne risque rien", () => {
    const j = jets([12]);
    exposerAuPoison(P("truth-serum"), { ...pose, dosePartielle: true }, j);
    expect(j.avantages).toEqual(["advantage"]);
    expect(exposerAuPoison(P("truth-serum"), { ...pose, immuniseAuPoison: true }, jets([])).poser).toEqual([]);
  });
  it("Essence éthérée : secoué, le dormeur se réveille et reste Empoisonné", () => {
    const e = exposerAuPoison(P("essence-of-ether"), pose, jets([1])).poser[0]!;
    const c = avancerLesAfflictions([e], { kind: "secoue", porteur: "pj" }, jets([]), ctx);
    expect(c.remplacer[0]!.conditions).toEqual(["poisoned"]);
  });
  it("l'état d'une affliction survit à la base (ligne d'effet)", () => {
    const e = exposerAuPoison(P("pale-tincture"), pose, jets([1], [3])).poser[0]!;
    const row = effectToRow(e, "affliction:pale-tincture");
    expect(effectFromRow({ id: e.instanceId, ...row }, "pj")!.affliction).toEqual(e.affliction);
  });
});

describe("l'arme enduite", () => {
  const venin = P("serpent-venom");
  it("seul un poison par blessure s'applique sur une arme", () => {
    expect("refus" in enduire(P("truth-serum"), { ...pose, itemId: "dague", munitions: false })).toBe(true);
  });
  it("n'empoisonne qu'un coup qui touche et blesse, et la dose part", () => {
    const r = enduire(venin, { ...pose, itemId: "dague", munitions: false });
    if ("refus" in r) throw new Error(r.refus);
    const effets = [r.effet];
    expect(r.effet.item).toBe("item:dague");
    expect(coupEnduit(effets, { porteur: "pj", itemId: "dague", touche: false, typesDeDegats: ["piercing"] }).poison).toBeNull();
    expect(coupEnduit(effets, { porteur: "pj", itemId: "dague", touche: true, typesDeDegats: ["bludgeoning"] }).poison).toBeNull();
    const touche = coupEnduit(effets, { porteur: "pj", itemId: "dague", touche: true, typesDeDegats: ["piercing"] });
    expect(touche.poison?.cle).toBe("serpent-venom");
    expect(touche.consequence.retirer).toEqual([r.effet.instanceId]);
  });
  it("le poison basique enduit trois projectiles, une minute", () => {
    const r = enduire(P("poison-basic"), { ...pose, itemId: "fleches", munitions: true });
    if ("refus" in r) throw new Error(r.refus);
    expect(r.effet).toMatchObject({ remainingRounds: 10, affliction: { doses: 3 } });
    const coup = coupEnduit([r.effet], { porteur: "pj", itemId: "fleches", touche: true, typesDeDegats: ["piercing"] });
    expect(coup.consequence.remplacer[0]!.affliction!.doses).toBe(2);
    expect(exposerAuPoison(coup.poison!, pose, jets([], [3])).degats).toEqual([{ porteur: "pj", montant: 3, type: "poison" }]);
  });
});

describe("récolter un poison", () => {
  it("demande une créature venimeuse morte ou neutralisée et le matériel d'empoisonneur", () => {
    expect(recoltePossible({ cleDeCreature: "wolf", morte: true, neutralisee: false, dejaRecoltee: false, aLOutil: true })).toHaveProperty("raison");
    expect(recoltePossible({ cleDeCreature: "giant-spider", morte: false, neutralisee: false, dejaRecoltee: false, aLOutil: true })).toHaveProperty("raison");
    expect(recoltePossible({ cleDeCreature: "giant-spider", morte: true, neutralisee: false, dejaRecoltee: false, aLOutil: false })).toHaveProperty("raison");
    expect(recoltePossible({ cleDeCreature: "giant-spider", morte: false, neutralisee: true, dejaRecoltee: false, aLOutil: true })).toEqual({ poison: P("spiders-sting") });
  });
  it("le test de la règle : DD 20 donne une dose ; l'échec de 5 ou plus empoisonne", () => {
    const venin = P("wyvern-poison");
    expect(recolterPoison(venin, 20, "Aube").kind).toBe("dose");
    expect(recolterPoison(venin, 16, "Aube").kind).toBe("rien");
    const expose = recolterPoison(venin, 15, "Aube");
    expect(expose.kind).toBe("expose");
    const c = exposerAuPoison(venin, pose, jets([3], Array(7).fill(3)));
    expect(c.degats[0]!.montant).toBe(21);
  });
});

describe("les contagions magiques", () => {
  const fievre = contagionDuSrd("cackle-fever")!;
  const peste = contagionDuSrd("sewer-plague")!;
  const pourriture = contagionDuSrd("sight-rot")!;
  const humain = { ...pose, typeDeCreature: "humanoid", espece: "human", dejaAtteinte: false };

  it("ne prend que sur ses cibles : la fièvre rieuse épargne les gnomes et les bêtes", () => {
    expect(exposerALaContagion(fievre, { ...humain, espece: "gnome" }, jets([])).poser).toEqual([]);
    expect(exposerALaContagion(fievre, { ...humain, espece: "Gnome-des-forêts" }, jets([])).poser).toEqual([]);
    expect(exposerALaContagion(fievre, { ...humain, espece: "gnomide" }, jets([1])).poser).toHaveLength(1);
    expect(exposerALaContagion(fievre, { ...humain, typeDeCreature: "beast" }, jets([])).poser).toEqual([]);
    expect(exposerALaContagion(pourriture, { ...humain, typeDeCreature: "beast" }, jets([1])).poser).toHaveLength(1);
  });

  it("Fièvre rieuse : incubation 1d4 jours, 1 Épuisement, crise au premier dégât, trois Repos longs réussis la finissent", () => {
    let effets = exposerALaContagion(fievre, humain, jets([], [2])).poser;
    expect(effets[0]!.affliction).toMatchObject({ dormante: true, prochain: pose.maintenant + 2 * MINUTES_PAR_JOUR });
    // Le lendemain, rien ; le surlendemain, les symptômes.
    expect(avancerLesAfflictions(effets, { kind: "temps", jusqua: pose.maintenant + MINUTES_PAR_JOUR }, jets([]), ctx).epuisement).toEqual([]);
    const sympt = avancerLesAfflictions(effets, { kind: "temps", jusqua: pose.maintenant + 2 * MINUTES_PAR_JOUR }, jets([]), ctx);
    expect(sympt.epuisement).toEqual([{ porteur: "pj", niveaux: 1 }]);
    effets = appliquer(effets, sympt);
    const psychique = avancerLesAfflictions(effets, { kind: "degats", porteur: "pj", type: "psychic", maintenant: 0, round: null }, jets([]), ctx);
    expect(psychique.poser).toEqual([]);
    const crise = avancerLesAfflictions(effets, { kind: "degats", porteur: "pj", type: "slashing", maintenant: 0, round: 2 }, jets([4], [7]), ctx);
    expect(crise.degats).toEqual([{ porteur: "pj", montant: 7, type: "psychic" }]);
    expect(crise.poser[0]).toMatchObject({ conditions: ["incapacitated"], remainingRounds: 10, repeatSave: { ability: "con", dc: 13 } });
    expect(avancerLesAfflictions([...effets, ...crise.poser], { kind: "degats", porteur: "pj", type: "slashing", maintenant: 0, round: 2 }, jets([]), ctx).poser).toEqual([]);
    const repos = (total: number) => {
      const c = avancerLesAfflictions(effets, { kind: "repos_long", porteur: "pj", fin: pose.maintenant }, jets([total]), ctx);
      effets = appliquer(effets, c);
      return c;
    };
    repos(13);
    repos(2);
    repos(15);
    const dernier = repos(18);
    expect(dernier.retirer).toHaveLength(1);
    expect(dernier.epuisement).toEqual([{ porteur: "pj", niveaux: -1 }]);
    expect(dernier.poser[0]).toMatchObject({ label: "Immunisé : Fièvre rieuse", remainingRounds: 365 * 14400 });
    effets = appliquer(effets, dernier);
    expect(dejaAtteint(effets, "pj", "cackle-fever")).toBe(true);
  });

  it("Peste des égouts : un JS à chaque aube, +1 Épuisement sur un échec, -1 sur une réussite, finie à 0", () => {
    let niveau = 0;
    const c2: ContexteDAvance = { qui: () => "Aube", epuisement: () => niveau };
    const expo = exposerALaContagion(peste, humain, jets([5], [1]));
    let effets = expo.poser;
    const incub = minuteDeJeu({ day: 4, hour: 20, minute: 0 });
    // Jusqu'à l'aube du jour 5 : symptômes à 20 h le jour 4, puis la première aube.
    const c = avancerLesAfflictions(effets, { kind: "temps", jusqua: incub }, jets([]), c2);
    effets = appliquer(effets, c);
    niveau = 1;
    expect(effets[0]!.affliction!.prochain).toBe(prochaineAube(incub));
    expect(entraveDuRepos(effets, "pj", niveau)).toEqual({ desDeVieMoitie: true, reposLongSansSoin: true });
    const aube1 = avancerLesAfflictions(effets, { kind: "temps", jusqua: prochaineAube(incub) }, jets([3]), c2);
    expect(aube1.epuisement).toEqual([{ porteur: "pj", niveaux: 1 }]);
    effets = appliquer(effets, aube1);
    niveau = 2;
    // Deux aubes réussies de suite : 2 → 0, la peste prend fin.
    const aubes = avancerLesAfflictions(effets, { kind: "temps", jusqua: prochaineAube(incub) + 2 * MINUTES_PAR_JOUR }, jets([11, 15]), c2);
    expect(aubes.epuisement).toEqual([{ porteur: "pj", niveaux: -1 }, { porteur: "pj", niveaux: -1 }]);
    expect(aubes.retirer).toHaveLength(1);
  });

  it("la convalescence donne l'Avantage aux jets contre la contagion pendant 24 heures", () => {
    const effets = appliquer(exposerALaContagion(peste, humain, jets([5], [1])).poser, consequenceDe(() => []));
    const r = recuperer(effets, "pj", 15, pose.maintenant, "Aube");
    expect(r.remplacer[0]!.affliction!.avantageJusqua).toBe(pose.maintenant + 24 * 60);
    expect(recuperer(effets, "pj", 14, pose.maintenant, "Aube").remplacer).toEqual([]);
  });

  it("Pourriture oculaire : Aveuglé tout de suite ; l'onguent la réprime 24 heures, trois de suite la finissent ; Guérison la lève", () => {
    let effets = exposerALaContagion(pourriture, humain, jets([2])).poser;
    expect(effets[0]!.conditions).toEqual(["blinded"]);
    const t0 = pose.maintenant;
    for (let i = 0; i < 3; i++) {
      const c = avancerLesAfflictions(effets, { kind: "remede", porteur: "pj", remede: "onguent", maintenant: t0 + i * 24 * 60 }, jets([]), ctx);
      effets = appliquer(effets, c);
      expect(effets[0]!.conditions).toEqual([]);
    }
    const fin = avancerLesAfflictions(effets, { kind: "temps", jusqua: t0 + 72 * 60 }, jets([]), ctx);
    expect(fin.retirer).toHaveLength(1);
    // Un seul onguent : la contagion revient au bout de 24 heures.
    let une = exposerALaContagion(pourriture, humain, jets([2])).poser;
    une = appliquer(une, avancerLesAfflictions(une, { kind: "remede", porteur: "pj", remede: "onguent", maintenant: t0 }, jets([]), ctx));
    const retour = avancerLesAfflictions(une, { kind: "temps", jusqua: t0 + 25 * 60 }, jets([]), ctx);
    expect(retour.remplacer[0]!.conditions).toEqual(["blinded"]);
    expect(avancerLesAfflictions(une, { kind: "remede", porteur: "pj", remede: "heal", maintenant: t0 }, jets([]), ctx).retirer).toHaveLength(1);
  });

  it("la propagation : ratée, la contagion prend (DD 10)", () => {
    const c = exposerALaContagion(fievre, { ...humain, parPropagation: true, source: "malade" }, jets([9]));
    expect(c.poser[0]!.affliction).toMatchObject({ cle: "cackle-fever", dormante: true });
  });
  it("la propagation repoussée laisse un répit de 24 heures contre cette source", () => {
    const c = exposerALaContagion(fievre, { ...humain, parPropagation: true, source: "malade" }, jets([10]));
    expect(dejaAtteint(c.poser, "pj", "cackle-fever", "malade")).toBe(true);
    expect(dejaAtteint(c.poser, "pj", "cackle-fever", "autre")).toBe(false);
  });
});

function consequenceDe(f: () => ActiveDurableEffect[]): Consequence {
  return { degats: [], epuisement: [], poser: f(), remplacer: [], retirer: [], faits: [], types: [] };
}

describe("la propagation des contagions", () => {
  const fievre = contagionDuSrd("cackle-fever")!;
  const pourriture = contagionDuSrd("sight-rot")!;
  const malade = exposerALaContagion(fievre, { ...pose, porteur: "participant:m", qui: "Le malade", typeDeCreature: "humanoid", espece: null, dejaAtteinte: false }, jets([], [1])).poser;
  const place = (cle: string, x: number, y: number) => ({ cle, qui: cle, position: { x, y }, typeDeCreature: "humanoid" as string | null, espece: null as string | null });

  it("Fièvre rieuse : qui commence son tour à 3 m d'un malade fait un JS de Constitution DD 10 ; raté, il est infecté", () => {
    const c = propagationParEmanation(malade, [place("participant:m", 0, 0), place("pj", 3, 0)], "pj", pose.maintenant, jets([9], [3]));
    expect(c.poser).toHaveLength(1);
    expect(c.poser[0]).toMatchObject({ bearer: "pj", affliction: { cle: "cackle-fever", dormante: true } });
    expect(c.faits.join(" ")).toMatch(/DD 10/);
  });

  it("réussi, 24 heures de répit contre ce malade ; plus loin que 3 m, rien ; un gnome, rien", () => {
    const ok = propagationParEmanation(malade, [place("participant:m", 0, 0), place("pj", 1.5, 1.5)], "pj", pose.maintenant, jets([10]));
    expect(ok.poser[0]).toMatchObject({ bearer: "pj", affliction: { cle: "immunite:cackle-fever:participant:m" }, remainingRounds: 24 * 60 * 10 });
    expect(propagationParEmanation([...malade, ...ok.poser], [place("participant:m", 0, 0), place("pj", 1.5, 0)], "pj", pose.maintenant, jets([])).poser).toEqual([]);
    expect(propagationParEmanation(malade, [place("participant:m", 0, 0), place("pj", 4.5, 0)], "pj", pose.maintenant, jets([])).poser).toEqual([]);
    expect(propagationParEmanation(malade, [place("participant:m", 0, 0), { ...place("pj", 1.5, 0), espece: "gnome" }], "pj", pose.maintenant, jets([])).poser).toEqual([]);
    // Un jeton qui n'est pas posé : on ne sait pas, rien ne se propage.
    expect(propagationParEmanation(malade, [place("participant:m", 0, 0), { ...place("pj", 0, 0), position: null }], "pj", pose.maintenant, jets([])).poser).toEqual([]);
  });

  it("Pourriture oculaire : un contact de peau avec un malade, JS de Constitution DD 15 ; la Fièvre rieuse ne passe pas ainsi", () => {
    const aveugle = exposerALaContagion(pourriture, { ...pose, porteur: "participant:m", qui: "Le malade", typeDeCreature: "humanoid", espece: null, dejaAtteinte: false }, jets([1])).poser;
    const c = propagationParContact(aveugle, { cle: "pj", qui: "Aube", typeDeCreature: "humanoid", espece: null }, "participant:m", pose.maintenant, jets([14]));
    expect(c.poser[0]).toMatchObject({ bearer: "pj", conditions: ["blinded"], affliction: { cle: "sight-rot" } });
    expect(propagationParContact(malade, { cle: "pj", qui: "Aube", typeDeCreature: "humanoid", espece: null }, "participant:m", pose.maintenant, jets([])).poser).toEqual([]);
  });
});

describe("la convalescence", () => {
  it("trois jours de repos de la règle, pas un de moins", () => {
    expect(convalescenceFaite(3 * MINUTES_PAR_JOUR)).toBe(true);
    expect(convalescenceFaite(3 * MINUTES_PAR_JOUR - 1)).toBe(false);
  });
});

describe("l'Épuisement de la Peste des égouts", () => {
  it("à l'aube, une réussite retire un niveau à celui qu'on a déjà ; la peste ne finit qu'à 0", () => {
    const peste = contagionDuSrd("sewer-plague")!;
    const malade = appliquer([], exposerALaContagion(peste, { ...pose, typeDeCreature: "humanoid", espece: null, dejaAtteinte: false }, jets([1], [1])));
    const sympt = avancerLesAfflictions(malade, { kind: "temps", jusqua: pose.maintenant + MINUTES_PAR_JOUR }, jets([]), ctx);
    const effets = appliquer(malade, sympt);
    const lendemain = pose.maintenant + MINUTES_PAR_JOUR + 12 * 60;
    const c = avancerLesAfflictions(effets, { kind: "temps", jusqua: lendemain }, jets([20]), { ...ctx, epuisement: () => 2 });
    expect(c.epuisement).toEqual([{ porteur: "pj", niveaux: -1 }]);
    expect(c.retirer).toEqual([]);
    expect(c.faits.join(" ")).toMatch(/Épuisement 1/);
  });
});

describe("la peur et le grand stress", () => {
  it("la peur : Effrayé par sa source, un JS de Sagesse refait à la fin de chaque tour, et les effets en plus choisis", () => {
    const c = effrayer({ ...pose, dd: 15, nomDeLaSource: "le portail", enPlus: ["fuir", "une_chose_par_tour"] }, jets([9]));
    expect(c.poser[0]).toMatchObject({ conditions: ["frightened"], source: "pnj", repeatSave: { ability: "wis", dc: 15 }, restrictions: ["one_thing_per_turn"], conduct: { order: "flee" } });
    expect(effrayer({ ...pose, dd: 10, nomDeLaSource: "l'apparition" }, jets([10])).poser).toEqual([]);
  });
  it("le grand stress : dégâts psychiques, rien ou la moitié sur une réussite", () => {
    const idole = AFFLICTIONS_SRD.tension.exemples[1]!;
    expect(grandStress({ ...pose, dd: idole.dd, degats: idole.degats, nomDeLaSource: "L'idole" }, jets([3], [4, 4, 4])).degats[0]!.montant).toBe(12);
    expect(grandStress({ ...pose, dd: idole.dd, degats: idole.degats, nomDeLaSource: "L'idole" }, jets([16], [4, 4, 4])).degats).toEqual([]);
    expect(grandStress({ ...pose, dd: idole.dd, degats: idole.degats, nomDeLaSource: "L'idole", moitieSiReussi: true }, jets([16], [4, 4, 4])).degats[0]!.montant).toBe(6);
  });
  it("les effets prolongés : court terme 1d10 minutes, long terme 1d10 × 10 heures de Désavantage, levés par la Restauration qui convient", () => {
    const court = effetProlonge({ ...pose, effet: { kind: "court", etat: "stunned" } }, jets([], [4])).poser[0]!;
    expect(court).toMatchObject({ conditions: ["stunned"], remainingRounds: 40 });
    const long = effetProlonge({ ...pose, effet: { kind: "long", caracteristique: "str" } }, jets([], [3])).poser[0]!;
    expect(long.remainingRounds).toBe(30 * 600);
    expect(long.modifiers[0]).toMatchObject({ target: "check.str", op: "disadvantage" });
    const indefini = effetProlonge({ ...pose, effet: { kind: "indefini", caracteristique: "cha" } }, jets([])).poser[0]!;
    expect(indefini.remainingRounds).toBeNull();
    expect(avancerLesAfflictions([indefini], { kind: "remede", porteur: "pj", remede: "lesser-restoration", maintenant: 0 }, jets([]), ctx).retirer).toEqual([]);
    expect(avancerLesAfflictions([indefini], { kind: "remede", porteur: "pj", remede: "greater-restoration", maintenant: 0 }, jets([]), ctx).retirer).toHaveLength(1);
    expect(avancerLesAfflictions([long], { kind: "remede", porteur: "pj", remede: "lesser-restoration", maintenant: 0 }, jets([]), ctx).retirer).toHaveLength(1);
  });
});

describe("ce qui part au navigateur (règle 5)", () => {
  it("un poison bu à son insu n'apparaît pas tant qu'il dort, puis seulement par ses effets, sans son nom", () => {
    const larmes = exposerAuPoison(P("midnight-tears"), { ...pose, aSonInsu: true }, jets([]));
    expect(larmes.faits).toEqual([]);
    expect(afflictionPourLeJoueur(larmes.poser[0]!)).toBeNull();
    const serum = exposerAuPoison(P("truth-serum"), { ...pose, aSonInsu: true }, jets([2]));
    const vu = afflictionPourLeJoueur(serum.poser[0]!)!;
    expect(vu.conditions).toEqual(["poisoned"]);
    expect(JSON.stringify(vu)).not.toMatch(/truth-serum|Sérum/);
    expect(serum.faits.join(" ")).not.toMatch(/Sérum/);
  });
  it("un poison connu reste tel quel ; une contagion en incubation ne se voit pas", () => {
    const connu = exposerAuPoison(P("truth-serum"), pose, jets([2])).poser[0]!;
    expect(afflictionPourLeJoueur(connu)).toBe(connu);
    const incub = exposerALaContagion(contagionDuSrd("cackle-fever")!, { ...pose, typeDeCreature: "humanoid", espece: null, dejaAtteinte: false }, jets([], [3])).poser[0]!;
    expect(afflictionPourLeJoueur(incub)).toBeNull();
  });
});

describe("ce que lit la base (choix A : le secret du MJ à part)", () => {
  it("la ligne d'effet ne garde que le mal déguisé ; le secret garde le vrai état, et le dévoile", () => {
    const serum = exposerAuPoison(P("truth-serum"), { ...pose, aSonInsu: true }, jets([2])).poser[0]!;
    const { effet, secret } = deguiser(serum);
    expect(JSON.stringify(effectToRow(effet, effet.ruleKey ?? "affliction"))).not.toMatch(/truth-serum|Sérum/);
    expect(effet.affliction).toEqual({ cle: "mal", famille: "poison", ignore: true });
    expect(estDeguise(effet.affliction)).toBe(true);
    expect(secret).toMatchObject({ label: "Sérum de vérité", affliction: { cle: "truth-serum", ignore: true } });
    expect(devoiler(effet, secret!.affliction).affliction).toEqual(serum.affliction);
    // Une donnée qui ne se lit pas : le déguisement reste, rien n'est inventé.
    expect(devoiler(effet, { cle: 3 }).affliction).toEqual(effet.affliction);
  });
  it("un mal connu n'a pas de secret ; un mal qui dort garde « dort » pour la vue de la personne", () => {
    const connu = exposerAuPoison(P("truth-serum"), pose, jets([2])).poser[0]!;
    expect(deguiser(connu)).toEqual({ effet: connu, secret: null });
    const larmes = exposerAuPoison(P("midnight-tears"), { ...pose, aSonInsu: true }, jets([])).poser[0]!;
    expect(afflictionPourLeJoueur(deguiser(larmes).effet)).toBeNull();
  });
  it("la crise d'une Fièvre rieuse ignorée ne dit pas son nom", () => {
    const fievre = contagionDuSrd("cackle-fever")!;
    let effets = exposerALaContagion(fievre, { ...pose, aSonInsu: true, typeDeCreature: "humanoid", espece: null, dejaAtteinte: false }, jets([], [1])).poser;
    effets = appliquer(effets, avancerLesAfflictions(effets, { kind: "temps", jusqua: pose.maintenant + MINUTES_PAR_JOUR }, jets([]), ctx));
    const crise = avancerLesAfflictions(effets, { kind: "degats", porteur: "pj", type: "slashing", maintenant: 0, round: 1 }, jets([1], [4]), ctx).poser[0]!;
    expect(JSON.stringify(deguiser(crise).effet)).not.toMatch(/cackle|Fièvre/);
  });
});

describe("le sac et la phrase", () => {
  const sac = [
    { id: "a", qty: 1, ref: { kind: "rule", key: "serpent-venom" } },
    { id: "b", qty: 2, ref: { kind: "rule", key: "truth-serum" } },
    { id: "c", qty: 1, ref: { kind: "rule", key: "longsword" } },
    { id: "d", qty: 0, ref: { kind: "rule", key: "malice" } },
    { id: "e", qty: 1, label: "Pomme" },
  ];
  it("trouve les doses de poison du sac, pas le reste", () => {
    expect(poisonsDuSac(sac).map((x) => x.item.id)).toEqual(["a", "b"]);
  });
  it("prend celui que la phrase nomme, sinon le seul", () => {
    const doses = poisonsDuSac(sac);
    expect(nommeDansLaPhrase(doses, (d) => d.poison.nom, "j'enduis ma dague de venin de serpent")?.item.id).toBe("a");
    expect(nommeDansLaPhrase(doses, (d) => d.poison.nom, "j'enduis ma dague")).toBeNull();
    expect(nommeDansLaPhrase(doses.slice(0, 1), (d) => d.poison.nom, "j'enduis ma dague")?.item.id).toBe("a");
    expect(viseDesProjectiles("j'enduis mes flèches")).toBe(true);
  });
});

describe("un Repos long pris par la personne qui joue sur un mal caché (le MJ le rejoue)", () => {
  const fievre = contagionDuSrd("cackle-fever")!;
  const malade = () => {
    let effets = exposerALaContagion(fievre, { ...pose, aSonInsu: true, typeDeCreature: "humanoid", espece: null, dejaAtteinte: false }, jets([], [1])).poser;
    effets = appliquer(effets, avancerLesAfflictions(effets, { kind: "temps", jusqua: pose.maintenant + MINUTES_PAR_JOUR }, jets([]), ctx));
    return effets;
  };

  it("la note vit sur le déguisement, que la personne peut écrire, et passe au mal dévoilé", () => {
    const vrai = malade()[0]!;
    const { effet, secret } = deguiser(vrai);
    const note = noterUnReposEnAttente(effet, 900);
    expect(note.affliction).toMatchObject({ cle: "mal", reposEnAttente: [900] });
    expect(JSON.stringify(effectToRow(note, "affliction"))).toMatch(/reposEnAttente/);
    expect(devoiler(note, secret!.affliction).affliction).toMatchObject({ cle: "cackle-fever", reposEnAttente: [900] });
  });

  it("deux repos notés jouent deux luttes dans l'ordre, et la note s'efface", () => {
    const vrai = malade()[0]!;
    const note = noterUnReposEnAttente(noterUnReposEnAttente(vrai, 2000), 1000);
    const c = rejouerLesReposEnAttente([note], "pj", jets([15, 2]), ctx);
    expect(c.faits).toHaveLength(2);
    expect(c.faits[0]).toMatch(/gagne du terrain/);
    expect(c.faits[1]).toMatch(/lutte encore/);
    expect(c.remplacer).toHaveLength(1);
    expect(c.remplacer[0]!.affliction).toMatchObject({ reussites: 1 });
    expect(c.remplacer[0]!.affliction!.reposEnAttente).toBeUndefined();
  });

  it("un repos noté sans effet de règle efface quand même la note ; sans note, rien", () => {
    const vrai = malade()[0]!;
    const c = rejouerLesReposEnAttente([noterUnReposEnAttente(vrai, 1000)], "pj", jets([2]), ctx);
    expect(c.remplacer).toHaveLength(1);
    expect(c.remplacer[0]!.affliction!.reposEnAttente).toBeUndefined();
    expect(rejouerLesReposEnAttente([vrai], "pj", jets([]), ctx)).toEqual(consequenceVide());
  });

  it("le geste du MJ joue d'abord le repos noté, puis son propre moment, sur l'état d'après", () => {
    const vrai = malade()[0]!;
    const c = avancerApresLesReposEnAttente([noterUnReposEnAttente(vrai, 1000)], { kind: "repos_long", porteur: "pj", fin: 3000 }, "pj", jets([15, 15]), ctx);
    expect(c.faits).toHaveLength(2);
    expect(c.remplacer).toHaveLength(1);
    expect(c.remplacer[0]!.affliction).toMatchObject({ reussites: 2 });
    expect(c.remplacer[0]!.affliction!.reposEnAttente).toBeUndefined();
  });

  it("encore déguisé (lu sans le secret), on ne rejoue rien", () => {
    const { effet } = deguiser(malade()[0]!);
    expect(rejouerLesReposEnAttente([noterUnReposEnAttente(effet, 1000)], "pj", jets([]), ctx)).toEqual(consequenceVide());
  });
});

describe("V4-132 — le poison basique du SRD 5.1 (fiole de 2014)", () => {
  it("une sauvegarde de Constitution DD 10 : réussie, rien ; ratée, 1d4 de poison", () => {
    const fiole = P("poison-basic-vial");
    expect(fiole.basique?.munitions).toBe(3);
    expect(exposerAuPoison(fiole, pose, jets([10])).degats).toEqual([]);
    expect(exposerAuPoison(fiole, pose, jets([9], [3])).degats).toEqual([{ porteur: "pj", montant: 3, type: "poison" }]);
    // Celui de 2024 n'en laisse aucune.
    expect(exposerAuPoison(P("poison-basic"), pose, jets([], [2])).degats).toEqual([{ porteur: "pj", montant: 2, type: "poison" }]);
  });

  it("bu à son insu, il ne dit que son effet, sans se nommer (règle 5)", () => {
    const [phrase] = exposerAuPoison(P("poison-basic"), { ...pose, aSonInsu: true }, jets([], [2])).faits;
    expect(phrase).toContain("subit le poison : 2 dégâts");
  });
});
