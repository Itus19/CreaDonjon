# ☑ V3.2-113 — Les réglages « densité d'intrigues » et « destinée » · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [13-intrigues](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Deux réglages de partie, dans l'écran « Nouvelle partie » (V3.2-91) et dans les réglages en cours de partie (V3.2-105), même route que les autres (`table_settings`, Zod).
- **Densité d'intrigues** : paisible (0 à 1 intrigue active par ville moyenne, long temps mort après un dénouement), ordinaire, par défaut (1 à 2), tumultueuse (2 à 4, temps mort court). Le régime de chaque ville module ce chiffre. Valeurs de départ, à ajuster en jouant.
- **Destinée** : anonyme (les intrigues ignorent le personnage), remarquable, par défaut (il peut tenir un rôle secondaire : témoin, créancier, rival), héroïque (un fil rouge, V3.2-114), élu·e (fil rouge, et une prophétie ou une marque connue de certains PNJ).
- Un changement vaut dès la semaine suivante et ne supprime aucune intrigue en cours (le wiki l'emporte).

**Critères d'acceptation**
- [x] Tests du noyau : en « paisible », la cible d'intrigues actives est plus basse qu'en « tumultueuse » pour la même ville ; en « anonyme », aucun rôle n'est donné au personnage.
- [x] Planche du catalogue mise à jour.

**Sous-tâches Haiku** : libellés, planche du catalogue.

**Dépend de.** V3.2-91, V3.2-105, V3.2-108.

**Noyau fait (29 novembre).** `src/core/intrigues/settings.ts` : `intrigueTarget` (base du réglage × taille × trouble du régime), `canGerminate` (cible et répit après un dénouement), `destinyCastOptions`, `destinyHasThread`. Les deux critères du noyau sont couverts par `settings.test.ts`. **Fait (29 novembre).** `solo_intrigue_density` et `solo_destiny` dans `table_settings` (lecture tolérante, écriture Zod stricte, `tableSettings.test.ts`) ; section « Les intrigues » du composant partagé `ReglagesPartie` (Nouvelle partie et volet Réglages), deux groupes de pastilles avec une phrase d'aide ; `faireVivreLesIntrigues` lit les deux réglages avec la graine, en une lecture. Planche « Nouvelle partie » mise à jour (`Ecrans.dc.html`).
