import { describe, expect, it } from "vitest";
import {
  estPhraseDuree,
  minutesDeCombat,
  dureeExplicite,
  minutesDeParole,
  minutesJusquAuMatin,
  minutesDuGeste,
  MINUTES_PAR_GESTE,
  MAX_MINUTES_DU_GESTE,
  phraseDuree,
} from "./elapsed";

describe("dureeExplicite — le moteur lit la durée que le joueur écrit", () => {
  it("en lettres ou en chiffres, au singulier ou au pluriel", () => {
    expect(dureeExplicite("Ok alors je fais ces trois heures de travail")).toEqual({ kind: "minutes", minutes: 180 });
    expect(dureeExplicite("je dors 8 heures")).toEqual({ kind: "minutes", minutes: 480 });
    expect(dureeExplicite("je marche 2 h vers le nord")).toEqual({ kind: "minutes", minutes: 120 });
    expect(dureeExplicite("j'attends une heure")).toEqual({ kind: "minutes", minutes: 60 });
    expect(dureeExplicite("je fouille pendant vingt minutes")).toEqual({ kind: "minutes", minutes: 20 });
    expect(dureeExplicite("je lis 45 min")).toEqual({ kind: "minutes", minutes: 45 });
  });

  it("les fractions d'heure usuelles", () => {
    expect(dureeExplicite("je patiente une demi-heure")).toEqual({ kind: "minutes", minutes: 30 });
    expect(dureeExplicite("un quart d'heure plus tard je reviens")).toEqual({ kind: "minutes", minutes: 15 });
    expect(dureeExplicite("je travaille deux heures et demie")).toEqual({ kind: "minutes", minutes: 150 });
  });

  it("jusqu'au matin, toute la nuit, jusqu'à l'aube", () => {
    expect(dureeExplicite("je dors jusqu'au matin")).toEqual({ kind: "until_morning" });
    expect(dureeExplicite("je veille toute la nuit")).toEqual({ kind: "until_morning" });
    expect(dureeExplicite("j'attends jusqu'à l'aube")).toEqual({ kind: "until_morning" });
  });

  it("sans durée, ou avec une heure du jour plutôt qu'une durée : rien", () => {
    expect(dureeExplicite("je lui demande combien de temps")).toBeNull();
    expect(dureeExplicite("je frappe le gobelin")).toBeNull();
    expect(dureeExplicite("rendez-vous à 8 h")).toBeNull();
    expect(dureeExplicite("rendez-vous à huit heures")).toBeNull();
  });

  it("plafonnée à une journée : une faute de frappe ne fait pas vieillir la partie d'un an", () => {
    expect(dureeExplicite("je dors 300 heures")).toEqual({ kind: "minutes", minutes: 24 * 60 });
  });
});

describe("minutesJusquAuMatin", () => {
  it("le soir : jusqu'à 7 h le lendemain", () => {
    expect(minutesJusquAuMatin({ day: 1, hour: 22, minute: 54 })).toBe(8 * 60 + 6);
  });
  it("avant l'aube : jusqu'à 7 h le jour même", () => {
    expect(minutesJusquAuMatin({ day: 2, hour: 3, minute: 0 })).toBe(4 * 60);
  });
  it("déjà le matin ou la journée : jusqu'au lendemain 7 h", () => {
    expect(minutesJusquAuMatin({ day: 2, hour: 7, minute: 0 })).toBe(24 * 60);
  });
});

describe("minutesDuGeste — V4-20 : la table du moteur remplace la durée proposée par l'IA", () => {
  it("un geste simple, une minute ; changer de pièce, une ; aller à un lieu voisin, deux", () => {
    expect(minutesDuGeste({ texte: "je regarde autour de moi", deplacement: null, enCombat: false })).toBe(1);
    expect(minutesDuGeste({ texte: "j'entre dans la cuisine", deplacement: "piece", enCombat: false })).toBe(MINUTES_PAR_GESTE.piece);
    expect(minutesDuGeste({ texte: "je vais à l'écurie", deplacement: "lieu", enCombat: false })).toBe(MINUTES_PAR_GESTE.lieu);
  });
  it("une parole : son temps de parole, le plus long l'emporte", () => {
    expect(minutesDuGeste({ texte: "« Bonjour, une chambre pour la nuit ? »", deplacement: null, enCombat: false })).toBe(2);
    expect(minutesDuGeste({ texte: `je lui raconte : ${"mot ".repeat(250)}`, deplacement: "piece", enCombat: false })).toBe(4);
  });
  it("bornée à une heure : jamais une ellipse, qui reste le choix de la personne (ADR 0112)", () => {
    expect(minutesDuGeste({ texte: `je dis : ${"mot ".repeat(20000)}`, deplacement: null, enCombat: false })).toBe(MAX_MINUTES_DU_GESTE);
    expect(MAX_MINUTES_DU_GESTE).toBe(60);
  });
  it("aucune durée en combat : le round a son propre temps", () => {
    expect(minutesDuGeste({ texte: "« À l'attaque ! »", deplacement: null, enCombat: true })).toBe(0);
  });
});

describe("minutesDeParole", () => {
  it("au moins deux minutes, plus une par tranche de cent mots", () => {
    expect(minutesDeParole(10)).toBe(2);
    expect(minutesDeParole(99)).toBe(2);
    expect(minutesDeParole(100)).toBe(3);
    expect(minutesDeParole(250)).toBe(4);
  });
});

describe("phraseDuree — le fait que la narration reçoit", () => {
  it("dit la durée et l'heure atteinte", () => {
    expect(phraseDuree(180, { day: 1, hour: 22, minute: 54 })).toBe("3 h passent. Il est maintenant 22h54 (jour 1).");
    expect(phraseDuree(30, { day: 2, hour: 7, minute: 5 })).toBe("30 min passent. Il est maintenant 07h05 (jour 2).");
    expect(phraseDuree(150, { day: 2, hour: 7, minute: 5 })).toBe("2 h 30 passent. Il est maintenant 07h05 (jour 2).");
  });
});

describe("estPhraseDuree et minutesDeCombat", () => {
  it("reconnaît la phrase de durée, et elle seule", () => {
    expect(estPhraseDuree(phraseDuree(480, { day: 2, hour: 6, minute: 8 }))).toBe(true);
    expect(estPhraseDuree("Repos long : points de vie au maximum.")).toBe(false);
  });

  it("un round dure 6 secondes : dix rounds font une minute, arrondie au-dessus", () => {
    expect(minutesDeCombat(0)).toBe(0);
    expect(minutesDeCombat(1)).toBe(1);
    expect(minutesDeCombat(10)).toBe(1);
    expect(minutesDeCombat(11)).toBe(2);
  });
});
