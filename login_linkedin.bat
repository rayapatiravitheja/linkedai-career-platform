@echo off
title LinkedAI — LinkedIn Login Helper
echo ========================================================
echo   Launching Google Chrome for LinkedIn Authentication...
echo ========================================================
echo.
echo 1. Google Chrome will open to linkedin.com/login.
echo 2. Sign in to your account and complete any OTP / 2FA.
echo 3. Once you reach your LinkedIn feed, this window will
echo    automatically save your session cookies and close!
echo.
cd /d "%~dp0server"
npm run auth
pause

