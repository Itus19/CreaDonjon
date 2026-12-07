# ☑ V3.2-221 — Les réactions du personnage pendant le tour des PNJ (Bouclier) · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [12-quetes-et-sorts](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Trouvé en évaluant Bouclier (7 décembre) : en solo, aucune réaction du personnage ne joue pendant le tour des PNJ (`soloNpcTurns.ts` n'ouvre aucune fenêtre). Bouclier, Esquive instinctive, l'attaque d'opportunité ne se proposent donc jamais. Décision de l'auteur (7 décembre) : le tour du PNJ s'arrête et propose la réaction, plutôt qu'un lancer automatique.

**À faire.**
- Une fenêtre de réaction ouverte au milieu des tours des PNJ, reprise à la réponse (`interveneOnRoll`, ADR 0075), réutilisant celle des jets du personnage (V3.1-216). Esquisses si l'écran change.
- Bouclier : sa durée d'un round tombe déjà au début du prochain tour du lanceur (la lacune « durée » de sa fiche se retire) ; le déclencher aussi quand Projectile magique le vise, et l'immuniser contre ce sort tant qu'il dure.
- Les PNJ lanceurs de sorts lancent aussi les sorts de dégâts sans jet (Projectile magique).

**Critères d'acceptation**
- [x] Un gobelin touche le magicien : le tour s'arrête, Bouclier change le coup en raté, puis le tour des PNJ reprend.

**Dépend de.** Rien.

**Ce qui a été fait (7 décembre, PR #194).**
- `soloNpcTurns.ts` : un PNJ qui touche le personnage passe par la fenêtre de réaction (`fenetreSurAttaqueDePnj`, `soloRollWindow.ts`, ADR 0075). Si une réaction est possible, le tour s'arrête avant tout dégât : le coup attend dans la scène (`npcEnPause`), le round ne finit pas.
- La reprise (`rollWindowResume.ts`, origine `solo_npc_turn`) tranche le coup avec le jet modifié, puis finit le tour : les suivants frappent contre la CA relevée (+5), et le round avance.
- Projectile magique : les PNJ lancent les sorts de dégâts sans jet (`npcSpellCasting.ts`, genre `damage`) ; visé par lui, le personnage peut lancer Bouclier, qui l'immunise pour le reste du tour. Les deux lacunes de la fiche de Bouclier sont retirées (`data/srd/playable-2024.json`).
- Un sort du grimoire non préparé ne se propose pas en réaction (`lancableParEmplacement`).
- Tests : `soloNpcTurnsPlan.test.ts` (pause, reprise avec +5), `npcSpellCasting.test.ts` (Projectile magique).
- Après la fusion : `npm run ingest:srd` pour retirer les lacunes de Bouclier en base.
