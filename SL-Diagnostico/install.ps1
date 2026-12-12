$ErrorActionPreference = "Stop"
$source = Split-Path -Parent $MyInvocation.MyCommand.Path
$installDir = Join-Path $env:LOCALAPPDATA "Programs\Sem Limite Telecom\SL Diagnóstico"
$startMenu = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\Sem Limite Telecom"
$desktop = [Environment]::GetFolderPath("Desktop")
New-Item -ItemType Directory -Force -Path $installDir, $startMenu | Out-Null
Copy-Item (Join-Path $source "SL_Diagnostico.exe") (Join-Path $installDir "SL_Diagnostico.exe") -Force
$ws = New-Object -ComObject WScript.Shell
$shortcut = $ws.CreateShortcut((Join-Path $startMenu "SL Diagnóstico.lnk"))
$shortcut.TargetPath = Join-Path $installDir "SL_Diagnostico.exe"
$shortcut.WorkingDirectory = $installDir
$shortcut.Save()
$desktopShortcut = $ws.CreateShortcut((Join-Path $desktop "SL Diagnóstico.lnk"))
$desktopShortcut.TargetPath = Join-Path $installDir "SL_Diagnostico.exe"
$desktopShortcut.WorkingDirectory = $installDir
$desktopShortcut.Save()
$uninstallScript = Join-Path $installDir "Uninstall-SLDiagnostico.ps1"
@'
$ErrorActionPreference = "SilentlyContinue"
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
Remove-Item (Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\Sem Limite Telecom\SL Diagnóstico.lnk") -Force
Remove-Item (Join-Path [Environment]::GetFolderPath("Desktop") "SL Diagnóstico.lnk") -Force
Remove-Item "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\SLDiagnostico" -Recurse -Force
Start-Sleep -Milliseconds 500
Remove-Item $dir -Recurse -Force
'@ | Set-Content -Path $uninstallScript -Encoding UTF8
$uninstallCommand = 'powershell.exe -NoProfile -ExecutionPolicy Bypass -File "' + $uninstallScript + '"'
New-Item -Path "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\SLDiagnostico" -Force | Out-Null
Set-ItemProperty -Path "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\SLDiagnostico" -Name DisplayName -Value "SL Diagnóstico - Sem Limite Telecom"
Set-ItemProperty -Path "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\SLDiagnostico" -Name DisplayVersion -Value "1.0.0"
Set-ItemProperty -Path "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\SLDiagnostico" -Name Publisher -Value "Sem Limite Telecom"
Set-ItemProperty -Path "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\SLDiagnostico" -Name UninstallString -Value $uninstallCommand
Start-Process (Join-Path $installDir "SL_Diagnostico.exe")
