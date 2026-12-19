@echo off
setlocal
title Universal Video Making Tool
cd /d "%~dp0"

echo.
echo  ==========================================
echo    Universal Video Making Tool
echo  ==========================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo  Node.js was not found. Install Node.js 20 or newer from https://nodejs.org/ and run start.bat again.
  start "" "https://nodejs.org/en/download"
  pause
  exit /b 1
)

node -e "process.exit(parseInt(process.versions.node)>=20?0:1)"
if errorlevel 1 (
  echo  Your Node.js is too old. Please install Node.js 20 or newer from https://nodejs.org/
  pause
  exit /b 1
)

if not exist ".env.local" (
  echo  Creating .env.local from .env.example ...
  copy /y ".env.example" ".env.local" >nul
)

if not exist "node_modules\next" (
  echo  Installing dependencies - first run only, this can take a few minutes ...
  call npm install --no-fund --no-audit
  if errorlevel 1 (
    echo  npm install failed. Check your internet connection and try again.
    pause
    exit /b 1
  )
)

if not exist "public\music\ambient.wav" call node scripts\setup-assets.mjs
if not exist "public\fonts\inter-latin-400-normal.woff2" call node scripts\setup-assets.mjs

node scripts\needs-build.mjs
if errorlevel 1 goto build
goto run

:build
echo  Building the studio ...
call npx next build
if errorlevel 1 (
  echo  Build failed, starting in development mode instead.
  start "" "http://localhost:3000"
  call npx next dev -p 3000
  exit /b
)

:run
echo.
echo  Studio is starting on http://localhost:3000  (close this window to stop it)
echo.
start "" cmd /c "timeout /t 4 >nul & start http://localhost:3000"
call npx next start -p 3000
pause
