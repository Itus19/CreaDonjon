# 0171 — Engloutir et se fractionner : des marques d'état, une ligne de plus pour la même fiche

**Statut** : proposée (V4-142, 12 décembre 2026)

## Contexte

V4-140 (ADR 0160) avait laissé « décrites » les actions de monstres qui demandent un déclencheur, une créature nouvelle ou un état durable. Les deux premières : **engloutir** (ver pourpre, béhir, remorhaz, tarasque : une action bonus contre une créature empoignée) et **se fractionner** (pouding noir, gelée ocre : une réaction qui fait deux créatures d'une). Engloutir suppose aussi que la Morsure empoigne d'abord : la phrase « If the target is a Large or smaller creature, it has the Grappled condition (escape DC 19)… » n'était pas jouée (26 attaques du SRD 2024).

## Options

1. Un effet durable par engloutissement (comme les prises de V4-68), ou une colonne de plus.
2. Des marques dans les états de la ligne, comme `subi:<type>` (ADR 0166) et l'entrave de la prise.
3. Pour la division : une entité du wiki par pouding né, ou une ligne de plus qui garde la fiche d'origine.

## Décision

1. **Tout se lit dans le texte de l'action**, anglais du SRD 2024 ou traduction officielle (`declencheursDeMonstre.ts`, pur) : aucune brique nouvelle, aucune réimportation.
2. **L'empoignade à la touche** garde sa source (`poserEtatAvecSource`, V4-68) ; « Restrained until the grapple ends » pose Entravé avec la marque `entrave_par_prise`, qui la fait tomber quand la prise cesse (se dégager, prise rompue, englouti). Le DD d'évasion écrit sur la fiche remplace celui de la lutte.
3. **Englouti** = Aveuglé, Entravé et la marque `englouti_par:<ligne>`. La marque donne l'abri total : l'engloutie ne vise que celle qui l'a engloutie et seule celle-ci l'atteint (tour des PNJ, attaque du personnage en solo par `abriDeLaCible`, jet ciblé de la table par `caAvecAbri`). Ses PV en fin de passage des PNJ sont gardés dans ses usages (`engloutissement:pv`) : à la fin du tour du personnage englouti, 30 dégâts ou plus portés depuis l'intérieur déclenchent la sauvegarde de Constitution ; ratée, elle régurgite tout, À terre. Morte, elle libère ce qu'elle avait englouti.
4. **Se fractionner** se lit au début du passage des PNJ, juste après le tour du personnage (la marque `subi:` de son coup, ou le péril). La ligne d'origine devient la première créature (PV et maximum à la moitié, marque `taille:<taille>`, réaction dépensée) ; une seconde ligne **de la même entité** entre au combat avec la même initiative et joue aussitôt. Pas de page de wiki nouvelle : c'est une créature de combat, pas une invention.

## Conséquences

- Pas de migration (`hp_max` s'écrit déjà sur la ligne ; le repo l'accepte désormais dans un patch).
- Limites : le personnage qui attaque « le pouding » frappe la première ligne vivante de cette fiche (le récit ne distingue pas les deux) ; « Annuler ce tour » ne recolle pas un pouding divisé ; une division par le coup d'un allié se lit au passage suivant ; une prise posée par une touche suspendue (fenêtre de réaction, Bouclier) n'est pas reprise à la reprise ; une créature non joueuse engloutie ne fait pas régurgiter ; un sort du personnage en solo ne vérifie pas encore l'abri de l'engloutissement (son attaque d'arme, si) ; la grenouille, le crapaud géants et le kraken gardent leur engloutissement décrit (une action sans sauvegarde, ou des dégâts d'abord).
- Le reste de V4-142 (regards et cris à déclencheur, réactions et actions bonus particulières, sorts de renfort, trajet d'un téléport, taille d'une forme) passe à V4-176.

## Amendement V4-176 (13 décembre 2026)

Même principe, deux règles de plus lues dans le texte : le **Moulinet** (gnoll, hyène géante) s'ouvre sur un coup de dégâts porté à une créature déjà En péril, et se joue en action bonus après les attaques du tour (demi-Vitesse, puis l'attaque nommée) ; **Détourner l'attaque** (chef gobelin) se joue à la résolution de l'attaque du personnage en solo, avant la Parade, et seulement si le coup l'aurait touché : l'allié prend sa place sur le plan et le jet est relu contre sa CA. Limites et suite : V4-184.

Plus tard le même jour (« Compléter d'abord ») : Effroi et Visage troublant, état tenu par un effet à sauvegarde refaite (`npcSaveActionFromText` avec l'option `repetee`, lecture inchangée sans elle) ; Bénédiction et Sanctuaire lancés en action bonus par un PNJ, en marques `benediction:<lanceur>` (effet de concentration) et `sanctuaire:<lanceur>:<DD>` (`renfortsPnj.ts`).

## Amendement V4-184 (13 décembre 2026)

Le Nuage d'encre des pieuvres est une réaction jouée au début du passage des PNJ, comme la division : sa zone n'est pas une marque mais une vraie zone qui dure (ADR 0162), portée par un objet de sort `ink-cloud` posé à la place de la pieuvre et par un effet de 10 rounds sur sa ligne ; la perception la lit comme les Ténèbres. L'Arme spirituelle d'un PNJ reste une marque (`arme_spirituelle:<lanceur>`) tenue par sa concentration, sans jeton sur le plan : le solo n'a pas besoin de la déplacer pour la jouer.

Toujours V4-184 : un état « jusqu'à la fin du prochain tour » d'un monstre est tenu par un effet `untilTurnEnd` au nom de sa ligne de combat, que la fin du round solo fait tomber ; l'immunité de 24 heures après une réussite est une marque sur la ligne de la cible, qui dure le combat.
