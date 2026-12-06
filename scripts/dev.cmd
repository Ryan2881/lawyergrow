@echo off
setlocal

set "NODEDIR=%LOCALAPPDATA%\Programs\node-v24.22.2-win-x64"
if exist "%NODEDIR%\node.exe" set "PATH=%NODEDIR%;%PATH%"

cd /d "%~dp0.."

call "%~dp0db-start.cmd"
if %errorlevel% neq 0 (
  echo [ERROR] Please fix the local database startup issue first.
  pause
  exit /b 1
)

echo [OK] Starting Next.js dev server: http://localhost:3000
call npm run dev

pause