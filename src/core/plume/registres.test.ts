import { describe, expect, it } from "vitest";
import { TOURNURES, TOURNURES_DE_L_INTIME, TOURNURES_DU_COMBAT, TOURNURES_DU_PERSONNAGE, TOURNURES_DU_TEMPS_LONG } from "@/src/i18n/plume";
import { CHAMPS_FR } from "@/src/i18n/plume/champsFr";
import { MOTS_EN_SITUATION } from "@/src/i18n/plume/motsEnSituationFr";
import { REGISTRES_DU_RECIT, type RegistreDuRecit } from "../campaigns/recit";
import { direLaScene, type SceneADire } from "../rules/texteDeScene";
import { direLeCombat } from "./combat";
import { jouerLesCombats } from "./combatDEssai";
import { fait, ref, type FaitNarrable } from "./fait";
import type { Lot } from "./grammaire";
import { jouerLEssai } from "./partieDEssai";
import { longueurVisee } from "./plan";
import { SYMBOLES, SYMBOLES_DE_L_INTIME, SYMBOLES_DU_COMBAT, SYMBOLES_DU_TEMPS_LONG } from "./symboles";
import { direLeTempsLong } from "./tempsLong";
import { verifierLesTournures } from "./verifier";

const TONS = ["apre", "soutenu"] as const;
const FAMILLES: readonly [readonly Lot<string>[], readonly string[]][] = [
  [TOURNURES, Object.keys(SYMBOLES)],
  [TOURNURES_DU_COMBAT, Object.keys(SYMBOLES_DU_COMBAT)],
  [TOURNURES_DE_L_INTIME, Object.keys(SYMBOLES_DE_L_INTIME)],
  [TOURNURES_DU_TEMPS_LONG, Object.keys(SYMBOLES_DU_TEMPS_LONG)],
];
/** Ce qui n'a pas de ton à soi : une réplique suit le niveau de langue de qui parle ; une touche prend le ton de ses mots. */
const SANS_TON = /^(?:replique|attitude)\.|^(?:touche|a_cette_heure|entendu|pc_plaie)$/;
/** Dites sobrement, par choix : la créature nommée, la saison revue ne gagnent rien à deux tons de plus. */
const SOBRES = new Set(["vue.creature", "vue.distinction", "revoir.saison"]);

const ARRIVEE: SceneADire = {
  graine: 42, tour: "t1", moment: { day: 1, hour: 23, minute: 0 }, lumiere: "bright", lieu: "Le Fanal", piece: null, entre: true, ecoulees: 5, meteo: null,
  reperes: ["le comptoir"], presences: 3, mouvements: [], gestes: [], phrases: [], dejaDites: [],
};
const AUX_TROIS = <T>(f: (r: RegistreDuRecit) => T): T[] => REGISTRES_DU_RECIT.map(f);

describe("les registres du récit (V4-308)", () => {
  it("le même tour donne trois textes, avec les mêmes faits", () => {
    for (let i = 0; i < 50; i++) {
      const textes = AUX_TROIS((registre) => direLaScene({ ...ARRIVEE, tour: `t${i}`, registre, mouvements: [{ nom: "Bran", change: "arrive" }], phrases: ["Mabelle parle du pont."] })!.texte);
      expect(new Set(textes).size).toBe(3);
      for (const t of textes) for (const dit of [/Fanal/, /Bran/, "Mabelle parle du pont."]) expect(t).toMatch(dit);
    }
  });

  it("le ton choisi s'entend : la moitié des phrases au moins, au début de la partie", () => {
    for (const registre of TONS) {
      const moules = jouerLEssai(7, 200, registre).flatMap((t) => t.phrases.flatMap((p) => (p.moule ? [p.moule] : [])));
      const siennes = moules.filter((m) => m.includes(`-${registre}:`) || m.includes(`.${registre}:`));
      expect(siennes.length / moules.length, registre).toBeGreaterThan(0.35);
      // Et jamais l'autre.
      expect(moules.filter((m) => m.includes(`-${registre === "apre" ? "soutenu" : "apre"}:`))).toEqual([]);
    }
    expect(jouerLEssai(7, 200, "sobre").flatMap((t) => t.phrases).filter((p) => /-(?:apre|soutenu):/.test(p.moule ?? ""))).toEqual([]);
  });

  it("chaque symbole raconté a sa tournure à chaque registre, ou dit pourquoi il reste sobre", () => {
    const manquants = FAMILLES.flatMap(([lots, symboles]) => symboles.filter((s) => !SANS_TON.test(s) && !SOBRES.has(s)).flatMap((s) => TONS.filter((ton) => !lots.some((l) => l.symbole === s && l.si?.includes(`registre:${ton}`))).map((ton) => `${s} : ${ton}`)));
    expect(manquants).toEqual([]);
  });

  it("une situation que le registre ne connaît pas retombe sur la tournure ordinaire, sans trou", () => {
    const bete = { id: "x", facettes: [], phrases: [{ symbole: "vue.creature" as const, situation: { genre: "ooze" as const }, cases: { nom: "la gelée" } }] };
    for (const t of AUX_TROIS((registre) => direLaScene({ ...ARRIVEE, entre: false, presences: null, registre, vues: [bete] }))) expect(t?.texte).toMatch(/gelée/);
  });

  it("aucune tournure de registre ne relève la vérification des tournures", () => {
    expect(verifierLesTournures(TOURNURES_DU_PERSONNAGE.filter((l) => l.si?.some((c) => c.startsWith("registre:"))), {}).filter((f) => !/symbole inconnu/.test(f))).toEqual([]);
  });
});

describe("les longueurs visées", () => {
  it("un tour de combat ne dépasse pas la sienne", () => {
    for (const registre of REGISTRES_DU_RECIT) {
      const longueurs = jouerLesCombats(3, 20, registre).map((t) => t.phrases.length);
      expect(Math.max(...longueurs), registre).toBeLessThanOrEqual(longueurVisee("combat", registre));
    }
  });

  it("sobre est plus court que soutenu, à l'arrivée comme en route", () => {
    const mots = AUX_TROIS((registre) => jouerLEssai(7, 300, registre).reduce((n, t) => n + (t.texte?.split(" ").length ?? 0), 0));
    expect(mots[0]).toBeLessThan(mots[1]!);
    expect(mots[1]).toBeLessThan(mots[2]!);
    const faits: FaitNarrable[] = [];
    fait(faits, { sorte: "route_marche", moyen: { cle: "forest", nom: "" }, mesures: { minutes: 240 }, texte: "" });
    fait(faits, { sorte: "route_trafic", moyen: { cle: "ordinaire", nom: "" }, texte: "" });
    fait(faits, { sorte: "route_reste", cible: ref("l", "Valmont"), mesures: { heures: 5 }, texte: "" });
    fait(faits, { sorte: "route_campement", texte: "" });
    expect(AUX_TROIS((registre) => direLeTempsLong({ graine: 1, tour: "t", personne: "tu", nom: "", faits, registre, dejaDites: [] }).length)).toEqual([2, 3, 4]);
  });

  it("un jet sobre tient en une phrase ; les autres registres en font deux", () => {
    const dit = (registre: RegistreDuRecit) => direLaScene({ ...ARRIVEE, entre: false, presences: null, registre, geste: { personne: "tu", nom: "", gestes: [{ verbe: "attendre", cible: null, paroles: null, issue: { epreuve: "corps", reussie: true, marge: 4 } }] } })!.texte;
    expect(dit("sobre")).toMatch(/^[^.!?]+ : \p{Ll}[^.!?]*\.$/u);
    expect(dit("apre").match(/[.!?]/g)!.length).toBeGreaterThanOrEqual(2);
  });
});

describe("les contenus durs", () => {
  const SANG = /sang|gicl|boucher|entrailles|tripes/i;
  it("aucune tournure sanglante sans le réglage de violence crue", () => {
    const fautes = [...TOURNURES, ...TOURNURES_DU_COMBAT, ...TOURNURES_DU_TEMPS_LONG, ...TOURNURES_DU_PERSONNAGE].filter((l) => l.si?.some((c) => c.startsWith("registre:")) && !l.si.includes("crue") && l.textes.some((t) => SANG.test(t))).map((l) => l.lot);
    expect(fautes).toEqual([]);
  });

  it("le réglage coupe la mise en scène, jamais le fait : la mort se dit, crue ou non", () => {
    const pj = ref("pj", "Aube", { genre: "f", estLePersonnage: true });
    const loup = ref("l", "Loup");
    for (const registre of REGISTRES_DU_RECIT) for (const crue of [true, false]) {
      const faits: FaitNarrable[] = [];
      fait(faits, { sorte: "coup", acteur: pj, cible: loup, moyen: { cle: "slashing", nom: "Hache" }, issue: "critique", texte: "", mesures: { total: 25, dd: 14, degats: 20, part_pv: 0.9 } });
      fait(faits, { sorte: "pv", cible: loup, mesures: { degats: 20, part_pv: 0.9 }, circonstances: ["a_zero"], texte: "" });
      const textes = Array.from({ length: 30 }, (_, i) => direLeCombat({ graine: 1, tour: `t${i}`, personne: "tu", violence: crue ? "romantic" : "modest", registre, faits })!.texte);
      for (const t of textes) expect(t).toMatch(/loup|\bil\b/i);
      if (!crue) for (const t of textes) expect(t).not.toMatch(SANG);
    }
  });
});

describe("les mots du lieu", () => {
  it("se tiennent comme ceux des champs, sans rien redire", () => {
    const cles = MOTS_EN_SITUATION.map((m) => `${m.champ}.${m.cle}`);
    expect(new Set(cles).size).toBe(cles.length);
    for (const { champ, cle, si, ...mots } of MOTS_EN_SITUATION) {
      expect(si.length, cle).toBeGreaterThan(0);
      for (const [sorte, liste] of Object.entries(mots) as [keyof (typeof CHAMPS_FR)["noir"], string[]][])
        for (const mot of liste) {
          expect(mot, cle).not.toMatch(/(?<!\p{L})(?:tu|te|toi|ton|ta|tes|vous|votre|vos|il|elle)(?!\p{L})|[.{}\d—’]|^\p{Lu}/u);
          expect(CHAMPS_FR[champ][sorte]).not.toContain(mot);
          if (sorte === "noms") expect(mot).toMatch(/^(?:le |la |l'|un |une )/);
        }
    }
  });

  it("un temple et une taverne pauvre n'offrent pas les mêmes mots", () => {
    const soir = (lieu: "temple" | "tavern", rang: "modeste" | "repute") =>
      Array.from({ length: 60 }, (_, i) => direLaScene({ ...ARRIVEE, tour: `t${i}`, registre: "sobre", sensible: { exposition: "indoor", foule: "du_monde", lieu, rang } })!).flatMap((d) => d.causes.map((c) => c.champ));
    expect(new Set(soir("temple", "repute"))).toEqual(new Set(["recueillement", "apparat"]));
    expect(new Set(soir("tavern", "modeste"))).toEqual(new Set(["denuement"]));
  });
});
