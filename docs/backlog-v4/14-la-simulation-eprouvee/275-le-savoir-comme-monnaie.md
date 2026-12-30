# ☑ V4-275 — Le savoir comme monnaie : un secret se vend au groupe qui le cherche, et le renom paie un enseignement · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Demande de l'auteur (30 décembre), d'après Caves of Qud : ce que le personnage apprend doit valoir quelque chose. Aujourd'hui un secret percé ou une nouvelle rapportée change ce que le personnage sait, pas ce qu'il peut en obtenir. Une fois le ticket fait, un fait que le personnage sait et qu'un groupe cherche se donne ou se vend à ce groupe ; et le renom gagné auprès d'un groupe s'y dépense : un secret du groupe, une recette, un enseignement.

**Ce que fait Caves of Qud** (wiki du jeu, « Water Ritual »). On partage une gorgée d'eau avec une personne de renom ; le renom auprès de ses groupes monte, une fois par personne. Ensuite le renom sert de monnaie : donner un secret que le groupe cherche le fait monter, lui demander un des siens le fait baisser, comme apprendre un savoir-faire ou une recette, ou s'attacher quelqu'un. Un plafond par personne évite d'en tirer tout. Tuer la personne avec qui l'on a bu coûte cher auprès de tous.

**À faire.**
- **Ce qui se vend** : les faits que le moteur tient déjà, jamais un texte de l'IA (ADR 0148). Un secret de PNJ percé (`npc_knowledge`, façades, liaison cachée de V4-49), un tort et son auteur (V4-235), une nouvelle qui n'est pas encore arrivée par la route (V4-46), un lieu d'aventure ou un artefact situé (V4-43, V4-51), la vraie version d'un fait que deux camps racontent autrement (V4-45), un trafic ou un interdit contourné (V4-88).
- **Qui le cherche** : une liste fermée de raisons, lue sur ce qui existe : la victime d'un tort et sa maison, une institution (V4-39), une bande, un temple, la garde, un rival. Le moteur dit qui paierait pour quel fait ; rien n'est stocké tant que rien n'est vendu.
- **Le prix** : en pièces ou en renom (`src/core/reputation/`), selon le groupe ; il dépend de la fraîcheur du fait, de qui d'autre le sait déjà, et de ce que le groupe en fera. Un fait vendu deux fois ne vaut plus rien la seconde.
- **Les suites** : un secret vendu devient un fait qui pèse (V4-220) ou un tort (V4-235). Qui a été vendu peut l'apprendre et en vouloir au personnage. C'est une source d'intrigues, pas une boutique.
- **Dépenser son renom** : auprès d'une personne de renom d'un groupe, par le rite d'accueil de sa culture (V4-269, V4-271), demander un secret du groupe, une recette (fabrication V4-89, cuisine, plantes V4-77), une adresse, un service. Un plafond par personne.
- **Apprendre un savoir-faire** : dans les règles de D&D 2024, cela n'ouvre que ce que la règle permet déjà (une maîtrise d'outil ou une langue par l'entraînement). L'apprentissage d'une compétence auprès d'un maître appartient aux règles sans classes de l'auteur, où il est noté ; ce ticket pose la brique commune (le rite, le prix en renom, le plafond) pour qu'elles la reprennent.
- **En jeu** : dans la conversation par sujets (V4-228), un sujet « J'ai quelque chose pour vous » chez qui cherche un fait que le personnage sait, et un sujet « Demander » chez qui l'on a du renom. Formes de `specs/grammaire-des-mecaniques.md` ; un écran nouveau passe par des esquisses. Jouable sans IA.
- Règles : 5 et 11 (ce que cherche un groupe est un secret de MJ jusqu'à ce que le personnage l'apprenne), 9, 16.

**Critères d'acceptation**
- [x] Un secret percé se vend au groupe qui le cherche ; le renom ou la bourse change, et le fait est connu du groupe (test du noyau).
- [x] Le même fait proposé une seconde fois au même groupe ne rapporte rien.
- [x] La personne vendue peut l'apprendre, et une suite naît (un tort ou une intrigue), à graine fixe.
- [x] Avec du renom, on obtient une recette d'une personne de renom ; sans renom, non ; le plafond par personne tient.
- [x] Annuler le tour défait la vente.

**Dépend de.** V4-228 (fait), V4-235 (fait). Le rite d'accueil attend V4-269 ; sans lui, la demande se fait sans rite.

**Ce qui a été fait** (30 décembre 2026, sans migration). La règle complète est dans `specs/reputation.md` §9.
- Dans la conversation, « J'ai quelque chose pour toi » liste les faits que le personnage sait ; la réponse dit si la personne achète, en pièces ou en renom. « Demander une faveur » paraît chez qui l'on a du renom : adresse, secret, recette, affaire classée.
- Une recette est un objet magique commun ou peu commun dont les matières se trouvent alors toujours (choix de la maison).
- Essai réel par la vraie route, base locale : vente d'un secret à une contrebandière (10 po, confiance +4), revente refusée, annulation qui rend la bourse, le savoir et le registre ; recette accordée pour 3 de renom, refusée quand il n'en reste plus. L'essai a trouvé un défaut que les tests simulés cachaient (la recette n'était jamais trouvée), corrigé et couvert par `recetteADonner.test.ts`. La suite « la personne vendue l'apprend » est couverte par les tests, elle n'est pas sortie pendant l'essai.
- **Reste, hors de ce ticket** : l'enseignement attend les règles sans classes de l'auteur (la brique est au noyau), le rite d'accueil attend V4-269.
