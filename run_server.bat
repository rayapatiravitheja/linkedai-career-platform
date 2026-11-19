@echo off
title LinkedAI Server
echo ========================================================
echo   Starting LinkedAI Server (Node.js + Playwright + Gemini)
echo ========================================================
cd /d "%~dp0server"
node server.js
pause

