import { describe, expect, it } from "vitest";
import { ENTENDU } from "@/src/i18n/plume/entenduFr";
import { PLUME } from "@/src/i18n/plume";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { emptyScene } from "../rules/scene";
import { poserLaVie, regimeDeLaVie, villeDe, type SceneLife } from "../rules/sceneLife";
import { SeededRng } from "../dice/rng";
import { eventsAt } from "../worldgen/events";
import type { OccupantPlaceType } from "../worldgen/occupants";
import { conditionsVraies } from "./conditions";
import { developper } from "./grammaire";
import { apresLAvoirEntendu, choisirLeSujet, ENTENDUS_PAR_JOUR, onParleIci, sujetsDuLieu, type SujetEntendu } from "./vieDuLieu";

const ville: SettlementBlockData = { __v: 1, seed: 7, population: 6000, zone: "ville", wealth: "correcte", biome: "grassland", peoples: [], trades: [], policies: [{ policy: "monopoly", family: "salt" }] };
const vie = (placeType: OccupantPlaceType = "tavern", settlement = ville, regime?: { grip: number }): SceneLife => {
  const scene = poserLaVie(emptyScene("taverne", { day: 10, hour: 20, minute: 0 }), { placeType, settlement, workers: [] });
  return { ...scene.life!, news: [], ...(regime ? { regime: { ...regimeDeLaVie(scene.life!), ...regime } } : {}) };
};
const sujets = (life: SceneLife, plus: Partial<Parameters<typeof sujetsDuLieu>[0]> = {}) =>
  sujetsDuLieu({ life, jour: 10, heure: 20, connues: new Set(), politiques: life.settlement.policies ?? [], cours: [{ good: "sel", level: "penurie" }], ...plus });

describe("V4-321 — ce qui s'entend", () => {
  it("dans une taverne pleine, un sujet vrai s'entend en quelques tours ; dans une salle vide, jamais", () => {
    let attente = 0;
    let pire = 0;
    for (let i = 0; i < 500; i++) {
      const parle = onParleIci({ graine: 3, tour: `t-${i}`, life: vie(), jour: 10, presents: 8 });
      attente = parle ? 0 : attente + 1;
      pire = Math.max(pire, attente);
      for (const presents of [0, 1, 3]) expect(onParleIci({ graine: 3, tour: `t-${i}`, life: vie(), jour: 10, presents })).toBe(false);
      expect(onParleIci({ graine: 3, tour: `t-${i}`, life: vie("hermitage"), jour: 10, presents: 8 })).toBe(false);
    }
    expect(pire).toBeLessThan(20);
    expect(new Set(sujets(vie()).map((s) => s.sorte))).toEqual(new Set(["evenement", "prix", "loi", "edit"]));
  });

  it("rien d'étouffé ni de caché ne s'entend jamais, même sous une poigne qui étouffe tout", () => {
    let tus = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const life = vie("tavern", { ...ville, seed }, { grip: 90 });
      const passes = Array.from({ length: 48 }, (_, i) => 10 * 24 + 20 - 48 + i).flatMap((h) => eventsAt(villeDe(life), regimeDeLaVie(life), Math.floor(h / 24), h % 24));
      const interdits = new Set(passes.filter((e) => e.visibility !== "visible" || ["rumeur_politique", "marche_noir", "reunion_secrete", "pot_de_vin", "coups_dans_un_foyer"].includes(e.key)).map((e) => e.id));
      tus += interdits.size;
      const dits = sujets(life).filter((s) => s.sorte === "evenement");
      expect(dits.filter((s) => interdits.has(s.id))).toEqual([]);
      expect(dits.every((s) => passes.some((e) => e.id === s.id))).toBe(true);
    }
    expect(tus).toBeGreaterThan(50);
  });

  it("ce que le personnage sait déjà ne s'entend plus, et ce qu'il entend devient une nouvelle du lieu", () => {
    const life = vie();
    const tous = sujets(life);
    const loi = tous.find((s) => s.sorte === "loi")!;
    expect(sujets(life, { connues: new Set([loi.facette!]) }).map((s) => s.id)).not.toContain(loi.id);
    expect(sujets(life, { connues: null }).some((s) => s.facette)).toBe(false);
    let apres = life;
    for (const s of tous.slice(0, ENTENDUS_PAR_JOUR)) apres = apresLAvoirEntendu(apres, s, 10);
    expect(apres.news.map((n) => [n.name, n.told])).toEqual(tous.slice(0, ENTENDUS_PAR_JOUR).map((s) => [s.dit, true]));
    expect(sujets(apres)).toHaveLength(tous.length - ENTENDUS_PAR_JOUR);
    // Assez pour aujourd'hui ; demain, on reparle.
    const jours = (jour: number) => Array.from({ length: 50 }, (_, i) => onParleIci({ graine: 1, tour: `${i}`, life: apres, jour, presents: 8 })).some(Boolean);
    expect([jours(10), jours(11)]).toEqual([false, true]);
  });

  it("l'unique édit s'entend aussi souvent que les nombreux événements", () => {
    const compte: Partial<Record<SujetEntendu["sorte"], number>> = {};
    for (let i = 0; i < 400; i++) {
      const s = choisirLeSujet(sujets(vie()), 1, `t-${i}`)!;
      compte[s.sorte] = (compte[s.sorte] ?? 0) + 1;
    }
    for (const n of Object.values(compte)) expect(n).toBeGreaterThan(60);
    expect(choisirLeSujet([], 1, "t")).toBeNull();
  });

  it("chaque phrase est entière, et le cadre la cite sans rien perdre", () => {
    for (const s of sujets(vie())) {
      expect(s.dit).toMatch(/^\p{Lu}[^{}]*[.!?]$/u);
      expect(s.dit.length).toBeLessThanOrEqual(200);
      for (const lieu of ["tavern", "market", "brothel"] as const) {
        const texte = developper(PLUME, { symbole: "entendu", vraies: conditionsVraies({ lieu, niveau: "courant" }), cases: { nom: "la femme au manteau gris", dit: s.dit }, dejaDites: new Set(), rng: new SeededRng(5) })!.texte;
        expect(texte).toContain(`« ${s.dit} »`);
      }
    }
    for (const t of ENTENDU.flatMap((l) => l.textes)) expect(t).toMatch(/« \{dit\} »/);
  });
});
