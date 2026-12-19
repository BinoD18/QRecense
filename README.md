# Recensement des copropriétaires – Quartier La Grâce de Dieu (PWA Python)

## Installation
    pip install -r requirements.txt
    sudo apt install tesseract-ocr tesseract-ocr-fra   # pour le scan (Windows : installeur UB-Mannheim)
    python app.py          # http://localhost:5000

Sur téléphone : ouvrez l'adresse, menu du navigateur → « Ajouter à l'écran d'accueil ».
La caméra et le GPS exigent HTTPS (ou localhost) : en production, placez l'app derrière Nginx + certificat, ou utilisez `ngrok http 5000` pour tester.

## Éléments graphiques (dossier static/assets/)
| Fichier | Rôle |
|---|---|
| logo.png | image en haut à gauche de l'attestation |
| photo_president.png | photo par défaut si l'attributaire n'en a pas |
| cachet.png | cachet rond (PNG transparent) |
| signature_president.png | signature du Président Fondateur (PNG transparent) |
| plan.png | plan de lotissement superposé sur la carte (ajuster les coins dans app.js) |
| icon-512.png | icône de l'application |

## Fonctions
- Registre en ligne avec recherche (nom, CNI, lot, îlot) + export PDF au format du registre papier.
- Inscription : formulaire, photo (caméra), signature au doigt, GPS de la parcelle → attestation PDF générée.
- Scan des anciennes fiches : photo de l'attestation → OCR → champs pré-remplis à vérifier ; l'image originale est archivée.
- Carte : parcelles géolocalisées sur OpenStreetMap + superposition du plan de lotissement.
- PWA : installable, pages déjà visitées consultables hors connexion.

## Comptes
Au premier démarrage, un compte `admin` est créé avec le mot de passe de la variable `ADMIN_PASSWORD` (sinon `changez-moi` : changez-le tout de suite dans « Agents »).
- **Administrateur** : tout, plus création/désactivation des agents, impression du registre, suppression de fiches.
- **Agent** : inscrire, scanner, consulter les fiches et la carte. Chaque fiche garde le nom de l'agent qui l'a saisie.

## Hors connexion
Ouvrez au moins une fois Registre, Inscrire et Carte avec du réseau pour que l'appareil les garde.
Sans réseau, « Enregistrer » garde la fiche (photo + signature + GPS) sur le téléphone ; un bouton jaune « n en attente · Envoyer » apparaît.
L'envoi se fait tout seul au retour du réseau, sans doublon. La session reste ouverte 30 jours.
Limites : le scan OCR et la génération du PDF demandent le réseau ; le fond de carte n'est visible que pour les zones déjà affichées.

## Vérification par CNI ou permis
- Le formulaire demande le type de pièce (CNI ou permis de conduire), son numéro et les photos recto/verso.
- Le numéro est normalisé : « CI 0012-34567 » et « ci001234567 » correspondent à la même pièce.
- Dès qu'on saisit un numéro déjà connu, un avertissement liste les lots de cette personne, pour repérer les doubles attributions.
- Page « Vérifier une pièce » : on tape le numéro ou on photographie la carte (lecture OCR) et on voit tous les lots liés.
- Sur la fiche, l'agent marque « pièce vérifiée » après avoir comparé l'original. Son nom et la date sont enregistrés, et un ✓ apparaît dans le registre.
- Chaque attestation PDF porte un QR code. Il ouvre une page publique qui confirme si l'attestation est authentique, avec le minimum d'informations.

## Test en ligne

### Option A — Render (lien public https://….onrender.com)
1. Mettez le dossier sur GitHub (dépôt privé conseillé).
2. Sur render.com : New → Blueprint → choisissez le dépôt. Render lit `render.yaml` et construit le Dockerfile (Tesseract inclus).
3. Saisissez `ADMIN_PASSWORD` quand Render le demande.
- Plan gratuit : mise en veille après 15 min sans visite (≈1 min pour se réveiller) et **toutes les fiches et photos sont effacées** à chaque mise en veille ou redéploiement. Bien pour une démonstration, pas pour une vraie collecte.
- Pilote réel : plan `starter` + bloc `disk` décommenté dans `render.yaml` → données conservées dans /var/data.

### Option B — Votre ordinateur + tunnel HTTPS (gratuit, données conservées)
    python app.py
    cloudflared tunnel --url http://localhost:5000      # ou : ngrok http 5000
Le tunnel donne une adresse https publique : les agents l'ouvrent sur leur téléphone, la caméra et le GPS fonctionnent.
L'ordinateur doit rester allumé et connecté. Les données restent dans `data/` : sauvegardez ce dossier.

## Android, tablette et GPS
- Téléphone (< 760 px) : menu fixé en bas de l'écran, registre en cartes, champs de 48 px. Tablette : formulaire sur deux colonnes, tableau complet. Portrait et paysage.
- Android (Chrome) : bouton « Installer l'app » dans le menu, ou « Ajouter à l'écran d'accueil ». Raccourcis par appui long sur l'icône : Inscrire, Scanner, Carte.
- GPS : « Capturer la position » prend des relevés pendant 25 s au plus (arrêt dès ±5 m). La position retenue est la moyenne pondérée des meilleurs relevés, et la précision (± m) est enregistrée avec la fiche.
- Vue satellite pour ajuster le repère à la main (glisser ou toucher). La précision est alors notée « manuel ».
- Pour un bon signal : sortir à ciel ouvert, rester immobile, activer la localisation en « haute précision » dans Android.

## Cache GPS, conflits de données, validation
- **Cache GPS** : à l'ouverture du formulaire, le GPS se préchauffe 45 s. Le bouton « Capturer » réutilise les relevés récents (moins de 90 s, sans déplacement de plus de 25 m) et peut répondre aussitôt. La dernière position est mémorisée pour centrer la carte, jamais pour remplir une fiche. Les tuiles de carte vues sont gardées (limite ≈ 700) et le bouton « Télécharger cette zone hors ligne » de la page Carte les précharge.
- **Conflits** : un lot déjà attribué est signalé à la saisie, sans bloquer (une fiche venue du terrain n'est jamais perdue). Les paires en conflit apparaissent dans « Conflits » (administrateur), avec le badge ⚠ dans le registre. L'administrateur peut valider une copropriété voulue. Les fiches sont modifiables : si deux agents modifient la même fiche, les champs touchés par un seul sont fusionnés, les champs en désaccord se choisissent un par un. Chaque création et modification est tracée dans l'historique de la fiche.
- **Validation** (navigateur et serveur) : noms en lettres, date de naissance réelle et majorité, lieu de naissance, CNI (8-15 caractères, 6 chiffres minimum) ou permis (6-15), téléphone à 10 chiffres, dimension > 0, délai 1-60 mois, GPS dans la zone d'Abidjan, photo et signature requises (sauf anciennes fiches scannées). Une fiche hors connexion refusée par le serveur reste sur le téléphone avec un lien « Corriger ».

## Scan des fiches papier (deux modèles)
Modèles reconnus : « FICHE D'ATTRIBUTION » (ancien, Site La Grâce de Dieu) et « ATTESTATION PROVISOIRE » (récent).
- Les valeurs sont écrites à la main. Tesseract ne sait pas lire l'écriture manuscrite : la lecture se fait par l'IA de vision d'Anthropic.
  Définissez `ANTHROPIC_API_KEY` (clé créée sur console.anthropic.com) ; `CLAUDE_MODEL` est facultative (défaut : claude-sonnet-5-5).
- Sans clé, l'OCR ne remplit que les valeurs plausibles et laisse le reste vide : l'agent recopie en s'aidant de la loupe.
- Rubriques lues : lot(s), dimension, îlot, nom, prénom(s), date et lieu de naissance, CNI, adresse, plusieurs numéros de téléphone, situation, observations (ex. « avec 3 enfants »), date d'attribution d'origine (reprise sur l'attestation PDF).
- Les champs douteux sont surlignés en jaune. Après « Enregistrer », l'écran revient au scan pour enchaîner les fiches.
- Confidentialité : avec la clé, la photo de la fiche (nom, CNI, téléphone) est envoyée à l'API d'Anthropic pour être lue. Informez les attributaires et vérifiez les règles de protection des données personnelles applicables (en Côte d'Ivoire : ARTCI).
