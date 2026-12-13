@echo off
title Serveur Holographique Miku
cd /d "%~dp0"

:: Autorise l'acces reseau local (telephone) et le navigateur (CORS) pour Ollama
set OLLAMA_HOST=0.0.0.0
set OLLAMA_ORIGINS=*

:: Lance Ollama en arriere-plan uniquement s'il ne tourne pas deja
tasklist /FI "IMAGENAME eq ollama.exe" 2>NUL | find /I /N "ollama.exe">NUL
if "%ERRORLEVEL%"=="1" (
    start "" /B ollama serve
    timeout /t 2 /nobreak >NUL
)

py serveur_miku.py
pause
