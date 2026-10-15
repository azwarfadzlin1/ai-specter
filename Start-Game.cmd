@echo off
cd /d "%~dp0"
echo Starting Fraud Run. Keep this window open while playing.
echo Open http://localhost:5173 in your browser.
call npm.cmd run dev
pause
