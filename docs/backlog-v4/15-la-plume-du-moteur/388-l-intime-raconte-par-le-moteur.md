# ☑ V4-388 — L'intime raconté par le moteur : la cour, le baiser, la nuit, décidés sans IA · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices et tournures : Fable, V4-389)

Thème : [15-la-plume-du-moteur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Spec.** `specs/plume-du-moteur.md` · `specs/histoire-du-monde.md` §29 (l'intime dans les sociétés, V4-49) · `specs/psyche-pnj.md` §3 · ADR 0198.

**Objectif.** Demande de l'auteur, 31 décembre 2026 : sans IA, la plume ne dit rien du romantique ni de l'intime, alors que le monde les simule. Une fois le ticket fait, le personnage peut courtiser, embrasser, se déclarer, passer la nuit avec quelqu'un, et le moteur décide et raconte, au ton réglé.

**Déjà là. Ne rien doubler.**
- V4-49 : couples, mariages, attirance, proposition acceptée ou refusée (seuils maison d'amitié et d'attirance), usages de la ville. Adultes seulement : maturité de l'espèce ET dix-huit ans ; âge inconnu = refus.
- La facette `intimacy` de chaque personne (pudeur, aisance, engagement) et son orientation ; `intimacyNarration.ts` ne sert aujourd'hui qu'au modèle.
- Le réglage « Récit » : `scenes_intimes`, `ton_intime` (`modest`, `romantic`, `raw`), `style_intime`.
- Les gestes du personnage (V4-23, V4-319) : lexique fermé, effets sur les ressentis.

**À faire.**
- Reconnaître, par le lexique fermé, une échelle de gestes : regard et compliment appuyé, cour, contact, baiser, déclaration, invitation, nuit ensemble. Rien de ce qui est tapé n'est recopié.
- Décider la réponse dans le noyau, sans dé caché de plus que ceux de V4-49 : attirance, relation, orientation, engagement en cours, pudeur, usages du lieu, témoins présents, attitude. Quatre issues fermées : accueille, tempère (« pas ici », « pas encore »), refuse, s'offense. Un refus est toujours respecté par le récit ; insister est un geste hostile, avec ses conséquences (réputation, loi de la ville).
- **Une scène est une suite de demandes et de réponses** (référence de ton donnée par l'auteur le 31 décembre 2026). Chaque étape (approche, se dévêtir, caresses, actes, jouissance, après) se propose et s'accorde à voix haute : le moteur décide la réponse à chaque étape, pas une fois pour toutes. La personne en face peut accepter, ralentir, refuser, ou proposer autre chose ; la scène s'arrête où elle s'arrête, sans conséquence hostile. Cela donne de la parole à écrire, donc moins de redite.
- Prévoir les cases d'une scène à plus de deux personnes, et celles d'un accessoire tiré de l'inventaire ou du lieu.
- Les PNJ aussi peuvent prendre l'initiative envers le personnage, selon les mêmes règles (symétrie PJ et PNJ).
- Donner à la plume des faits typés : qui, quel geste, quelle issue, où, devant qui, et pour la nuit les étapes (approche, dévêtir, étreinte, acte, après). Les corps se disent d'après la fiche (traits, espèce, ce qui est porté) ; l'anatomie d'une personne vient de sa fiche, jamais d'un tirage au moment d'écrire.
- Brancher `ton_intime` sur la plume : `modest` s'arrête au seuil et reprend au matin ; `romantic` dit la scène par le sentiment et le geste ; `raw` dit les actes et les corps par leur nom. `scenes_intimes` éteint : le geste est reconnu, l'issue est dite en une phrase, rien de plus.
- Les suites : ressentis, lien, rumeur selon les témoins et les usages, jalousie d'un conjoint (V4-238), grossesse possible si V4-387 le prévoit.
- Le ton `raw` a deux niveaux de tournures : le direct, et le plus explicite, que l'auteur fournit (voir V4-389). Le second a son fichier et son réglage, et se replie sur le premier quand il manque une tournure.

**Garde-fous, non négociables.** Adultes seulement, par la règle de V4-49, vérifiée dans le noyau et par un test. Consentement décidé par le moteur avant toute phrase ; aucune tournure ne raconte un acte que l'issue n'a pas accordé. Rien n'est envoyé à qui n'a pas le réglage (règle 5).

**Critères d'acceptation**
- [x] Une personne mineure, ou d'âge inconnu, n'est jamais la cible ni l'autrice d'un de ces gestes (test).
- [x] La même situation donne la même issue à graine égale, et l'issue se lit dans ses causes (journal).
- [x] Les trois tons donnent trois textes différents pour la même scène ; réglage éteint, une phrase (test).
- [x] Un refus n'est jamais suivi d'une tournure d'acte (test sur la grammaire).
- [x] Le banc de lecture a une partie d'essai avec une liaison, et la page de lecture la montre.

## Ce qui a été fait (31 décembre 2026)

- **Le noyau** : `src/core/psyche/avances.ts` (l'échelle, la réponse et sa cause, sans dé, l'initiative d'un PNJ, ce que la scène garde) et `gestesIntimes.ts` (le lexique fermé, y compris une demande dite à voix haute : « Puis-je vous embrasser ? »). Le lecteur de V4-23 sert aux deux lexiques.
- **Le tour** : `src/server/services/avancesDuTour.ts`. Ressentis, refus du jour, insistance jugée par la loi du lieu, conjoint présent, rumeur et délit d'union. Aucune migration : l'état tient dans la scène (`scene.intime`).
- **La plume** : `src/core/plume/intime.ts` et `src/i18n/plume/intimeFr.ts`, aux trois tons et aux trois registres. Les faits ont une troisième personne (`autre`).
- **Le banc** : `npm run plume:banc -- page` montre la même liaison aux trois tons.
- **Spec** : `specs/plume-du-moteur.md` §13 sexies.

**Choix à connaître.**
- Les seuils sont des valeurs maison (`SEUILS`), le plus haut étant celui d'une union (V4-49). Une première attirance se gagne : un baiser demande au moins deux jours de cour.
- Le ton cru est direct, sans détail anatomique. Le niveau le plus explicite reste à fournir (V4-389) : son fichier est vide, et son réglage ne se montre pas tant qu'il l'est.
- Une déclaration accueillie n'écrit pas de couple au wiki : elle rapproche, et la demande en mariage garde ses règles.

**Ce qui reste, et où.** L'anatomie et les traits du corps dans les phrases, et douze moules par situation : V4-389. Un enfant ne vient pas d’une nuit : V4-387 en fait une demande à part, dite et accordée.
