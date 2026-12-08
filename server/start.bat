@echo off
REM ============================================================
REM  AI Portfolio backend: starts Ollama, the Node server and
REM  the Cloudflare Tunnel. Safe to run more than once.
REM ============================================================
if "%~1"=="server" goto server
if "%~1"=="tunnel" goto tunnel

title AI Portfolio - starter
cd /d "%~dp0"

if not exist ".env" (
  echo [ERROR] server\.env is missing. Copy .env.example to .env and set ADMIN_PASSWORD.
  pause
  exit /b 1
)
if not exist "node_modules" (
  echo Installing server packages...
  call npm install --omit=dev
)

REM ---- 1. Ollama ----
curl -s -o nul http://localhost:11434/api/tags
if errorlevel 1 (
  echo Starting Ollama...
  start "Ollama" /min ollama serve
)
echo Waiting for Ollama...
:waitollama
curl -s -o nul http://localhost:11434/api/tags
if errorlevel 1 (
  timeout /t 2 /nobreak >nul
  goto waitollama
)
echo Ollama is running.

REM Load the model into the GPU now, so the first visitor doesn't wait a minute.
start "" /b curl -s -o nul http://localhost:11434/api/generate -d "{\"model\":\"llama3.1\",\"keep_alive\":\"30m\"}"

REM ---- 2. Node server ----
curl -s -o nul http://127.0.0.1:3001/health
if errorlevel 1 (
  echo Starting backend server...
  start "AI Portfolio - server" /min "%~f0" server
) else (
  echo Backend server is already running.
)

REM ---- 3. Cloudflare Tunnel ----
call :findcloudflared
if not defined CLOUDFLARED (
  echo [WARNING] cloudflared is not installed, so the site can't reach this PC yet.
) else if not exist "%USERPROFILE%\.cloudflared\config.yml" (
  echo [WARNING] %USERPROFILE%\.cloudflared\config.yml is missing. Set up the tunnel first.
) else (
  tasklist /fi "imagename eq cloudflared.exe" | find /i "cloudflared.exe" >nul
  if errorlevel 1 (
    echo Starting Cloudflare Tunnel...
    start "AI Portfolio - tunnel" /min "%~f0" tunnel
  ) else (
    echo Cloudflare Tunnel is already running.
  )
)

echo.
echo All started. This window closes in 10 seconds.
timeout /t 10 >nul
exit /b 0

REM ---- Keeps the server running: restarts it if it crashes ----
:server
title AI Portfolio - server
cd /d "%~dp0"
:serverloop
node server.js
echo Server stopped. Restarting in 5 seconds... (close this window to stop it)
timeout /t 5 /nobreak >nul
goto serverloop

REM ---- Keeps the tunnel running: restarts it if it stops ----
:tunnel
title AI Portfolio - tunnel
call :findcloudflared
:tunnelloop
"%CLOUDFLARED%" tunnel --config "%USERPROFILE%\.cloudflared\config.yml" run
echo Tunnel stopped. Restarting in 5 seconds... (close this window to stop it)
timeout /t 5 /nobreak >nul
goto tunnelloop

REM ---- Finds cloudflared.exe (own folder first, then PATH) ----
:findcloudflared
set "CLOUDFLARED="
if exist "%LOCALAPPDATA%\Programs\cloudflared\cloudflared.exe" (
  set "CLOUDFLARED=%LOCALAPPDATA%\Programs\cloudflared\cloudflared.exe"
  exit /b 0
)
for /f "delims=" %%i in ('where cloudflared 2^>nul') do (
  set "CLOUDFLARED=%%i"
  exit /b 0
)
exit /b 0
