import { describe, expect, it } from "vitest";
import { menerLeCalcul, messageDAvancement, resultatDuCalcul, zMessageDuCalcul, type MessageDuCalcul } from "./calculEnFond";
import { azgaarFileToWorldExportAvecInstantane } from "../azgaar/toWorldExport";
import { petiteCarte } from "../azgaar/petiteCarte";

async function mener(entreDeuxTranches: () => Promise<void>, years = 350, annule?: () => boolean): Promise<MessageDuCalcul[]> {
  const messages: MessageDuCalcul[] = [];
  await menerLeCalcul({ json: petiteCarte(), years }, { envoyer: (m) => messages.push(m), entreDeuxTranches, ...(annule ? { annule } : {}) });
  return messages;
}

describe("le protocole du calcul en fond (V3.2-197)", () => {
  it("un avancement du noyau devient un message : le siècle sur combien, les comptes par famille", () => {
    const m = messageDAvancement({ annee: 1299, debut: 1100, fin: 2100, parGenre: { founding: 4, refounding: 1, state_birth: 2, war: 3, state_fall: 1, epidemic: 2, famine: 1, ruler_death: 9 } });
    expect(m).toEqual({ type: "avancement", siecle: 2, sur: 10, annee: 1299, compteParFamille: { fondations: 7, guerres: 3, chutes: 1, fleaux: 3 } });
    expect(zMessageDuCalcul.safeParse(m).success).toBe(true);
  });

  it("un message par siècle, puis le monde importable ; les comptes ne font que monter", async () => {
    const messages = await mener(async () => {});
    const avancements = messages.filter((m) => m.type === "avancement");
    expect(avancements.map((m) => m.siecle)).toEqual([1, 2, 3, 4]);
    expect(avancements.every((m) => m.sur === 4)).toBe(true);
    for (let k = 1; k < avancements.length; k++) expect(avancements[k]!.compteParFamille.fondations).toBeGreaterThanOrEqual(avancements[k - 1]!.compteParFamille.fondations);
    const fini = messages.at(-1)!;
    expect(fini.type).toBe("fini");
    for (const m of messages) expect(zMessageDuCalcul.safeParse(m).success).toBe(true);
  });

  it("le repli sans worker (une pause entre deux siècles) rend le même monde que le calcul direct", async () => {
    const parTranches = await mener(() => new Promise((r) => setTimeout(r, 0)));
    const fini = parTranches.at(-1)!;
    if (fini.type !== "fini") throw new Error("pas fini");
    const direct = await azgaarFileToWorldExportAvecInstantane(petiteCarte(), { years: 350 });
    expect(resultatDuCalcul(fini)).toEqual(direct);
  });

  it("annuler arrête le calcul : plus aucun message, rien de fini", async () => {
    let n = 0;
    const messages = await mener(async () => {
      n += 1;
    }, 350, () => n >= 2);
    expect(messages.map((m) => m.type)).toEqual(["avancement", "avancement"]);
  });

  it("une carte illisible rend une erreur, pas une exception", async () => {
    const messages: MessageDuCalcul[] = [];
    await menerLeCalcul({ json: { pas: "une carte" } }, { envoyer: (m) => messages.push(m), entreDeuxTranches: async () => {} });
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatchObject({ type: "erreur" });
  });
});
