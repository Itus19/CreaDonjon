import { describe, expect, it } from "vitest";
import { TOURNURES } from "@/src/i18n/plume";
import { RAPPELS } from "@/src/i18n/plume/rappelsFr";
import { direLaScene, type SceneADire } from "../rules/texteDeScene";
import { SeededRng } from "../dice/rng";
import { DEED_KINDS } from "../reputation/natures";
import { lireLaPartie } from "./banc";
import { cleDuGeste } from "./gesteDuPersonnage";
import { developper, enMemoire, grammaireDe } from "./grammaire";
import { ANNEAU, FACETTE_PREMIERE_MORT, ilYA, lireLaTrace, memoireDe, premiereNeige, rappelDuGeste, rappelEnEntrant, SANS_MEMOIRE, type ActeVecu, type PourSeSouvenir, type TraceDUnTexte } from "./memoire";
import { jouerLEssai } from "./partieDEssai";

const trace = (tournures: string[], plus: Partial<TraceDUnTexte> = {}): TraceDUnTexte => ({ tournures, passage: null, gestes: [], ...plus });

describe("V4-311 — ne pas se répéter", () => {
  it("quand tout a servi, la plus ancienne revient : jamais deux fois en moins de textes qu'il n'y a de tournures", () => {
    const g = grammaireDe([{ lot: "a", symbole: "s", textes: Array.from({ length: 25 }, (_, i) => `Texte ${i}.`) }]);
    let traces: TraceDUnTexte[] = [];
    const derniere = new Map<string, number>();
    for (let i = 0; i < 1000; i++) {
      const [id] = developper(g, { symbole: "s", vraies: new Set(), dejaDites: enMemoire(memoireDe(traces).dejaDites), rng: new SeededRng(i) })!.tournures;
      expect(i - (derniere.get(id!) ?? -Infinity)).toBeGreaterThanOrEqual(25);
      derniere.set(id!, i);
      traces = [trace([id!]), ...traces].slice(0, 60);
    }
  });

  it("sur mille tours de banc, rien ne se relit à moins de vingt tours, et une tournure n'y revient que si aucune autre ne convenait", () => {
    const partie = jouerLEssai(11, 1000);
    expect(lireLaPartie(partie, TOURNURES).reditesProches).toBe(0);
    // Les générales sans rien à accorder conviennent toujours : l'une d'elles restée plus longtemps au repos serait une faute.
    const simples = new Map<string, string[]>();
    const symboleDuLot = new Map(TOURNURES.map((l) => [l.lot as string, l.symbole as string]));
    for (const l of TOURNURES) if (!l.si?.length) simples.set(l.symbole, [...(simples.get(l.symbole) ?? []), ...l.textes.flatMap((t, i) => (/\{(?:#|fond|[a-z]+:)/.test(t) ? [] : [`${l.lot}:${i}`]))]);
    const vue = new Map<string, number>();
    let retours = 0;
    let fautes = 0;
    partie.forEach((t, tour) => {
      for (const id of t.phrases.flatMap((p) => p.moule?.split("+") ?? [])) {
        const symbole = symboleDuLot.get(id.slice(0, id.lastIndexOf(":")));
        const avant = vue.get(id);
        if (symbole && avant !== undefined && tour - avant < 20) {
          retours++;
          if ((simples.get(symbole) ?? []).some((x) => (vue.get(x) ?? -1) < avant)) fautes++;
        }
        vue.set(id, tour);
      }
    });
    expect(retours).toBeGreaterThan(0);
    expect(fautes).toBe(0);
  });

  it("l'anneau garde les plus récentes, la plus ancienne d'abord, et lit la réplique du tour", () => {
    expect(memoireDe([trace(["c", "a"]), trace(["a", "b"])]).dejaDites).toEqual(["b", "c", "a"]);
    const longue = memoireDe(Array.from({ length: 100 }, (_, i) => trace([`x${i}`, `y${i}`, `z${i}`])));
    expect(longue.dejaDites).toHaveLength(ANNEAU);
    expect(longue.dejaDites.at(-1)).toBe("z0");
    expect(lireLaTrace({ tournures: ["a", 3], replique: "r:1", passage: { lieu: "l" }, gestes: null })).toEqual({ tournures: ["r:1", "a"], passage: { lieu: "l", piece: null, monde: null }, gestes: [] });
    expect(lireLaTrace({})).toEqual(trace([]));
  });
});

const acte = (plus: Partial<ActeVecu> = {}): ActeVecu => ({ id: "a1", kind: "agression", placeEntityId: "taverne", occurredHour: 10 * 24 + 20, victimEntityId: "bran", isTrue: true, gravite: 1, ...plus });
const entrer = (plus: Partial<PourSeSouvenir> = {}) =>
  rappelEnEntrant({ memoire: SANS_MEMOIRE, pcId: "pj", lieu: "taverne", piece: null, jour: 12, heure: 18, monde: 4, actes: [acte()], presents: [], connues: new Set(), ...plus });

describe("V4-311 — se souvenir", () => {
  it("rappelle l'acte vécu ici, ou envers une personne retrouvée ; jamais ailleurs, ni une rumeur fausse, ni ce qui vient d'avoir lieu", () => {
    expect(entrer()).toMatchObject({ ou: "lieu", vue: { phrases: [{ symbole: "rappel.lieu", situation: { acte: "agression" }, cases: { quand: "deux jours plus tôt" } }] } });
    expect(entrer({ lieu: "forge", presents: [{ id: "bran", name: "Bran" }] })).toMatchObject({ ou: "personne", vue: { phrases: [{ cases: { nom: "Bran" } }] } });
    for (const plus of [{ lieu: "forge" }, { actes: [acte({ isTrue: false })] }, { jour: 10, heure: 21 }, { jour: 9 }, { jour: 80 }, { memoire: memoireDe([trace(["rappel:a1"])]) }]) expect(entrer(plus)).toBeNull();
    expect(entrer({ jour: 80, actes: [acte({ gravite: 2 })] })).not.toBeNull();
  });

  it("dit la première mort une seule fois, et seulement la première", () => {
    const mort = acte({ kind: "victoire", occurredHour: 12 * 24 + 17 });
    expect(entrer({ actes: [mort] })?.vue).toMatchObject({ id: "pj", facettes: [FACETTE_PREMIERE_MORT], phrases: [{ symbole: "premiere.mort" }] });
    expect(entrer({ actes: [mort], connues: new Set([FACETTE_PREMIERE_MORT]) })).toBeNull();
    expect(entrer({ actes: [mort, acte({ id: "a2", kind: "meurtre", placeEntityId: null, occurredHour: 1 })] })).toBeNull();
  });

  it("compare le monde d'une visite à l'autre", () => {
    const hier = (monde: number | null) => memoireDe([trace(["x"], { passage: { lieu: "taverne", piece: null, monde } })]);
    const flot = (avant: number | null, monde: number | null) => entrer({ actes: [], memoire: hier(avant), monde })?.vue.phrases[0]?.situation.flot ?? null;
    expect([flot(9, 4), flot(4, 9), flot(4, 5), flot(9, 0), flot(null, 9), flot(9, null)]).toEqual(["moins", "plus", null, null, null, null]);
  });

  it("compte un geste refait sur la même chose, dans la foulée seulement", () => {
    const porte = cleDuGeste({ verbe: "toquer", cible: { sorte: "chose", nom: "la porte" } })!;
    const fois = (traces: TraceDUnTexte[]) => rappelDuGeste(memoireDe(traces), porte)?.phrases[0]?.cases.rang ?? null;
    expect(fois([])).toBeNull();
    expect(fois([trace([], { gestes: [porte] }), trace([]), trace([], { gestes: [porte] })])).toBe("troisième");
    expect(fois([...Array.from({ length: 12 }, () => trace([])), trace([], { gestes: [porte] })])).toBeNull();
    // Parler deux fois à quelqu'un n'est pas s'obstiner.
    expect(cleDuGeste({ verbe: "parler", cible: { sorte: "personne", nom: "Bran" } })).toBeNull();
  });

  it("dit le temps écoulé comme on le dit", () => {
    expect([[3, 18], [22, 18], [46, 18], [24 * 20, 18], [24 * 60, 18], [24 * 380, 18], [24 * 800, 18]].map(([h, m]) => ilYA(h!, m!))).toEqual([
      "plus tôt dans la journée", "la veille", "deux jours plus tôt", "trois semaines plus tôt", "deux mois plus tôt", "un an plus tôt", "deux ans plus tôt",
    ]);
  });

  it("la scène place le rappel et le retient ; aucune tournure ne nomme le personnage", () => {
    const s: SceneADire = { graine: 1, tour: "t", moment: { day: 12, hour: 18, minute: 0 }, lumiere: "bright", lieu: "Le Fanal", piece: null, entre: true, ecoulees: null, meteo: null, reperes: [], presences: null, mouvements: [], gestes: [], phrases: [], dejaDites: [] };
    const dite = direLaScene({ ...s, rappels: [{ ou: "lieu", vue: premiereNeige("pj") }, entrer()!] })!;
    expect(dite.tournures.filter((t) => /^(?:rappel|premiere)/.test(t))).toEqual([expect.stringMatching(/^premiere-neige:/), "rappel:premiere_neige", expect.stringMatching(/^rappel-lieu/), "rappel:a1"]);
    expect(dite.decrits.map((d) => d.id)).toEqual(["pj", "taverne"]);
    for (const t of RAPPELS.flatMap((l) => l.textes)) {
      expect(t).not.toMatch(/(?<!\p{L})(?:lui|son|sa|ses|leur)(?!\p{L})/u);
      expect(t).not.toMatch(/^\{(?:quand)\}/);
    }
    for (const acte of DEED_KINDS) expect(RAPPELS.some((l) => l.symbole === "rappel.lieu" && l.si?.some((c) => c === `acte:${acte}`)), acte).toBe(true);
  });
});
