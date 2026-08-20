@echo off
:: dev.ilkkun.local hosts 추가 (관리자 권한 필요)
:: 이 파일을 우클릭 -> 관리자 권한으로 실행

powershell -ExecutionPolicy Bypass -File "%~dp0add-hosts-dev-ilkkun.ps1"
pause
