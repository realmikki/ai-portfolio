# Makes start.bat run every time you log in to Windows,
# by putting a shortcut in your Startup folder.
# Run once:   powershell -ExecutionPolicy Bypass -File install-autostart.ps1
# To undo:    delete "AI Portfolio backend.lnk" from shell:startup

$startBat = Join-Path $PSScriptRoot "start.bat"
$startup  = [Environment]::GetFolderPath("Startup")
$lnkPath  = Join-Path $startup "AI Portfolio backend.lnk"

$shell = New-Object -ComObject WScript.Shell
$lnk = $shell.CreateShortcut($lnkPath)
$lnk.TargetPath = $startBat
$lnk.WorkingDirectory = $PSScriptRoot
$lnk.WindowStyle = 7   # start minimized
$lnk.Description = "Starts Ollama, the AI portfolio server and the Cloudflare Tunnel"
$lnk.Save()

Write-Host "Done. start.bat will now run when you log in."
Write-Host "Shortcut: $lnkPath"
