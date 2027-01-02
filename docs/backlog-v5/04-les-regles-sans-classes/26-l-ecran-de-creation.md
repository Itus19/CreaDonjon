# ☑ V5-26 — L'écran de création d'un personnage sans classe · `L` · sans modèle IA · Modèle conseillé : Fable, puis Sonnet

Thème : [04-les-regles-sans-classes](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Demande de l'auteur du 31 décembre : la création n'est pas le même processus que celle de D&D. Une fois le ticket fait, on crée un personnage en choisissant sa naissance, son foyer, ses dons et tares, puis ses heures.

**À faire.**
- **Esquisses d'abord** (règle de l'auteur), dans le langage de la refonte si elle est prête : la naissance (lieu, année, foyer, origine), le budget de dons et de tares à la manière de Stellaris, la répartition des heures par âge.
- Dire à l'auteur si cet écran rejoint le backlog V6 avec le début de partie (V6-22) ; sinon le coder ici.
- Lire d'abord `specs/regles-sans-classes.md` (les sections citées) et l'ADR 0221.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Esquisse A retenue par le fil (consigne d'autonomie du 27 décembre 2026) ; l'auteur peut en changer.
- [x] Le budget restant se voit à tout moment, et un choix impossible dit pourquoi.

**Dépend de.** V5-25.

**Ce qui a été fait**
- Codé ici, pas au backlog V6 : V6-22 l'appellera comme une étape de plus. Il s'ouvre à la place de l'assistant ordinaire dès que les règles du monde sont sans classes : nouveau personnage (table et solo), personnage ouvert sans fiche, outil du MJ (page et fenêtre).
- `components/blocks/CreationSansClasse.tsx` : une seule page. La naissance (espèce, autre parent, âge, ville), le foyer et l'origine (un ou deux), les dons et les tares, les heures, la foi et la description. La barre du bas dit à tout moment les points et les heures qui restent, et ce qui empêche de créer.
- **Un choix impossible reste montré, avec sa raison** : une origine que la ville n'a pas, un don trop cher ou contraire à un autre.
- **La ville compte** : ses origines, sa langue et les malheurs de l'enfance viennent de sa page (`terreDeNaissance`, qui ne servait encore à aucun personnage joué).
- **Le serveur refait tout** (`src/server/services/naissanceChoisie.ts`) : le navigateur envoie une naissance, jamais un niveau. Le même module pur (`src/core/rules/naissanceChoisie.ts`) sert des deux côtés.
- « Répartir pour moi » place les heures sans en laisser.

**Limites**
- À la table, les pages de ville sont réservées au MJ : la liste des villes est vide pour les autres, toutes les origines s'offrent, et la table décide. Sans ville, aucune langue maternelle n'est donnée.
- Les parents ne se choisissent pas parmi les pages du wiki : un don de lignée se prend donc sans preuve de sang.
- ~~« Remplacer le personnage de cette fiche », depuis une page du wiki, ouvre encore l'assistant ordinaire.~~ Comblé le 2 janvier 2027 (`RemplacerLePersonnage.tsx`) : l'écran des règles sans classes s'ouvre, et le serveur refait la naissance.
- Le lieu de naissance s'écrit dans la description, pas dans un champ à part.
- Vu avec des données d'essai, à 360 et 780 px ; la création contre la vraie base n'a pas été essayée.
