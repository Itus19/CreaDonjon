import { describe, expect, it } from "vitest";
import srd from "@/data/srd/srd-2024.json";
import { piegeSrd } from "../../rules/piegesSrd";
import { zHistorySummary } from "../../schemas/blocks/historySummary";
import { zRoomsBlockData } from "../../schemas/blocks/rooms";
import { zTrapsBlockData } from "../../schemas/blocks/traps";
import { zInventoryBlockData } from "../../schemas/blocks/inventory";
import { zTextBlockData } from "../../schemas/blocks/text";
import { itineraire } from "../../voyage/itineraire";
import { SPACE_TEMPLATES } from "../spaceTemplates";
import type { AbstractWorld } from "../world";
import { grandMonde } from "./grandMondeEssai";
import { lieuDuResume, lieuEnResume, lieuxDAventureOf, LIEUX_PAR_REGION, type LieuDAventure } from "./lieuxAventure";
import {
  blocDeLaRumeur, blocDeLaVue, blocDesPieces, blocDesRestes, blocDuPiege, carteAvecLesLieux, ceQuOnEnDit, contenuDuLieu, creaturesDuLieu, demandeLesLieux, histoireDuLieu, infoboxDuLieu,
  lieuxDuResume, prendDansLeLieu, prendTout,
} from "./pagesDesLieux";
import { simulateHistory } from "./simulate";
import { chronicleToTimelineEntries } from "./timeline";

const monde: AbstractWorld = { ...grandMonde(), cultures: [{ id: "c-1", name: "Skips" }], sites: grandMonde().sites.map((s) => ({ ...s, cultureId: "c-1" })) };
const chronique = simulateHistory(monde, { years: 500 });
const resume = chronique.summary!;
const lieux = lieuxDuResume(resume);
const frise = chronicleToTimelineEntries(chronique, monde);

describe("les lieux d'aventure (V4-43)", () => {
  it("chaque objet laissé et chaque piège est une fiche du SRD : leurs chiffres viennent des règles", () => {
    const cles = new Set((srd as { Equipment: { index: string }[] }).Equipment.map((e) => e.index));
    const vus = lieux.map((l) => contenuDuLieu(l, monde, resume));
    expect([...new Set(vus.flatMap((c) => c.restes))].filter((k) => !cles.has(k))).toEqual([]);
    expect(vus.flatMap((c) => (c.piege && !piegeSrd(c.piege.cle) ? [c.piege.cle] : []))).toEqual([]);
  });

  it("chaque région a un ou deux lieux, chacun avec sa cause dans la frise", () => {
    const regionDe = new Map(monde.sites.map((s) => [s.id, s.regionId!]));
    const compte = new Map<string, number>();
    for (const l of lieux) compte.set(regionDe.get(l.anchorSiteId)!, (compte.get(regionDe.get(l.anchorSiteId)!) ?? 0) + 1);
    for (const r of new Set(regionDe.values())) {
      expect(compte.get(r) ?? 0, r).toBeGreaterThanOrEqual(1);
      expect(compte.get(r) ?? 0, r).toBeLessThanOrEqual(LIEUX_PAR_REGION);
    }
    const faits = new Set(frise.map((e) => e.id));
    expect(lieux.filter((l) => !faits.has(`history:${l.factId}`))).toEqual([]);
    expect(new Set(lieux.map((l) => l.id)).size).toBe(lieux.length);
    expect(new Set(lieux.map((l) => l.genre)).size).toBeGreaterThanOrEqual(4);
  });

  it("le même lieu retiré a la même histoire et le même contenu", () => {
    const encore = simulateHistory(monde, { years: 500 });
    expect(encore.summary!.places).toEqual(resume.places);
    for (const l of lieux.slice(0, 40)) {
      const c = contenuDuLieu(l, monde, resume);
      expect(contenuDuLieu(l, monde, encore.summary!)).toEqual(c);
      expect(histoireDuLieu(l, c, frise, 1200)).toEqual(histoireDuLieu(l, contenuDuLieu(l, monde, encore.summary!), frise, 1200));
      expect(ceQuOnEnDit(l, c, { world: monde, resume, ville: "Ville" })).toEqual(ceQuOnEnDit(l, c, { world: monde, resume, ville: "Ville" }));
    }
  });

  it("le tuple compact se relit à l'identique, dans un résumé valide", () => {
    for (const l of lieux) expect(lieuDuResume(lieuEnResume(l))).toEqual(l);
    expect(zHistorySummary.parse(JSON.parse(JSON.stringify(resume))).places).toEqual(resume.places);
  });

  it("une région sans fait local prend la guerre de son État, sinon l'âge du climat ; sans aucun fait, elle reste vide", () => {
    const petit = { ...monde, sites: monde.sites.slice(0, 3), states: monde.states.slice(0, 3), links: monde.links.slice(0, 2) };
    const guerre = { kind: "war" as const, year: 900, endYear: 905, attackers: ["s-0"], defenders: ["s-1"], name: null, imposed: false };
    const froid = { kind: "climate_era" as const, year: 700, endYear: 760, tone: "froid" as const };
    expect(lieuxDAventureOf(petit, { events: [], ruins: [], pastStates: [] })).toEqual([]);
    expect(lieuxDAventureOf(petit, { events: [guerre, froid], ruins: [], pastStates: [] }).map((l) => l.genre)).toEqual(["forteresse"]);
    expect(lieuxDAventureOf(petit, { events: [froid], ruins: [], pastStates: [] })[0]).toMatchObject({ genre: "village", year: 700 });
  });

  it("V4-42 : la fin d'une puissance laisse un antre à son nom ; un sortilège qui a mal tourné vide un village", () => {
    const fin = { kind: "power_end" as const, year: 800, sinceYear: 740, siteId: "b-3", power: "dragon" as const, name: "Vorath", conduct: "ransoms" as const, how: "slain" as const, stateId: null };
    const [antre] = lieuxDAventureOf(monde, { events: [fin], ruins: [], pastStates: [] });
    expect(antre).toMatchObject({ genre: "antre", anchorSiteId: "b-3", year: 800, factId: "power_end:800:b-3:dragon" });
    expect(antre!.name).toContain("Vorath");
    expect(contenuDuLieu(antre!, monde, resume)).toEqual(contenuDuLieu(antre!, monde, resume));
    expect(lieuxDAventureOf(monde, { events: [{ kind: "magic_disaster", year: 810, siteId: "b-3", deaths: 40 }], ruins: [], pastStates: [] })[0]).toMatchObject({ genre: "village", year: 810 });
  });

  it("le tombeau d'un royaume disparu garde sa couronne ; une ville morte garde son nom et son emplacement", () => {
    const [tombeau] = lieuxDAventureOf(monde, { events: [{ kind: "state_fall", year: 640, stateId: "x-1", reason: "conquete" }], ruins: [], pastStates: [{ id: "x-1", name: "Royaume de Sarn", endYear: 640, capitals: [{ siteId: "b-7" }] }] });
    expect(tombeau).toMatchObject({ genre: "tombeau", anchorSiteId: "b-7", factId: "state_fall:640:x-1", stateId: "x-1" });
    expect(tombeau!.name).toMatch(/ du Royaume de Sarn$/);
    const avecCouronne = { ...resume, artefacts: [[2, "Couronne du Royaume de Sarn", "b-7", 640, null, "x-1"] as [number, string, string, number, null, string]] };
    const c = contenuDuLieu(tombeau!, monde, avecCouronne);
    expect(c.artefacts.map((a) => a.name)).toEqual(["Couronne du Royaume de Sarn"]);
    const restes = blocDesRestes(c, new Map([["artefact:couronne:x-1", "page-couronne"]]));
    expect(restes.items.at(-1)).toMatchObject({ concealed: true, label: "Couronne du Royaume de Sarn", artefact: { id: "artefact:couronne:x-1", page: "page-couronne" } });
    expect(blocDesRestes(c, new Map()).items.at(-1)).toMatchObject({ concealed: true, label: "Couronne du Royaume de Sarn" });

    const [ville] = lieuxDAventureOf(monde, { events: [{ kind: "ruin", year: 700, siteId: "h-1", stateId: null, reason: "famine", foundedYear: 500 }], ruins: [["h-1", "Kisber", ["b-3", 21]]], pastStates: [] });
    expect(ville).toMatchObject({ genre: "ville_morte", name: "Kisber", km: 21, ruinSiteId: "h-1", anchorSiteId: "b-3" });
  });

  it("chaque lieu donne des blocs valides : pièces au gabarit connu, objets du SRD cachés, piège à la tranche du niveau", () => {
    const gabarits = new Set(SPACE_TEMPLATES.map((t) => t.key));
    let pieges = 0;
    for (const l of lieux) {
      const c = contenuDuLieu(l, monde, resume);
      const pieces = zRoomsBlockData.parse(blocDesPieces(c));
      expect(pieces.rooms.length).toBeGreaterThanOrEqual(2);
      for (const r of pieces.rooms) expect(gabarits.has(r.kind!), r.name).toBe(true);
      expect(zInventoryBlockData.parse(blocDesRestes(c, new Map())).items.every((i) => i.concealed === true)).toBe(true);
      zTextBlockData.parse(blocDeLaVue(l, c));
      const piege = blocDuPiege(c, 5);
      if (piege) {
        pieges++;
        expect(zTrapsBlockData.parse(piege).traps[0]).toMatchObject({ palier: 5, etat: "arme" });
        expect(c.pieces.some((p) => p.name === piege.traps[0]!.piece)).toBe(true);
      }
    }
    expect(pieges).toBeGreaterThan(0);
  });

  it("la vérité est réservée au MJ : bâtisseurs, cause de la frise, occupants ; l'infobox dit la ville et l'âge", () => {
    const l = lieux[0]!;
    const c = contenuDuLieu(l, monde, resume);
    const textes = histoireDuLieu(l, c, frise, 1200).map((x) => x.text);
    expect(textes[0]).toContain("Skips");
    expect(textes[1]).toContain(frise.find((e) => e.id === `history:${l.factId}`)!.title);
    expect(infoboxDuLieu(l, c, "Ostral").entries).toContainEqual({ label: "Le plus près", value: `Ostral, à ${l.km} km` });
  });
});

describe("ce qu'on en dit (V4-43)", () => {
  const dits = lieux.map((l) => ({ l, c: contenuDuLieu(l, monde, resume), dit: ceQuOnEnDit(l, contenuDuLieu(l, monde, resume), { world: monde, resume, ville: "Ostral" }) }));

  it("nomme toujours le lieu et sa distance, et se trompe souvent sur le reste", () => {
    for (const { l, dit } of dits) expect(dit.texte.startsWith(`${l.name}, à ${l.km} km d'Ostral : `)).toBe(true);
    const exacts = dits.filter((d) => d.dit.exact).length;
    expect(exacts).toBeGreaterThan(0);
    expect(exacts).toBeLessThan(dits.length / 2);
    expect(zTextBlockData.parse(blocDeLaRumeur(dits[0]!.dit)).segments[0]!.visibility.level).toBe("public");
  });

  it("suit la légende du fait quand il en a une : jamais exacte, et sa cause est son dieu", () => {
    const l = lieux[0]!;
    const c = contenuDuLieu(l, monde, resume);
    const dit = ceQuOnEnDit(l, c, { world: { ...monde, religions: [{ id: "r-1", name: "Rite de Saldur", kind: "organized", cultureId: null, centerSiteId: null }] as AbstractWorld["religions"] }, resume: { ...resume, legends: [[l.factId, 4, 0, "r-1", null, 0]] }, ville: "Ostral" });
    expect(dit.exact).toBe(false);
    expect(dit.texte).toContain("la colère du Rite de Saldur");
  });
});

describe("y aller et en repartir (V4-43)", () => {
  const lieu: LieuDAventure = { ...lieux[0]!, anchorSiteId: "b-2", km: 9, id: "lieu:4:b-2", name: "Mine perdue de Ville 2" };

  it("un lieu connu devient une étape au bout d'un sentier, dans les deux sens ; la carte gardée ne change pas", () => {
    const avant = monde.sites.length;
    const carte = carteAvecLesLieux(monde, [lieu]);
    const aller = itineraire(carte, "b-1", lieu.id, { rythme: "normal", moyen: "pied", mer: false });
    expect(aller).toMatchObject({ ok: true, km: 39 });
    expect(itineraire(carte, lieu.id, "b-2", { rythme: "normal", moyen: "pied", mer: false })).toMatchObject({ ok: true, km: 9 });
    expect(monde.sites.length).toBe(avant);
    expect(itineraire(monde, "b-1", lieu.id, { rythme: "normal", moyen: "pied", mer: false }).ok).toBe(false);
    expect(carteAvecLesLieux(monde, [])).toBe(monde);
  });

  it("les occupants viennent des fiches du ruleset, jamais plus dangereux que le niveau", () => {
    const fiches = [
      { key: "skeleton", name: "Squelette", challengeRating: 0.25, xp: 50, type: "Undead" },
      { key: "lich", name: "Liche", challengeRating: 21, xp: 33000, type: "Mort-vivant" },
      { key: "cultist", name: "Adepte", challengeRating: 0.125, xp: 25, type: "Humanoid" },
      { key: "owlbear", name: "Ours-hibou", challengeRating: 3, xp: 700, type: "Monstrosity" },
    ];
    expect(creaturesDuLieu("morts", 3, fiches).map((f) => f.key)).toEqual(["skeleton"]);
    expect(creaturesDuLieu("adeptes", 1, fiches).map((f) => f.key)).toEqual(["cultist"]);
    expect(creaturesDuLieu("monstres", 2, fiches)).toEqual([]);
    expect(creaturesDuLieu("personne", 5, fiches)).toEqual([]);
  });

  it("lit la question sur les environs et le geste de prise, et rien d'autre", () => {
    for (const t of ["Y a-t-il des ruines par ici ?", "Parle-moi du Tombeau royal de Sarn", "Tu connais des lieux abandonnés ?", "Que sais-tu de la vieille mine ?"]) expect(demandeLesLieux(t), t).toBe(true);
    for (const t of ["Je commande une bière", "Où est le temple ?", "Je parle au forgeron du village", "Combien vaut le sel ?"]) expect(demandeLesLieux(t), t).toBe(false);
    for (const t of ["Je prends le livre", "On emporte tout", "Je le ramasse", "J'empoche la relique"]) expect(prendDansLeLieu(t), t).toBe(true);
    for (const t of ["Je regarde le livre", "Il prend son temps"]) expect(prendDansLeLieu(t), t).toBe(false);
    expect(prendTout("Je prends tout ce que j'ai trouvé")).toBe(true);
    expect(prendTout("Je prends le livre")).toBe(false);
  });
});
