# ☑ V4-212 — L'écran de l'atelier : ce qu'on peut fabriquer, l'ouvrage en cours, les raisons d'un refus · `M` · sans modèle IA · Modèle conseillé : Sonnet, après esquisses

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Né de V4-89 (20 décembre 2026). Le moteur de la fabrication est fait (`src/core/rules/fabrication.ts`, `src/server/services/fabrication.ts`) : en solo la phrase suffit (« je forge une arbalète lourde »), et à la table la route `/api/entities/[id]/actions/fabrication` sait voir, déclarer, ajouter des journées, abandonner et, pour le MJ, corriger. Il manque l'écran. Une fois le ticket fait, la fiche montre ce que les outils du sac permettent de fabriquer, l'ouvrage en cours et ses jours restants, la raison en mots d'un refus, et chez le MJ les corrections (outil d'un objet hors liste, nombre d'aides, travail fait).

**À faire.**
- Esquisses d'abord (consigne de l'auteur du 7 décembre) : trois places proposées le 20 décembre (`/mnt/project-files/fabrication/esquisses.html`) — A, un onglet « Atelier » dans la fiche (recommandée) ; B, une section en tête du Sac ; C, une fenêtre ouverte depuis un outil. **L'auteur a choisi A le 20 décembre 2026.**
- Forme des lignes : la rangée d'action (`specs/grammaire-des-mecaniques.md` §2.2) — « Travailler ▸ » déplie le nombre de journées et les aides à cocher ; une ligne injouable reste grisée avec sa raison. Le tableau soigné des fiches pour la liste « Fabriquer ».
- La liste « Fabriquer » : une lecture serveur nouvelle (les objets que nomment les listes « Artisanat » des outils du sac, plus les objets magiques et les sorts à recopier, avec coût, jours et refus) ; elle dit ce qu'elle consomme (`docs/QUOTAS.md`), lue à l'ouverture seulement.
- Afficher la liste « Artisanat » sur la fiche de règle d'un outil (`item_properties.crafts`, posée par l'import depuis V4-89).
- Le même écran en solo (onglet du volet), qui envoie la phrase ou le geste.
- Chercher d'abord au catalogue (`docs/CHARTE-UI.md` §9) ; mettre la planche à jour.

**Sous-tâches Haiku** : libellés dans `messages/` ; planche du catalogue ; lancer les vérifications.

**Critères d'acceptation**
- [x] À la table, une joueuse ou un joueur déclare un ouvrage depuis sa fiche et y ajoute des jours ; le MJ voit l'ouvrage et peut le corriger (à l'écran).
- [x] Une ligne refusée montre sa raison en mots (« il te manque la maîtrise des outils de forgeron »).
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-89.

**Ce qui a été fait** (20 décembre 2026, esquisse A).
- **Onglet « Atelier »** (`components/blocks/AtelierTab.tsx`), à côté du Sac sur la fiche de la table (`PlayableCharacterSheet`, pas en aperçu) et dans la fiche du solo et du jeu à distance (`FicheJouableSolo`, pas dans le volet de combat). En haut, une rangée d'action par ouvrage : jours faits, barre, outil, « Travailler ▸ » qui déplie les journées (1 à 30, « Jusqu'au bout »), les aides à cocher et « Abandonner » (deux temps) ; la raison du refus du jour s'écrit en mots sous le nom. Dessous, « Fabriquer » : un tableau soigné (`ProgressionTable`) par outil du sac, ligne refusée grisée avec sa raison.
- **Bande MJ** (visible du MJ de la campagne seulement) : outil imposé, aides permises, travail fait ; seul ce qui a changé part au serveur.
- **Lectures serveur** (`src/server/services/fabrication.ts`, par la route `/api/entities/[id]/actions/fabrication`, trois gestes de lecture) : `atelier` (ouvrages + liste par outil du sac, à l'ouverture), `magiques` (objets magiques et parchemins, lus seulement quand on déplie le groupe), `aides` (les autres personnages de la campagne et leurs maîtrises, lus en dépliant « Travailler »). Coût dans le commentaire des fonctions ; jamais en sondage.
- **Solo** : « Travailler » et « Fabriquer » envoient la phrase que le lexique lit (`lib/ui/atelierPhrases.ts`) par `SoloContexte.envoyerAuJeu` ; l'onglet se relit à chaque tour. Les aides y sont celles du moteur (engagées, compagnons amis).
- **Fiche de règle d'un outil** : la liste « Artisanat » (`item_properties.crafts`) s'affiche avec les noms français, chaque objet cliquable.
- Libellés `messages/{fr,en}.json` (`fabrication`), planche `Fiche` du catalogue (section `atelier`), charte §9.
- **Base d'un objet +N** (esquisse A du 20 décembre, menu « Poser sur ») : la ligne « Arme +1 » ou « Armure +N » porte un menu : les armes ou armures du sac, puis « Une autre arme… » qui lit celles du jeu (geste `bases`, lecture plus lourde à la demande) ; une base hors du sac s'achète au départ avec les matières, le total s'affiche dans la ligne.
- **Limite** : la liste « Fabriquer » se relit à l'ouverture de l'onglet et après chaque geste écrit ; un outil acheté ailleurs se voit à la réouverture.
