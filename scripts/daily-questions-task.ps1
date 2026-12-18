# Run by the Windows scheduled task "Gyan Seedhi daily questions" (see scripts/install-daily-task.ps1):
# adds the quiz two days ahead with scripts/daily-questions.mjs and keeps a log in logs/daily-questions.log.
# If the last try of the day (5 PM) fails, Windows shows a notification.
$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
New-Item -ItemType Directory -Force (Join-Path $root 'logs') | Out-Null
$log = Join-Path $root 'logs\daily-questions.log'

# keep the log short: the last ~2000 lines
if ((Test-Path $log) -and (Get-Item $log).Length -gt 300KB) {
  $tail = Get-Content $log -Tail 2000
  Set-Content $log $tail -Encoding utf8
}

Add-Content $log ("===== " + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss')) -Encoding utf8
# cmd appends node's output line by line as it runs (UTF-8 as node writes it), so the log is complete
# even if the run is cut off
cmd /c "node scripts\daily-questions.mjs >> `"$log`" 2>&1"
$code = $LASTEXITCODE
Add-Content $log "exit $code" -Encoding utf8

if ($code -ne 0) {
  # a failure that will not be tried again today: tell whoever is at the computer
  $msg = (Get-Content $log -Tail 40 -Encoding utf8 | Where-Object { $_ -match '::error::' } | Select-Object -Last 1) -replace '::error::', ''
  if (-not $msg) { $msg = 'See logs\daily-questions.log' }
  try {
    [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
    $xml = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02)
    $text = $xml.GetElementsByTagName('text')
    $text.Item(0).AppendChild($xml.CreateTextNode("Gyan Seedhi: the quiz two days ahead was not added")) | Out-Null
    $text.Item(1).AppendChild($xml.CreateTextNode("$msg. Add the questions by hand.")) | Out-Null
    $app = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe'
    [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($app).Show([Windows.UI.Notifications.ToastNotification]::new($xml))
  } catch {
    Add-Content $log "could not show the notification: $_" -Encoding utf8
  }
}
exit $code
