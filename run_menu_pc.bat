@echo off
cd /d "%~dp0"
title astraeus imgui (PC)
rem --- PC (flat / screen-space) build for Steam / desktop Unity IL2CPP games. ---
rem Edit TARGET to match your game's process. Examples: "Gorilla Tag", "Gorilla Tag.exe", or a PID.
set "TARGET=Gorilla Tag"
echo Make sure the game is already running, then this attaches to: %TARGET%
echo Press Insert (or F1) in-game to toggle the menu. Drag the title bar to move it.
frida -l frida-il2cpp-bridge.js -l fridaimgui_pc.ts "%TARGET%"
pause
