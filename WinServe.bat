@echo off
title WinServe — One-Click Deploy
echo.
echo   Starting WinServe deployment...
echo.
powershell -ExecutionPolicy Bypass -File "%~dp0deploy.ps1"
pause
