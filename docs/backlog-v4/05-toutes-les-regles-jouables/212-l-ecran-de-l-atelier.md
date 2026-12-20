# ☐ V4-212 — L'écran de l'atelier : ce qu'on peut fabriquer, l'ouvrage en cours, les raisons d'un refus · `M` · sans modèle IA · Modèle conseillé : Sonnet, après esquisses

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Né de V4-89 (20 décembre 2026). Le moteur de la fabrication est fait (`src/core/rules/fabrication.ts`, `src/server/services/fabrication.ts`) : en solo la phrase suffit (« je forge une arbalète lourde »), et à la table la route `/api/entities/[id]/actions/fabrication` sait voir, déclarer, ajouter des journées, abandonner et, pour le MJ, corriger. Il manque l'écran. Une fois le ticket fait, la fiche montre ce que les outils du sac permettent de fabriquer, l'ouvrage en cours et ses jours restants, la raison en mots d'un refus, et chez le MJ les corrections (outil d'un objet hors liste, nombre d'aides, travail fait).

**À faire.**
- Esquisses d'abord (consigne de l'auteur du 7 décembre) : trois places proposées le 20 décembre (`/mnt/project-files/fabrication/esquisses.html`) — A, un onglet « Atelier » dans la fiche (recommandée) ; B, une section en tête du Sac ; C, une fenêtre ouverte depuis un outil. Coder la place choisie.
- Forme des lignes : la rangée d'action (`specs/grammaire-des-mecaniques.md` §2.2) — « Travailler ▸ » déplie le nombre de journées et les aides à cocher ; une ligne injouable reste grisée avec sa raison. Le tableau soigné des fiches pour la liste « Fabriquer ».
- La liste « Fabriquer » : une lecture serveur nouvelle (les objets que nomment les listes « Artisanat » des outils du sac, plus les objets magiques et les sorts à recopier, avec coût, jours et refus) ; elle dit ce qu'elle consomme (`docs/QUOTAS.md`), lue à l'ouverture seulement.
- Afficher la liste « Artisanat » sur la fiche de règle d'un outil (`item_properties.crafts`, posée par l'import depuis V4-89).
- Le même écran en solo (onglet du volet), qui envoie la phrase ou le geste.
- Chercher d'abord au catalogue (`docs/CHARTE-UI.md` §9) ; mettre la planche à jour.

**Sous-tâches Haiku** : libellés dans `messages/` ; planche du catalogue ; lancer les vérifications.

**Critères d'acceptation**
- [ ] À la table, une joueuse ou un joueur déclare un ouvrage depuis sa fiche et y ajoute des jours ; le MJ voit l'ouvrage et peut le corriger (à l'écran).
- [ ] Une ligne refusée montre sa raison en mots (« il te manque la maîtrise des outils de forgeron »).
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-89.

**Ce qui a été fait** (à remplir à la clôture).
