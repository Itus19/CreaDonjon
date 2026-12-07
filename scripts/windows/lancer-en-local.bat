@echo off
rem ==========================================================================
rem  CreaDonjon : mise a jour et lancement en local, d'un double-clic.
rem  Mode d'emploi : docs/LANCER-EN-LOCAL.md
rem  Ce script ne contient aucun secret et n'en ecrit aucun.
rem ==========================================================================
chcp 65001 >nul
setlocal EnableExtensions
title CreaDonjon - lancement en local

rem --- Adresse du depot et dossier de l'app ---------------------------------
set "DEPOT=https://github.com/Itus19/CreaDonjon.git"
set "BRANCHE=master"
set "PORT=3000"

rem Si le script est lance depuis scripts\windows dans le depot, on utilise ce depot.
if exist "%~dp0..\..\package.json" (
  for %%I in ("%~dp0..\..") do set "DOSSIER=%%~fI"
) else (
  set "DOSSIER=%USERPROFILE%\CreaDonjon"
)

echo.
echo === CreaDonjon : lancement en local ===
echo Dossier de l'app : %DOSSIER%
echo.

rem --- 1. Git et Node ----------------------------------------------------------
where git >nul 2>nul
if errorlevel 1 (
  echo [ERREUR] Git n'est pas installe.
  echo Installe-le depuis https://git-scm.com/download/win puis relance ce script.
  goto :fin
)
where node >nul 2>nul
if errorlevel 1 (
  echo [ERREUR] Node.js n'est pas installe.
  echo Installe la version LTS depuis https://nodejs.org puis relance ce script.
  goto :fin
)
where npm >nul 2>nul
if errorlevel 1 (
  echo [ERREUR] npm est introuvable. Reinstalle Node.js depuis https://nodejs.org
  goto :fin
)

rem --- 2. Recuperer ou mettre a jour le code ------------------------------------
if not exist "%DOSSIER%\.git" (
  echo Premiere installation : telechargement du depot...
  git clone "%DEPOT%" "%DOSSIER%"
  if errorlevel 1 (
    echo [ERREUR] Le telechargement a echoue. Verifie ta connexion et ton acces GitHub.
    goto :fin
  )
)
cd /d "%DOSSIER%"

git status --porcelain > "%TEMP%\creadonjon-status.txt"
for %%F in ("%TEMP%\creadonjon-status.txt") do set "TAILLE=%%~zF"
if not "%TAILLE%"=="0" (
  echo [ATTENTION] Le dossier contient des modifications locales non enregistrees :
  type "%TEMP%\creadonjon-status.txt"
  echo.
  echo Mise a jour annulee pour ne rien ecraser. Enregistre ^(commit^) ou annule
  echo ces modifications, puis relance ce script.
  goto :fin
)

echo Mise a jour du code ^(branche %BRANCHE%^)...
git fetch origin
if errorlevel 1 (
  echo [ERREUR] Impossible de joindre GitHub.
  goto :fin
)
git checkout %BRANCHE%
if errorlevel 1 (
  echo [ERREUR] Impossible de passer sur la branche %BRANCHE%.
  goto :fin
)
git pull --ff-only origin %BRANCHE%
if errorlevel 1 (
  echo [ERREUR] La mise a jour a echoue ^(historique local different de GitHub^).
  echo Demande de l'aide plutot que de forcer.
  goto :fin
)

rem --- 3. Dependances : npm install seulement si package-lock.json a change ------
set "EMPREINTE="
for /f "skip=1 delims=" %%H in ('certutil -hashfile package-lock.json SHA256') do (
  if not defined EMPREINTE set "EMPREINTE=%%H"
)
set "ANCIENNE="
if exist "node_modules\.creadonjon-lock" set /p ANCIENNE=<"node_modules\.creadonjon-lock"
if not exist "node_modules" set "ANCIENNE="
if not "%EMPREINTE%"=="%ANCIENNE%" (
  echo Installation des dependances ^(quelques minutes la premiere fois^)...
  call npm install
  if errorlevel 1 (
    echo [ERREUR] npm install a echoue.
    goto :fin
  )
  >"node_modules\.creadonjon-lock" echo %EMPREINTE%
) else (
  echo Dependances a jour.
)

rem --- 4. Fichier .env.local -----------------------------------------------------
if not exist ".env.local" (
  copy ".env.example" ".env.local" >nul
  echo.
  echo [A FAIRE] Le fichier .env.local vient d'etre cree a partir de .env.example.
  echo Il s'ouvre dans le Bloc-notes. Renseigne au minimum :
  echo    NEXT_PUBLIC_SUPABASE_URL
  echo    NEXT_PUBLIC_SUPABASE_ANON_KEY   ^(la cle publique sb_publishable_...^)
  echo Laisse AI_SECRETS_KEY vide. Enregistre, ferme, puis relance ce script.
  start "" notepad ".env.local"
  goto :fin
)
findstr /R /C:"^NEXT_PUBLIC_SUPABASE_URL=." ".env.local" >nul
if errorlevel 1 (
  echo [A FAIRE] NEXT_PUBLIC_SUPABASE_URL est vide dans .env.local.
  start "" notepad ".env.local"
  goto :fin
)
findstr /R /C:"^NEXT_PUBLIC_SUPABASE_ANON_KEY=." ".env.local" >nul
if errorlevel 1 (
  echo [A FAIRE] NEXT_PUBLIC_SUPABASE_ANON_KEY est vide dans .env.local.
  start "" notepad ".env.local"
  goto :fin
)

rem --- 5. LM Studio (avertissement seulement) ---------------------------------------
set "LM="
for %%P in (1234 1235) do (
  if not defined LM (
    curl.exe -s -m 3 -o nul http://127.0.0.1:%%P/v1/models
    if not errorlevel 1 set "LM=%%P"
  )
)
if defined LM (
  echo LM Studio repond sur le port %LM%.
  echo Dans Compte, l'adresse du fournisseur doit etre : http://127.0.0.1:%LM%/v1
  echo Pense a charger le modele avec un contexte de 32768.
) else (
  echo [ATTENTION] LM Studio ne repond ni sur 1234 ni sur 1235.
  echo Ouvre LM Studio, onglet Developpeur, demarre le serveur et charge le modele.
  echo L'app se lance quand meme.
)

rem --- 6. Lancement ----------------------------------------------------------------
netstat -ano | findstr /R /C:":%PORT% .*LISTENING" >nul
if not errorlevel 1 (
  echo.
  echo Le port %PORT% est deja utilise : l'app tourne peut-etre deja. Ouverture du navigateur.
  start "" http://localhost:%PORT%
  goto :fin
)

echo.
echo Demarrage de l'app. Le navigateur s'ouvre dans quelques secondes.
echo La premiere page est lente ^(compilation^). Ferme cette fenetre pour arreter l'app.
start "" cmd /c "timeout /t 8 /nobreak >nul & start http://localhost:%PORT%"
call npm run dev

:fin
echo.
pause
endlocal
