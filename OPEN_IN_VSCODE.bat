@echo off
title Open Women's Wear in VS Code
where code >nul 2>nul
if %errorlevel% neq 0 (
  echo VS Code CLI 'code' was not found in PATH.
  echo Please open this folder manually in Visual Studio Code.
  pause
  exit /b 1
)
code .
