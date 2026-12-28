import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import messages from "@/messages/fr.json";
import en from "@/messages/en.json";
import BriquesLecture from "@/components/rules/BriquesLecture";
import BlocOptionsAuJet from "@/components/rules/editeur/BlocOptionsAuJet";
import { FournisseurEditeur, type ContexteEditeurValeur } from "@/components/rules/editeur/contexte";
import { ROLL_GESTURE_IDS, ROLL_OPTION_ROLLS, type RollOptionsBlockData } from "@/src/core/schemas/rule-blocks/rollOptions";

/** V4-211 — la fiche de règle montre ses options au jet, et l'éditeur propose les bons champs selon ce qu'elles demandent. */

const data: RollOptionsBlockData = {
  options: [
    { id: "braise", label: { fr: "Frappe de braise" }, detail: { fr: "1 braise : enflamme la cible" }, rolls: ["weapon_damage"], asks: { kind: "activation", activation: "embraser" } },
    { id: "horde", label: { fr: "Horde" }, rolls: ["after_weapon_attack"], asks: { kind: "gesture", gesture: "horde_breaker" }, other_creature_m: 1.5 },
  ],
};
const contexte: ContexteEditeurValeur = {
  worldSlug: "monde",
  entryType: "feature",
  regles: [],
  selection: null,
  blocs: [{ block_type: "activation", data: { activations: [{ id: "embraser", label: { fr: "Embraser" } }] } }],
  majBlocs: () => undefined,
};
// eslint-disable-next-line react/no-children-prop -- le type du fournisseur exige `children` parmi ses props.
const rendre = (enfant: React.ReactElement) => renderToStaticMarkup(createElement(NextIntlClientProvider, { locale: "fr", messages, timeZone: "Europe/Paris", children: enfant }));

describe("options au jet : lecture et saisie", () => {
  it("le wiki dit le nom, le jet et l'effet", () => {
    const html = rendre(createElement(BriquesLecture, { blockType: "roll_options", data }));
    for (const texte of ["Frappe de braise", "les dégâts d’arme", "1 braise : enflamme la cible", "après une attaque d’arme"]) expect(html.replaceAll("&#x27;", "’")).toContain(texte);
  });
  it("l'éditeur montre l'utilisation de la fiche, la distance d'un geste qui désigne une créature, et « Seulement après » aux dégâts", () => {
    const html = rendre(createElement(FournisseurEditeur, { value: contexte }, createElement(BlocOptionsAuJet, { data, onChange: () => undefined, onErreurs: () => undefined })));
    for (const texte of ["Embraser", "Briseur de hordes", "Autre créature à", "Seulement après"]) expect(html).toContain(texte);
    expect(html).not.toContain("regles.editeur");
  });
  it("chaque jet et chaque geste a son libellé, dans les deux langues", () => {
    for (const m of [messages, en]) {
      const t = m.regles.editeur.optionsAuJet;
      expect(Object.keys(t.jets).sort()).toEqual([...ROLL_OPTION_ROLLS].sort());
      expect(Object.keys(t.gestes).sort()).toEqual([...ROLL_GESTURE_IDS].sort());
    }
  });
});
