import { expect, it } from "vitest";
import { pensees } from "./pensees";

const personality = { poles: [], aspirations: [{ id: "a", text: "fuir la ville", intensity: 40 }, { id: "b", text: "venger sa sœur", intensity: 90 }], lines: ["tuer un enfant"], limits: [] } as unknown as NonNullable<Parameters<typeof pensees>[0]["personality"]>;

it("lire les pensées : ce qu'elle pense du personnage, et une seule chose cachée, la plus forte (V5-40)", () => {
  expect(pensees({ axes: { friendship_hostility: -60 }, personality, worldview: null, connues: new Set() })).toEqual({ attitude: "hostile", secret: "aspiration:b" });
  expect(pensees({ axes: null, personality, worldview: null, connues: new Set(["aspiration:a", "aspiration:b"]) })).toEqual({ attitude: "indifferente", secret: "line:0" });
  expect(pensees({ axes: {}, personality: null, worldview: null, connues: new Set() }).secret).toBeNull();
});
