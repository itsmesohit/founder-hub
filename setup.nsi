Unicode true
!include "MUI2.nsh"
!include "x64.nsh"
!include "LogicLib.nsh"
Name "Founder Hub Local"
!ifdef REFERENCE_BUILD
 OutFile "release/reference-setup.exe"
!else
 OutFile "release/Founder-Hub-Local-Setup.exe"
!endif
InstallDir "$LOCALAPPDATA\Programs\Founder Hub Local"
RequestExecutionLevel user
SetCompressor /SOLID zlib
CRCCheck force
VIProductVersion "3.1.0.0"
VIAddVersionKey "ProductName" "Founder Hub Local"
VIAddVersionKey "FileDescription" "Founder Hub Local Setup"
VIAddVersionKey "FileVersion" "3.1.0"
VIAddVersionKey "LegalCopyright" "Founder Hub Local"
!define MUI_ICON "app/desktop.ico"
!define MUI_UNICON "app/desktop.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "Install Founder Hub Local 3.1.0"
!define MUI_WELCOMEPAGE_TEXT "Your private dashboard, APIClaw connection and code reviews on Windows.$\r$\n$\r$\nThe app installs for your account and includes its own Node runtime. Allow 1.5 GB of free space. No sign-in, Node installation or pairing key is needed for local work. Online services are optional.$\r$\n$\r$\nClose any running copy of Founder Hub Local first. Development build. Back up first. Upgrades start with workers stopped."
!define MUI_FINISHPAGE_RUN "$INSTDIR\Founder Hub Local.exe"
!define MUI_FINISHPAGE_SHOWREADME "$INSTDIR\resources\worker\Windows-guide.txt"
!define MUI_FINISHPAGE_SHOWREADME_NOTCHECKED
!define MUI_FINISHPAGE_SHOWREADME_TEXT "Read the Windows setup guide"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
Function .onInit
 IfSilent 0 +2
 Abort
 ${IfNot} ${RunningX64}
  MessageBox MB_OK "Founder Hub Local requires 64-bit Windows."
  Abort
 ${EndIf}
 StrCpy $INSTDIR "$LOCALAPPDATA\Programs\Founder Hub Local"
FunctionEnd
Section "Founder Hub Local"
 SetShellVarContext current
 SetOutPath "$INSTDIR"
 File /r /x electron.exe /x default_app.asar "electron/win/*.*"
 SetOutPath "$INSTDIR\resources\runtime"
 File "package/bin/node.exe"
 File "Node-LICENSE.txt"
 SetOutPath "$INSTDIR\resources\worker"
 File /r /x .bin /x .package-lock.json "worker/*.*"
 SetOutPath "$INSTDIR"
 WriteUninstaller "$INSTDIR\Uninstall.exe"
 CreateShortcut "$DESKTOP\Founder Hub Local.lnk" "$INSTDIR\Founder Hub Local.exe"
 CreateShortcut "$SMPROGRAMS\Founder Hub Local.lnk" "$INSTDIR\Founder Hub Local.exe"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\FounderHubLocal" "DisplayName" "Founder Hub Local"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\FounderHubLocal" "UninstallString" '"$INSTDIR\Uninstall.exe"'
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\FounderHubLocal" "DisplayIcon" "$INSTDIR\Founder Hub Local.exe"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\FounderHubLocal" "DisplayVersion" "3.1.0"
 WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\FounderHubLocal" "NoModify" 1
 WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\FounderHubLocal" "NoRepair" 1
SectionEnd
Section "Uninstall"
 SetShellVarContext current
 StrCmp "$INSTDIR" "$LOCALAPPDATA\Programs\Founder Hub Local" +2
 Abort
 Delete "$DESKTOP\Founder Hub Local.lnk"
 Delete "$SMPROGRAMS\Founder Hub Local.lnk"
 DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\FounderHubLocal"
 DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "FounderHub.Local"
 Delete "$INSTDIR\Founder Hub Local.exe"
 Delete "$INSTDIR\Uninstall.exe"
 RMDir /r "$INSTDIR\locales"
 RMDir /r "$INSTDIR\resources"
 Delete "$INSTDIR\*.dll"
 Delete "$INSTDIR\*.pak"
 Delete "$INSTDIR\*.bin"
 Delete "$INSTDIR\*.dat"
 Delete "$INSTDIR\LICENSE"
 Delete "$INSTDIR\LICENSES.chromium.html"
 Delete "$INSTDIR\version"
 Delete "$INSTDIR\vk_swiftshader_icd.json"
 RMDir "$INSTDIR"
SectionEnd
