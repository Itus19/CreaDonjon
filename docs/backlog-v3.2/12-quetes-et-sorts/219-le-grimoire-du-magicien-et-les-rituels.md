# ☑ V3.2-219 — Le grimoire du magicien, les sorts préparés et les rituels · `L` · sans modèle IA · Modèle conseillé : Opus (écran : Sonnet)

Thème : [12-quetes-et-sorts](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Trouvé en évaluant les règles du magicien (7 décembre) : Incantation et Savoir rituel sont « non évaluées ». La création ne connaît qu'une liste de sorts : pas de grimoire de six sorts dont quatre préparés, pas de changement au repos long, pas de sort mineur remplacé, et aucun sort ne se lance en rituel.

**À faire.**
- Le grimoire (`spellcasting.known`, origine `spellbook`) distinct des sorts préparés (`spellcasting.prepared`) ; seuls les préparés se lancent par emplacement.
- Au repos long : changer ses sorts préparés et un sort mineur. **Écran : esquisses d'abord, au choix de l'auteur.**
- Lancer en rituel (« en rituel ») un sort à l'étiquette Rituel : aucun emplacement, dix minutes de plus, hors combat. Savoir rituel : depuis le grimoire, même non préparé. Les autres classes : seulement préparé.
- Incantation jouée par le moteur (liste fermée de `playedByEngineCode`, comme la Maîtrise des armes) une fois tout cela en place.

**Critères d'acceptation**
- [x] Tests du noyau : préparés, grimoire, coût et durée d'un rituel.
- [ ] Le magicien de l'auteur lance Détection de la magie en rituel sans emplacement, et ne lance pas un sort non préparé par emplacement.

**Dépend de.** Rien.

**Ce qui a été fait (7 décembre, PR #194).**
- Noyau : `castableSpells.ts` (`ritualRequested`, `slotCastMode`, `castingMinutes`), `spellbook.ts` (taille du grimoire 6 + 2 par niveau, `checkPreparation` avec l'échange d'un sort mineur), tirage des personnages : un magicien tiré remplit six sorts et en prépare son budget.
- Solo (`soloSpells.ts`) : un sort du grimoire non préparé est refusé (« écris en rituel ») ; un rituel ne coûte aucun emplacement, est refusé en combat, et le temps d'incantation fait avancer l'horloge (`turnLoop.ts`). Incantation et Savoir rituel comptent comme jouées en code (`coverage.ts`).
- Repos long : la clé `spellcasting:prepared` rouvre la préparation ; route `prepare-spells` (Zod strict, grimoire et budget contrôlés) ; en solo, l'action suivante la referme (`scene.preparationOuverte`).
- Écran, esquisse A (choisie par l'auteur) : à la création, ▤ grimoire et ★ préparé ; dans l'onglet Magie, étoiles verrouillées sauf au réveil, bandeau « Préparés m/N », remplacement d'un sort mineur.
- Limite : un magicien créé avant ce ticket a ses sorts en origine « class » ; il n'a pas de grimoire et lance comme avant. Le recréer (ou rééditer ses sorts) lui en donne un.
