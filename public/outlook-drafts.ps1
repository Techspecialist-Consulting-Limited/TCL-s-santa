# Creates one draft in classic Outlook for each row of greeting-drafts.csv. It never sends.
# Review the drafts in Outlook, then send them yourself.
#
#   powershell -ExecutionPolicy Bypass -File .\outlook-drafts.ps1            (asks before creating)
#   powershell -ExecutionPolicy Bypass -File .\outlook-drafts.ps1 -Check     (lists, creates nothing)
param(
  [string]$File = (Join-Path $PSScriptRoot 'greeting-drafts.csv'),
  [switch]$Check
)
$ErrorActionPreference = 'Stop'

$rows = @(Import-Csv -LiteralPath $File -Encoding UTF8)
$ready = @($rows | Where-Object { $_.Email -match '^[^\s<>",;]+@[^\s<>",;]+$' -and $_.Subject -and $_.Html })
foreach ($row in $rows) {
  if ($ready -notcontains $row) { Write-Warning "Skipped, no usable email address: $($row.Name)" }
}
Write-Host "$($ready.Count) of $($rows.Count) can be drafted:"
$ready | ForEach-Object { Write-Host ("  {0}  ->  {1}" -f $_.Name, $_.Email) }
if ($Check -or -not $ready.Count) { return }

if ((Read-Host "Create $($ready.Count) drafts in Outlook? Type yes") -ne 'yes') { Write-Host 'Nothing was created.'; return }

$outlook = New-Object -ComObject Outlook.Application
$made = 0
foreach ($row in $ready) {
  $mail = $outlook.CreateItem(0)
  $mail.To = $row.Email
  $mail.Subject = $row.Subject
  $mail.HTMLBody = $row.Html
  $mail.Save()
  $made++
}
Write-Host "Created $made drafts. They are in your Outlook Drafts folder; none were sent."
