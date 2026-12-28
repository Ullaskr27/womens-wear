@echo off
title Women's Wear - Local Server
echo ============================================
echo   Women's Wear Boutique Catalogue & Admin
echo   Elegance in Every Thread
echo ============================================
echo.
if not exist node_modules (
  echo Installing dependencies...
  call npm install
)
echo Starting development server on http://localhost:3000 ...
start http://localhost:3000
call npm run dev
pause
