# ☑ V3.2-154 — L'aveu d'un PNJ, et ce qui a changé son attitude · `M` · **avec** modèle IA · Modèle conseillé : Opus — **après V3.2-63**

Thème : [09-ecran-de-jeu](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

Reste de V3.2-63. Un PNJ qui confie une aspiration ou une limite (la narration le signale en citant l'élément que les secrets du MJ lui donnent, par son repère) la fait découvrir, liée au tour. Le volet montre aussi « Ce qui a changé son attitude » : les souvenirs du PNJ envers le personnage dont la cause est connue de lui (ce qu'il a fait devant ce PNJ), jamais les autres.

**Critères d'acceptation**
- [x] Un aveu cite une aspiration par son repère ; le moteur refuse un repère inconnu et journalise le refus.
- [x] « Ce qui a changé son attitude » ne liste que des souvenirs nés d'un geste du personnage vu par ce PNJ.

**Ce qui a été fait** (6 décembre). Noyau `src/core/psyche/aveux.ts` : `confidencesPossibles` (les aspirations, lignes et limites ni découvertes ni lisibles sur la page, chacune avec son repère, qui est sa facette `aspiration:<id>`, `line:<rang>`, `limit:<rang>`), `texteDesConfidences` (la phrase ajoutée aux secrets du MJ de chaque présent, `turnContext.ts`), `jugerAveu` (le repère doit nommer un élément de SA fiche, encore inconnu) et `souvenirsVusParLui`. Narration : champ `npc_confide` (`npc_id`, `ref`) dans `soloNarrationProposal.ts` et sa consigne dans `narrationPrompt.ts`. Serveur `src/server/services/aveux.ts` (`appliquerAveu`) : PNJ réel présent, repère jugé, facette découverte liée au tour ; chaque décision consignée dans `ai_proposals` (`set_discovery`, aucune migration : le type existait), le refus avec sa raison et un avertissement dans les journaux du serveur. « Annuler ce tour » retire la facette (par son tour) et passe la proposition à `reverted`. Volet et wiki solo : `readNpcPsycheView` lit aussi les 20 derniers souvenirs du PNJ envers le personnage du lecteur (deux lectures de plus à l'ouverture du volet) ; la rubrique « Ce qui a changé son attitude » de `PublicPsycheView` n'en montre que la cause, jamais un axe ni un chiffre.

Critères : le premier par `src/core/psyche/aveux.test.ts` (`jugerAveu`) et `src/server/services/aveux.test.ts` (refus consigné et journalisé) ; le second par `souvenirsVusParLui` (même fichier du noyau) et `facetDiscoveries.test.ts`. Un souvenir compte comme « vu » s'il porte le tour qui l'a écrit et vient de la narration ou du joueur (`ai`, `player`), et s'il change ce que le PNJ ressent : le MJ, une intrigue, un héritage (`gm`, `system`) et une façade seule (ADR 0111) en sont exclus.

**Écarts.** Aujourd'hui, en solo, aucun geste du personnage n'écrit encore de souvenir ressenti chez un témoin : la rubrique restera vide en jouant tant que ce chemin n'existe pas. Il part dans V3.2-157. Le moteur ne juge pas encore si le PNJ fait assez confiance pour se confier : la consigne le demande au modèle (« à qui a gagné sa confiance, et rarement »). À vérifier avec LM Studio : se lier avec un PNJ jusqu'à ce qu'il confie une aspiration cachée, qui apparaît dans son volet avec « Remarqué pendant le récit ».

