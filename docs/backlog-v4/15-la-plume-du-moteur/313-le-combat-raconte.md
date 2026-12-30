# ☑ V4-313 — Le combat raconté : un coup, un raté, une parade et une mort ont leurs tournures · `L` · sans modèle IA · Modèle conseillé : Opus (tournures : Fable)

Thème : [15-la-plume-du-moteur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Spec.** `specs/plume-du-moteur.md` §2, §3 et §13 c · ADR 0198.

**Objectif.** Le combat garde ses phrases d'origine (« touche (17 contre CA 15), 8 dégâts tranchants »). Une fois le ticket fait, la plume raconte le coup d'après ce que le moteur sait : l'arme, le type de dégâts, la marge du jet, la part de points de vie perdue, l'état de la cible, et les chiffres restent dessous.

**À faire.**
- Les faits de combat passent au fait typé (V4-303) : attaque, sort, sauvegarde, déplacement, réaction, état posé ou levé, chute à 0, mort, fuite, reddition.
- Les conditions utiles aux tournures : raté de peu ou de loin (marge), coup léger, sérieux ou terrible (part des points de vie), coup critique, cible déjà blessée, arme et type de dégâts, bouclier ou armure qui arrête le coup quand la marge le dit.
- Un tour de PNJ banal se résume ; un coup qui change le combat se raconte (plan, V4-306).
- La mort et la chute d'un compagnon ont leurs tournures propres, selon les réglages de contenu de la partie.
- Aucun détail d'anatomie n'est inventé hors des réglages : la plume dit « au flanc » seulement si une table de V4-307 le déduit du type d'arme et de la marge.

**Sous-tâches Haiku** : relever les sortes de faits de combat et leur nombre de tournures.

**Critères d'acceptation**
- [x] Un raté d'un point et un raté de dix ne se lisent pas pareil (test).
- [x] Le total du jet, la CA et les dégâts restent lisibles sous le texte (test).
- [x] Un combat de dix rounds au banc ne redit aucune phrase tant qu'une autre convient.

**Dépend de.** V4-303, V4-304, V4-305, V4-306.

**Ce qui a été fait** (30 décembre 2026).
- **Les faits.** Dix sortes (`src/i18n/plume/faits/combatFr.ts`) : coup, points de vie, état, sauvegarde contre un sort, approche, quelqu'un se relève, tient bon, fuit, se rend, fin du combat. Coups du personnage et des PNJ, sorts des deux côtés, attaques d'opportunité et coups repris après une réaction les écrivent. Le service compose toujours sa ligne de chiffres : elle devient la phrase du fait, et rien n'a changé dessous.
- **Les tournures.** `src/i18n/plume/combatFr.ts` et un petit lexique d'armes et de créatures. Elles se choisissent d'après la marge, la part des points de vie, l'arme, le type de dégâts, le coup critique, la cible déjà blessée, et ce qui a arrêté le coup (abri, bouclier, armure) quand le total le prouve. Aucune partie du corps n'est nommée. Le sang ne se montre qu'au réglage de violence crue, sur une créature de chair.
- **Le plan.** Trois phrases par tour au plus, à la personne du récit. Une chute, une mort, une fuite et ce qui arrive au personnage passent avant les coups ordinaires ; les coups manqués d'une troupe se comptent.
- **Où ça se lit.** Sous le jet du tour, dans le fil, comme la scène. Un tour coupé par une réaction se raconte en deux fois, sous le même jet. Un récit d'IA le remplace. Coût : par geste ou tour de combat, une lecture bornée (trente événements), une des réglages, un événement écrit.
- **Au banc.** `npm run plume:banc` joue aussi trente combats de dix rounds : 900 phrases, 33 relues au mot près à moins de vingt rounds ; aucune dans un même combat, sur vingt graines. Les situations sous leur cible sont listées pour V4-314.

**Limites.** Un combattant au pluriel (« des rats ») garde sa seule ligne de chiffres. Les coups échangés entre compagnons et PNJ hors du tour solo ne sont pas typés, ni la table avec MJ humain, qui n'affiche pas de récit du moteur. À lire en vraie partie avec les autres essais de fin de backlog.
