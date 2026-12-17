import { describe, expect, it } from "vitest";
import { demandeEnCours, lireDemandeDeFinDeTour, verdictDeLaDemande } from "./finDeTour";

const P = "11111111-1111-4111-8111-111111111111";
const Q = "22222222-2222-4222-8222-222222222222";
const U = "33333333-3333-4333-8333-333333333333";
const brute = { participant: P, round: 2, turn_index: 1, user_id: U, at: "2026-12-17T18:00:00Z" };

describe("V4-170 — la demande de fin de tour d'une joueuse", () => {
  it("lit une demande bien formée, et rien d'autre", () => {
    expect(lireDemandeDeFinDeTour(brute)).toEqual({ participantId: P, round: 2, turnIndex: 1, userId: U });
    expect(lireDemandeDeFinDeTour(null)).toBeNull();
    expect(lireDemandeDeFinDeTour({ ...brute, participant: "pas un uuid" })).toBeNull();
    expect(lireDemandeDeFinDeTour({ ...brute, round: -1 })).toBeNull();
    expect(lireDemandeDeFinDeTour([brute])).toBeNull();
  });

  it("passe le tour seulement si la ligne demandée est celle dont c'est le tour", () => {
    const demande = lireDemandeDeFinDeTour(brute)!;
    const combat = { status: "running", round: 2, turnIndex: 1 };
    expect(verdictDeLaDemande(demande, combat, [Q, P], true)).toBe("passer");
    // Le tour d'une autre créature : jamais.
    expect(verdictDeLaDemande(demande, combat, [P, Q], true)).toBe("perimee");
  });

  it("refuse une demande périmée : le tour a bougé, le combat n'est plus en cours, ou le MJ a coupé le droit", () => {
    const demande = lireDemandeDeFinDeTour(brute)!;
    expect(verdictDeLaDemande(demande, { status: "running", round: 2, turnIndex: 2 }, [Q, P, Q], true)).toBe("perimee");
    expect(verdictDeLaDemande(demande, { status: "running", round: 3, turnIndex: 1 }, [Q, P], true)).toBe("perimee");
    expect(verdictDeLaDemande(demande, { status: "paused", round: 2, turnIndex: 1 }, [Q, P], true)).toBe("perimee");
    expect(verdictDeLaDemande(demande, { status: "running", round: 2, turnIndex: 1 }, [Q, P], false)).toBe("perimee");
  });

  it("dit si une demande vaut pour le tour affiché (le bouton passe à « Fin demandée… »)", () => {
    expect(demandeEnCours(brute, { round: 2, turnIndex: 1 })).toBe(true);
    expect(demandeEnCours(brute, { round: 2, turnIndex: 2 })).toBe(false);
    expect(demandeEnCours(null, { round: 2, turnIndex: 1 })).toBe(false);
  });
});
