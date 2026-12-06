@echo off
setlocal

set "PGBIN=%LOCALAPPDATA%\Programs\pgsql\bin"
set "PGDATA=%LOCALAPPDATA%\Programs\pgsql\data"
set "PGLOGDIR=%LOCALAPPDATA%\Programs\pgsql\log"
set "PGLOG=%PGLOGDIR%\postgresql.log"

if not exist "%PGBIN%\pg_ctl.exe" (
  echo [ERROR] Local PostgreSQL not found: %PGBIN%
  exit /b 1
)

if not exist "%PGDATA%\PG_VERSION" (
  echo [ERROR] Database not initialized: %PGDATA%
  exit /b 1
)

"%PGBIN%\pg_ctl.exe" -D "%PGDATA%" status >nul 2>&1
if %errorlevel%==0 (
  echo [OK] PostgreSQL already running.
  exit /b 0
)

if not exist "%PGLOGDIR%" mkdir "%PGLOGDIR%"

"%PGBIN%\pg_ctl.exe" -D "%PGDATA%" -l "%PGLOG%" -o "-h 127.0.0.1 -p 5432" -w start
if %errorlevel% neq 0 (
  echo [ERROR] PostgreSQL failed to start. See log: %PGLOG%
  exit /b 1
)

echo [OK] PostgreSQL started at 127.0.0.1:5432
exit /b 0