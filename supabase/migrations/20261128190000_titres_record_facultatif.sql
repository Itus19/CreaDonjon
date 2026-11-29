-- V3.2-99 : le record de dégâts devient une partie facultative du titre de
-- l'action préférée. Sans jet de dégâts enregistré, l'accueil et l'écran de
-- fin affichaient « record : {record} dégâts ». Les crochets font disparaître
-- la partie entière quand {record} manque (renderTemplate, src/core/stats).
--
-- Seuls les paliers encore au texte d'origine changent : un texte retouché
-- à la main dans l'éditeur des titres reste tel quel.

update player_title_tiers
   set template = '{action}, ×{fois}[ ; record : {record} dégâts]',
       updated_at = now()
 where family = 'favorite_action'
   and template = '{action}, ×{fois} ; record : {record} dégâts';
