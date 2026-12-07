# ☐ V3.2-219 — Le grimoire du magicien, les sorts préparés et les rituels · `L` · sans modèle IA · Modèle conseillé : Opus (écran : Sonnet)

Thème : [12-quetes-et-sorts](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Trouvé en évaluant les règles du magicien (7 décembre) : Incantation et Savoir rituel sont « non évaluées ». La création ne connaît qu'une liste de sorts : pas de grimoire de six sorts dont quatre préparés, pas de changement au repos long, pas de sort mineur remplacé, et aucun sort ne se lance en rituel.

**À faire.**
- Le grimoire (`spellcasting.known`, origine `spellbook`) distinct des sorts préparés (`spellcasting.prepared`) ; seuls les préparés se lancent par emplacement.
- Au repos long : changer ses sorts préparés et un sort mineur. **Écran : esquisses d'abord, au choix de l'auteur.**
- Lancer en rituel (« en rituel ») un sort à l'étiquette Rituel : aucun emplacement, dix minutes de plus, hors combat. Savoir rituel : depuis le grimoire, même non préparé. Les autres classes : seulement préparé.
- Incantation jouée par le moteur (liste fermée de `playedByEngineCode`, comme la Maîtrise des armes) une fois tout cela en place.

**Critères d'acceptation**
- [ ] Tests du noyau : préparés, grimoire, coût et durée d'un rituel.
- [ ] Le magicien de l'auteur lance Détection de la magie en rituel sans emplacement, et ne lance pas un sort non préparé par emplacement.

**Dépend de.** Rien.
