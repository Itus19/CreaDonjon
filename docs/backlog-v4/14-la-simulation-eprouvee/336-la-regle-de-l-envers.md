# ☑ V4-336 — La règle de l'envers : ce qui reste d'un interdit, et à quel degré de l'ombre (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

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
- [x] Les trois cas du §6.11 sortent de la fonction avec les nombres écrits dans la spec.
- [x] Un interdit sans soutien, sous une garde zélée, reste au-dessus de la moitié de sa demande ; un interdit que les valeurs approuvent reste près de zéro sans garde.
- [x] Rien n'est ajouté à l'instantané.

**Dépend de.** V4-270, V4-277. Attend le banc V4-262.

**Ce qui a été fait** (30 décembre 2026).
- **La règle** (`src/core/worldgen/envers.ts`) : `interditsDe`, `enversDe`, `refugesDe`, et les formules seules (`pressionDe`, `resteDe`, `degreDeLOmbre`). Un interdit est un genre, une clé et un âge ; rien n'est gardé, aucune loi n'est créée.
- **La page d'une ville** (`enversEnVille.ts`) : `villeDeLEnversDeLaPage` lit les lois là où elles vivent déjà (édits, commerces de l'ombre, fois cachées, délits, traces, régime, servitude). L'histoire fera la même lecture sur son état (V4-338).
- **Le soutien, précisé** : une même personne est d'une classe, d'un métier et d'une foi à la fois. On compare donc les groupes d'un même genre entre eux, chacun pesé par son organisation, et le genre le plus favorable l'emporte. Qui y gagne se lit dans le catalogue des lois (`effetsSur`) ; pour un interdit qui n'est pas une loi du catalogue, une petite table fermée le dit.
- **La demande** d'une chose qui n'est pas une pratique du §1.4 (la drogue, le jeu, la magie, la fuite) se juge comme une pratique, sur ses valeurs. Table et nombres : choix maison.
- **Le réglage `ombre`** (`simple` par défaut, `alive`) est dans la carte du monde et dans la liste des réglages. Il n'est **pas encore à l'écran** : il ne change rien tant que V4-337 ne le lit pas, et l'interrupteur viendra avec lui.
- **Pas encore branché, faute de loi à lire** : `knowledge` (V4-343) ; un métier fermé par sa guilde (V4-333), en plus du permis de vente déjà lu.
- Vérifié : 23 tests, dont les trois cas du §6.11 avec leurs nombres.
