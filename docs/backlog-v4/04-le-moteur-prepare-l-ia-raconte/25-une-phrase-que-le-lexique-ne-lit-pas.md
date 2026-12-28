# ☑ V4-25 — Une phrase que le lexique ne lit pas : le moteur demande · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [04-le-moteur-prepare-l-ia-raconte](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Quand le lexique ne lit pas une phrase, un appel au modèle la classe (`solo_classify`, ADR 0145, point 3). En local c'est un second appel, de dix à vingt secondes ou plus, avant même de savoir s'il faut un dé. Une fois le ticket fait, en rôle « conteuse », le moteur ne demande rien au modèle : il propose, la personne choisit.

**À faire.**
- **Choix de l'auteur d'abord** (note V4-15, §4, choix 2), puis **esquisses** : sous la barre, deux ou trois tests probables et « sans jet », en un geste.
- Dans `src/core`, tests d'abord : les candidats viennent des familles de verbes que le lexique connaît déjà, de la cible nommée (une serrure, un présent) et de ce qui est à portée. Une parole simple ou un regard ne propose rien : le tour se joue sans jet.
- Élargir le lexique d'après le corpus de classement (`src/core/ai/checkClassifyCorpus.ts`) : chaque phrase que le modèle classait bien et que le lexique peut apprendre.
- Le rôle complet garde l'appel au modèle.
- *Ajout du 8 décembre.* Si V4-29 montre qu'un petit modèle traduit vite et bien une phrase originale, la question à la personne devient le repli, et non le premier geste.

**Sous-tâches Haiku** : rejouer le corpus et compter les phrases lues sans modèle, avant et après.

**Critères d'acceptation**
- [x] En rôle « conteuse », aucun appel `solo_classify` ne part (test).
- [x] La part du corpus lue sans modèle, avant et après, dans le compte rendu.
- [x] Une phrase sans action à risque se joue sans question.

**Dépend de.** V4-17.

**Ce qui a été fait** (28 décembre 2026, Opus).

- **Le choix de l'auteur** (note V4-15, §4, choix 2) : l'option A, conseillée par la note, prise d'office le 28 décembre selon la consigne d'autonomie. De même pour les esquisses : B, dans la dernière rangée de la barre, à la place de l'état de l'IA (`/mnt/project-files/question-du-test/esquisses.html`). L'auteur peut revenir sur les deux.
- **Le noyau** : `testsProbables` (`src/core/rules/testsProbables.ts`, lexique fermé `src/i18n/testsProbablesFr.ts`) rend une question ou rien. Trois sources, dans l'ordre : les verbes de la phrase quand ils désignent plusieurs tests, la chose étudiée ou essayée (une rune, une bête, une serrure), le geste (« sans bruit », « je supplie »). « J'essaie de… » devant une personne nommée propose Persuasion, Tromperie, Perspicacité ; sans rien de connu, la question renvoie à la liste complète. Une parole, un regard, un refus, une hypothèse, un sommeil, une fabrication, une fin de tour, un piège : aucune question.
- **Ce qui est « à portée »** se limite à ce que la phrase nomme (les présents et les choses du lexique) : le moteur n'a pas de liste des objets d'une pièce.
- **Le serveur** : `decideSansModele` remplace `decideClassement` dès que l'IA ne propose rien (crans sans récit, petit, moyen, et grand sans proposition). Un test lu ou choisi prend le palier moyen ; « y a-t-il… », « existe-t-il… » lancent l'oracle à 50 %, et rien d'autre ne lance de dé.
- **La barre** : `components/solo/QuestionDuTest.tsx`. Une pastille joue le tour en un geste. « Jouer » et Entrée n'envoient rien tant que la question est ouverte : ils mènent à la première pastille. Changer le cran dans les réglages vaut aussitôt, sans recharger la page.

**Le corpus** (`src/core/ai/checkClassifyCorpus.ts`, 52 phrases) :

| | Avant | Après |
|---|---|---|
| Lues par le lexique, rôle complet (le reste part au modèle) | 14 (27 %) | 21 (40 %) |
| Jouées juste sans modèle et sans question, rôle conteuse | — | 44 (85 %) |
| Le moteur demande, et le bon test est proposé | — | 6 (11 %) |
| Jouées autrement qu'attendu | — | 2 |

Les deux dernières : « je grimpe sur la charrette » demande un jet d'Athlétisme alors que le geste est trivial (« Changer » ou la réussite automatique y répondent) ; « je demande au tavernier si quelqu'un a vu passer un cavalier » reste une parole, sans oracle. Aucune phrase sans action à risque ne pose de question. Le corpus a servi à écrire le lexique : sa part est donc flatteuse, l'usage dira le reste.
