Unicode true
RequestExecutionLevel user
SetCompressor /SOLID lzma
Name "Sebylo"
OutFile "..\dist\Sebylo Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\Sebylo"
InstallDirRegKey HKCU "Software\Sebylo" "InstallLocation"
VIProductVersion "2.3.10.0"
VIAddVersionKey "ProductName" "Sebylo"
VIAddVersionKey "CompanyName" "Sebylo"
VIAddVersionKey "FileDescription" "Sebylo installer"
VIAddVersionKey "FileVersion" "2.3.10"
VIAddVersionKey "ProductVersion" "2.3.10"
VIAddVersionKey "LegalCopyright" "Includes third-party software; see installed notices."

!include "MUI2.nsh"
!include "x64.nsh"
!include "WinVer.nsh"
!define MUI_ICON "converter.ico"
!define MUI_UNICON "converter.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\Sebylo.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Launch Sebylo"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

Var LegacyInstall

Function .onInit
  SetShellVarContext current
  ReadRegStr $LegacyInstall HKCU "Software\HEIC Converter" "InstallLocation"
  ${If} $LegacyInstall != ""
  ${AndIf} ${FileExists} "$LegacyInstall\HEICConverter.exe"
    StrCpy $INSTDIR $LegacyInstall
  ${EndIf}
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "This version of Sebylo requires 64-bit Windows."
    Abort
  ${EndIf}
  ${IfNot} ${AtLeastWin10}
    MessageBox MB_ICONSTOP "Sebylo requires Windows 10 or later." /SD IDOK
    SetErrorLevel 3
    Abort
  ${EndIf}
  SetRegView 64
  ReadRegDWORD $2 HKLM "SOFTWARE\Microsoft\NET Framework Setup\NDP\v4\Full" "Release"
  SetRegView 32
  ${If} $2 < 528040
    MessageBox MB_ICONSTOP "Sebylo requires Microsoft .NET Framework 4.8 or later. Install it from Microsoft and then run setup again." /SD IDOK
    SetErrorLevel 3
    Abort
  ${EndIf}
  checkRunning:
  System::Call 'kernel32::OpenMutexW(i 0x100000, i 0, w "Local\HEICConverterDesktop") p .r0'
  ${If} $0 != 0
    System::Call 'kernel32::CloseHandle(p r0)'
  ${EndIf}
  FindWindow $1 "" "Sebylo"
  ${If} $0 != 0
  ${OrIf} $1 != 0
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "Please close Sebylo before continuing." /SD IDCANCEL IDRETRY checkRunning
    Abort
  ${EndIf}
FunctionEnd

Function un.onInit
  checkRunning:
  System::Call 'kernel32::OpenMutexW(i 0x100000, i 0, w "Local\HEICConverterDesktop") p .r0'
  ${If} $0 != 0
    System::Call 'kernel32::CloseHandle(p r0)'
  ${EndIf}
  FindWindow $1 "" "Sebylo"
  ${If} $0 != 0
  ${OrIf} $1 != 0
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "Please close Sebylo before continuing." /SD IDCANCEL IDRETRY checkRunning
    Abort
  ${EndIf}
FunctionEnd

Function HasWebViewRuntime
  SetRegView 32
  ReadRegStr $0 HKLM "SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" "pv"
  ReadRegStr $1 HKCU "Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" "pv"
  ${If} $0 != ""
  ${AndIf} $0 != "0.0.0.0"
    StrCpy $0 1
  ${ElseIf} $1 != ""
  ${AndIf} $1 != "0.0.0.0"
    StrCpy $0 1
  ${Else}
    StrCpy $0 0
  ${EndIf}
FunctionEnd

Function EnsureWebViewRuntime
  Call HasWebViewRuntime
  ${If} $0 == 0
    DetailPrint "Installing the Microsoft Edge WebView2 Runtime (internet connection required)..."
    InitPluginsDir
    SetOutPath "$PLUGINSDIR"
    File /oname=MicrosoftEdgeWebview2Setup.exe "MicrosoftEdgeWebview2Setup.exe"
    ExecWait '"$PLUGINSDIR\MicrosoftEdgeWebview2Setup.exe" /silent /install' $2
    Call HasWebViewRuntime
    ${If} $0 == 0
      MessageBox MB_ICONSTOP "The WebView2 Runtime could not be installed. Check your internet connection or install Microsoft's Evergreen WebView2 Runtime, then run setup again." /SD IDOK
      SetErrorLevel 3
      Abort
    ${EndIf}
  ${EndIf}
FunctionEnd

Section "Sebylo (required)" SEC_CORE
  SectionIn RO
  Call EnsureWebViewRuntime
  SetOutPath "$INSTDIR"
  File "payload\Sebylo.exe"
  File "payload\Sebylo.exe.config"
  File "payload\Sebylo.ico"
  File "payload\app-icon.png"
  File "payload\index.html"
  File "payload\styles.css"
  File "payload\app.js"
  File "payload\sw.js"
  File "payload\icon-192.png"
  File "payload\manifest.webmanifest"
  File "payload\jszip.min.js"
  File "payload\install.js"
  File "payload\browser.js"
  File "payload\converter-worker.js"
  File "payload\heic-to.js"
  File "payload\heic-to-LICENSE.txt"
  File "payload\heic-to-source.tgz"
  File "payload\ThirdPartyNotices.txt"
  File "payload\Microsoft.Web.WebView2.Core.dll"
  File "payload\Microsoft.Web.WebView2.WinForms.dll"
  File "payload\WebView2Loader.dll"
  File "payload\WebView2-License.txt"
  File "payload\WebView2-Notice.txt"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateDirectory "$SMPROGRAMS\Sebylo"
  CreateShortcut "$SMPROGRAMS\Sebylo\Sebylo.lnk" "$INSTDIR\Sebylo.exe" "" "$INSTDIR\Sebylo.ico" 0
  CreateShortcut "$SMPROGRAMS\Sebylo\Uninstall Sebylo.lnk" "$INSTDIR\Uninstall.exe"
  WriteRegStr HKCU "Software\Sebylo" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Sebylo" "DisplayName" "Sebylo"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Sebylo" "DisplayVersion" "2.3.10"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Sebylo" "Publisher" "Sebylo"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Sebylo" "DisplayIcon" "$INSTDIR\Sebylo.ico"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Sebylo" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Sebylo" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Sebylo" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Sebylo" "EstimatedSize" 10100
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Sebylo" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Sebylo" "NoRepair" 1
  ${If} $LegacyInstall == $INSTDIR
    Delete "$INSTDIR\HEICConverter.exe"
    Delete "$INSTDIR\HEICConverter.exe.config"
    Delete "$INSTDIR\HEICConverter.ico"
    Delete "$DESKTOP\HEIC Converter.lnk"
    Delete "$SMPROGRAMS\HEIC Converter\HEIC Converter.lnk"
    Delete "$SMPROGRAMS\HEIC Converter\Uninstall HEIC Converter.lnk"
    RMDir "$SMPROGRAMS\HEIC Converter"
    DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\HEIC Converter"
    DeleteRegKey HKCU "Software\HEIC Converter"
  ${EndIf}
SectionEnd

Section "Desktop shortcut" SEC_DESKTOP
  CreateShortcut "$DESKTOP\Sebylo.lnk" "$INSTDIR\Sebylo.exe" "" "$INSTDIR\Sebylo.ico" 0
SectionEnd

!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${SEC_CORE} "Installs the offline image converter and Start menu shortcut."
  !insertmacro MUI_DESCRIPTION_TEXT ${SEC_DESKTOP} "Adds a Sebylo shortcut to your desktop."
!insertmacro MUI_FUNCTION_DESCRIPTION_END

Section "Uninstall"
  SetShellVarContext current
  Delete "$DESKTOP\Sebylo.lnk"
  Delete "$SMPROGRAMS\Sebylo\Sebylo.lnk"
  Delete "$SMPROGRAMS\Sebylo\Uninstall Sebylo.lnk"
  RMDir "$SMPROGRAMS\Sebylo"
  Delete "$INSTDIR\Sebylo.exe"
  Delete "$INSTDIR\Sebylo.exe.config"
  Delete "$INSTDIR\Sebylo.ico"
  Delete "$INSTDIR\app-icon.png"
  Delete "$INSTDIR\index.html"
  Delete "$INSTDIR\styles.css"
  Delete "$INSTDIR\app.js"
  Delete "$INSTDIR\sw.js"
  Delete "$INSTDIR\icon-192.png"
  Delete "$INSTDIR\manifest.webmanifest"
  Delete "$INSTDIR\jszip.min.js"
  Delete "$INSTDIR\install.js"
  Delete "$INSTDIR\browser.js"
  Delete "$INSTDIR\converter-worker.js"
  Delete "$INSTDIR\heic-to.js"
  Delete "$INSTDIR\heic-to-LICENSE.txt"
  Delete "$INSTDIR\heic-to-source.tgz"
  Delete "$INSTDIR\ThirdPartyNotices.txt"
  Delete "$INSTDIR\Microsoft.Web.WebView2.Core.dll"
  Delete "$INSTDIR\Microsoft.Web.WebView2.WinForms.dll"
  Delete "$INSTDIR\WebView2Loader.dll"
  Delete "$INSTDIR\WebView2-License.txt"
  Delete "$INSTDIR\WebView2-Notice.txt"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Sebylo"
  DeleteRegKey HKCU "Software\Sebylo"
SectionEnd
