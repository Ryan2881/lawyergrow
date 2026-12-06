@echo off
setlocal

set "PGBIN=%LOCALAPPDATA%\Programs\pgsql\bin"
set "PGDATA=%LOCALAPPDATA%\Programs\pgsql\data"

if not exist "%PGBIN%\pg_ctl.exe" (
  echo [ERROR] Local PostgreSQL not found: %PGBIN%
  exit /b 1
)

"%PGBIN%\pg_ctl.exe" -D "%PGDATA%" status >nul 2>&1
if %errorlevel% neq 0 (
  echo [OK] PostgreSQL is not running.
  exit /b 0
)

"%PGBIN%\pg_ctl.exe" -D "%PGDATA%" -m fast -w stop
if %errorlevel% neq 0 (
  echo [ERROR] PostgreSQL failed to stop.
  exit /b 1
)

echo [OK] PostgreSQL stopped.
exit /b 0