# Déployer la version test sur Render

1. **GitHub** : créez un dépôt privé et envoyez-y le contenu de ce dossier (Dockerfile et render.yaml à la racine du dépôt).
       git init && git add . && git commit -m "recensement" 
       git branch -M main && git remote add origin https://github.com/VOTRE_COMPTE/recensement.git && git push -u origin main
2. **Render** : tableau de bord → New → **Blueprint** → autorisez GitHub → choisissez le dépôt → Apply.
3. Render demande deux valeurs :
   - `ADMIN_PASSWORD` : mot de passe du compte `admin` (obligatoire)
   - `TEST_AGENT_PASSWORD` : mot de passe du compte `agent1` (facultatif, pour tester côté agent)
   - `ANTHROPIC_API_KEY` : clé de lecture des fiches manuscrites (facultative, mais sans elle les rubriques écrites à la main ne sont pas pré-remplies)
4. Attendez la fin du build (5 à 10 minutes la première fois), puis ouvrez le lien `https://recensement-grace-de-dieu.onrender.com` (le nom exact est affiché par Render).
5. Sur Android : Chrome → menu → « Installer l'application ».

## À savoir (plan gratuit)
- Mise en veille après 15 min sans visite : le premier accès suivant prend environ une minute.
- **Toutes les fiches et photos sont effacées** à la mise en veille et à chaque redéploiement. Les comptes `admin` et `agent1` sont recréés automatiquement.
- Pour conserver les données : plan `starter` + bloc `disk` décommenté dans render.yaml.
- Ajoutez vos images dans `static/assets/` (logo.png, cachet.png, signature_president.png, photo_president.png, plan.png) avant de pousser sur GitHub.
