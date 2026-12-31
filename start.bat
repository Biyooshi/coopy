@echo off
chcp 65001 >nul
title Coopy - Cooperation Copywriting (server lokal)
cd /d "%~dp0"
curl.exe -s http://127.0.0.1:4173/api/health | findstr /C:"Coopy" >nul
if not errorlevel 1 goto OPENBROWSER
echo.
echo   Coopy - membuka http://127.0.0.1:4173
echo   Tutup jendela ini untuk menghentikan server.
echo.
start "" /b timeout /t 2 /nobreak >nul
start "" http://127.0.0.1:4173
node server.js
pause
exit /b
:OPENBROWSER
echo Coopy sudah berjalan. Membuka browser...
start "" http://127.0.0.1:4173
exit /b
