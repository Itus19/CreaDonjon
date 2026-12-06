# ☑ V3.2-112 — Le contact : une quête née d'une intrigue · `M` · **avec modèle IA** · Modèle conseillé : Opus — **codé le 29 novembre ; reste à vérifier en jouant**

Thème : [13-intrigues](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Le personnage croise une intrigue de deux façons : il découvre un de ses indices, ou un PNJ du casting (la victime, un allié) vient lui demander de l'aide, quand la destinée le permet (V3.2-113).
- Le moteur ouvre alors une offre de quête liée à l'intrigue, par le chemin de V3.2-94. Les objectifs viennent de l'étape en cours et restent vérifiables par le moteur (aller, parler, obtenir, protéger, livrer), comme V3.2-95.
- La narration reçoit les intrigues que le personnage a déjà touchées. Elle reçoit aussi, à part et encadrée, l'étape secrète des PNJ présents, avec la consigne de ne pas la dire (ADR 0117, règle 11). Une quête proposée par l'IA peut citer une intrigue par son identifiant, choisi parmi trois au plus.
- **Tranché par l'auteur (29 novembre)** : les quêtes libres de l'IA restent de petites courses (enjeu « modeste ») ; une quête « sérieuse » ou « grande » naît d'une intrigue ou du fil rouge. Fait : `ENJEU_DUNE_QUETE_LIBRE` ramène l'enjeu proposé par l'IA à « modeste ».
- Contrecarrer l'intrigue (arrêter l'instigateur, prévenir la cible) la fait échouer ; l'aider la fait aboutir plus tôt. Le dénouement et ses conséquences passent par V3.2-109.

**Critères d'acceptation**
- [x] Tests : découvrir un indice ouvre une offre liée ; une étape secrète n'apparaît jamais dans le contexte visible du joueur (`contact.test.ts`, `checkClues.test.ts`).
- [ ] Vérifié en jouant : une intrigue complète, de l'indice au dénouement.

**Dépend de.** V3.2-111, V3.2-94, V3.2-95.

**Étape 1 faite (29 novembre) : l'indice ouvre la quête, la quête réussie déjoue l'intrigue.**
- `src/core/intrigues/contact.ts` : `intrigueSeedOfSegment` retrouve l'intrigue d'un paragraphe d'indice ; `questFromClue` fait une annonce sans donneur, enjeu « sérieux », dont le titre ne cite que l'indice découvert et la ville (aucun nom, aucune étape secrète : la quête est visible du joueur).
- `checkClues.ts` rend les indices d'intrigue découverts ; la phrase dit « indice : … » au lieu de « signe distinctif ». La route du tour appelle `ouvrirQuetesDIntrigue` (une quête au plus par intrigue, notée `questBlockId` sur le bloc `intrigue`).
- Quête réussie (`cocherEtapeDeQuete`, V3.2-95) : `contrecarrerIntrigueDeQuete` déjoue l'intrigue, avec son dénouement par V3.2-109. Intrigue aboutie ou éteinte : sa quête échoue (`echouerQueteLiee`).
- 3 tests (`contact.test.ts`), plus `checkClues.test.ts`.

**Étape 2 faite (29 novembre) : la narration sait.** `intrigueSecrets` (`contact.ts`) donne, dans les secrets du MJ du tour (ADR 0117), le rôle de chaque PNJ présent dans une intrigue active avec l'étape en cours, et au plus trois intrigues que le personnage a touchées (une quête en est née). Rien de cela n'entre dans le contexte visible du joueur. Coût : une requête par tour en scène. 4 tests.

**Étape 3 faite (29 novembre) : la demande d'aide.** `helpSeeker` (`contact.ts`) : un PNJ présent qui tient le rôle de cible, de victime ou d'allié dans une intrigue active sans quête demande de l'aide ; jamais en anonyme, à partir de la deuxième étape en remarquable, dès la première en héroïque et élu·e. `demanderDeLAide` pose l'offre confiée par ce PNJ (`questFromHelp`, enjeu sérieux, ne nomme que lui) après la narration du tour, si le récit n'a proposé aucune quête, et la note sur le bloc. Les intrigues viennent du contexte du tour : aucune lecture de plus quand personne ne demande. 4 tests.

**Étape 4 faite (29 novembre) : aider fait aboutir plus tôt.** La narration reçoit les intrigues touchées avec un repère (« I1 », trois au plus, `touchedIntrigues`) et peut rendre `intrigue_help` (enum fermé sur ces repères) quand le récit montre le personnage servir sciemment l'intrigue. Le moteur termine alors l'étape en cours cette semaine (`hastenIntrigue`, `aiderIntrigue`) : l'intrigue avance au prochain passage. 5 tests.

**Annuler ce tour (29 novembre).** Chaque changement d'une intrigue pendant un tour (quête née d'un indice ou d'une demande d'aide, intrigue aidée ou déjouée) écrit d'abord un relevé `intrigue_before` (un `world_update` sans note, que le fil ne montre pas) ; « Annuler ce tour » remet les blocs (`restaurerIntrigues`), et l'état des personnes, relu des intrigues, revient avec eux. Ce que l'intrigue déjouée a écrit ailleurs est relevé aussi (`intrigue_effect` : régime changé ou créé, entrée de frise, liens, attitudes) et défait (`defaireEffetsDIntrigue`) ; l'historique des attitudes garde sa ligne, il est en ajout seul. Le critère « vérifié en jouant » reste à faire par l'auteur.
