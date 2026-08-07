[CmdletBinding()]
param([string]$Target)

$Root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
if ($Target) {
  & (Join-Path $Root "install.ps1") -Codex -Target $Target
} else {
  & (Join-Path $Root "install.ps1") -Codex
}
