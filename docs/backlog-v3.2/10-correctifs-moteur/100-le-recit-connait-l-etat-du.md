# ☑ V3.2-100 — Le récit connaît l'état du personnage et le tempérament des présents · `S` · **avec modèle IA** · Modèle conseillé : Opus — **codé le 28 novembre ; reste à vérifier en jouant**

Thème : [10-correctifs-moteur](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Le contexte du tour dit l'état du personnage joué, lu sur son état de jeu : PV et un mot qui les résume (« en pleine forme », « blessures sérieuses », « hors de combat »), PV temporaires, états, épuisement, jets contre la mort à 0 PV. Tournures épicènes : aucun accord à deviner.
- Les PV max sont une valeur dérivée (règle 16) : le tour qui vient de calculer la fiche les transmet (`TurnOutcome.actorHpMax`). « Raconter autrement » et la reprise après une réaction ne les ont pas : l'état y dit les PV seuls, sans mot.
- Sans ligne d'état de jeu (fiche jamais ouverte), rien n'est dit : l'état par défaut dirait « 0 PV ».
- La ligne de chaque PNJ présent dit son tempérament, lu sur son bloc `personality` : les deux pôles les plus marqués, sa façon de parler et deux tics au plus. Un bloc que seul le MJ voit passe dans les secrets du MJ (ADR 0117), que l'IA joue sans les dire.
- Coût : une lecture de plus par tour narré (l'état de jeu) ; le bloc `personality` vient dans la lecture des blocs `text` déjà faite.

**Critères d'acceptation**
- [x] À 3 PV sur 12, empoisonné : « PV 3/12, au bord de l'effondrement ; états : Empoisonné » dans la balise du personnage, et une consigne hors balise (`turnContext.test.ts`).
- [x] Un PNJ « Impulsivité extrême, Dureté forte », parlant sec : sa ligne le dit ; un pôle neutre n'est jamais cité (`sceneCharacters.test.ts`).
- [ ] En jouant : blessé, le récit ne dit plus le personnage frais et dispos ; un PNJ bourru parle autrement qu'un PNJ chaleureux.
