# ☑ V4-229 — Les répliques des présents : des gabarits qui parlent comme la personne · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [04-le-moteur-prepare-l-ia-raconte](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** V4-228 décide ce qu'un PNJ répond ; il faut encore le dire. Une fois le ticket fait, chaque décision sort en une ou deux phrases de dialogue composées par le moteur, qui ne sonnent pas pareil dans la bouche d'une aubergiste bavarde et d'un garde hostile.

**Lignes directrices (V4-227).** Les sortes de répliques et leur issue sont fixées par `specs/module-joueur-et-solo.md` §B4.8 : se présenter, renseigner, donner une nouvelle, dire un ouï-dire, se confier, offrir du travail, montrer la carte, refuser net, éluder, ignorer, renvoyer vers quelqu'un, saluer, hésiter, « je vous l'ai dit », « rien de plus », prendre congé. Le module reçoit la **sorte**, jamais l'issue : c'est ce qui garantit qu'un mensonge a la forme d'une vérité. Les tournures par façon de parler restent à écrire, en premier pas de ce ticket.

**À faire.**
- **Lignes directrices d'abord (Fable)**, avec V4-226 : les sortes de répliques (se présenter, renseigner, donner une rumeur, refuser, éluder, ignorer, offrir une quête, marchander, saluer, prendre congé) et, pour chacune, des tournures rangées par **façon de parler** (tirée une fois par V4-21 et gardée sur la fiche) et par **attitude**.
- Dans `src/core`, tests d'abord, module pur : la décision et la fiche entrent, la réplique sort. Graine (partie, PNJ, sujet, échange). Les cases se remplissent avec des données du moteur seulement : noms, lieux, heures de l'agenda, prix de la carte.
- Un mensonge et une vérité prennent les mêmes gabarits : rien dans la forme ne trahit le mensonge.
- Les gabarits vivent dans `src/i18n/`. Écriture épicène d'abord ; accords d'après le genre du PNJ et de la personne à qui il parle, neutre compris.
- Le même PNJ ne redit pas la même tournure deux fois de suite ; un sujet déjà traité donne une réplique courte (« Je vous l'ai dit : … »).
- Avec un modèle, la réplique est donnée comme le fait à redire.

**Sous-tâches Haiku** : compter les tournures par sorte de réplique et par façon de parler.

**Critères d'acceptation**
- [x] Pour une même décision, deux façons de parler donnent deux répliques différentes (test).
- [x] Aucune case d'un gabarit ne reste vide ni ne montre une clé technique (test sur toutes les sortes).
- [x] Une réplique fausse et une réplique vraie ne se distinguent pas par leur forme (test).
- [x] Les accords tiennent au féminin, au masculin et au neutre (test).

**Dépend de.** V4-228 ; V4-21 pour la façon de parler.

**Ce qui a été fait** (28 décembre 2026, aucune migration).
- **Lignes directrices** : `specs/module-joueur-et-solo.md` §B4.12, écrites dans le même fil que le code.
- **La réplique** : `src/core/rules/repliques.ts` (pur) reçoit la sorte, la façon de parler et l'attitude montrée. Les tournures vivent dans `src/i18n/repliquesFr.ts` : seize sortes, cinq manières, trois tournures par case, soit deux cent quarante.
- **La façon de parler** de la fiche est un texte libre. Elle se ramène à cinq manières par des racines de mots ; illisible ou absente, la manière se tire une fois pour la personne.
- **L'attitude s'entend, jamais la vraie** : une façade aimable donne un ton chaleureux.
- **Une personne se répète** (« Je vous l'ai dit : … ») au lieu de n'avoir « rien de plus », un mensonge comme une vérité.
- **Une fuite fermée** : une ignorance feinte devenait « rien de plus » à la question suivante, ce qui l'avouait. Elle se tient désormais jusqu'au bout.
- **Aborder quelqu'un** sans rien demander : la personne salue, et la liste des sujets suit. **Hésiter** : ce qu'elle dit se lit avec la demande de jet, dans la dernière rangée de la barre.
- **Avec un modèle**, la consigne demande de redire une parole citée dans les faits sans y ajouter ni en retirer.
