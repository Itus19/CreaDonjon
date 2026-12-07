# ☐ V3.2-221 — Les réactions du personnage pendant le tour des PNJ (Bouclier) · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [12-quetes-et-sorts](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Trouvé en évaluant Bouclier (7 décembre) : en solo, aucune réaction du personnage ne joue pendant le tour des PNJ (`soloNpcTurns.ts` n'ouvre aucune fenêtre). Bouclier, Esquive instinctive, l'attaque d'opportunité ne se proposent donc jamais. Décision de l'auteur (7 décembre) : le tour du PNJ s'arrête et propose la réaction, plutôt qu'un lancer automatique.

**À faire.**
- Une fenêtre de réaction ouverte au milieu des tours des PNJ, reprise à la réponse (`interveneOnRoll`, ADR 0075), réutilisant celle des jets du personnage (V3.1-216). Esquisses si l'écran change.
- Bouclier : sa durée d'un round tombe déjà au début du prochain tour du lanceur (la lacune « durée » de sa fiche se retire) ; le déclencher aussi quand Projectile magique le vise, et l'immuniser contre ce sort tant qu'il dure.
- Les PNJ lanceurs de sorts lancent aussi les sorts de dégâts sans jet (Projectile magique).

**Critères d'acceptation**
- [ ] Un gobelin touche le magicien : le tour s'arrête, Bouclier change le coup en raté, puis le tour des PNJ reprend.

**Dépend de.** Rien.
