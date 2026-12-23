import { describe, expect, it } from "vitest";
import { DEPLACEMENT_FR } from "@/src/i18n/fr";
import { consentASuivre, invitesAuDeplacement, lireDeplacement, piecesDuPlanDuLieu, verbeDeDeplacement, type CiblesDuDeplacement } from "./deplacementLu";

/**
 * V4-20 — Le moteur lit seul le déplacement dans la phrase, avant le récit.
 * Le décor des tests : l'auberge du Cerf blanc, dans la ville d'Ostral.
 */
const AUBERGE: CiblesDuDeplacement = {
  ici: { id: "auberge", name: "Auberge du Cerf blanc" },
  lieux: [
    { id: "ostral", name: "Ostral" },
    { id: "ecurie", name: "L'Écurie du Cerf" },
    { id: "temple", name: "Temple de Lathandre" },
    { id: "forge", name: "La Forge de Brann" },
  ],
  parentId: "ostral",
  pieces: [
    { name: "Salle commune" },
    { name: "La cuisine" },
  ],
  piecesDuPlan: piecesDuPlanDuLieu("inn"),
  pieceCourante: null,
};

const lire = (texte: string, cibles: CiblesDuDeplacement = AUBERGE) => lireDeplacement(texte, cibles, DEPLACEMENT_FR);

describe("verbeDeDeplacement — le tri rapide, avant toute lecture en base", () => {
  it("reconnaît les verbes de mouvement", () => {
    for (const t of ["je monte dans ma chambre", "Je sors dans la rue", "je vais au temple", "J'entre dans la cuisine", "on retourne à l'auberge", "nous allons à la forge", "je me rends au temple", "je file à l'écurie"]) {
      expect(verbeDeDeplacement(t, DEPLACEMENT_FR), t).toBe(true);
    }
  });

  it("rien sans verbe de mouvement, ni dans une parole, ni avec une négation", () => {
    for (const t of ["je regarde la cuisine", "« je vais au temple », dit-il", "je ne vais pas au temple", "je commande une bière", "je vais parler au forgeron", "je vais me coucher"]) {
      expect(verbeDeDeplacement(t, DEPLACEMENT_FR), t).toBe(false);
    }
  });
});

describe("lireDeplacement — un seul candidat : le moteur déplace (corpus)", () => {
  const corpus: [string, ReturnType<typeof lire>][] = [
    // Vers un lieu accessible, par son nom entier, sa tête ou sa fin.
    ["je vais au temple", { kind: "lieu", id: "temple", name: "Temple de Lathandre" }],
    ["Je vais au Temple de Lathandre", { kind: "lieu", id: "temple", name: "Temple de Lathandre" }],
    ["je me rends au temple pour prier", { kind: "lieu", id: "temple", name: "Temple de Lathandre" }],
    ["je file à la forge", { kind: "lieu", id: "forge", name: "La Forge de Brann" }],
    ["je vais voir Brann à sa forge", { kind: "lieu", id: "forge", name: "La Forge de Brann" }],
    ["je rejoins la forge de Brann", { kind: "lieu", id: "forge", name: "La Forge de Brann" }],
    ["je passe à l'écurie voir mon cheval", { kind: "lieu", id: "ecurie", name: "L'Écurie du Cerf" }],
    ["J'ENTRE DANS L'ECURIE", { kind: "lieu", id: "ecurie", name: "L'Écurie du Cerf" }],
    ["je cours jusqu'aux écuries", { kind: "lieu", id: "ecurie", name: "L'Écurie du Cerf" }],
    ["nous allons au temple", { kind: "lieu", id: "temple", name: "Temple de Lathandre" }],
    ["on retourne à Ostral", { kind: "lieu", id: "ostral", name: "Ostral" }],
    ["je me dirige vers le temple", { kind: "lieu", id: "temple", name: "Temple de Lathandre" }],
    ["je vais rejoindre le temple", { kind: "lieu", id: "temple", name: "Temple de Lathandre" }],
    // Dehors : le lieu qui contient celui-ci.
    ["je sors dans la rue", { kind: "lieu", id: "ostral", name: "Ostral" }],
    ["je sors", { kind: "lieu", id: "ostral", name: "Ostral" }],
    ["je sors de l'auberge", { kind: "lieu", id: "ostral", name: "Ostral" }],
    ["je quitte l'auberge", { kind: "lieu", id: "ostral", name: "Ostral" }],
    ["je vais dehors prendre l'air", { kind: "lieu", id: "ostral", name: "Ostral" }],
    ["je ressors à l'extérieur", { kind: "lieu", id: "ostral", name: "Ostral" }],
    // Une pièce du wiki.
    ["j'entre dans la cuisine", { kind: "piece", name: "La cuisine" }],
    ["je passe en cuisine", { kind: "piece", name: "La cuisine" }],
    ["je retourne dans la salle commune", { kind: "piece", name: "Salle commune" }],
    // Une pièce que le wiki n'a pas : tirée des espaces de l'auberge.
    ["je monte dans ma chambre", { kind: "piece", name: "La chambre", nouvelle: true }],
    ["je monte à la chambre", { kind: "piece", name: "La chambre", nouvelle: true }],
    ["je descends à la cave", { kind: "piece", name: "La cave", nouvelle: true }],
    ["je vais dans la cour", { kind: "piece", name: "La cour", nouvelle: true }],
    ["je file vers les chambres", { kind: "piece", name: "La chambre", nouvelle: true }],
    // Accents et casse indifférents.
    ["JE MONTE DANS MA CHAMBRE", { kind: "piece", name: "La chambre", nouvelle: true }],
    ["je vais a la forge", { kind: "lieu", id: "forge", name: "La Forge de Brann" }],
    ["Je vais au temple, en saluant l'aubergiste au passage.", { kind: "lieu", id: "temple", name: "Temple de Lathandre" }],
  ];

  it(`${corpus.length} phrases, au moins trente`, () => {
    expect(corpus.length).toBeGreaterThanOrEqual(30);
  });

  for (const [texte, attendu] of corpus) {
    it(texte, () => {
      expect(lire(texte)).toEqual(attendu);
    });
  }
});

describe("lireDeplacement — dans une pièce", () => {
  const enCuisine: CiblesDuDeplacement = { ...AUBERGE, pieceCourante: "La cuisine" };

  it("ressortir de la pièce ramène dans le lieu, pas dans la rue", () => {
    expect(lire("je sors de la cuisine", enCuisine)).toEqual({ kind: "sortir_piece" });
    expect(lire("je sors", enCuisine)).toEqual({ kind: "sortir_piece" });
    expect(lire("je quitte la cuisine", enCuisine)).toEqual({ kind: "sortir_piece" });
  });

  it("« dans la rue » sort du lieu entier", () => {
    expect(lire("je sors dans la rue", enCuisine)).toEqual({ kind: "lieu", id: "ostral", name: "Ostral" });
  });

  it("la pièce où l'on est déjà : rien ne bouge", () => {
    expect(lire("j'entre dans la cuisine", enCuisine)).toBeNull();
  });
});

describe("lireDeplacement — plusieurs candidats ou aucun : le moteur ne devine pas", () => {
  it("une phrase à deux lieux possibles ne déplace pas", () => {
    const deuxTemples: CiblesDuDeplacement = { ...AUBERGE, lieux: [...AUBERGE.lieux, { id: "temple2", name: "Temple de Tymora" }] };
    expect(lire("je vais au temple", deuxTemples)).toEqual({ kind: "ambigu", noms: ["Temple de Lathandre", "Temple de Tymora"] });
    // Le nom entier tranche.
    expect(lire("je vais au temple de Tymora", deuxTemples)).toEqual({ kind: "lieu", id: "temple2", name: "Temple de Tymora" });
  });

  it("deux noms différents dans la même phrase ne déplacent pas", () => {
    expect(lire("je vais au temple puis à la forge")).toEqual({ kind: "ambigu", noms: ["Temple de Lathandre", "La Forge de Brann"] });
  });

  it("un lieu inconnu, ou un repère de la pièce : rien", () => {
    expect(lire("je vais au port")).toBeNull();
    expect(lire("je vais au comptoir")).toBeNull();
    expect(lire("je monte l'escalier jusqu'au premier étage")).toBeNull();
  });

  it("sans verbe, avec une négation ou dans une parole : rien", () => {
    expect(lire("le temple est loin ?")).toBeNull();
    expect(lire("je ne vais pas au temple")).toBeNull();
    expect(lire("je lui dis « je vais au temple »")).toBeNull();
  });

  it("un futur proche qui n'est pas un trajet : rien", () => {
    expect(lire("je vais demander au prêtre du temple")).toBeNull();
  });

  it("hors d'un lieu qui a des pièces types, une pièce inconnue n'est pas tirée", () => {
    const marche: CiblesDuDeplacement = { ...AUBERGE, pieces: [], piecesDuPlan: piecesDuPlanDuLieu("market") };
    expect(lire("je monte dans ma chambre", marche)).toBeNull();
    expect(lire("je monte dans ma chambre", { ...AUBERGE, piecesDuPlan: [] })).toBeNull();
  });

  it("sans lieu parent, sortir ne mène nulle part", () => {
    expect(lire("je sors", { ...AUBERGE, parentId: null })).toBeNull();
  });
});

describe("invitesAuDeplacement — qui la phrase emmène", () => {
  const presents = [
    { id: "bran", nom: "Bran le palefrenier" },
    { id: "ysolde", nom: "Ysolde" },
  ];

  it("avec, emmène, suis-moi, accompagne-moi", () => {
    expect(invitesAuDeplacement("je vais au temple avec Ysolde", presents, DEPLACEMENT_FR)).toEqual(["ysolde"]);
    expect(invitesAuDeplacement("j'emmène Bran à l'écurie", presents, DEPLACEMENT_FR)).toEqual(["bran"]);
    expect(invitesAuDeplacement("Ysolde, suis-moi. Je sors.", presents, DEPLACEMENT_FR)).toEqual(["ysolde"]);
    expect(invitesAuDeplacement("je demande à Bran de m'accompagner à la forge", presents, DEPLACEMENT_FR)).toEqual(["bran"]);
  });

  it("un nom sans invitation n'emmène personne", () => {
    expect(invitesAuDeplacement("je salue Ysolde et je sors", presents, DEPLACEMENT_FR)).toEqual([]);
  });
});

describe("consentASuivre — le présent invité suit s'il y consent", () => {
  it("assez amical, ou qui défend le personnage", () => {
    expect(consentASuivre({ amitie: 30 })).toBe(true);
    expect(consentASuivre({ amitie: -50, defendLePj: true })).toBe(true);
  });

  it("neutre, inconnu ou hostile : il reste", () => {
    expect(consentASuivre({ amitie: 0 })).toBe(false);
    expect(consentASuivre({ amitie: null })).toBe(false);
    expect(consentASuivre({ amitie: -40 })).toBe(false);
  });
});

describe("piecesDuPlanDuLieu — les espaces qu'un type de lieu peut avoir", () => {
  it("une auberge a des chambres, une cuisine, une cave", () => {
    const noms = piecesDuPlanDuLieu("inn").map((p) => p.name);
    expect(noms).toEqual(expect.arrayContaining(["La chambre", "La cuisine", "La cave"]));
  });

  it("un type inconnu n'en a aucune", () => {
    expect(piecesDuPlanDuLieu(null)).toEqual([]);
  });
});
