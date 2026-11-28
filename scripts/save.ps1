# Saves a change: CHANGELOG entry, version bump, commit and tag.
# Usage:
#   powershell -File scripts\save.ps1 -Message "fix: what changed"
#   powershell -File scripts\save.ps1 -Message "feat: new thing" -Kind minor
param(
  [Parameter(Mandatory = $true, Position = 0)][string]$Message,
  [ValidateSet('patch', 'minor', 'major')][string]$Kind = 'patch'
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

# Explicit UTF-8 without BOM for file IO (PowerShell 5.1 defaults to ANSI).
$utf8 = New-Object System.Text.UTF8Encoding($false)
$changelogPath = Join-Path $root 'CHANGELOG.md'

if (Test-Path $changelogPath) {
  $text = [System.IO.File]::ReadAllText($changelogPath, $utf8)
  $bullet = "- $Message"
  if (-not $text.Contains($bullet)) {
    $text = $text.Replace('## [Unreleased]', "## [Unreleased]`n`n$bullet")
    [System.IO.File]::WriteAllText($changelogPath, $text, $utf8)
  }
}

$versionOutput = & node (Join-Path $root 'scripts\version.js') $Kind
$versionOutput | ForEach-Object { Write-Host $_ }

$pkg = Get-Content (Join-Path $root 'package.json') -Raw | ConvertFrom-Json
$version = $pkg.version

git add -A
git commit -m $Message | Out-Null
if ($LASTEXITCODE -ne 0) {
  Write-Error 'Commit failed: nothing to commit or git error.'
  exit 1
}
git tag -a "v$version" -m $Message

Write-Host ''
Write-Host "Saved: tag v$version" -ForegroundColor Green
Write-Host 'Push to GitHub: git push --follow-tags'
