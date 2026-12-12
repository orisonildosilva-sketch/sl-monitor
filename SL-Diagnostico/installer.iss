#define MyAppName "SL Diagnóstico"
#define MyAppVersion "1.0.0"
#define MyAppPublisher "Sem Limite Telecom"
#define MyAppExeName "SL_Diagnostico.exe"

[Setup]
AppId={{6D20C431-AB5C-4E28-93BB-9F72E0D0A111}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher={#MyAppPublisher}
DefaultDirName={autopf}\Sem Limite Telecom\SL Diagnóstico
DefaultGroupName=SL Diagnóstico
OutputDir=..\installer
OutputBaseFilename=SL_Diagnostico_Setup
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
ArchitecturesInstallIn64BitMode=x64
UninstallDisplayIcon={app}\{#MyAppExeName}

[Tasks]
Name: "desktopicon"; Description: "Criar atalho na Área de Trabalho"; GroupDescription: "Atalhos adicionais:"

[Files]
Source: "..\publish\SL_Diagnostico.exe"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{group}\SL Diagnóstico"; Filename: "{app}\{#MyAppExeName}"
Name: "{autodesktop}\SL Diagnóstico"; Filename: "{app}\{#MyAppExeName}"; Tasks: desktopicon

[Run]
Filename: "{app}\{#MyAppExeName}"; Description: "Abrir SL Diagnóstico"; Flags: postinstall nowait skipifsilent
