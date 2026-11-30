@echo off
chcp 65001 >nul
title DER - base de PRUEBAS (XAMPP)
cd /d "%~dp0backend"

rem ---- 0) Elige la base de datos: copia .env.xampp encima de .env ----
if not exist ".env.xampp" (
  echo.
  echo  No encuentro backend\.env.xampp. Crealo primero: copia de .env con los datos de XAMPP.
  pause
  exit /b
)
copy /y ".env.xampp" ".env" >nul
echo  Base de datos: PRUEBAS (XAMPP) - no afecta la pagina de internet

rem ---- 1) MySQL: si no esta encendido, intenta encender el de XAMPP ----
netstat -an | findstr /R /C:":3306  *0\.0\.0\.0:0" /C:":3306  *\[::\]:0" >nul
if errorlevel 1 (
  if exist "C:\xampp\mysql_start.bat" (
    echo Encendiendo MySQL de XAMPP...
    start "MySQL (XAMPP) - no cierres esta ventana" /min "C:\xampp\mysql_start.bat"
    ping -n 7 127.0.0.1 >nul
  ) else (
    echo.
    echo  MySQL no esta encendido. Abre XAMPP, pulsa Start en MySQL
    echo  y luego presiona una tecla aqui para continuar.
    pause >nul
  )
)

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
