import { describe, expect, it } from "vitest";
import type { Empreinte } from "./empreinte";
import { apprendreDeLaTerre, connaitLaMagie, demanderALHabitant, gesteSurLaTerre, signeVu, sonderLaTerre } from "./terreMarquee";

const RIEN: Empreinte = { niveau: "none", teinte: null, origine: null };
const terre = (niveau: "faint" | "marked" | "strong"): Empreinte => ({ niveau, teinte: "shadow", origine: "source", voisine: niveau === "faint" });

describe("V4-98 — ce que la phrase demande de la terre", () => {
  it.each([
    ["Je sonde la magie de ces terres", "sonder"],
    ["Je ferme les yeux et je cherche des traces de magie dans les environs.", "sonder"],
    ["J'étudie l'empreinte magique du lieu", "sonder"],
    ["J'essaie de sentir la magie ici", "sonder"],
    ["J'examine le sol : cette forêt est-elle maudite ?", "sonder"],
    ["Je demande à la prêtresse si ces bois sont hantés", "demander"],
    ["Je demande à Maro : « Ces terres sont-elles maudites ? »", "demander"],
    ["J'interroge l'aubergiste sur la magie du pays", "demander"],
  ])("%s", (texte, attendu) => expect(gesteSurLaTerre(texte)).toBe(attendu));

  it.each([
    "J'étudie l'épée magique",
    "Je cherche un marchand d'objets magiques dans le village",
    "Je demande une chambre pour la nuit",
    "Je cherche des baies dans les bois",
    "Je lance Détection de la magie",
    "Je traverse la forêt maudite",
    "Je regarde la ville",
  ])("%s : ne parle pas de la magie du pays", (texte) => expect(gesteSurLaTerre(texte)).toBeNull());

  it("reconnaît les métiers qui savent lire une terre", () => {
    for (const m of ["Prêtresse du temple", "un vieux druide", "Archiviste", "Le sage", "Magicienne"]) expect(connaitLaMagie(m)).toBe(true);
    for (const m of ["Aubergiste", "forgeron", "Hommage", "sage-femme du bourg"]) expect(connaitLaMagie(m)).toBe(false);
  });
});

describe("V4-98 — ce qu'on en apprend", () => {
  it("un signe se voit sur une terre nettement marquée, à qui s'en sort bien ; il ne dit ni niveau ni teinte", () => {
    expect(signeVu(RIEN, 30)).toBeNull();
    expect(signeVu(terre("faint"), 30)).toBeNull();
    expect(signeVu(terre("marked"), 14)).toBeNull();
    expect(signeVu(terre("strong"), 2)).not.toBeNull();
    const vu = signeVu(terre("marked"), 15)!;
    expect(vu.appris).toMatchObject({ level: null, tint: null, origin: null, how: "sign" });
    expect(JSON.stringify(vu)).not.toMatch(/shadow|marked|source|nette/);
  });

  it("Arcanes : la marque forte est facile, la faible difficile ; un échec et une terre vide se disent pareil", () => {
    expect(sonderLaTerre(terre("strong"), "Lia", 10).appris).toMatchObject({ level: "strong", tint: "shadow", origin: "source", how: "arcana" });
    expect(sonderLaTerre(terre("marked"), "Lia", 14).appris).toBeNull();
    expect(sonderLaTerre(terre("faint"), "Lia", 20)).toMatchObject({ fait: expect.stringContaining("empreinte faible, de la teinte de l'ombre, laissée par une source naturelle dans une contrée voisine"), appris: { sign: null, nearby: true } });
    expect(sonderLaTerre(terre("faint"), "Lia", 19)).toEqual(sonderLaTerre(RIEN, "Lia", 19));
    expect(sonderLaTerre(RIEN, "Lia", 20).fait).toContain("ordinaire");
  });

  it("un habitant raconte les signes, une personne du métier nomme l'empreinte", () => {
    expect(demanderALHabitant(terre("marked"), "Maro", false).appris).toMatchObject({ level: null, how: "told", from: "Maro" });
    expect(demanderALHabitant(terre("faint"), "Maro", false)).toEqual(demanderALHabitant(RIEN, "Maro", false));
    expect(demanderALHabitant(terre("faint"), "Sœur Aude", true).appris).toMatchObject({ level: "faint", tint: "shadow", from: "Sœur Aude" });
    expect(demanderALHabitant(RIEN, "Sœur Aude", true)).toMatchObject({ appris: null, fait: expect.stringContaining("ordinaire") });
  });

  it("un signe revu n'est plus une nouvelle ; une lecture complète remplace tout", () => {
    const date = { day: 3, date: null };
    const signe = { ...signeVu(terre("strong"), 0)!.appris!, ...date };
    const lu = { ...sonderLaTerre(terre("strong"), "Lia", 25).appris!, ...date };
    expect(apprendreDeLaTerre(undefined, signe)).toBe(signe);
    expect(apprendreDeLaTerre(lu, signe)).toBeNull();
    expect(apprendreDeLaTerre(signe, signe)).toBeNull();
    expect(apprendreDeLaTerre(signe, lu)).toBe(lu);
  });
});
