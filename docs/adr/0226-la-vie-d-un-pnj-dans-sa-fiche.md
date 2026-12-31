# 0226 — La vie d'un PNJ dans sa fiche (V5-47)

**Contexte.** Sans classes, un niveau ne vient que d'heures. Les PNJ n'en gardaient pas : leur fiche allégée était tirée d'un gabarit du SRD. Environ 80 services lisent le bloc `statblock`, et un monde compte beaucoup de PNJ.

**Options.** L'état de jeu, comme un personnage joué (ADR 0223) : une ligne par PNJ et par partie, et un deuxième chemin de lecture partout. Des niveaux tirés d'agrégats sans rien garder : personne ne progresse ni n'oublie. Un champ dans la fiche.

**Décision.**
1. La vie d'un PNJ (âge, heures, dons et tares, part de l'année au métier, origine) est le champ facultatif `life` de son bloc `statblock`. Elle appartient au monde, comme lui.
2. Tous les chiffres de la fiche en sont recalculés par une seule fonction pure (`ficheDUnPnj`) à chaque écriture. Les services qui lisent la fiche ne changent pas.
3. Un PNJ naît par `naitre`, comme un personnage, puis des années ordinaires s'ajoutent et l'usent.
4. L'absence de `life` est l'ancien comportement : une partie à classes n'en écrit jamais.

**Conséquences.** Les chiffres d'une fiche de PNJ restent écrits, comme avant, à côté de ce qui les produit : exception assumée à la règle 16, tenue par l'unique fonction qui les écrit ; un chiffre corrigé par le MJ est gardé. Une année vécue par un PNJ ne s'annule pas avec le tour. Les personnages joués gardent leurs heures dans l'état de jeu.
