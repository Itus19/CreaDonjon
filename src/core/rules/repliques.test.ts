import { describe, expect, it } from "vitest";
import { ATTITUDES, REPLIQUES } from "@/src/i18n/plume/repliquesFr";
import { MOTS_DES_MANIERES_FR, VERBES_DES_REPLIQUES_FR } from "@/src/i18n/repliquesFr";
import { PARLERS_COMMUNS, PARLERS_PAR_ARCHETYPE } from "@/src/i18n/presentsFr";
import type { SorteDeReplique } from "./conversation";
import { composerLaReplique, faitDeLaReplique, maniereDe, maniereLue, MANIERES, tonDe, type Maniere, type RepliqueADire } from "./repliques";

const SORTES = Object.keys(VERBES_DES_REPLIQUES_FR) as SorteDeReplique[];
/** Les tournures d'une sorte, dites d'une manière. */
const textesDe = (sorte: SorteDeReplique, maniere: Maniere) => REPLIQUES.filter((l) => l.symbole === `replique.${sorte}` && l.si?.includes(`maniere:${maniere}`)).flatMap((l) => l.textes);
const attitudes = (ton?: "froid" | "chaleureux", quoi?: "donne" | "garde") => ATTITUDES.filter((l) => (!ton || l.si?.includes(`ton:${ton}`)) && (!quoi || l.symbole === `attitude.${quoi}`)).flatMap((l) => l.textes);
const aDire = (extra: Partial<RepliqueADire> = {}): RepliqueADire => ({ graine: 7, pnj: "bran", cle: "ent-m", echange: 1, sorte: "renseigner", maniere: "bref", ton: "neutre", tics: [], dit: "Mabelle ? Lavandière.", vers: "Le Lavoir", derniere: null, ...extra });
const dire = (extra: Partial<RepliqueADire> = {}) => composerLaReplique(aDire(extra)).texte;
const toutes = SORTES.flatMap((sorte) => MANIERES.flatMap((maniere) => textesDe(sorte, maniere).map((texte) => ({ sorte, maniere, texte }))));

describe("les tournures", () => {
  it("trois au moins par sorte et par manière, toutes différentes", () => {
    for (const sorte of SORTES) for (const m of MANIERES) expect(new Set(textesDe(sorte, m)).size, `${sorte}/${m}`).toBeGreaterThanOrEqual(3);
    expect(Object.keys(VERBES_DES_REPLIQUES_FR).sort()).toEqual([...SORTES].sort());
  });

  it("chaque case est à sa place : la réponse là où l'on donne, la direction là où l'on renvoie, rien ailleurs", () => {
    const donne = new Set<SorteDeReplique>(["se_presenter", "renseigner", "nouvelle", "oui_dire", "se_confier", "offrir_travail", "montrer_carte", "deja_dit"]);
    for (const t of toutes) expect(t.texte.match(/\{\w+\}/g) ?? [], t.texte).toEqual(donne.has(t.sorte) ? ["{dit}"] : t.sorte === "renvoyer" ? ["{vers}"] : []);
  });

  it("aucune ne met une préposition devant une case, qui s'éliderait ou se contracterait mal", () => {
    for (const t of toutes) expect(t.texte, t.texte).not.toMatch(/(?:\b(?:à|de|du|des|le|la|les|chez|vers|dans)|['’]) ?\{/i);
  });

  it("ni la personne qui parle ni celle qui écoute ne s'accordent en genre", () => {
    const accordes = /\b(?:désolée?|sûre?|ravie?|contente?|heureu(?:x|se)|certaine?|navrée?|enchantée?|curieu(?:x|se)|seule?|prête?|pressée?|fatiguée?|étonnée?|gentille?|monsieur|madame|messire|dame|mon ami|mon amie|étrang(?:er|ère)|bienvenue?)(?![\p{L}])/iu;
    for (const t of [...toutes.filter((x) => x.sorte !== "offrir_travail").map((x) => x.texte), ...attitudes()]) expect(t).not.toMatch(accordes);
  });

  it("la manière familière tutoie, les autres jamais ; le ton ne s'adresse à personne", () => {
    const tu = /(?<![\p{L}])(?:tu|te|toi|ton|ta|tes|t['’])(?![\p{L}])/iu;
    const vous = /(?<![\p{L}])(?:vous|votre|vos|(?!allez|chez|assez)\p{L}+ez)(?![\p{L}])/iu;
    for (const t of toutes) expect(t.texte, t.texte).not.toMatch(t.maniere === "familier" ? vous : tu);
    for (const t of attitudes()) {
      expect(t).not.toMatch(tu);
      expect(t).not.toMatch(vous);
    }
  });
});

describe("la façon de parler", () => {
  it("toutes celles que le moteur tire se lisent, et les cinq manières servent", () => {
    const registres = [...Object.values(PARLERS_PAR_ARCHETYPE).flat(), ...PARLERS_COMMUNS].map((p) => p.register);
    const lues = registres.map(maniereLue);
    expect(registres.filter((_, i) => lues[i] === null)).toEqual([]);
    expect(new Set(lues)).toEqual(new Set(MANIERES));
    expect(MOTS_DES_MANIERES_FR.map(([m]) => m).sort()).toEqual([...MANIERES].sort());
  });

  it("une racine se lit en début de mot : « secret » ou « éclairé » ne trompent personne", () => {
    expect([maniereLue("Sec, en comptant ses mots"), maniereLue("volubile, comme à la foire"), maniereLue("Hésitant"), maniereLue("ampoulé")]).toEqual(["bref", "bavard", "hesitant", null]);
  });

  it("illisible ou absente, elle se tire une fois pour la personne", () => {
    const de = (pnj: string) => maniereDe({ graine: 7, pnj, register: null });
    expect(de("bran")).toBe(de("bran"));
    expect(new Set(Array.from({ length: 60 }, (_, i) => de(`p${i}`))).size).toBe(5);
  });

  it("deux façons de parler donnent deux répliques, pour chaque sorte", () => {
    for (const sorte of SORTES) expect(new Set(MANIERES.map((maniere) => dire({ sorte, maniere }))).size, sorte).toBe(5);
  });
});

describe("la réplique composée", () => {
  it("aucune case vide, aucune clé technique, dans tous les cas", () => {
    for (const sorte of SORTES)
      for (const maniere of MANIERES)
        for (const ton of ["froid", "neutre", "chaleureux"] as const)
          for (let echange = 0; echange < 6; echange++) {
            const t = dire({ sorte, maniere, ton, echange, tics: ["c'est du solide", "hein ?"] });
            expect(t).not.toMatch(/[{}_]|undefined|null| {2}|\bent-/);
            expect(t).toMatch(/^\p{Lu}.*[.!?…]$/u);
          }
  });

  it("se redit à l'identique à graine égale ; la tournure d'avant ne revient pas aussitôt", () => {
    expect(composerLaReplique(aDire())).toEqual(composerLaReplique(aDire()));
    let derniere: string | null = null;
    for (let echange = 0; echange < 30; echange++) {
      const { tournure } = composerLaReplique(aDire({ echange, derniere }));
      expect(tournure).not.toBe(derniere);
      derniere = tournure;
    }
  });

  it("un mensonge a la forme d'une vérité : seul ce qui est dit change", () => {
    for (let echange = 0; echange < 20; echange++) {
      const vrai = dire({ echange, dit: "VRAI.", ton: "chaleureux" });
      expect(dire({ echange, dit: "FAUX.", ton: "chaleureux" })).toBe(vrai.replace("VRAI", "FAUX"));
    }
  });

  it("un seul mot de plus : le salut, l'attitude ou un tic", () => {
    for (let echange = 0; echange < 40; echange++) {
      const nue = textesDe("refuser", "bref");
      const t = dire({ sorte: "refuser", ton: "froid", tics: ["circulez"], echange });
      const reste = t.replace(nue.find((n) => t.startsWith(n))!, "").trim();
      expect(["", "Circulez.", ...attitudes("froid", "garde")]).toContain(reste);
    }
  });

  it("le ton suit ce que la personne montre, jamais ce qu'elle cache", () => {
    const hostile = { friendship_hostility: -80, trust_distrust: -80 };
    const aimable = { friendship_hostility: 80, trust_distrust: 80 };
    expect([tonDe({ ressenti: hostile, facade: null }), tonDe({ ressenti: hostile, facade: aimable }), tonDe({ ressenti: {}, facade: null })]).toEqual(["froid", "chaleureux", "neutre"]);
  });
});

describe("le fait donné au fil et au récit", () => {
  it("dit qui parle, ce qu'elle fait et ses mots ; une note de sa fiche se rapporte à côté", () => {
    expect(faitDeLaReplique({ nom: "Bran", sorte: "refuser", replique: "Non." })).toBe("Bran refuse de répondre : « Non. »");
    expect(faitDeLaReplique({ nom: "Bran", sorte: "se_confier", replique: "Entre nous.", rapporte: "Elle a volé la caisse." })).toBe("Bran se confie : « Entre nous. » Ce que le personnage en retient : Elle a volé la caisse.");
  });
});
