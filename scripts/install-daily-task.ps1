# Creates (or updates) the Windows scheduled task that adds the quiz two days ahead every day:
# 9:00 AM, then every hour until 5:00 PM. It asks Windows to wake the computer from sleep for each run
# (Windows may not, e.g. on battery); if a run is missed because the computer was off or asleep, it runs as
# soon as the computer is on again. It runs only while you are signed in to Windows, hidden, as you.
#
#   powershell -ExecutionPolicy Bypass -File scripts\install-daily-task.ps1
#   (remove it: Unregister-ScheduledTask -TaskName "Gyan Seedhi daily questions")
$name = 'Gyan Seedhi daily questions'
$runner = Join-Path $PSScriptRoot 'daily-questions-task.ps1'
$arg = "--headless powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$runner`""
$action = New-ScheduledTaskAction -Execute 'conhost.exe' -Argument $arg -WorkingDirectory (Split-Path -Parent $PSScriptRoot)
$trigger = New-ScheduledTaskTrigger -Daily -At 9:00AM
$trigger.Repetition = (New-ScheduledTaskTrigger -Once -At 9:00AM -RepetitionInterval (New-TimeSpan -Hours 1) -RepetitionDuration (New-TimeSpan -Hours 8)).Repetition
$settings = New-ScheduledTaskSettingsSet -WakeToRun -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit (New-TimeSpan -Minutes 55) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings `
  -Description "Adds the Gyan Seedhi quiz two days ahead (scripts/daily-questions.mjs). Log: logs\daily-questions.log" -Force | Out-Null
Get-ScheduledTask -TaskName $name | Get-ScheduledTaskInfo | Select-Object TaskName, NextRunTime
