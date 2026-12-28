import { describe, expect, it, vi } from "vitest";
import { confierLaPose, inscrireUnPlan, planPour, poseConfiee, reprendreLaPose } from "@/lib/ui/hotesDuPlan";
import type { DemandeDePose } from "@/lib/ui/planCombat";

const demande = (cle: string): DemandeDePose => ({ cle, genre: "teleportation", lanceurId: "a", porteeM: 9, envoi: false, onValider: () => {}, onAnnuler: () => {} });

describe("V4-209 — le plan à l'écran prend la pose d'une rangée", () => {
  it("un plan visible de ce combat, le dernier ouvert ; jamais celui d'un autre combat", () => {
    let visible = true;
    const montrer = vi.fn();
    const a = inscrireUnPlan({ id: "h1", combatId: "c1", visible: () => true, montrer });
    const b = inscrireUnPlan({ id: "h2", combatId: "c1", visible: () => visible, montrer });
    expect(planPour("c1")).toBe("h2");
    expect(planPour("c2")).toBeNull();
    expect(planPour(null)).toBeNull();
    visible = false;
    expect(planPour("c1")).toBe("h1");
    a();
    expect(planPour("c1")).toBeNull();
    b();
  });
  it("la demande mise à jour ne rappelle pas la vue ; seule sa rangée la reprend", () => {
    const montrer = vi.fn();
    const retirer = inscrireUnPlan({ id: "h", combatId: "c", visible: () => true, montrer });
    confierLaPose("h", demande("1"));
    confierLaPose("h", { ...demande("1"), envoi: true });
    expect(montrer).toHaveBeenCalledTimes(1);
    expect(poseConfiee("h")?.envoi).toBe(true);
    reprendreLaPose("h", "autre");
    expect(poseConfiee("h")).not.toBeNull();
    reprendreLaPose("h", "1");
    expect(poseConfiee("h")).toBeNull();
    retirer();
  });
});
