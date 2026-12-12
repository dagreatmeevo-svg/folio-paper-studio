@echo off
cd /d "%~dp0"
echo Starting Folio Research Paper Studio (Web + Mobile LAN)...
start "" http://localhost:5175
npm.cmd run dev
