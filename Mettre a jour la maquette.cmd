@echo off
rem Met a jour la maquette 3D du site a partir du schematic Litematica.
rem Double-clic : prend "Warp Cash.litematic" dans le dossier schematics de Litematica.
rem Ou glisser un fichier .litematic sur ce fichier pour en utiliser un autre.
chcp 65001 >nul
cd /d "%~dp0"
set PYTHONIOENCODING=utf-8
echo.
echo === Mise a jour de la maquette 3D du Warp Cash ===
echo.
python -I outils\maquette.py %*
if errorlevel 1 goto erreur
python -I outils\construire.py >nul
if errorlevel 1 goto erreur

echo.
for /f %%b in ('git branch --show-current') do set BRANCHE=%%b
if not "%BRANCHE%"=="main" (
  echo La maquette est a jour en local ^(branche %BRANCHE%^). Publication en ligne non proposee hors de la branche main.
  goto fin
)
git status --short maquette | findstr . >nul
if errorlevel 1 (
  echo Rien n'a change dans la maquette : rien a publier.
  goto fin
)
choice /c ON /m "Publier la nouvelle maquette sur le site maintenant"
if errorlevel 2 goto fin
git add maquette
git commit -m "Maquette 3D : mise a jour depuis le schematic"
git pull --rebase
git push
if errorlevel 1 goto erreur
echo.
echo Publie. Le site se met a jour d'ici une a deux minutes.
goto fin

:erreur
echo.
echo Une erreur est survenue : lis le message ci-dessus.
:fin
echo.
pause
