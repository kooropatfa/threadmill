[CmdletBinding()]
param(
  [switch]$Claude,
  [switch]$Codex,
  [switch]$OpenCode,
  [switch]$All,
  [string]$Target
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Targets = [System.Collections.Generic.List[string]]::new()

function Add-Target([string]$Path) {
  if (-not $Targets.Contains($Path)) { [void]$Targets.Add($Path) }
}

$ClaudeRoot = if ($env:CLAUDE_SKILLS_DIR) {
  $env:CLAUDE_SKILLS_DIR
} else { Join-Path $HOME ".claude/skills" }
$CodexHome = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { Join-Path $HOME ".codex" }
$CodexRoot = Join-Path $CodexHome "skills"
$OpenCodeRoot = if ($env:OPENCODE_SKILLS_DIR) {
  $env:OPENCODE_SKILLS_DIR
} elseif ($env:XDG_CONFIG_HOME) {
  Join-Path $env:XDG_CONFIG_HOME "opencode/skills"
} else { Join-Path $HOME ".config/opencode/skills" }

if ($Claude -or $All) { Add-Target $ClaudeRoot }
if ($Codex -or $All) { Add-Target $CodexRoot }
if ($OpenCode -or $All) { Add-Target $OpenCodeRoot }
if ($Target) { Add-Target $Target }
if ($Targets.Count -eq 0) {
  throw "Choose -Claude, -Codex, -OpenCode, -All or -Target <dir>."
}

function Install-Link([string]$Source, [string]$Destination) {
  $Item = Get-Item -LiteralPath $Destination -Force -ErrorAction SilentlyContinue
  if ($null -ne $Item) {
    if (-not ($Item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
      throw "Refusing to replace non-link: $Destination"
    }
    Remove-Item -LiteralPath $Destination -Force
  }
  New-Item -ItemType SymbolicLink -Path $Destination -Target $Source | Out-Null
}

$Skills = Get-ChildItem (Join-Path $Root "skills") -Directory |
  Where-Object { Test-Path (Join-Path $_.FullName "SKILL.md") }

foreach ($SkillsRoot in $Targets) {
  New-Item -ItemType Directory -Force -Path $SkillsRoot | Out-Null
  foreach ($Skill in $Skills) {
    Install-Link $Skill.FullName (Join-Path $SkillsRoot $Skill.Name)
  }
  Install-Link (Join-Path $Root "skills/threadmill") (Join-Path $SkillsRoot "traktor")
  Write-Host "Installed Threadmill skills in $SkillsRoot"
}
