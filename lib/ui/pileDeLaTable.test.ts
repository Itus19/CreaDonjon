import { afterEach, describe, expect, it, vi } from "vitest";
import type { VueDeDemande } from "./demande";
import { ErreurDeReponse } from "./demandesDeReponse";
import { creerPile, type DemandeDeTable } from "./pileDeLaTable";

const vue = (id: string): VueDeDemande => ({ id, genre: "reaction", qui: null, phrase: id, detail: null, jet: null, changeraitLIssue: false, choix: [], reponses: [], autres: [], renoncer: null, vraiDe: null, repondue: null });
const demande = (id: string, plus: Partial<DemandeDeTable> = {}): DemandeDeTable => ({ vue: vue(id), envoyer: async () => null, dejaRepondu: "Déjà répondu.", ...plus });
const agir = { cle: "agir", choix: {} };
const ids = (l: readonly DemandeDeTable[]) => l.map((d) => d.vue.id);
afterEach(() => vi.restoreAllMocks());

describe("la pile des demandes (V4-203)", () => {
  it("montre un jet en suspens avant une offre, une offre avant une sauvegarde, quel que soit l'ordre d'arrivée", () => {
    const p = creerPile();
    p.deposer("sauvegarde", [demande("s1"), demande("s2")]);
    p.deposer("offre", [demande("o")]);
    p.deposer("fenetre", [demande("f")]);
    expect(ids(p.lire().ouvertes)).toEqual(["f", "o", "s1", "s2"]);
    p.choisir("s2");
    expect(p.lire().courante?.vue.id).toBe("s2");
  });

  it("« Plus tard » garde la demande à portée ; rouvrir la remet", () => {
    const p = creerPile();
    p.deposer("offre", [demande("a"), demande("b")]);
    p.plusTard("a");
    expect([ids(p.lire().ouvertes), ids(p.lire().ecartees)]).toEqual([["b"], ["a"]]);
    p.rouvrir();
    expect(ids(p.lire().ouvertes)).toEqual(["a", "b"]);
  });

  it("une demande partie puis revenue est nouvelle : ni écartée, ni répondue", async () => {
    const p = creerPile();
    p.deposer("offre", [demande("a"), demande("b")]);
    p.plusTard("a");
    await p.repondre("b", agir);
    expect(ids(p.lire().ouvertes)).toEqual([]);
    p.deposer("offre", []);
    p.deposer("offre", [demande("a"), demande("b")]);
    expect(ids(p.lire().ouvertes)).toEqual(["a", "b"]);
  });

  it("une réponse retire la demande sans attendre le temps réel, montre sa suite et passe à la suivante", async () => {
    const p = creerPile();
    const envoyer = vi.fn(async () => ({ titre: "Réussie" }));
    p.deposer("sauvegarde", [demande("a", { envoyer }), demande("b")]);
    const enCours = p.repondre("a", agir);
    expect(p.lire().occupe).toBe(true);
    await p.repondre("b", agir); // une seule réponse à la fois
    await enCours;
    expect(envoyer).toHaveBeenCalledTimes(1);
    expect(p.lire()).toMatchObject({ occupe: false, suite: { titre: "Réussie" }, courante: { vue: { id: "b" } } });
    p.fermerLaSuite();
    expect(p.lire().suite).toBeNull();
  });

  it("le temps réel retire la demande avant la réponse de la route : la suite se lit quand même, et elle peut revenir", async () => {
    const p = creerPile();
    p.lueExpres(true);
    p.deposer("offre", [demande("a", { envoyer: async () => { p.deposer("offre", []); return { titre: "Fait" }; } })]);
    await p.repondre("a", agir);
    expect(p.lire()).toMatchObject({ ouvertes: [], suite: { titre: "Fait" } });
    p.deposer("offre", [demande("a")]);
    expect(ids(p.lire().ouvertes)).toEqual(["a"]);
  });

  it("« déjà répondu » (409) ferme la demande avec son message ; un autre refus la garde ouverte, avec l'erreur", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const p = creerPile();
    p.deposer("offre", [demande("a", { envoyer: async () => { throw new ErreurDeReponse("x", 409); } }), demande("b", { envoyer: async () => { throw new Error("Hors de portée"); } })]);
    await p.repondre("a", agir);
    expect(p.lire()).toMatchObject({ suite: { titre: "Déjà répondu." }, courante: { vue: { id: "b" } } });
    await p.repondre("b", agir);
    expect(p.lire()).toMatchObject({ erreur: "Hors de portée", courante: { vue: { id: "b" } } });
  });

  it("la fenêtre du MJ dit qu'une demande est partie sans lui ; celle de la joueuse se ferme en silence", () => {
    for (const expres of [true, false]) {
      const p = creerPile();
      p.lueExpres(expres);
      p.deposer("offre", [demande("a")]);
      p.deposer("offre", []);
      expect(p.lire().suite?.titre ?? null).toBe(expres ? "Déjà répondu." : null);
    }
  });

  it("qui a choisi une sauvegarde enchaîne sur la suivante du même genre ; sinon l'ordre des rangs reprend", async () => {
    const p = creerPile();
    const sauvegarde = (id: string) => demande(id, { vue: { ...vue(id), genre: "sauvegarde" } });
    p.deposer("offre", [demande("o")]);
    p.deposer("sauvegarde", [sauvegarde("s1"), sauvegarde("s2"), sauvegarde("s3")]);
    p.choisir("s2");
    const lues = [];
    for (let i = 0; i < 3; i++) {
      await p.repondre(p.lire().courante!.vue.id, agir);
      lues.push(p.lire().courante?.vue.id);
    }
    expect(lues).toEqual(["s3", "s1", "o"]);
  });

  it("n'envoie rien tant que la carte se lit encore", async () => {
    const p = creerPile();
    const envoyer = vi.fn(async () => null);
    p.deposer("offre", [demande("a", { envoyer, enLecture: true })]);
    await p.repondre("a", agir);
    expect(envoyer).not.toHaveBeenCalled();
  });

  it("une source qui n'a rien ne réveille personne", () => {
    const p = creerPile();
    const rappel = vi.fn();
    p.abonner(rappel);
    p.deposer("chute", []);
    expect(rappel).not.toHaveBeenCalled();
  });
});
