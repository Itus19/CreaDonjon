# Backlog V3.1 — Rugosités trouvées en jouant

**Version :** 1.0 — 27 septembre 2026

Différent de V2 et V3 : pas de lots planifiés à l'avance, pas de découpage en
phases. Ce backlog recueille les petites corrections trouvées **au fil de
l'utilisation réelle** de l'outil — un formulaire qui coince sur un cas
concret, un avertissement qui ment, un détail qui gêne à la table. Un ticket
s'y ajoute quand quelque chose de ce genre est constaté, pas quand il est
planifié. Taille attendue : `S` ou `M` presque toujours — si un ticket ici
grossit au point de devenir un vrai chantier, il migre vers V2 ou V3.
**Exception assumée** : la refonte « verre minéral » (V3.1-19) est née ici
et y est restée, avec ses tickets V3.1-20 à 119 ; la feuille de route
ci-dessous l'ordonne. **Seconde exception** (13 octobre, à la demande de l'auteur) : les règles jouables, V3.1-129 à 140 (ADR 0059 et 0060). **Depuis le 10 octobre, ce fichier n'est plus qu'un index** : les tickets vivent dans `docs/backlog-v3.1/` (voir « Où trouver un ticket », en bas).

**Répartition par modèle (ADR 0053).** Une session Opus orchestre. Elle
délègue les tickets « Sonnet » à `dev-sonnet`, et la ligne « Sous-tâches
Haiku » de chaque ticket prêt à `aide-haiku` (`.claude/agents/`).

**Le modèle d'IA, dans chaque titre** (même règle que `docs/BACKLOG_V3.md`). **« avec modèle IA »** : le ticket appelle le fournisseur d'IA (`src/server/ai/`, derrière `AiProvider`), ou ne se vérifie qu'avec lui ; il faut un modèle joignable, local ou distant, pour le coder et le vérifier. **« sans modèle IA »** : rien n'appelle de modèle, le ticket se code et se vérifie IA débranchée. Le critère est l'appel réel, pas le sujet : le Journal historique (61) affiche l'auteur « IA » de lignes déjà écrites, il est « sans ». Au 12 octobre, trois tickets sont « avec » : 19 (le parent de la refonte), 45 (la prose des générateurs) et 65 (l'assistance IA du bloc Texte).

**Lire les titres.** ☑ : ticket terminé. ☐ : il reste du travail, y compris
une simple vérification en direct chez l'auteur. Un ticket « fait » dont des
points sont reportés ou réservés (et écrits comme tels) est coché. Sous chaque
titre, le **modèle conseillé** : *Sonnet* quand le ticket est bien spécifié et
local (interface d'après une esquisse décidée, saisie, fonction pure) ; *Opus*
quand il faut concevoir, ou qu'il touche au noyau du moteur, à l'IA, au schéma,
à la RLS ou à la sécurité. Le critère n'est pas la taille mais le risque et
l'ambiguïté : un petit ticket de sécurité va à Opus, un gros écran déjà dessiné
à Sonnet.

---

## Feuille de route (9 octobre) — à lire en premier

### Où en est la refonte

**Tous les écrans de la refonte « verre minéral » sont décidés** (V3.1-19 :
lots a à h, lot i des outils du MJ, la Création, la fiche du wiki et ses
blocs, Règles sur ordinateur, Chronologie du monde, Compte, Choix du
personnage, Écrans d'entrée et marque « Antre Nous », Administration,
statistiques du volet « Je joue »). Chaque décision a sa planche
« Décidé » sur le canevas https://claude.ai/artifact/EzWpfdYv6xP9H9gMp6L8Lm.

Ce qui n'est **pas** encore prêt à coder :
- **Règles sur ordinateur et Chronologie du monde** sont découpées
  (V3.1-93 à 99) ; la Chronologie attend sa conception de données (V3.1-96,
  Opus : la portée d'un événement, où vit un événement ajouté directement,
  l'agrégation des naissances et des morts).
- **Conception faite le 9 octobre** (ADR 0040 à 0049) : les anciens « à
  concevoir » sont découpés en V3.1-101 à 119 (section « Conception du 9
  octobre », `backlog-v3.1/09-conception-9-octobre.md`). Plus aucun n'est bloqué : l'auteur a choisi
  l'option B de l'ADR 0041 (changements signés) le 10 octobre. Pour mémoire, l'ancienne liste : V3.1-100, V3.1-21 (cibler et résoudre), 23 (droits des joueurs), 37
  (initiative côté joueurs, RLS), 39 (sauvegardes demandées à la cible), 40
  (ressources de classe), 47 (règles de personnage en données), 59 (fond par
  défaut du wiki). Et des tickets de données Opus déjà spécifiés : 41, 74,
  84, 89.
- **Des rugosités d'avant la refonte**, hors interface : **codées le 9
  octobre** : V3.1-1, 2, 4, 5 et 12 (reste leur vérification en direct). V3.1-3, 6 et 7 sont conçus (ADR 0046) et
  repris par 116 à 119. **Reste V3.1-13** (sous-classes manquantes) : c'est
  de la saisie, qui attend le texte des livres de l'auteur. V3.1-14 est
  fermé, repris par 82, 83 et 100.
- **Alias `self` des déclencheurs, corrigé le 9 octobre.** Les formulaires
  et les données SRD écrivent `who: "self"`, mais le serveur nomme les
  acteurs par leur identifiant. Hors repos, une condition sur `self`
  échouait (« acteur absent ») et un effet sur `self` ne s'appliquait à
  personne. `bindSelf` (`triggers.ts`) remplace l'alias par le **porteur de
  la règle** : le personnage, ou, en combat, le participant dont le tour
  commence. 4 tests dans `triggers.test.ts`.
- **Deux failles corrigées le 9 octobre** en préparant V3.1-12 :
  - ADR 0051 : le retour de « voir comme » prenait le compte dont
    l'identifiant était dans un cookie forgeable ;
  - ADR 0052 : « Forcer une réinitialisation » marchait sur n'importe quel
    compte.
  V3.1-15 et 16 sont faits et vérifiés en direct le 9 octobre (leurs
  écrans seront refaits au verre minéral par 54 et 56).

### Ordre recommandé

Chaque étape s'appuie sur la précédente ; à l'intérieur d'une étape, l'ordre
est celui des flèches, et les tickets séparés par des virgules peuvent partir
en parallèle. Les ordres détaillés de chaque partie (dans son fichier) restent
valables ; celui-ci les relie.

*Tenu à jour le 1er novembre* (22, 145 et 149 ajoutés à leur étape) : ce qui est fait est barré dans sa ligne. **48 remonte de l'étape 6 à l'étape 1**, car 74 (étape 1) a besoin de la naissance en date de jeu. Les étapes 5 et 6 ne le citent plus comme préalable.

| Étape | Tickets | Pourquoi d'abord |
|---|---|---|
| **0 · Sécurité et mesure** — *faite* | ~~101~~, ~~108~~, ~~62~~ étapes 1-2 | Un défaut de sécurité passe avant tout ; la mesure dit où la rapidité se perd avant qu'on reconstruise les écrans. |
| **1 · Les données que les écrans attendent** (Opus, en parallèle) | Fait : ~~120~~, ~~24~~, ~~84~~, ~~41~~, ~~59~~, ~~115 → 116 → 117~~, ~~113~~. ~~48~~ (remonté ici le 13 octobre : 74 en dépend). ~~74~~. ~~96~~. ~~89~~. ~~100~~. ~~102~~. ~~103~~. ~~105~~. ~~110~~. ~~111~~. **Étape terminée le 17 octobre.** | Les écrans de Sonnet lisent ces données ; les poser d'abord évite de reprendre les écrans. |
| **2 · La coquille** — *faite* | ~~25~~ → ~~26~~ → ~~28~~ ; ~~27~~ → ~~29~~ → ~~30~~, ~~31~~, ~~32~~, ~~33~~ ; ~~20~~ ; ~~35~~ ; ~~34~~ ; ~~36~~ ; ~~62 étape 3~~ | Tout le reste vit dedans : pilule glissante, rail, fenêtres en deux volets, téléphone, accueil. |
| **3 · Entrer et se reconnaître** | ~~85~~ → ~~86~~ ; ~~80~~ → ~~81~~ ; ~~82~~ → ~~83~~ (après 100) ; ~~87~~ → ~~88~~ | Le premier écran que voit un ami ; court, et tout est décidé. |
| **4 · Les outils du MJ (lot i)** | ~~46~~, ~~55~~, ~~61~~ → ~~143~~, ~~54~~, ~~56~~, ~~44~~, ~~45~~, ~~43~~ ; ~~41~~ → ~~42~~ ; ~~59~~ → ~~60~~ ; ~~108~~ → ~~57~~, ~~109~~ ; ~~58~~ ; ~~102~~, ~~103~~ → ~~38~~ ; ~~105~~ → ~~106~~ ; ~~111~~ → ~~112~~ ; ~~113~~ → ~~114~~ ; ~~22~~ (salon de groupe) | Les petits outils sans donnée nouvelle d'abord, puis ceux qui attendaient l'étape 1. |
| **5 · La fiche du wiki et ses blocs** — *faite le 26 octobre* | ~~63~~ → ~~64~~ → ~~65~~, ~~66~~, ~~67~~, ~~68~~ → ~~69~~ → ~~70~~, ~~71~~, ~~72~~, ~~73~~ → ~~75~~, ~~76~~, ~~77~~, ~~78~~ ; ~~79~~. Suites décidées le 26 octobre, faites le même jour : ~~146~~ (musique, YouTube), ~~147~~ (repaire et défenses) ; recharge des créatures en combat rattachée à 129 (étape 9) | La carte de verre et sa pastille portent tous les blocs. En chemin : trois failles de lecture corrigées (aspirations MJ, relations et souvenirs de psyché, `docs/SECURITE.md`). |
| **6 · La création de personnage** | ~~49~~ → ~~50~~, ~~51~~, ~~52~~, ~~53~~ (48 et 115 faits à l'étape 1) ; ~~118~~, ~~119~~, ~~148~~ après ~~104~~ et ~~107~~ (116 et 117 faits) | Le plus gros chantier ; il attend les règles en données (47). |
| **7 · Les statistiques du joueur** | ~~89~~ → ~~90~~ → ~~91~~ → ~~92~~ | Il leur faut des jets attribués ; les jets d'avant 89 ne comptent pas. |
| **8 · Règles et Chronologie** | ~~93~~ → ~~94~~ → ~~95~~ ; ~~96~~ → ~~97~~ → ~~98~~ → ~~99~~ | Les règles s'appuient sur les fenêtres à volets (20) ; la Chronologie sur la pastille (64) et les dates de naissance (74). |
| **À côté, quand on veut** | 13 (attend le texte des manuels de l'auteur) ; 145 (les tests d'intégration se suppriment les mondes entre eux : dette technique) ; vérifications en direct de 1, 2, 4, 5, 12, 17, 18 | Codés ; il ne reste que l'œil de l'auteur. | |
| **Étape 4, avec 105** | ~~104~~ (ADR 0041, option B) → ~~107~~ (ADR 0069) → ~~149~~ (faille du journal relevée en concevant 107) | Le joueur qui cible : écritures et lectures signées par le serveur, et un journal qui ne lui montre que ce qu'il a le droit de voir. | Après 105. |
| **Étape 9 · Les règles jouables** | ~~129~~ → ~~130~~ → ~~131~~, ~~132~~ ; ~~133~~ ; ~~134~~ (conçu, ADR 0074) → ~~155~~ → ~~156~~, ~~157~~ → ~~158~~ ; ~~135~~ (ADR 0075) → ~~159~~ → ~~160~~ → ~~161~~, ~~162~~, ~~163~~ (solo : 216) ; 136 (conçu, ADR 0076) → ~~164~~ → ~~165~~ → ~~166~~, ~~167~~ ; ~~137~~ (ADR 0077) → ~~168~~ → ~~169~~ → ~~170~~, ~~171~~ ; ~~138~~ (ADR 0078) → ~~180~~, ~~182~~ → ~~181~~, ~~183~~ → ~~184~~, ~~185~~ ; ~~139~~ (ADR 0100) → ~~212~~ → ~~213~~, ~~214~~ → ~~215~~ ; ~~140~~ (V3.2-270) ; ~~141~~ (ADR 0102) → ~~217~~ → ~~218~~ → ~~219~~, ~~220~~ | La clé de voûte du solo : toute règle en jeu est jouable à 100 % par le moteur, sans qu'un modèle la lise (ADR 0059). **La fondation est faite** (129 à 133, du 3 au 7 novembre) : une règle se saisit dans l'éditeur de briques et se joue sur la fiche ; Second souffle, Fougue, Conduit divin et Abjuration d'ennemis le font avec les données du SRD. Le 134 est conçu (ADR 0074) et fait par 155 à 158 (7 novembre) : formules et dés de bonus dans les modificateurs, Rage, Défense sans armure, Critique amélioré, Aura de protection ; 135 à 138 commencent chacun par un ADR. |
| **Fin de V3.1 · L'audit** | 144, en dernier | Les retouches d'affichage relevées en vérifiant les tickets, en une seule passe (une session au navigateur). Chaque défaut vu en chemin, qu'aucun ticket prévu ne couvre, s'ajoute au ticket 144. | Après tout le reste. |

**Règle** : un ticket Opus « à concevoir » ne se code pas ; il se conçoit
(ADR), puis il se découpe en tickets prêts. Si Sonnet bute sur une décision
qu'un ticket ne tranche pas, il s'arrête et la note ici.

---

## Où trouver un ticket

Les tickets vivent dans `docs/backlog-v3.1/`, un fichier par partie. **Ne lis que le fichier du ticket en cours** : cette page suffit pour s'orienter.

**Tenir l'index à jour.** Quand un ticket change d'état, change aussi sa ligne
ci-dessous. Un ticket qui passe à ☑ est déplacé de son fichier vers
`termines.md`, rangé par numéro. Un ticket nouveau s'écrit dans le fichier de
sa partie, avec « avec modèle IA » ou « sans modèle IA » dans son titre, et une ligne s'ajoute ici.

- [`01-rugosites.md`](backlog-v3.1/01-rugosites.md) — Rugosités d'avant la refonte (V3.1-1 à 18)
- [`02-refonte-parent.md`](backlog-v3.1/02-refonte-parent.md) — La refonte « verre minéral » : ticket parent et décisions transverses (V3.1-19 à 23)
- [`03-refonte-sonnet.md`](backlog-v3.1/03-refonte-sonnet.md) — Tickets de la refonte « verre minéral » prêts pour Sonnet (4 octobre)
- [`04-outils-mj.md`](backlog-v3.1/04-outils-mj.md) — Tickets du lot i — les outils du MJ (8 octobre)
- [`05-fiche-wiki.md`](backlog-v3.1/05-fiche-wiki.md) — Tickets de la fiche du wiki et de ses blocs (8 octobre)
- [`06-compte-entree-admin.md`](backlog-v3.1/06-compte-entree-admin.md) — Tickets du compte, du choix du personnage, des écrans d'entrée et de l'administration (9 octobre)
- [`07-statistiques.md`](backlog-v3.1/07-statistiques.md) — Tickets du volet « Je joue » de l'accueil : les statistiques (9 octobre)
- [`08-regles-chronologie.md`](backlog-v3.1/08-regles-chronologie.md) — Tickets des Règles sur ordinateur et de la Chronologie du monde (9 octobre)
- [`09-conception-9-octobre.md`](backlog-v3.1/09-conception-9-octobre.md) — Conception du 9 octobre : les tickets Opus découpés
- [`10-dette-technique.md`](backlog-v3.1/10-dette-technique.md) — Dette technique (V3.1-120…)
- [`11-verification-11-octobre.md`](backlog-v3.1/11-verification-11-octobre.md) — Ce qu'a montré la vérification du 11 octobre : tri, rattachements, V3.1-121 et 125
- [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) — Les règles jouables : fondation et chantiers (V3.1-129 à 141, 13 octobre)
- [`13-audit-de-fin.md`](backlog-v3.1/13-audit-de-fin.md) — L'audit de fin de V3.1 : les retouches d'affichage relevées en chemin, V3.1-144
- [`14-rugosites-novembre.md`](backlog-v3.1/14-rugosites-novembre.md) — Rugosités de novembre : ce qu'on a constaté en jouant (V3.1-150 à 154 et 186 terminés ; 187 à 190)
- [`15-creation-retours-7-novembre.md`](backlog-v3.1/15-creation-retours-7-novembre.md) — La Création de personnage : retours du 7 novembre (V3.1-172 à 179, 193 à 211)
- [`termines.md`](backlog-v3.1/termines.md) — Tickets terminés (☑)

| Ticket | État | Modèle IA | Titre | Fichier |
|---|---|---|---|---|
| V3.1-1 | ☑ | sans | `REQUIRED_BLOCKS` trop strict sur les sorts sans effet chiffré | [`01-rugosites.md`](backlog-v3.1/01-rugosites.md) |
| V3.1-2 | ☑ | sans | Aucun moyen d'éditer une fiche maison déjà créée | [`01-rugosites.md`](backlog-v3.1/01-rugosites.md) |
| V3.1-3 | ☑ | sans | Les dons à choix (Initié à la magie, etc.) n'ont aucune UI de choix | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-4 | ☑ | sans | Un trait d'espèce qui accorde une maîtrise au choix ne l'accorde jamais | [`01-rugosites.md`](backlog-v3.1/01-rugosites.md) |
| V3.1-5 | ☑ | sans | Le Repos long ne déclenche aucun effet lié aux traits (Inspiration héroïque, etc.) | [`01-rugosites.md`](backlog-v3.1/01-rugosites.md) |
| V3.1-6 | ☑ | sans | Aucun mécanisme générique pour les traits d'espèce à choix | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-7 | ☑ | sans | Une sous-classe n'apporte jamais d'effet mécanique, choix ou pas | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-8 | ☑ | sans | Aucune demande structurée de disponibilités pour la prochaine séance | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-9 | ☑ | sans | Bouton « Prochaine session » mal calibré selon l'écran | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-10 | ☑ | sans | Connexion par identifiant/mot de passe plutôt que lien à retrouver | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-11 | ☑ | sans | Onglet « Solo » visible même avec un MJ humain déjà présent | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-229 | ☐ | sans | Un test sauté ne se voit pas | [`01-rugosites.md`](backlog-v3.1/01-rugosites.md) |
| V3.1-228 | ☐ | sans | Le registre des migrations ne dit plus la vérité | [`01-rugosites.md`](backlog-v3.1/01-rugosites.md) |
| V3.1-225 | ☐ | **avec** | Le solo ne peut pas faire apparaître un figurant | [`01-rugosites.md`](backlog-v3.1/01-rugosites.md) |
| V3.1-226 | ☐ | sans | Une question dans la fiction n'est pas une question au MJ | [`01-rugosites.md`](backlog-v3.1/01-rugosites.md) |
| V3.1-227 | ☐ | sans | « Présents » doit montrer les inconnus | [`01-rugosites.md`](backlog-v3.1/01-rugosites.md) |
| V3.1-224 | ☑ | sans | L'IA, un réglage du compte : sa machine ou sa clé | [`01-rugosites.md`](backlog-v3.1/01-rugosites.md) |
| V3.1-223 | ☐ | sans | Un tour sans narration doit le dire | [`01-rugosites.md`](backlog-v3.1/01-rugosites.md) |
| V3.1-222 | ☑ | sans | « Rejoindre » un monde solo ouvre le jeu, pas l'atelier | [`01-rugosites.md`](backlog-v3.1/01-rugosites.md) |
| V3.1-12 | ☐ | sans | « Voir comme » accessible aux MJ de campagne, pas seulement au superadmin | [`01-rugosites.md`](backlog-v3.1/01-rugosites.md) |
| V3.1-13 | ☐ | sans | Sous-classes manquantes pour les classes des 4 joueuses actives | [`01-rugosites.md`](backlog-v3.1/01-rugosites.md) |
| V3.1-14 | ☑ | sans | Aucun moyen pour une joueuse de créer elle-même son PJ sans personnage déjà assigné | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-15 | ☑ | sans | La Gestion de campagne illisible : invitations en haut, une carte par personne | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-16 | ☑ | sans | Le Calendrier réel refait : une grille à bascule, côté MJ comme côté joueuse | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-17 | ☐ | sans | Un catalogue d'interface visuel, et une charte qui y renvoie | [`01-rugosites.md`](backlog-v3.1/01-rugosites.md) |
| V3.1-18 | ☑ | sans | Retirer les émojis de l'interface | [`01-rugosites.md`](backlog-v3.1/01-rugosites.md) |
| V3.1-19 | ☑ | **avec** | Refonte « verre minéral » (ticket parent) | [`02-refonte-parent.md`](backlog-v3.1/02-refonte-parent.md) |
| V3.1-20 | ☑ | sans | Fenêtres du MJ en deux volets à onglets | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-21 | ☑ | sans | Cibler et résoudre depuis les boutons de jet | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-22 | ☑ | sans | Salon de groupe et jets dans le chat | [`02-refonte-parent.md`](backlog-v3.1/02-refonte-parent.md) |
| V3.1-23 | ☑ | sans | Ce que les joueurs modifient eux-mêmes (Règles actives) | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-24 | ☑ | sans | Les services de jeu sous la refonte | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-25 | ☑ | sans | La pilule glissante remplace `BinderTabs` | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-26 | ☑ | sans | Fiche d'ordinateur à jauges et commande E | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-27 | ☑ | sans | Rail repliable et dalle Outils (lots a, b) | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-28 | ☑ | sans | Tablette : la fiche s'adapte à sa fenêtre (lot f) | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-29 | ☑ | sans | Coquille téléphone : barre flottante et feuilles du bas (lot c) | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-30 | ☑ | sans | Wiki et Règles sur téléphone : ☰ et consultées récemment | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-31 | ☑ | sans | Éditeur plein écran en accordéon (téléphone) | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-32 | ☑ | sans | Fiche sur téléphone : jets, infobulles de règles, sac | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-33 | ☑ | sans | L'outil de dés unique (feuille, panneau, scintillement) | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-34 | ☑ | sans | L'outil Table du MJ | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-35 | ☑ | sans | Accueil en tableau de bord (lot h) | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-36 | ☑ | sans | Le solo : ailes d'ordinateur et téléphone modèle A (lot d) | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-37 | ☑ | sans | L'initiative vue des joueurs : sécurité, invitation, temps réel | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-38 | ☑ | sans | L'outil Initiative refondu, MJ et joueur | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-39 | ☑ | sans | Les sauvegardes demandées à la cible | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-40 | ☑ | sans | Ressources de classe : magie de pacte et recharge partielle | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-41 | ☑ | sans | Bloc-notes : la page partagée devient une entité (données) | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-42 | ☑ | sans | Bloc-notes : le cahier refait, MJ et joueuse | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-43 | ☑ | sans | Livre de sessions : le registre et ses trois ajouts | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-44 | ☑ | sans | Rencontres : l'atelier en trois colonnes | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-45 | ☑ | **avec** | Générateurs : les tirages à gauche, la fiche à droite | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-46 | ☑ | sans | Probabilités : la matrice, caractéristiques et compétences | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-47 | ☑ | sans | Création : les règles de personnage viennent du ruleset | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-48 | ☑ | sans | Création : identité, prénom, nom, naissance au calendrier du monde | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-49 | ☑ | sans | Création : le chemin qui se ramifie (structure, aperçu, joueuse) | [`04-outils-mj.md`](backlog-v3.1/04-outils-mj.md) |
| V3.1-50 | ☑ | sans | Création : Origines, Historique et un seul sélecteur de sorts | [`04-outils-mj.md`](backlog-v3.1/04-outils-mj.md) |
| V3.1-51 | ☑ | sans | Création : la Classe, et le même écran pour monter de niveau | [`04-outils-mj.md`](backlog-v3.1/04-outils-mj.md) |
| V3.1-52 | ☑ | sans | Création : les Caractéristiques, la suggestion puis l'échange | [`04-outils-mj.md`](backlog-v3.1/04-outils-mj.md) |
| V3.1-53 | ☑ | sans | Création : l'Équipement (bande d'équipement, boutique, départ à haut niveau) | [`04-outils-mj.md`](backlog-v3.1/04-outils-mj.md) |
| V3.1-54 | ☑ | sans | Gestion de campagne au verre minéral, avec « Voir comme » | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-55 | ☑ | sans | Calendrier ingame : l'année d'un coup d'œil | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-56 | ☑ | sans | Calendrier réel au verre minéral, côté MJ et côté joueuse | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-57 | ☑ | sans | Règles actives : le ruleset à gauche, la table à droite | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-58 | ☑ | sans | Personnalisation : le fond d'abord, et pour les joueuses | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-59 | ☑ | sans | Publication : le fond par défaut du wiki (données) | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-60 | ☑ | sans | Publication : les réglages, et ce que voit un visiteur | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-61 | ☑ | sans | Journal historique : par fiche, ou chronologique | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-62 | ☑ | sans | Rapidité : mesurer, puis recâbler | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-63 | ☑ | sans | Fiche du wiki sur ordinateur : en-tête, cartes de verre, palette en familles | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-64 | ☑ | sans | La pastille de visibilité au toucher, avec « Annuler » | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-65 | ☑ | **avec** | Bloc Texte : lettrine, bulle du paragraphe, assistance IA en encart | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-66 | ☑ | sans | Blocs Encadré et Tableau | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-67 | ☑ | sans | Bloc Image : la barre flottante et l'aperçu dans le texte (B) | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-68 | ☑ | sans | Bloc Chronologie : l'axe en bande et une ligne par événement | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-69 | ☑ | sans | Noyau psyché : libellés uniques, bandes des pôles, tension, résumé | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-70 | ☑ | sans | Personnalité (A) et Convictions (même dessin, comparer avec une faction) | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-71 | ☑ | sans | Relation (A) : deux portraits, le résumé, les fils à perle | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-72 | ☑ | sans | Réseau (B) : vignettes, filtres, survol qui allume | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-73 | ☑ | sans | Généalogie (B) : les grands portraits | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-74 | ☑ | sans | Dates de naissance et de mort (données) | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-75 | ☑ | sans | Table aléatoire (A) et le dé animé | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-76 | ☑ | sans | Quête (C) : une ligne, dépliable | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-77 | ☑ | sans | Musique (A) : la platine, les bornes, la durée des fondus | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-78 | ☑ | sans | Carte (C) : la carte et sa liste par couches | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-79 | ☑ | sans | Fiche de créature (A) : la fiche de personnage, pour une créature | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-80 | ☑ | sans | Compte (A) : une page en sections | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-81 | ☑ | sans | L'Apparence du Compte est la Personnalisation C | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-82 | ☑ | sans | Choix du personnage (C2) : le carrousel | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-83 | ☑ | sans | Choix : PJ sans fiche et « Créer mon personnage » | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-84 | ☑ | sans | Identité de l'application : où elle vit (ADR) | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-85 | ☑ | sans | Écran-titre (C) : connexion, création, mot de passe oublié | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-86 | ☑ | sans | La marque partout : rail, onglet, Rejoindre, Réinitialiser | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-87 | ☑ | sans | Administration (B) : le tableau de bord | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-88 | ☑ | sans | Administration › Identité de l'application | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-89 | ☑ | sans | Statistiques : attribuer chaque jet (données, ADR) | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-90 | ☑ | sans | Statistiques : le noyau pur | [`07-statistiques.md`](backlog-v3.1/07-statistiques.md) |
| V3.1-91 | ☑ | sans | Statistiques : le service et le volet de l'accueil | [`07-statistiques.md`](backlog-v3.1/07-statistiques.md) |
| V3.1-92 | ☑ | sans | Administration › Titres des joueurs : l'éditeur | [`07-statistiques.md`](backlog-v3.1/07-statistiques.md) |
| V3.1-93 | ☑ | sans | Règles : le sommaire passe dans la fenêtre | [`08-regles-chronologie.md`](backlog-v3.1/08-regles-chronologie.md) |
| V3.1-94 | ☑ | sans | Règles : la règle au centre, renvois en volet, onglets | [`08-regles-chronologie.md`](backlog-v3.1/08-regles-chronologie.md) |
| V3.1-95 | ☑ | sans | Règles : fenêtre étroite et page du joueur | [`08-regles-chronologie.md`](backlog-v3.1/08-regles-chronologie.md) |
| V3.1-96 | ☑ | sans | Chronologie : portée, événements directs, naissances et morts (données, ADR) | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-97 | ☑ | sans | Chronologie : le noyau pur | [`08-regles-chronologie.md`](backlog-v3.1/08-regles-chronologie.md) |
| V3.1-98 | ☑ | sans | Chronologie : la frise du MJ | [`08-regles-chronologie.md`](backlog-v3.1/08-regles-chronologie.md) |
| V3.1-99 | ☑ | sans | Chronologie : la page des joueurs | [`08-regles-chronologie.md`](backlog-v3.1/08-regles-chronologie.md) |
| V3.1-100 | ☑ | sans | Rejoindre sans choisir de PJ ; le lien qui vise un PJ précis | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-101 | ☑ | sans | Initiative : la base et les routes réservées au MJ | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-102 | ☑ | sans | Initiative : la vue filtrée des joueurs | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-103 | ☑ | sans | Initiative : les jets d'initiative des joueurs | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-104 | ☑ | sans | Écritures du moteur au nom d'un joueur : changements signés | [`09-conception-9-octobre.md`](backlog-v3.1/09-conception-9-octobre.md) |
| V3.1-105 | ☑ | sans | Cibler : le cœur commun de résolution | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-106 | ☑ | sans | Cibler côté MJ : outil de dés, Table, Initiative | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-107 | ☑ | sans | Cibler côté joueur | [`09-conception-9-octobre.md`](backlog-v3.1/09-conception-9-octobre.md) |
| V3.1-108 | ☑ | sans | Droits des joueurs : la base ferme, le serveur règle | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-109 | ☑ | sans | Droits des joueurs : la fiche obéit aux interrupteurs | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-110 | ☑ | sans | Sauvegardes : la restriction de cible (noyau) | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-111 | ☑ | sans | Sauvegardes : la demande et la réponse (données, serveur) | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-112 | ☑ | sans | Sauvegardes : les écrans | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-113 | ☑ | sans | Ressources : pacte, recharge partielle, multiclassage (noyau) | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-114 | ☑ | sans | Ressources : repos et égaliseur | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-115 | ☑ | sans | Règles de personnage : la fiche `character_rules` | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-116 | ☑ | sans | Le mécanisme générique des choix (noyau et résolution) | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-117 | ☑ | sans | La sous-classe résolue et ses choix | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-118 | ☑ | sans | Les choix dans l'assistant de création et de montée de niveau | [`09-conception-9-octobre.md`](backlog-v3.1/09-conception-9-octobre.md) |
| V3.1-119 | ☑ | sans | Les choix rouverts au repos | [`09-conception-9-octobre.md`](backlog-v3.1/09-conception-9-octobre.md) |
| V3.1-148 | ☑ | sans | Les bottes d'armes maîtrisées, appliquées en jeu | [`09-conception-9-octobre.md`](backlog-v3.1/09-conception-9-octobre.md) |
| V3.1-149 | ☑ | sans | Le journal de session sans la CA ni les PV des adversaires | [`09-conception-9-octobre.md`](backlog-v3.1/09-conception-9-octobre.md) |
| V3.1-120 | ☑ | sans | Défaire les cycles d'import (services serveur, fiche jouable) | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-121 | ☑ | sans | Ténacité naine ignorée dans les PV max | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-125 | ☑ | sans | Masse d'armes : poids faux à l'import | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-126 | ☑ | sans | Les `catch` muets restants | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-127 | ☑ | sans | Mettre à jour Next et les dépendances vulnérables | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-128 | ☑ | sans | Les cartes laissent leurs images dans le stockage | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-129 | ☑ | sans | Le noyau : ressources déclarées, activation, effets qui durent | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-130 | ☑ | sans | La migration et le service `activateFeature` | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-131 | ☑ | sans | La fiche jouable : un bouton par activation | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-132 | ☑ | sans | L'éditeur de briques et l'état de couverture | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-133 | ☑ | sans | Les données : le quotidien du SRD rendu jouable | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-134 | ☑ | sans | Les valeurs calculées (conçu : ADR 0074) | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-155 | ☑ | sans | Le noyau : modificateurs en formule et en dé, dés en formule, nouvelles cibles | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-156 | ☑ | sans | Les jets lancent les dés de bonus et lisent les nouvelles cibles | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-157 | ☑ | sans | L'écran : dés de bonus, sens, vitesses, maîtrises ; l'éditeur suit | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-158 | ☑ | sans | Les données : les règles du SRD que ce chantier rend jouables | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-135 | ☑ | sans | Intervenir sur un jet | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-159 | ☑ | sans | Le noyau : déclencheur de réaction, opérations sur le jet, une fois par tour | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-160 | ☑ | sans | La migration et le service : le jet suspendu | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-161 | ☑ | sans | Les écrans : le bandeau de réaction ; l'éditeur suit | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-162 | ☑ | sans | Les données : les réactions du SRD | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-163 | ☑ | sans | Les autres jets passent par la fenêtre : sauvegardes, tests, attaque sans cible, solo | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-216 | ☑ | **avec** | Les réactions dans la boucle du solo | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-136 | ☑ | sans | Les actions modifiées | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-164 | ☑ | sans | Le noyau : coût en emplacement, coût « une attaque », attaques par action, options de lancement, lancer un sort comme effet | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-165 | ☑ | sans | La migration et le service : lancer un sort par son activation, compter le budget | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-166 | ☑ | sans | Les écrans : budget du tour, lancer un sort par son activation ; l'éditeur suit | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-167 | ☑ | sans | Les données : sorts et actions modifiées du SRD | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-137 | ☑ | sans | Les conditions de jeu et les distances réelles | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-168 | ☑ | sans | Le noyau : géométrie, zones, auras, défenses aux dégâts, conditions d'équipement, retouches | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-169 | ☑ | sans | La migration et le service : positions, zones, auras et défenses en jeu | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-170 | ☑ | sans | Les écrans : le plan du combat ; l'éditeur suit | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-171 | ☑ | sans | Les données : zones, auras, défenses et conditions du SRD | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-180 | ☑ | sans | Le noyau de la perception : lumière, sens, qui voit qui | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-181 | ☑ | sans | La migration et le service de la perception | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-182 | ☑ | sans | Le noyau des formes, des invocations et des cas uniques | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-183 | ☑ | sans | La migration et le service des formes et invocations | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-184 | ☑ | sans | Les écrans : lumière, Caché, formes, créatures pilotées | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-185 | ☑ | sans | Les données : lumière, Se cacher, Forme sauvage, Compagnon sauvage, cas uniques du SRD | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-138 | ☑ | sans | Le modèle du monde | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-139 | ☑ | sans | L'inventaire et la couverture du SRD | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-212 | ☑ | sans | Le noyau de la couverture : `coverageOf` et les briques | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-213 | ☑ | sans | Les lacunes étiquetées | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-214 | ☑ | sans | Le rapport de couverture | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-215 | ☑ | sans | La vue du MJ étendue | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-140 | ☑ | **avec** | La conversion assistée : du texte aux briques (fait par V3.2-270) | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-221 | ☐ | sans | Le d20 au plancher : « un naturel au plus N compte comme N » | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-141 | ☑ | sans | Le système monétaire en données : pièces courantes, réserve, pièces maison | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-217 | ☑ | sans | Le noyau paramétré : le système monétaire en paramètre | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-218 | ☑ | sans | Le bloc sur la fiche « Pièces de monnaie », lu par le service | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-219 | ☑ | sans | L'inventaire affiche les pièces du système | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-220 | ☑ | sans | Saisir le système monétaire dans l'éditeur de règle | [`12-regles-jouables.md`](backlog-v3.1/12-regles-jouables.md) |
| V3.1-142 | ☑ | sans | Le mot de passe d'un lien de partage se contourne par un cookie forgé | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-143 | ☑ | sans | Journal : « supprimée … par X », et les fiches supprimées dans la fenêtre d'outil | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-144 | ☑ | sans | Audit de fin de V3.1 : les retouches d'affichage relevées en chemin | [`13-audit-de-fin.md`](backlog-v3.1/13-audit-de-fin.md) |
| V3.1-145 | ☑ | sans | Les tests d'intégration se suppriment les mondes entre eux | [`10-dette-technique.md`](backlog-v3.1/10-dette-technique.md) |
| V3.1-146 | ☑ | sans | Musique : la position et la durée de la piste YouTube | [`05-fiche-wiki.md`](backlog-v3.1/05-fiche-wiki.md) |
| V3.1-147 | ☑ | sans | Fiche de créature : le repaire et les défenses | [`05-fiche-wiki.md`](backlog-v3.1/05-fiche-wiki.md) |
| V3.1-150 | ☑ | sans | Le devoir de journal : la page naît à l'assignation, « Devoir fait » la publie, le MJ valide | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-151 | ☑ | sans | « Insérer un trait » passe dans la bulle de mise en forme | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-152 | ☑ | sans | « Lier tout » dans « Détecter des liens » | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-153 | ☑ | sans | Le badge « Prochaine session » couché rail déplié, debout rail replié | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-154 | ☑ | sans | PJ attribué sans fiche : sa carte et « Créer la fiche de … » | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-186 | ☑ | sans | Le quota de journaux ingérés de Supabase | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-187 | ☑ | sans | La montée de niveau refuse tout personnage qui a une date de naissance | [`14-rugosites-novembre.md`](backlog-v3.1/14-rugosites-novembre.md) |
| V3.1-188 | ☑ | sans | Le Wiki du joueur ne s'ouvre plus en édition | [`14-rugosites-novembre.md`](backlog-v3.1/14-rugosites-novembre.md) |
| V3.1-189 | ☑ | sans | Bloc image : le placer dans le texte, à la souris, comme dans Word | [`14-rugosites-novembre.md`](backlog-v3.1/14-rugosites-novembre.md) |
| V3.1-190 | ☑ | sans | Calendrier réel : plusieurs demandes de dates en même temps | [`14-rugosites-novembre.md`](backlog-v3.1/14-rugosites-novembre.md) |
| V3.1-193 | ☑ | sans | Pronoms : une liste à choix multiples, lue pour accorder | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-194 | ☑ | sans | Identité : des champs à la même taille, et « le Commun est acquis » | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-195 | ☑ | sans | Le JS répété à la fin de chaque tour du porteur | [`15-creation-retours-7-novembre.md`](backlog-v3.1/15-creation-retours-7-novembre.md) |
| V3.1-196 | ☑ | sans | « Lancer un sort » d'un sort sans activation | [`15-creation-retours-7-novembre.md`](backlog-v3.1/15-creation-retours-7-novembre.md) |
| V3.1-197 | ☑ | sans | L'éditeur de briques saisit le jeton et le JS répété | [`15-creation-retours-7-novembre.md`](backlog-v3.1/15-creation-retours-7-novembre.md) |
| V3.1-198 | ☑ | sans | Le formulaire de sort : une sauvegarde sans dégâts, et la version maison d'un sort de l'import FR | [`15-creation-retours-7-novembre.md`](backlog-v3.1/15-creation-retours-7-novembre.md) |
| V3.1-199 | ☑ | sans | Combat de test du Collège : les défauts trouvés, corrigés | [`15-creation-retours-7-novembre.md`](backlog-v3.1/15-creation-retours-7-novembre.md) |
| V3.1-200 | ☑ | sans | Les sorts à sauvegarde d'une joueuse (changement signé) | [`15-creation-retours-7-novembre.md`](backlog-v3.1/15-creation-retours-7-novembre.md) |
| V3.1-172 | ☑ | sans | Espèce, don d'origine, historique : le texte entier, sans quitter l'écran | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-173 | ☑ | sans | Expliquer compétences, bottes d'armes et aptitudes de classe | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-174 | ☑ | sans | La sous-classe en sous-étape, ses choix expliqués | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-175 | ☑ | sans | Caractéristiques : des cases lisibles (esquisse d'abord) | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-176 | ☑ | sans | Points de vie : « Maximum » en plus de la moyenne et du jet | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-177 | ☑ | sans | Aperçu : la colonne s'efface, la fiche s'affiche comme sur la fiche | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-178 | ☑ | sans | Les valeurs passives : Perception, Intuition, Investigation | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-179 | ☑ | sans | Trois sous-classes pour « La Croisade des Ombres », saisies et jouables | [`15-creation-retours-7-novembre.md`](backlog-v3.1/15-creation-retours-7-novembre.md) |
| V3.1-201 | ☑ | sans | Textes français : recoller les phrases coupées par la mise en page du PDF | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-202 | ☑ | sans | Sous-classe maison : rendre jouable chacune de ses aptitudes | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-203 | ☑ | sans | Formulaire de sous-classe : sorts toujours préparés et lancés sans emplacement | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-204 | ☑ | sans | Briques : des PV temporaires, et regagner une utilisation en dépensant autre chose | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-205 | ☑ | sans | Une utilisation proposée après un sort lancé | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-206 | ☑ | sans | Une sous-classe qui lance des sorts : sa progression d'emplacements | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-207 | ☑ | sans | « Sauvegarde ou l'attaque rate », et l'échec automatique d'une créature charmée | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-208 | ☑ | sans | Textes français : les tableaux aplatis redeviennent des tableaux, une puce par ligne | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-209 | ☑ | sans | Textes français : le sous-titre des objets magiques remis en tête, le texte de *divination* retrouvé | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-210 | ☑ | sans | Textes français : l'en-tête des sorts mal lu à l'import, relu dans la source | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-211 | ☑ | sans | Une sous-classe lanceuse : sa liste de sorts et son budget, choisis à la création | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-191 | ☑ | sans | « Sauvegarde contre vos sorts » : désavantage, état de la lanceuse (Embuscade magique) | [`termines.md`](backlog-v3.1/termines.md) |
| V3.1-192 | ☑ | sans | Frappe malicieuse du Roublard jouable, et Omniprésence | [`termines.md`](backlog-v3.1/termines.md) |
