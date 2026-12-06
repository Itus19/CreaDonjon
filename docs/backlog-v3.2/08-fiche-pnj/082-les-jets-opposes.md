# ☑ V3.2-82 — Les jets opposés · `M` · sans modèle IA · Modèle conseillé : Opus — **codé le 28 novembre ; reste à vérifier en jouant**

Thème : [08-fiche-pnj](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

Suite de V3.2-80. Quand le personnage ment à un PNJ, se cache de lui ou lui fait les poches, la difficulté n'est pas un palier fixe : c'est le jet du PNJ (règles 2024 : la cible lance, son total devient le DD).

- Correspondance, dans le noyau : Tromperie → Perspicacité ; Discrétion et Escamotage → Perception. Persuasion et Intimidation gardent le palier : les règles 2024 les règlent par l'attitude du PNJ, pas par un jet opposé.
- Seulement si la cible du jet est un PNJ de la scène qui a une fiche (`statblock`), et qu'aucun DD n'a été saisi à la main. Sinon, le palier habituel.
- Le moteur lance le dé du PNJ (`serverRng`, `modificateurJetPnj`) ; le total devient le DD de la demande de jet. Réussite automatique seulement si le pire jet du personnage atteint ce total.
- Le dé et le modificateur du PNJ ne quittent jamais le serveur ; le DD s'affiche ou non selon le réglage habituel. La demande dit « contre la Perspicacité de X », et la narration le reçoit ainsi.

**Fait, 28 novembre.** `jetOppose` et `ddOppose` (`src/core/rules/npcRolls.ts`), `ddOpposeDuPnj` (`src/server/services/npcChecks.ts`), branché dans `proposeIntentRequest` (`turnIntent.ts`). La fiche se lit avec le client de l'appelant : à une table, une joueuse ne la lit pas (RLS) et garde le palier.

**Critères d'acceptation**
- [x] Mentir à un PNJ de Sagesse 14, sans maîtrise : le DD vaut 1d20 + 2, tiré par le serveur (`npcChecks.test.ts`, noyau et service).
- [x] Mentir à quelqu'un qui n'a pas de fiche : le palier habituel (même test).
- [ ] En jouant.
