# ☐ V4-268 — Les personnes qui pèsent causent les événements de l'histoire (lignes directrices : Fable) · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Appliquer la conception de V4-267 : les grands faits de l'histoire ont une personne pour cause, qui a vécu, choisi selon son caractère, et laissé une maison et des rancunes.

**À faire.** Noyau pur, tests d'abord, à graine fixe ; `figuresOf` ne tire plus après coup les figures que la simulation a fait vivre.

**Lignes directrices** (Fable, 30 décembre ; `specs/histoire-du-monde.md` §33.5, §33.6, ADR 0212). V4-362 doit être fait : les sièges et `titulaireDe` existent.
1. `facteurDe(décision, titulaire, cible)` : borné de 0,5 à 2, symétrique (un test de propriété vérifie que la moyenne géométrique vaut 1 sur mille titulaires tirés autour d'une même ville).
2. Dans chacune des couches du tableau du §33.5, **une ligne** : le taux comparé au tirage devient `taux × facteur`. Aucun tirage ajouté, aucun décalé.
3. Le fait au journal porte le siège, le rang et la raison (trois mots clés).
4. Les rancunes : nées des faits, trois par siège, héritées dans la maison, éteintes après deux générations ; leur table dans l'instantané (un champ facultatif de plus, absent d'un instantané ancien).
5. Le réglage de monde `personnes` au cran `decident`. Aux deux autres crans, l'histoire est celle d'aujourd'hui **à l'octet près** (test).
6. Si une fourchette du banc ne tient plus, le dire et s'arrêter : ne pas retoucher la fourchette.

À ne pas faire : une entrée dans `COUCHES` ; garder un titulaire ; un tirage propre au service.

**Critères d'acceptation**
- [ ] Une guerre, une usurpation, un schisme et une fondation d'institution citent la personne qui les a décidés (invariant du banc).
- [ ] Deux souverains aux caractères opposés, même situation, même graine d'année : des décisions différentes (test).
- [ ] Budget de temps et taille de l'instantané tenus (V4-264).

**Dépend de.** V4-267 et le choix de l'auteur ; V4-362 ; le banc V4-262.

**Ce qui a été fait** (à remplir à la clôture).
