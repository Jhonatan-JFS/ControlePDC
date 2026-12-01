[Setup]
AppId=ControlePDC-Desktop-Offline
AppName=Controle PDC Desktop
AppVersion=0.2.0
DefaultDirName={localappdata}\Programs\ControlePDC-Desktop
DefaultGroupName=Controle PDC Desktop
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir=..\dist
OutputBaseFilename=ControlePDC-Desktop-Setup-0.2.0
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
[Languages]
Name: "brazilianportuguese"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"
[Files]
Source: "..\build\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
[Icons]
Name: "{group}\Controle PDC Desktop"; Filename: "{app}\ControlePDC.exe"
Name: "{userdesktop}\Controle PDC Desktop"; Filename: "{app}\ControlePDC.exe"
[Run]
Filename: "{app}\ControlePDC.exe"; Description: "Abrir Controle PDC Desktop"; Flags: nowait postinstall skipifsilent
