# ☑ V3.2-76 — Le sort de qui tombe, et la fin de la partie solo · `S` · sans modèle IA · Modèle conseillé : Opus — **codé le 28 novembre (ADR 0123)**

Thème : [09-ecran-de-jeu](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Choix de l'auteur : le moteur décide selon le but ; mort, en solo, la partie se termine.

**Critères d'acceptation**
- [x] Tests du noyau : la garde capture, le pillard détrousse, l'impitoyable achève, sinon on laisse ; qui défend ou veut survivre n'achève pas.
- [x] Mort (trois échecs), la barre du tour se ferme et le serveur refuse tout tour.

**Fait.** `sortDuVaincu` et le champ `impitoyable` de l'esprit (`combatMinds.ts`, testés). `sortDuPersonnageVaincu` (`soloDowned.ts`) l'applique au personnage quand le combat est perdu, après les dégâts : Entravé et stabilisé, bourse prise (le pillard quitte la pièce), trois échecs, ou laissé. Mort : `jetContreLaMortDuTour` rend « mort », la route refuse le tour (409), la barre dit « Ton personnage est mort : la partie est terminée » (`jaugesBande`, champ `mort`). Stabilisé : en combat son tour passe, hors combat il reprend 1 PV au bout de 1d4 heures. Vérifié à l'écran sur une copie locale : Mabelle pillarde détrousse Bram (14 po 6 pa), Mabelle impitoyable l'achève et la partie se ferme.

**Reste.** La captivité comme lieu ; la bourse volée dans l'inventaire du pillard, les objets visibles ; un PNJ à terre vaincu par un autre PNJ ; l'impitoyable qui achève pendant le combat ; la barre d'un personnage stabilisé (elle propose « Jouer » ; le tour passe ou le réveille).
