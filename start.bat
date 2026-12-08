@echo off
cd /d "%~dp0"
echo Starting MIDI Practice Studio on http://localhost:8080 ...
start "" http://localhost:8080
python -m http.server 8080
