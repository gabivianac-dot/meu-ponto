@echo off
cd /d "%~dp0"
echo Abrindo Meu Ponto em http://localhost:8080  (feche esta janela para parar)
start "" http://localhost:8080
node serve.js 8080
