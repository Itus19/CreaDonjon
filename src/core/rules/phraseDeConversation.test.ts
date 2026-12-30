import { describe, expect, it } from "vitest";
import { lirePhraseDeConversation, type QuiEtQuoi } from "./phraseDeConversation";

const bran = { id: "bran", name: "Bran" };
const mabelle = { id: "mabelle", name: "Mabelle" };
const connues = [mabelle, { id: "forge", name: "La Forge du Pont" }, { id: "pont", name: "Le Pont" }, { id: "chaudron", name: "Le Chaudron" }, bran];
const c = (extra: Partial<QuiEtQuoi> = {}): QuiEtQuoi => ({ presents: [bran], ouverteAvec: null, connues, lieuId: "chaudron", ...extra });
const cles = (phrase: string, extra: Partial<QuiEtQuoi> = {}) => lirePhraseDeConversation(phrase, c(extra))?.cles;

describe("lirePhraseDeConversation (V4-228, §B4.6)", () => {
  it.each([
    ["Je demande à Bran où est Mabelle.", ["ent-mabelle"]],
    ["Je parle à Bran de Mabelle", ["ent-mabelle"]],
    ["J'interroge Bran sur la forge du pont", ["ent-forge"]],
    ["Bran, où est Mabelle ?", ["ent-mabelle"]],
    ["Je demande à Bran son métier", ["job"]],
    ["Je demande à Bran qui il est", ["self"]],
    ["« Quoi de neuf ? »", ["news"]],
    ["Je demande des nouvelles à Bran", ["news"]],
    ["Je demande à Bran des nouvelles de la ville", ["news"]],
    ["Je demande à Bran ce qu'on dit de moi", ["me"]],
    ["Je parle à Bran de sa famille", ["family"]],
    ["Je demande du travail à Bran", ["quest"]],
    ["Je questionne Bran sur les prix", ["trade"]],
    ["Je demande à Bran de quoi parle cet endroit", ["place"]],
    ["Je parle à Bran du Chaudron", ["place"]],
  ])("%s", (phrase, attendu) => expect(cles(phrase)).toEqual(attendu));

  it("un nom jamais entendu, ou deux noms connus : la liste, pas un tour", () => {
    expect(cles("Je demande à Bran des nouvelles de la guilde des teinturiers")).toEqual([]);
    expect(cles("Je parle à Bran")).toEqual([]);
    expect(cles("Je parle à Bran de Mabelle et du Pont")).toEqual(["ent-mabelle", "ent-pont"]);
  });

  it("une question ouverte non reconnue est laissée au modèle, s'il y en a un", () => {
    expect(lirePhraseDeConversation("Je demande à Bran s'il a peur du noir", c())).toEqual({ npcId: "bran", cles: [], vague: true });
    expect(lirePhraseDeConversation("Je parle à Bran du temps qu'il fait", c())!.vague).toBe(false);
  });

  it.each(["Je demande une bière à Bran", "Je demande à Bran de m'ouvrir la porte", "Je salue Bran", "Je dis à Bran que Mabelle est partie", "Je me demande où est Mabelle", "Bran, retrouvons-nous demain au Pont ?", "Bran, connais-tu une légende ?", "Je m'assieds près du feu", "Je demande à Mabelle où est le Pont, mais elle est partie, je crois"])(
    "%s : ce n'est pas une conversation par sujets",
    (phrase) => expect(lirePhraseDeConversation(phrase, c({ presents: [{ id: "x", name: "Odon" }, bran] }))).toBeNull()
  );

  it("sans personne nommée : la conversation ouverte, sinon le seul présent, sinon personne", () => {
    const deux = [bran, { id: "odon", name: "Odon" }];
    expect(lirePhraseDeConversation("Je lui demande où est Mabelle", c())!.npcId).toBe("bran");
    expect(lirePhraseDeConversation("Je lui demande où est Mabelle", c({ presents: deux, ouverteAvec: "odon" }))!.npcId).toBe("odon");
    expect(lirePhraseDeConversation("Je demande où est Mabelle", c({ presents: deux }))).toBeNull();
    expect(lirePhraseDeConversation("Je demande à Mabelle où est le Pont", c())).toBeNull();
    expect(cles("Je lui demande comment aller à la Forge du Pont")).toEqual(["ent-forge"]);
  });

  it("entre deux présents nommés, celui à qui l'on s'adresse répond, l'autre est le sujet", () => {
    expect(lirePhraseDeConversation("Je parle de Mabelle à Bran", c({ presents: [mabelle, bran] }))).toMatchObject({ npcId: "bran", cles: ["ent-mabelle"] });
    expect(lirePhraseDeConversation("Je parle à Mabelle de Bran", c({ presents: [mabelle, bran] }))).toMatchObject({ npcId: "mabelle", cles: ["ent-bran"] });
  });

  it("une personne sans nom connu se désigne par son allure", () => {
    expect(lirePhraseDeConversation("Je demande à l'aubergiste où est Mabelle", c({ presents: [{ id: "calc-1", name: "aubergiste, d'âge mûr" }, bran] }))).toMatchObject({ npcId: "calc-1", cles: ["ent-mabelle"] });
  });
});
