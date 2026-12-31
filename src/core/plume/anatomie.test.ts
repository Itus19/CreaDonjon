import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { typeDeCreatureSrd } from "../rules/targetRestriction";
import { atteinteDite, blessuresDuCombat, BLESSURES_MAX, CORPS_HUMAIN, corpsDeLaCreature, corpsIci, estUneArme, FORMES_DU_CORPS, garderLesBlessures, mortDuLieu, plaieDite, sansLeCorpsDe, zBlessureLaissee, zoneDuCoup, ZONES_DU_CORPS, ZONES_TOUCHEES, type BlessureLaissee, type FormeDuCorps, type ZoneDuCorps } from "./anatomie";
import { direLeCombat } from "./combat";
import { ref, type FaitNarrable } from "./fait";

const AUBE = ref("participant:pj", "Aube", { estLePersonnage: true });
const cible = (nom: string) => ref("participant:x", nom);
const coup = (nom: string, arme: string, total: number, plus: Partial<Omit<FaitNarrable, "id">> = {}): FaitNarrable => ({
  id: "f1", sorte: "coup", acteur: AUBE, cible: cible(nom), moyen: { cle: arme, nom: "arme" }, issue: "reussite", texte: "…", mesures: { total, dd: 10, degats: 9, part_pv: 0.6 }, ...plus,
});
/** Le coup, puis la chute qu'il provoque. */
const abattu = (f: FaitNarrable): FaitNarrable[] => [f, { id: "f2", sorte: "pv", cible: f.cible, mesures: { degats: 9, part_pv: 0.6 }, circonstances: ["a_zero"], texte: "…" }];
const ARMES = ["slashing", "piercing", "bludgeoning"] as const;
const totaux = Array.from({ length: 60 }, (_, i) => i + 10);

/** Les mots de zone qui n'appartiennent pas à chaque forme. */
const MOTS: Readonly<Record<ZoneDuCorps, RegExp>> = {
  crane: /crâne/, tete: /tête/, gorge: /gorge/, cou: /\bcou\b/, poitrine: /poitrine/, poitrail: /poitrail/, ventre: /ventre/, abdomen: /abdomen/, flanc: /flanc/, echine: /échine/,
  epaule: /épaule/, bras: /\bbras\b/, jambe: /cuisse|jambe/, patte: /patte/, aile: /\baile/, queue: /queue/, corps: /\bcorps\b/,
};
const zonesDe = (forme: FormeDuCorps) => new Set(Object.values(ZONES_TOUCHEES[forme] ?? {}).flatMap((z) => ARMES.flatMap((a) => [...z[a]])));

describe("La zone du corps touchée (V4-390)", () => {
  it("un coup mortel d'épée et un coup mortel de masse n'ouvrent jamais la même zone, sur aucune forme", () => {
    for (const forme of FORMES_DU_CORPS) {
      const de = (arme: string) => new Set(totaux.flatMap((t) => zoneDuCoup(coup("Bran", arme, t), forme, true) ?? []));
      const [epee, masse] = [de("slashing"), de("bludgeoning")];
      expect([...epee].filter((z) => masse.has(z)), forme).toEqual([]);
    }
  });

  it("au cran cru, ils ne se lisent jamais avec les mêmes mots", () => {
    const dits = (arme: string) => totaux.map((t) => direLeCombat({ graine: 3, tour: `t${t}`, personne: "tu", violence: "raw", corps: { "participant:x": CORPS_HUMAIN }, faits: abattu(coup("Bran", arme, t)) })!.texte);
    const [epee, masse] = [dits("slashing"), dits("bludgeoning")];
    for (const t of epee) expect(t).toMatch(/gorge|ventre/);
    for (const t of masse) {
      expect(t).toMatch(/crâne|poitrine/);
      expect(t).not.toMatch(/gorge|ventre|tranch/);
    }
    expect(epee.filter((t) => masse.includes(t))).toEqual([]);
  });

  it("la même zone revient pour le même coup, et une arme inconnue n'en a pas", () => {
    expect(zoneDuCoup(coup("Bran", "slashing", 17), "humain", true)).toBe(zoneDuCoup(coup("Bran", "slashing", 17), "humain", true));
    expect(zoneDuCoup(coup("Bran", "fire", 17), "humain", true)).toBeNull();
  });

  it("aucune phrase ne nomme une partie du corps que la créature n'a pas : un serpent, un oiseau, une vase", () => {
    for (const [nom, type, forme] of [["Serpent géant", "beast", "serpent"], ["Aigle", "beast", "oiseau"], ["Vase grise", "ooze", "vase"], ["Loup", "beast", "quadrupede"], ["Requin", "beast", "poisson"]] as const) {
      const corps = corpsDeLaCreature({ type, noms: [nom] });
      expect(corps.forme).toBe(forme);
      const absentes = ZONES_DU_CORPS.filter((z) => z !== "corps" && !zonesDe(forme).has(z));
      for (const arme of ARMES) {
        for (const tombe of [true, false]) {
          for (const violence of ["romantic", "raw"] as const) {
            for (const t of totaux.slice(0, 30)) {
              const texte = direLeCombat({ graine: 3, tour: `t${t}`, personne: "tu", violence, corps: { "participant:x": corps }, faits: tombe ? abattu(coup(nom, arme, t)) : [coup(nom, arme, t)] })!.texte;
              for (const z of absentes) expect(texte, `${nom} ${arme}`).not.toMatch(MOTS[z]);
            }
          }
        }
      }
    }
  });

  it("chaque monstre du SRD a une forme, et les plus connus la leur", () => {
    const srd = JSON.parse(readFileSync("data/srd/srd-2024.json", "utf8")) as { Monsters: { index: string; name: string; type: string }[] };
    const forme = (index: string) => {
      const m = srd.Monsters.find((x) => x.index === index)!;
      return corpsDeLaCreature({ type: typeDeCreatureSrd(m.type), noms: [m.index, m.name] }).forme;
    };
    const lues = Object.fromEntries(srd.Monsters.map((m) => [m.index, forme(m.index)]));
    const attendues: Record<string, FormeDuCorps> = { wolf: "quadrupede", "giant-constrictor-snake": "serpent", eagle: "oiseau", "gray-ooze": "vase", "gelatinous-cube": "vase", "giant-spider": "insecte", "hunter-shark": "poisson", griffon: "aile", "goblin-warrior": "humain", zombie: "humain", "swarm-of-rats": "inconnue", "adult-red-dragon": "aile" };
    for (const [index, f] of Object.entries(attendues)) if (index in lues) expect(lues[index], index).toBe(f);
    // Une forme qu'on ne sait pas lire se tait ; elle ne doit pas être la règle.
    expect(Object.values(lues).filter((f) => f === "inconnue").length).toBeLessThan(srd.Monsters.length * 0.35);
  });

  it("une personne qui s'appelle Loup garde un corps de personne", () => {
    expect(corpsDeLaCreature({ type: "humanoid", noms: ["Loup"] }).forme).toBe("humain");
    expect(corpsDeLaCreature({ type: null, noms: ["Chose"] }).forme).toBe("inconnue");
  });
});

describe("Les trois crans (V4-390)", () => {
  const dit = (violence: "modest" | "romantic" | "raw", f: FaitNarrable) => direLeCombat({ graine: 5, tour: "t", personne: "tu", violence, corps: { "participant:x": CORPS_HUMAIN }, faits: abattu(f) })!.texte;
  it("donnent trois textes différents du même coup, et le cran sobre ni sang ni organe", () => {
    for (const arme of ARMES) {
      for (const t of totaux) {
        const f = coup("Bran", arme, t, { circonstances: ["saigne"] });
        const textes = (["modest", "romantic", "raw"] as const).map((v) => dit(v, f));
        expect(new Set(textes).size).toBe(3);
        expect(textes[0]).not.toMatch(/sang|saign|gorge|ventre|crâne|poitrine|entaille|plaie|\bos\b/i);
      }
    }
  });
  it("rien ne se dit d'une plaie au cran sobre, et chaque zone a ses mots aux deux autres", () => {
    expect(plaieDite("slashing", "gorge", "modest")).toBeNull();
    expect(atteinteDite("slashing", "gorge", "modest")).toBeNull();
    for (const forme of FORMES_DU_CORPS) for (const z of Object.values(ZONES_TOUCHEES[forme] ?? {})) for (const a of ARMES) for (const zone of z[a]) {
      expect(atteinteDite(a, zone, "raw")).not.toBe(atteinteDite(a, zone, "romantic"));
      expect(plaieDite(a, zone, "raw")).not.toBe(plaieDite(a, zone, "romantic"));
    }
  });
});

describe("Ce que le combat laisse (V4-390)", () => {
  const ici = { locationId: "lieu", room: null, jour: 3 };
  it("la cause est celle du dernier coup, et sa zone celle du récit", () => {
    const abat = coup("Bran", "bludgeoning", 21);
    const [b] = blessuresDuCombat({ faits: [coup("Bran", "slashing", 15), abat], gens: [{ ref: cible("Bran"), id: "e1", mort: true, corps: CORPS_HUMAIN }], ici });
    expect(b).toEqual({ id: "e1", nom: "Bran", mort: true, type: "bludgeoning", saigne: true, zone: zoneDuCoup(abat, "humain", true), ...ici });
    expect(zBlessureLaissee.safeParse(b).success).toBe(true);
  });
  it("qui vit n'emporte que ses coups graves", () => {
    const leger = coup("Bran", "slashing", 15, { mesures: { total: 15, dd: 10, degats: 1, part_pv: 0.05 } });
    const gens = [{ ref: cible("Bran"), id: "e1", mort: false, corps: CORPS_HUMAIN }];
    expect(blessuresDuCombat({ faits: [leger], gens, ici })).toEqual([]);
    expect(blessuresDuCombat({ faits: [coup("Bran", "slashing", 15)], gens, ici })[0]).toMatchObject({ mort: false, type: "slashing" });
  });
  const corps = (id: string, jour: number, plus: Partial<BlessureLaissee> = {}): BlessureLaissee => ({ id, mort: true, type: "slashing", zone: "gorge", locationId: "lieu", room: null, jour, ...plus });
  it("se borne, s'oublie, et cède à qui revit", () => {
    const beaucoup = Array.from({ length: 40 }, (_, i) => corps(`b${i}`, 5));
    expect(garderLesBlessures([], beaucoup, 5)).toHaveLength(BLESSURES_MAX);
    expect(garderLesBlessures([corps("a", 1)], [], 60)).toEqual([]);
    expect(sansLeCorpsDe([corps("a", 1)], "a")).toBeUndefined();
  });
  it("en ville on emporte les corps dans la journée ; ailleurs ils restent", () => {
    expect(corpsIci([corps("a", 1)], { ...ici, enVille: true })).toEqual([]);
    expect(corpsIci([corps("a", 1)], { ...ici, enVille: false })).toHaveLength(1);
    expect(corpsIci([corps("a", 1, { room: "Cave" })], { ...ici, enVille: false })).toEqual([]);
  });
  it("un lieu tenu garde parfois un mort, le même à chaque lecture", () => {
    const morts = Array.from({ length: 60 }, (_, i) => mortDuLieu({ graine: 9, lieuId: `l${i}`, occupant: "monstres", locationId: "x", jour: 30 }));
    const la = morts.filter((m) => m !== null);
    expect(la.length).toBeGreaterThan(15);
    expect(la.length).toBeLessThan(45);
    for (const m of la) expect(estUneArme(m.type) && zBlessureLaissee.safeParse(m).success && m.jour < 30).toBe(true);
    expect(mortDuLieu({ graine: 9, lieuId: "l1", occupant: "monstres", locationId: "x", jour: 30 })).toEqual(morts[1]);
    expect(mortDuLieu({ graine: 9, lieuId: "l1", occupant: "vide", locationId: "x", jour: 30 })).toBeNull();
  });
});
