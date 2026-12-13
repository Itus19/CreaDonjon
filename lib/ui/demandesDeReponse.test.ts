import { describe, expect, it } from "vitest";
import { cleDuRefus, demandesDuBandeau, ErreurDeReponse, estUnRefusDejaRepondu, participantsARepondre } from "./demandesDeReponse";
import type { DemandeSauvegarde } from "./sauvegardes";

const participants = [
  { id: "ly", label: "Lyra", source_kind: "entity" },
  { id: "go", label: "Gobelin 1", source_kind: "monster" },
];
const sauv = (p: Partial<DemandeSauvegarde>): DemandeSauvegarde => ({
  id: "s1", label: "JS Sagesse", ability: "wis", dc: 13, status: "pending", combat_id: "c", target_id: "ly", target_entity_id: "e", target_user_id: "u", author_user_id: "a", natural_roll: null, total: null, created_at: "2026-12-12", ...p,
});

describe("V4-162 — les demandes du bandeau du MJ", () => {
  it("liste l'attaque d'opportunité, la réaction et la sauvegarde d'un PJ", () => {
    const l = demandesDuBandeau({
      participants,
      offres: [{ reactorId: "ly", moverId: "go", attaquant: "Lyra", partant: "Gobelin 1" }],
      reactions: [{ reactorId: "ly", sourceId: "go", regle: "retaliation", reacteur: "Lyra", source: "Gobelin 1" }],
      sauvegardes: [sauv({})],
    });
    expect(l.map((d) => [d.genre, d.qui, d.objet])).toEqual([
      ["opportunite", "Lyra", "Gobelin 1"],
      ["reaction", "Lyra", "Gobelin 1"],
      ["sauvegarde", "Lyra", "JS Sagesse"],
    ]);
  });

  it("ignore ce qui est demandé à un monstre", () => {
    const l = demandesDuBandeau({
      participants,
      offres: [{ reactorId: "go", moverId: "ly", attaquant: "Gobelin 1", partant: "Lyra" }],
      reactions: [{ reactorId: "go", sourceId: "ly", regle: "counterspell", reacteur: "Gobelin 1", source: "Lyra" }],
      sauvegardes: [sauv({ target_id: "go", target_user_id: null, target_entity_id: null })],
    });
    expect(l).toEqual([]);
  });

  it("ignore une sauvegarde dont la cible a quitté le combat, et rien sans demande", () => {
    expect(demandesDuBandeau({ participants, offres: [], reactions: [], sauvegardes: [sauv({ target_id: "parti" })] })).toEqual([]);
    expect(participantsARepondre([])).toEqual(new Set());
  });

  it("pastille : une seule par PJ, même avec deux demandes", () => {
    const l = demandesDuBandeau({ participants, offres: [{ reactorId: "ly", moverId: "go", attaquant: "Lyra", partant: "Gobelin 1" }], reactions: [], sauvegardes: [sauv({})] });
    expect([...participantsARepondre(l)]).toEqual(["ly"]);
  });

  it("le refus « déjà répondu » : un 409, et le message dit qui a répondu", () => {
    expect(estUnRefusDejaRepondu(409)).toBe(true);
    expect(estUnRefusDejaRepondu(500)).toBe(false);
    expect(new ErreurDeReponse("x", 409).statut).toBe(409);
    expect(cleDuRefus("mj")).toBe("dejaRepondu.joueuse");
    expect(cleDuRefus("joueuse")).toBe("dejaRepondu.mj");
  });
});
