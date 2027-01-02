# ☑ V5-78 — Réimporter une carte corrigée sur un monde existant · `L` · sans modèle IA · Modèle conseillé : Opus (écran : Sonnet)

Thème : [03-la-carte-du-monde-a-la-piece](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Aujourd'hui, une carte corrigée dans Azgaar ne peut que créer un monde neuf. Une fois le ticket fait, le MJ réimporte sa carte corrigée sur un monde qui existe déjà : la terre change, le monde, son histoire, ses pages et ses retouches restent. Choix de l'auteur du 1er janvier 2027 (ADR 0222, point 9 ; ticket demandé le même jour).

**Ce qui est décidé.**
- **Un monde mené par une personne seulement.** Une partie solo en cours ne se réimporte pas : elle a sa copie du monde et une histoire déjà écrite. Le serveur refuse, et l'écran dit pourquoi.
- **L'histoire n'est pas rejouée.** La chronique, l'année présente, les peuples, les États et leurs souverains ne bougent pas. L'état gardé de la simulation range les villes par rang : on n'y ajoute ni n'en retire aucune.
- **Les pages du wiki ne sont jamais réécrites**, sauf le site de la ville (voir plus bas).

**À faire.**
- Tests d'abord, dans le noyau (`src/core/worldgen/retouches/`) : une fonction pure `(monde tiré, géométrie, carte nouvelle) -> { monde, géométrie, retouches à ajouter, écarts }`. Les villes se reconnaissent par leur identifiant d'Azgaar.
- **La terre** : la géométrie est remplacée ; pour chaque ville reconnue, sa place, son biome, son climat, sa rivière, son port et ses distances sont relus. Sa population et tout ce que l'histoire a écrit restent.
- **Les villes** passent par les retouches de V5-14, datées du jour : une ville absente de la nouvelle carte est retirée (ruine datée), une ville nouvelle est ajoutée (fondée ce jour-là, non simulée), une ville déplacée ou renommée l'est aussi. Rien ne se fait deux fois si l'on réimporte le même fichier.
- **Les retouches déjà faites** se rejouent par-dessus. Celles qui ne trouvent plus leur ancre sont rendues orphelines, à reposer ou à retirer ; aucune n'est effacée.
- **Une autre carte n'est pas une correction** : si moins de la moitié des villes se reconnaissent (identifiant, et nom ou place), l'import est refusé et l'écran propose de créer un monde neuf. Ce seuil est un choix maison.
- **Le site des villes** (`settlement.site`) : réécrit seulement s'il existe déjà ou si aucun lieu de la ville n'a encore sa place. Une ville qui reçoit un site change de plan (`specs/generation-du-monde.md` §12.4) : ses lieux doivent avoir leur place notée avant.
- **Écrire** : la carte se lit dans le navigateur (ADR 0109), le serveur revalide par Zod, vérifie `canEditEntity` sur la page de la frise, puis écrit le tout avec les versions lues. Un seul refus annule tout. Borne de taille de la route à vérifier (`docs/QUOTAS.md`).
- **Revenir en arrière** : l'ancienne géométrie et l'ancien monde tiré sont gardés pour une annulation, la dernière seulement.
- **L'écran** : sur la carte du MJ, à côté de la pastille « Carte ». D'abord ce qui va changer (villes retirées, ajoutées, déplacées, renommées, retouches orphelines), puis la confirmation. Esquisses à produire, la recommandée est prise.

**S'arrêter et demander si** l'annulation ne tient pas dans un bloc existant et demande une migration.

**Sous-tâches Haiku** : les libellés dans `messages/`, l'index du backlog, les vérifications.

**Critères d'acceptation**
- [x] Réimporter le même fichier ne change rien, à l'octet près.
- [x] Une ville déplacée dans Azgaar se voit à sa nouvelle place ; sa page, ses habitants et sa chronique sont intacts.
- [x] Une ville effacée devient une ruine datée du jour ; une ville nouvelle se visite.
- [x] Une retouche du MJ survit au réimport, ou apparaît parmi les orphelines.
- [x] Une partie solo et une carte étrangère sont refusées, avec la raison en mots.
- [x] Une personne qui joue ne reçoit rien de plus qu'avant.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V5-14 (fait). À coder après V5-17 et V5-68, qui changent les mêmes fichiers d'import.

**Ce qui a été fait** (2 janvier 2027, aucune migration).
- **La règle** (`retouches/reimport.ts`, détaillée dans `specs/generation-du-monde.md` §12.5) : pure, la même pour l'aperçu du navigateur et pour le serveur, qui recalcule tout.
- **Le serveur** (`reimportDeLaCarte.ts`, route `retouches/reimport`) : la carte, son dessin, les retouches et la carte d'avant s'écrivent ensemble ou pas du tout ; les pages des villes suivent ensuite.
- **L'écran** (`ReimporterLaCarte.tsx`) : la pastille « Carte corrigée » à côté de « Carte ». Pas d'esquisse : la forme « l'outil du MJ hors combat » convient (ADR 0179). Regardé avec la vraie carte d'Anteau, sur ordinateur et sur téléphone : le même fichier est reconnu, six villes effacées, une neuve, une déplacée, une renommée.
- **Deux écarts avec le ticket.** Une ville déplacée n'a pas de retouche : sa place est celle de la nouvelle carte. Une ville dont la page n'a pas encore de `site` n'en reçoit pas : son plan resterait à refaire, et ses lieux à replacer.
- **Les retouches peintes** (biome, hauteur) visent des numéros de cellule, qu'Azgaar peut changer : elles se retrouvent par leur place. La liste du MJ montre maintenant aussi les orphelines du dessin.
- **Un monde né de la terre seule** (V5-17, V5-18) a ses propres villes : la pastille ne s'y montre pas.
- **Non essayé** : sur un vrai monde en ligne.
