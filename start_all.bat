@echo off
title LinkedAI Platform Launcher
echo ========================================================
echo   Launching LinkedAI (Client + Server)
echo   - Client: Vite + React (http://localhost:5173)
echo   - Server: Node.js + Playwright + Gemini AI Server
echo ========================================================

start "LinkedAI React Client" cmd /k "cd /d "%~dp0client" && npm run dev"
timeout /t 2 /nobreak > nul
start "LinkedAI Server" cmd /k "cd /d "%~dp0server" && node server.js"

echo Both processes launched in separate windows!
echo Open your browser at: http://localhost:5173
pause
