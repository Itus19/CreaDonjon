import { describe, expect, it } from "vitest";
import { batimentsDesLieux } from "./lieuxDuPlan";
import { planDeVille } from "./planDeVille";
import { cheminDesRues, grapheDesRues, porteDuLieu, tronconCourant } from "./ruesDeVille";
import type { RueDeLaScene } from "./marcheEnVille";
import { enseignesRemarquees, flanerVers, lireFlanerie, sortieTouchee, type LexiqueDeFlanerie } from "./flanerie";
import { FLANERIE_FR } from "../../../i18n/fr";

/** V3.2-171 — flâner d'un tronçon à l'autre, sans but : la phrase, le pas, les enseignes. */

const lex: LexiqueDeFlanerie = FLANERIE_FR;

describe("lireFlanerie", () => {
  it("lit une direction après un verbe de marche", () => {
    expect(lireFlanerie("Je descends la rue vers le sud.", lex)).toEqual({ kind: "direction", direction: "sud" });
    expect(lireFlanerie("je remonte vers le nord-est", lex)).toEqual({ kind: "direction", direction: "nord-est" });
    expect(lireFlanerie("Je prends la rue à l'ouest", lex)).toEqual({ kind: "direction", direction: "ouest" });
  });

  it("lit la place, la porte de la ville, et « je continue »", () => {
    expect(lireFlanerie("Je vais voir la place", lex)).toEqual({ kind: "place" });
    expect(lireFlanerie("je marche jusqu'à la porte de la ville", lex)).toEqual({ kind: "porte" });
    expect(lireFlanerie("Je continue tout droit", lex)).toEqual({ kind: "continuer" });
    expect(lireFlanerie("Je continue vers le nord", lex)).toEqual({ kind: "direction", direction: "nord" });
  });

  it("sans verbe de marche, ou sans but de rue, rien", () => {
    expect(lireFlanerie("La rue est calme, je regarde vers le sud", lex)).toBeNull();
    expect(lireFlanerie("Je vais à l'auberge", lex)).toBeNull();
    expect(lireFlanerie("La rue est longue", lex)).toBeNull();
  });
});

const plan = planDeVille({ seed: 11, population: 8_000, townFeatures: { walls: true, plaza: true } });
const graphe = grapheDesRues(plan);
const lieux = [
  { id: "chaudron", name: "Auberge du Chaudron", type: "inn" as const },
  { id: "maison", name: "Maison de Lysa", type: null },
  { id: "temple", name: "Temple", type: "temple" as const },
];
const batiments = batimentsDesLieux(plan, lieux, 11);
const ville = { plan, graphe, batiments };
const sur = (piece: string, from: string | null = null): RueDeLaScene => ({ ...tronconCourant(plan, graphe, batiments, piece), townId: "ville", from });
const rueDuMilieu = graphe.espaces.find((e) => e.template === "rue" && graphe.voisins.get(e.id)!.length >= 2 && !graphe.voisins.get(e.id)!.includes("place"))!;

describe("flanerVers", () => {
  it("vers une direction : le voisin dans ce sens, entré depuis le tronçon quitté, la moitié de chacun", () => {
    const ici = sur(rueDuMilieu.id);
    const voisin = ici.neighbours[0]!;
    const r = flanerVers({ ...ville, rue: ici, cible: { kind: "direction", direction: voisin.direction } });
    if ("refus" in r) throw new Error(r.refus);
    expect(r.rue.piece).toBe(ici.neighbours.find((n) => n.direction === voisin.direction)!.id);
    expect(r.rue.from).toBe(ici.piece);
    expect(r.parcourus).toEqual([ici.piece, r.rue.piece]);
    expect(r.metres).toBeCloseTo(cheminDesRues(graphe, ici.piece, r.rue.piece)!.metres, 5);
  });

  it("une direction sans rue, même à un huitième près, est refusée", () => {
    const ici = sur(rueDuMilieu.id);
    const pris = new Set(ici.neighbours.map((n) => n.direction));
    const vents = ["nord", "nord-est", "est", "sud-est", "sud", "sud-ouest", "ouest", "nord-ouest"] as const;
    const libre = vents.find((v, i) => !pris.has(v) && !pris.has(vents[(i + 1) % 8]!) && !pris.has(vents[(i + 7) % 8]!));
    if (!libre) return;
    expect(flanerVers({ ...ville, rue: ici, cible: { kind: "direction", direction: libre } })).toEqual({ refus: "pas_de_rue" });
  });

  it("vers la place : le chemin entier, chaque tronçon parcouru", () => {
    const ici = sur(rueDuMilieu.id);
    const r = flanerVers({ ...ville, rue: ici, cible: { kind: "place" } });
    if ("refus" in r) throw new Error(r.refus);
    const chemin = cheminDesRues(graphe, ici.piece, "place")!;
    expect(r.parcourus).toEqual(chemin.troncons);
    expect(r.rue.piece).toBe("place");
    expect(r.rue.from).toBe(chemin.troncons.at(-2));
    expect(flanerVers({ ...ville, rue: r.rue, cible: { kind: "place" } })).toEqual({ refus: "deja_la" });
  });

  it("« je continue » suit la même rue, dans le sens de la marche", () => {
    const m = /^rue-(\d+)-(\d+)$/.exec(rueDuMilieu.id)!;
    const [s, k] = [m[1], Number(m[2])];
    const avant = `rue-${s}-${k - 1}`;
    const apres = `rue-${s}-${k + 1}`;
    if (!graphe.voisins.get(rueDuMilieu.id)!.includes(avant) || !graphe.voisins.get(rueDuMilieu.id)!.includes(apres)) return;
    const r = flanerVers({ ...ville, rue: sur(rueDuMilieu.id, avant), cible: { kind: "continuer" } });
    expect("refus" in r ? r.refus : r.rue.piece).toBe(apres);
    const retour = flanerVers({ ...ville, rue: sur(rueDuMilieu.id, apres), cible: { kind: "continuer" } });
    expect("refus" in retour ? retour.refus : retour.rue.piece).toBe(avant);
  });

  it("vers un tronçon nommé : seulement un voisin", () => {
    const ici = sur(rueDuMilieu.id);
    const r = flanerVers({ ...ville, rue: ici, cible: { kind: "troncon", id: ici.neighbours[0]!.id } });
    expect("refus" in r ? r.refus : r.rue.piece).toBe(ici.neighbours[0]!.id);
    expect(flanerVers({ ...ville, rue: ici, cible: { kind: "troncon", id: "rue-999-0" } })).toEqual({ refus: "pas_de_rue" });
  });
});

describe("enseignesRemarquees", () => {
  it("les lieux à enseigne dont la porte donne ici, pas encore connus ; jamais une maison", () => {
    const piece = porteDuLieu(plan, graphe, batiments.get("chaudron")!).id;
    const ici = { ...sur(piece), doors: ["chaudron", "maison", "temple"] };
    expect(enseignesRemarquees(ici, lieux, new Set(["temple"]))).toEqual(["chaudron"]);
    expect(enseignesRemarquees(ici, lieux, new Set(["temple", "chaudron"]))).toEqual([]);
  });
});

describe("sortieTouchee", () => {
  const p = {
    width: 30,
    depth: 6,
    exits: [
      { to: "rue-1-0", side: "west" as const, at: 2, width: 2 },
      { to: "chaudron", side: "north" as const, at: 10, width: 1.5 },
    ],
    furniture: [],
    unplaced: [],
  };
  it("toucher près d'une sortie vers une rue voisine la vise ; une porte de lieu, ou ailleurs, non", () => {
    expect(sortieTouchee(p, { x: 0.5, y: 3 }, ["rue-1-0"])).toBe("rue-1-0");
    expect(sortieTouchee(p, { x: 10.7, y: 0.3 }, ["rue-1-0"])).toBeNull();
    expect(sortieTouchee(p, { x: 15, y: 3 }, ["rue-1-0"])).toBeNull();
  });
});
