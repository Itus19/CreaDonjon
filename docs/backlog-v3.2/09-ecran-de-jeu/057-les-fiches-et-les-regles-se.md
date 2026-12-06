# ☑ V3.2-57 — Les fiches et les règles se lisent en entier dans le volet · `M` · sans modèle IA · Modèle conseillé : Opus — **codé le 27 novembre ; reste à vérifier à l'écran**

Thème : [09-ecran-de-jeu](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Une fiche du wiki choisie dans le volet s'affiche en entier dans le volet, avec le même corps de fiche que `/joueur/wiki/[slug]` (lecture seule, vue joueur), au lieu de l'extrait et du lien qui faisait quitter la partie.
- Une règle (onglet Règles, ou renvoi cliqué dans le fil) s'affiche dans le volet par la route `/window` des règles, comme `PanneauRenvoi`.
- Un bouton « retour » ramène à la liste. Aucune requête au rendu de la page : la fiche se charge au clic (`docs/CABLAGE.md`).

**Critères d'acceptation**
- [ ] Ouvrir Mabelle depuis le Wiki du volet n'ouvre aucune autre page.
- [ ] Un renvoi de règle dans le récit s'ouvre dans le volet.

**Fait.** `SoloShell` capture les clics sur les liens de l'écran de jeu (`cibleDepuisAdresse`, testé : fiche ou règle de CE monde, sans requête ni sous-chemin ; Ctrl, Maj et la molette gardent leur sens) et ouvre `VoletLecture`. Fiche : nouvelle route `app/api/worlds/[worldSlug]/joueur/entities/[entitySlug]` (paramètres validés par Zod, session exigée, `getPlayerEntityDetail` pour CE compte, découverte « detailed » comme la page), rendue par `PublicEntityBody`. Règle : la route `/window` existante, rendue par `RuleEntryView`. Les liens de la fiche lue s'ouvrent à leur tour dans le volet. **Test à l'écran du 27 novembre** (Testeuse A, en local) : rail, volet, fiche et règle lues en entier, second clic qui ferme : bons. Corrigé ensuite : les liens de règle sans « joueur » (`/m/<monde>/regles/<clé>`, actions de la fiche, équipement d'une classe) faisaient quitter la partie ; la liste des règles disait « Aucune règle trouvée » pendant le chargement ; une recherche laissait les catégories repliées. Pas encore vus : la date dans le bandeau et les visages (le Banc d'essai n'a pas de scène). **Manque** : le test d'intégration RLS de la nouvelle route (elle ne fait que réutiliser la lecture de la page du wiki, déjà couverte).
