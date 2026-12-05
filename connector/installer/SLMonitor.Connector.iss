[Setup]
AppId={{8B2F55B0-1A92-4E50-9E42-7A3D4B5C1001}
AppName=SL Monitor Connector
AppVersion=0.1.0
AppPublisher=Sem Limite Telecom
DefaultDirName={autopf}\Sem Limite\SL Monitor Connector
DefaultGroupName=SL Monitor Connector
OutputDir=..\artifacts
OutputBaseFilename=SL-Monitor-Connector-Setup
ArchitecturesInstallIn64BitMode=x64
PrivilegesRequired=admin
WizardStyle=modern
UninstallDisplayIcon={app}\SLMonitor.Connector.exe

[Files]
Source: "..\publish\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion
Source: "..\config\appsettings.example.json"; DestDir: "{app}"; DestName: "appsettings.json"; Flags: onlyifdoesntexist

[Run]
Filename: "{sys}\sc.exe"; Parameters: "create SLMonitorConnector binPath= ""{app}\SLMonitor.Connector.exe"" start= auto"; Flags: runhidden
Filename: "{sys}\sc.exe"; Parameters: "start SLMonitorConnector"; Flags: runhidden

[UninstallRun]
Filename: "{sys}\sc.exe"; Parameters: "stop SLMonitorConnector"; Flags: runhidden
Filename: "{sys}\sc.exe"; Parameters: "delete SLMonitorConnector"; Flags: runhidden

[Code]
function InitializeSetup(): Boolean;
begin
  Result := IsWin64;
  if not Result then MsgBox('Este instalador requer Windows 10/11 de 64 bits.', mbError, MB_OK);
end;
