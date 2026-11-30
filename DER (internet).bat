@echo off
chcp 65001 >nul
title DER - base de INTERNET (TiDB)
cd /d "%~dp0backend"

rem ---- 0) Elige la base de datos: copia .env.tidb encima de .env ----
if not exist ".env.tidb" (
  echo.
  echo  No encuentro backend\.env.tidb. Crealo primero: copia de .env con los datos de TiDB.
  pause
  exit /b
)
copy /y ".env.tidb" ".env" >nul
echo  Base de datos: INTERNET (TiDB Cloud) - los cambios se ven en der-motos.onrender.com

rem ---- 2) Si DER ya esta corriendo, solo abre el navegador ----
netstat -an | findstr /R /C:":3000  *0\.0\.0\.0:0" /C:":3000  *\[::\]:0" >nul
if not errorlevel 1 (
  echo.
  echo  DER ya estaba encendido. Si estaba con la otra base de datos, cierra su ventana
  echo  y vuelve a abrir este acceso directo.
  start "" http://localhost:3000
  ping -n 6 127.0.0.1 >nul
  exit /b
)

rem ---- 3) Enciende el servidor y abre el navegador cuando este listo ----
echo.
echo  Encendiendo DER... (para apagarlo, cierra esta ventana)
echo.
start "" /b cmd /c "ping -n 5 127.0.0.1 >nul & start http://localhost:3000"
call npm start
echo.
echo  El servidor se detuvo. Revisa el mensaje de arriba.
pause
