import { afterEach, describe, expect, it, vi } from "vitest";
import { ecouterGestes, signalerGeste } from "./signalGeste";
import { agirSurFenetre } from "./reactionsApi";
import { repondreSauvegarde } from "./sauvegardesApi";

describe("signalGeste (V3.2-245)", () => {
  it("prévient chaque écouteur, et plus après l'arrêt", () => {
    const cible = new EventTarget();
    const apres = vi.fn();
    const arreter = ecouterGestes(apres, cible);
    signalerGeste(cible);
    expect(apres).toHaveBeenCalledTimes(1);
    arreter();
    signalerGeste(cible);
    expect(apres).toHaveBeenCalledTimes(1);
  });

  it("hors navigateur, ne fait rien et ne plante pas", () => {
    expect(() => signalerGeste(null)).not.toThrow();
    expect(() => ecouterGestes(() => {}, null)()).not.toThrow();
  });
});

/**
 * Les deux bandeaux de la coquille (réaction, sauvegarde) ne voient pas
 * l'écran solo : leur appel au serveur, réussi, le signale ; l'écran se
 * relit (fiche et fil). Un refus ne change rien : aucun signal.
 */
describe("les bandeaux de la coquille signalent leur geste réussi", () => {
  const fenetre = new EventTarget();
  let apres = vi.fn();
  let arreter = () => {};

  function brancher(reponse: { ok: boolean; status: number; corps: unknown }) {
    vi.stubGlobal("window", fenetre);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: reponse.ok, status: reponse.status, json: async () => reponse.corps }))
    );
    apres = vi.fn();
    arreter = ecouterGestes(apres, fenetre);
  }

  afterEach(() => {
    arreter();
    vi.unstubAllGlobals();
  });

  it("réaction : la reprise du tour des PNJ fait relire l'écran", async () => {
    brancher({ ok: true, status: 200, corps: { closed: true, resumed: { origin: "solo_npc_turn", result: { faits: ["Le gobelin frappe."] } } } });
    const res = await agirSurFenetre("c", "w", { action: "resume" }, "réseau");
    expect(res.ok).toBe(true);
    expect(apres).toHaveBeenCalledTimes(1);
  });

  it("réaction refusée : aucun signal", async () => {
    brancher({ ok: false, status: 409, corps: { error: "déjà reprise" } });
    const res = await agirSurFenetre("c", "w", { action: "resume" }, "réseau");
    expect(res.ok).toBe(false);
    expect(apres).not.toHaveBeenCalled();
  });

  it("sauvegarde : la réponse fait relire l'écran", async () => {
    brancher({ ok: true, status: 200, corps: { passed: true, natural: 12, total: 15, changes: [], hints: [] } });
    const res = await repondreSauvegarde("c", "r", { mode: "roll" }, "réseau");
    expect(res.ok).toBe(true);
    expect(apres).toHaveBeenCalledTimes(1);
  });

  it("sauvegarde refusée : aucun signal", async () => {
    brancher({ ok: false, status: 403, corps: { error: "non" } });
    await repondreSauvegarde("c", "r", { mode: "roll" }, "réseau");
    expect(apres).not.toHaveBeenCalled();
  });
});
