# ☐ V4-336 — La règle de l'envers : ce qui reste d'un interdit, et à quel degré de l'ombre (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Coder le cœur de la conception [V4-282](282-concevoir-l-envers-de-la-loi.md) : une fonction pure qui dit, pour tout interdit d'une ville, ce qu'il en reste, où cela vit, à quel prix et tenu par qui (`specs/societes.md` §6.2 à §6.6, ADR 0204).

**Lignes directrices** (Fable, 30 décembre). Noyau pur, tests d'abord :
1. `worldgen/envers.ts` : `GENRES_D_INTERDIT` (treize), `interditsDe(ville)` qui les lit là où chaque loi existe, sans en créer.
2. `demande`, `soutien`, `pression`, `reste` : les formules du §6.3, coefficients en constantes nommées ; le reste des dix premières années et celui d'après.
3. `DEGRES_DE_L_OMBRE` (cinq) et leurs seuils ; la petite ville saute le quartier.
4. Le prix, la chance d'altération, qui le tient (§6.5).
5. `refugesDe(ville, interdit)` : les six déduits.
6. Le réglage de monde `ombre` (`simple` par défaut).

À ne pas faire : garder un lieu, un réseau ou un effectif ; effacer une foi ou un peuple parce qu'il est interdit ; envoyer un envers au client hors d'une découverte.

**Critères d'acceptation**
- [ ] Les trois cas du §6.11 sortent de la fonction avec les nombres écrits dans la spec.
- [ ] Un interdit sans soutien, sous une garde zélée, reste au-dessus de la moitié de sa demande ; un interdit que les valeurs approuvent reste près de zéro sans garde.
- [ ] Rien n'est ajouté à l'instantané.

**Dépend de.** V4-270, V4-277. Attend le banc V4-262.

**Ce qui a été fait** (à remplir à la clôture).
