#ifndef Payload
  #define Payload "..\dist\installer-files"
#endif

[Setup]
AppId=BigTVentures.VoxaLocal
AppName=Voxa Local
AppVersion={#AppVersion}
VersionInfoVersion={#NumericVersion}
VersionInfoProductTextVersion={#AppVersion}
VersionInfoTextVersion={#AppVersion}
DisableWelcomePage=no
AppPublisher=BigTVentures
AppPublisherURL=https://github.com/BigTVentures/voxa
AppSupportURL=https://github.com/BigTVentures/voxa/issues
DefaultDirName={localappdata}\Programs\Voxa Local
DisableDirPage=yes
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
SetupIconFile=icon.ico
UninstallDisplayIcon={app}\Voxa.ico
UninstallDisplayName=Voxa Local
OutputDir=..\dist
OutputBaseFilename=Voxa-Local-{#AppVersion}-Setup-x64
Compression=lzma2/fast
SolidCompression=yes
WizardStyle=modern
CloseApplications=yes
RestartApplications=no
ChangesAssociations=no
UsePreviousAppDir=yes
UsePreviousTasks=yes
UninstallLogMode=append
#ifdef SignBuild
; Inno must sign its temporary setup engine as well as the outer executable.
SignTool=voxa
SignedUninstaller=yes
#endif

[Messages]
WelcomeLabel2=Setup will install Voxa Local {#AppVersion} or update your existing copy in place. Your saved settings are kept.%n%nSave open documents first. Right-click the Voxa Local tray icon and choose Quit. Closing the window leaves Voxa running.

[Tasks]
Name: "desktopicon"; Description: "Create a desktop shortcut"; Flags: unchecked

[Files]
#ifdef SignBuild
Source: "{#Payload}\*.exe"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs signonce
Source: "{#Payload}\*.dll"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs signonce
Source: "{#Payload}\*"; Excludes: "*.exe,*.dll"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
#else
Source: "{#Payload}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
#endif
Source: "icon.ico"; DestDir: "{app}"; DestName: "Voxa.ico"; Flags: ignoreversion

[Icons]
Name: "{userprograms}\Voxa Local"; Filename: "{app}\Voxa Local.exe"; WorkingDir: "{app}"; IconFilename: "{app}\Voxa.ico"
Name: "{userdesktop}\Voxa Local"; Filename: "{app}\Voxa Local.exe"; WorkingDir: "{app}"; IconFilename: "{app}\Voxa.ico"; Tasks: desktopicon

[Run]
Filename: "{app}\Voxa Local.exe"; Description: "Open Voxa Local"; Flags: nowait postinstall skipifsilent unchecked
