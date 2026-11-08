@echo off
:: ======================================================================================
:: VentasSoft - Instalador de Tarea Automatica de Arranque del Servidor Backend
-- Ejecutar como Administrador en el Servidor
:: ======================================================================================

setlocal enabledelayedexpansion
title Instalador Servicio Backend VentasSoft

echo ======================================================================
echo    INSTALANDO ARRANQUE AUTOMATICO DEL SERVIDOR (VENTASSOFT BACKEND)
echo ======================================================================
echo.

:: Detectar ruta del proyecto actual
set "PROJECT_DIR=%~dp0.."
pushd "%PROJECT_DIR%"
set "PROJECT_DIR=%CD%"
popd

echo Ruta del proyecto detectada: "%PROJECT_DIR%"
echo.

:: Comprobar si Node.js esta instalado
where node >nul 2>nul
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Node.js no fue encontrado en el PATH del sistema.
    echo Asegurese de que Node.js este instalado en el servidor.
    pause
    exit /b 1
)

:: Crear script de inicio bat silencioso
set "LAUNCHER=%PROJECT_DIR%\iniciar_servidor_backend.bat"
(
    echo @echo off
    echo cd /d "%PROJECT_DIR%"
    echo :: Espera de 15 segundos para asegurar que SQL Server este listo
    echo timeout /t 15 /nobreak ^>nul
    echo :LOOP
    echo node dist/index.js
    echo :: Si se cierra o cae, espera 5 segundos y vuelve a arrancar
    echo timeout /t 5 /nobreak ^>nul
    echo goto LOOP
) > "%LAUNCHER%"

echo [OK] Creado script de arranque resiliente: "%LAUNCHER%"

:: Eliminar tarea previa si existe
schtasks /delete /tn "VentasSoft_Backend_AutoStart" /f >nul 2>nul

:: Crear tarea programada en Windows que arranca AL INICIAR EL SISTEMA (sin requerir login)
schtasks /create /tn "VentasSoft_Backend_AutoStart" ^
    /tr "\"%LAUNCHER%\"" ^
    /sc onstart ^
    /ru "SYSTEM" ^
    /rl highest ^
    /f

if %ERRORLEVEL% equ 0 (
    echo.
    echo ======================================================================
    echo   [EXITO] Tarea de arranque automatico instalada correctamente.
    echo ======================================================================
    echo  - Arranca automaticamente al encender el equipo (en el boot).
    echo  - NO requiere que ningun usuario inicie sesion en Windows.
    echo  - Espera a que SQL Server este listo e inicia el Backend en el puerto 4000.
    echo  - Si el backend se cae o termina, se reinicia solo automaticamente.
    echo ======================================================================
) else (
    echo [ERROR] No se pudo crear la tarea programada. Asegurese de ejecutar este archivo como Administrador.
)

echo.
pause
