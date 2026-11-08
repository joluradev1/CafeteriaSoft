@echo off
:: ======================================================================================
:: VentasSoft - Desinstalador de Tarea Automatica de Arranque del Backend
-- Ejecutar como Administrador
:: ======================================================================================

title Desinstalar Arranque Automatico VentasSoft
echo Desinstalando tarea automatica...

schtasks /delete /tn "VentasSoft_Backend_AutoStart" /f

if %ERRORLEVEL% equ 0 (
    echo [OK] Tarea de arranque eliminada correctamente.
) else (
    echo [INFO] La tarea no existia o ya habia sido eliminada.
)

pause
