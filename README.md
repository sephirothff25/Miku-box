Miku-box v0.1.0-Alpha

Compagnon vocal sur mobile basé sur le personnage Hatsune Miku

Prévu pour fonctionner sur mobile android dans une holobox DIY (Non testé sur IOS, fichiers pour fabriquer la holobox en impression 3D dispo prochainement), fonctionne aussi sur PC
UNIQUEMENT EN FRANCAIS pour le moment

Installation ==> https://github.com/sephirothff25/gatebox-alpha/wiki/Installation

Testez la miku-box ==> https://sephirothff25.github.io/Miku-box/ (fonctions restreintes)

Principales fonctions supportées
- Recherches wikipedia
- Lance de la musique sur youtube ou des services gratuits
- Météo
- Contrôle domotique (phillips hue, PS5, tv Samsung, logiciels PC)
- ...

La miku-box est prévue pour fonctionner dans une box holographique, l'image est donc à l'envers, si vous souhaitez l'utiliser sur un écran standard, modifiez le fichier style.css, dans #stage remplacez "transform: scaleY(-1);" par "transform: none;"

...
+
#stage {
+
  position: fixed; inset: 0;
  +
  transform: scaleY(-1); /* Modifier cette ligne selon vos besoin */
  +
  transform-origin: center;
  +
}
+
...


Contrôle à la voix:

1. Veille, Éclairage de la Capsule & Horloge

• Réveiller Miku : dire « Miku » (elle baisse le son de la musique à 10 % pendant 10 secondes et attend votre ordre).
• Mode Nuit : « Miku, mode nuit », « Va dormir » (éclairage doux tamisé, affichage de l'horloge orbitale 3D au sol, posture endormie et lumières Hue en blanc chaud 20 %).
• Bonne nuit (extinction complète) : « Miku, bonne nuit » (coupe la musique, éteint toutes les lumières Philips Hue et passe en veille).
• Mode Jour : « Miku, mode jour », « Réveille-toi » (retour de la lumière normale et lumières Hue en blanc neutre 80 %).
• Heure & Date : « Quelle heure est-il ? », « Quel jour sommes-nous ? », « Quelle date ? ».

2. Musique, Radio & YouTube (via relais local)

• Lancer une musique / chanson : « Miku, joue [titre/artiste] », « Mets [chanson] », « Lance [musique] », « Écoute [artiste] » (cherche sur Audius puis bascule automatiquement sur YouTube via votre relais audio local).
• Forcer YouTube : « Miku, mets [titre] sur YouTube », « Joue [vidéo] YouTube ».
• Écouter la radio : « Miku, mets la radio [nom de la station] » (ex. FIP, NRJ, France Inter, Skyrock, etc. — si aucun nom n'est précisé, elle lance FIP).
• Contrôle de lecture :
	• « Stop », « Arrête », « Arrête la musique », « Coupe la musique », « Coupe YouTube ».
	• « Pause », « Mets en pause ».
	• « Reprends », « Lecture », « Play », « Reprends la musique ».
	• « Suivant », « Morceau suivant », « Vidéo suivante ».

3. Domotique : Lampes Philips Hue

• Allumer / Éteindre :
	• « Miku, allume la lumière », « Allume [nom de la pièce/lampe] », « Allume tout ».
	• « Miku, éteins la lumière », « Éteins tout », « Coupe la lumière [pièce] ».
• Changer la couleur : « Miku, mets la lumière en bleu / rouge / vert / jaune / orange / violet / rose / cyan / turquoise / couleur Miku ».
• Température de blanc : « Lumière blanc chaud / tamisée / lecture », « Blanc froid / jour », « Blanc / normale ».
• Régler l'intensité : « Mets la lumière à [0 à 100] % », « Lumière au maximum / à fond », « Au minimum », « À moitié ».
(Toutes ces commandes acceptent un nom de pièce ou de lampe à la fin, par exemple : « Mets le salon en bleu à 50 % »).

4. TV Samsung & PlayStation 5

• Télévision Samsung :
	• « Miku, allume la télé » (via Wake-on-LAN).
	• « Miku, éteins la télé » (ou coupe / mets en veille la TV).
	• « Monte le son de la télé » / « Augmente le volume de la TV » (+3 crans).
	• « Baisse le son de la télé » / « Diminue le volume de la TV » (-3 crans).
	• « Coupe le son de la télé » / « Mets la TV en muet / mute ».
• PlayStation 5 :
	• « Miku, allume la PS5 » (ou la PlayStation / la console).
	• « Miku, éteins la PS5 » / « Mets la PS5 en veille ».

5. Contrôle des Logiciels PC (Liste blanche whitelist.json)

• Ouvrir un logiciel : « Miku, ouvre Steam / Discord / la Calculatrice / le Gestionnaire des tâches / Word / Excel » (et tout autre logiciel que vous ajoutez dans whitelist.json).
• Fermer un logiciel : « Miku, ferme Steam », « Quitte Discord », « Coupe Excel ».

6. Mémoire Permanente & Intelligence Artificielle (Ollama)

• Enregistrer un souvenir manuellement : « Miku, retiens que [information] », « Note que... », « Souviens-toi que... », « Enregistre que... ».
• Consulter sa mémoire : « Miku, qu'est-ce que tu sais sur moi ? », « Lis ta mémoire ».
• Effacer sa mémoire : « Miku, efface ta mémoire », « Oublie notre conversation », « Réinitialise ta mémoire ».
• Discussion libre : Toute autre phrase (blagues, questions, conseils, discussion quotidienne) est transmise automatiquement à Ollama (qwen2.5:3b) avec animation faciale et corporelle adaptée à son humeur ([JOIE], [PENSE], [SURPRISE], [CLIN], [FIERE], etc.).

7. Météo, Wikipédia & Calculatrice

• Météo actuelle et prévisions : « Miku, quelle météo à [ville] ? », « Quel temps fait-il à [ville] ? », « Météo demain à [ville] », « Quel temps fera-t-il après-demain à [ville] ? ».
• Recherche Wikipédia : « Miku, c'est quoi [sujet] ? », « Qui est [personne] ? », « Explique [concept] », « Définition de [mot] », « Parle-moi de [sujet] ».
• Calcul mental : « Miku, combien font [nombre] plus / moins / fois / divisé par [nombre] ? », « Calcule... ».

8. Interactions Tactiles (hors boîtier)

• 1 tap sur Miku : déclenche aléatoirement une de ses animations (coucou, saut de joie, clin d'œil, mains sur les hanches, révérence, mèche de cheveux, pas de danse, rire).
• Double tap sur l'écran : bascule en mode plein écran épuré sans boutons.


