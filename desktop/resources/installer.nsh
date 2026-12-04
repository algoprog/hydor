; Hydor in Windows' list of browsers (electron-builder.cjs nsis.include). A browser registers what it can open and the person
; chooses it in Settings → Apps → Default apps (https://learn.microsoft.com/en-us/windows/win32/shell/default-programs):
;   - two ProgIDs, HydorURL (links) and HydorHTML (files), each with a command that opens the page: "Hydor.exe" "%1";
;   - Capabilities under Software\Clients\StartMenuInternet\Hydor, naming http and https and the HTML file types;
;   - one value in RegisteredApplications that points at the Capabilities.
; The installer is for the person's own account, so everything is under HKCU, and nothing here makes Hydor the default:
; since 2024 Windows lets only the person do that (the app's Make default opens the Settings page).
; desktop/scripts/registration-check.mjs reads this file; keep its keys in step with what it looks for.

!macro customInstall
  WriteRegStr HKCU "Software\Classes\HydorURL" "" "Hydor URL"
  WriteRegStr HKCU "Software\Classes\HydorURL" "URL Protocol" ""
  WriteRegDWORD HKCU "Software\Classes\HydorURL" "EditFlags" 0x00000002
  WriteRegStr HKCU "Software\Classes\HydorURL\DefaultIcon" "" "$\"$appExe$\",0"
  WriteRegStr HKCU "Software\Classes\HydorURL\shell\open\command" "" "$\"$appExe$\" $\"%1$\""

  WriteRegStr HKCU "Software\Classes\HydorHTML" "" "Hydor HTML Document"
  WriteRegStr HKCU "Software\Classes\HydorHTML\DefaultIcon" "" "$\"$appExe$\",0"
  WriteRegStr HKCU "Software\Classes\HydorHTML\shell\open\command" "" "$\"$appExe$\" $\"%1$\""

  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Hydor" "" "Hydor"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Hydor\DefaultIcon" "" "$\"$appExe$\",0"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Hydor\shell\open\command" "" "$\"$appExe$\""
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Hydor\Capabilities" "ApplicationName" "Hydor"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Hydor\Capabilities" "ApplicationDescription" "A browser of your own, with agents that work in your pages"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Hydor\Capabilities" "ApplicationIcon" "$\"$appExe$\",0"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Hydor\Capabilities\StartMenu" "StartMenuInternet" "Hydor"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Hydor\Capabilities\URLAssociations" "http" "HydorURL"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Hydor\Capabilities\URLAssociations" "https" "HydorURL"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Hydor\Capabilities\FileAssociations" ".htm" "HydorHTML"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Hydor\Capabilities\FileAssociations" ".html" "HydorHTML"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Hydor\Capabilities\FileAssociations" ".xhtml" "HydorHTML"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Hydor\Capabilities\FileAssociations" ".xht" "HydorHTML"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Hydor\Capabilities\FileAssociations" ".shtml" "HydorHTML"
  WriteRegStr HKCU "Software\RegisteredApplications" "Hydor" "Software\Clients\StartMenuInternet\Hydor\Capabilities"
!macroend

!macro customUnInstall
  ; An update runs the old uninstaller first and the installer writes it all again: the person's choice of Hydor (which
  ; names HydorURL) is kept only if these stay.
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "Software\RegisteredApplications" "Hydor"
    DeleteRegKey HKCU "Software\Clients\StartMenuInternet\Hydor"
    DeleteRegKey HKCU "Software\Classes\HydorURL"
    DeleteRegKey HKCU "Software\Classes\HydorHTML"
  ${endIf}
!macroend
