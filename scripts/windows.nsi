Unicode True
!include "MUI2.nsh"
!include "x64.nsh"
!include "WinVer.nsh"
!include "FileFunc.nsh"
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 32
Name "OpenLilt"
OutFile "${OUTFILE}"
InstallDir "$LOCALAPPDATA\Programs\OpenLilt"
Icon "..\dist\icon.ico"
UninstallIcon "..\dist\icon.ico"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "OpenLilt"
VIAddVersionKey "FileDescription" "OpenLilt 安装程序"
VIAddVersionKey "FileVersion" "${VERSION}.0"
VIAddVersionKey "LegalCopyright" "Copyright 2026 OpenLilt contributors"

!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\OpenLilt.exe"
!define MUI_FINISHPAGE_RUN_TEXT "运行 OpenLilt"
!define MUI_WELCOMEPAGE_TITLE "安装 OpenLilt"
!define MUI_WELCOMEPAGE_TEXT "本地 Markdown 编辑器。$\r$\n$\r$\nOpenLilt 将安装到当前用户目录，并添加开始菜单快捷方式。它会出现在 Markdown 文件的打开方式中，原有的默认程序保持不变。$\r$\n$\r$\n升级前，请保存文档并退出正在运行的 OpenLilt。"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "SimpChinese"

!define APPKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\OpenLilt"
!define CLASS "Software\Classes\OpenLilt.Markdown"
Function .onInit
  ${IfNot} ${RunningX64}
  ${OrIfNot} ${AtLeastWin10}
    MessageBox MB_OK|MB_ICONSTOP "OpenLilt 需要 64 位 Windows 10 或更新版本。"
    Abort
  ${EndIf}
FunctionEnd

Section "OpenLilt（必选）" Main
  SectionIn RO
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  File /r "${STAGE}\win32\*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortCut "$SMPROGRAMS\OpenLilt.lnk" "$INSTDIR\OpenLilt.exe"
  WriteRegStr HKCU "${APPKEY}" "DisplayName" "OpenLilt"
  WriteRegStr HKCU "${APPKEY}" "Publisher" "OpenLilt contributors"
  WriteRegStr HKCU "${APPKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${APPKEY}" "DisplayIcon" "$INSTDIR\OpenLilt.exe"
  WriteRegStr HKCU "${APPKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${APPKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${APPKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${APPKEY}" "NoRepair" 1
  WriteRegStr HKCU "${CLASS}" "" "OpenLilt Markdown"
  WriteRegStr HKCU "${CLASS}\DefaultIcon" "" "$INSTDIR\OpenLilt.exe,0"
  WriteRegStr HKCU "${CLASS}\shell\open\command" "" '"$INSTDIR\OpenLilt.exe" "%1"'
  WriteRegStr HKCU "Software\Classes\.md\OpenWithProgids" "OpenLilt.Markdown" ""
  WriteRegStr HKCU "Software\Classes\.markdown\OpenWithProgids" "OpenLilt.Markdown" ""
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd
Section /o "桌面快捷方式" Shortcut
  CreateShortCut "$DESKTOP\OpenLilt.lnk" "$INSTDIR\OpenLilt.exe"
SectionEnd
!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${Main} "安装 OpenLilt 与离线运行组件，仅对当前 Windows 用户生效。"
  !insertmacro MUI_DESCRIPTION_TEXT ${Shortcut} "在桌面上创建 OpenLilt 快捷方式。"
!insertmacro MUI_FUNCTION_DESCRIPTION_END

Section "Uninstall"
  SetShellVarContext current
  DeleteRegValue HKCU "Software\Classes\.md\OpenWithProgids" "OpenLilt.Markdown"
  DeleteRegValue HKCU "Software\Classes\.markdown\OpenWithProgids" "OpenLilt.Markdown"
  DeleteRegKey HKCU "${CLASS}"
  DeleteRegKey HKCU "${APPKEY}"
  Delete "$SMPROGRAMS\OpenLilt.lnk"
  Delete "$DESKTOP\OpenLilt.lnk"
  !include "${STAGE}\uninstall-files.nsh"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd
