[CmdletBinding()]
param(
  [switch]$Claude,
  [switch]$Codex,
  [switch]$OpenCode,
  [switch]$All,
  [string]$Target,
  [switch]$Check,
  [switch]$Prune
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Guard = Join-Path $Root "skills/_aliases/farm-guard.mjs"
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
if ($Check -and $Prune) {
  [Console]::Error.WriteLine("install.ps1: -Check never writes and -Prune removes entries - choose one.")
  exit 2
}

# ── the farm guard, before a single link is made ───────────────────────────────────────────────
# The twin of install.sh's gate, over the SAME policy file. An install points every entry in the
# skill dir at THIS checkout, so a run from a throwaway tree takes the whole farm down with it when
# that tree is cleaned - silently, because nothing reads a skill entry until someone types its
# command (ticket 20260808-0700). skills/_aliases/farm-guard.mjs: exit 0 = durable source,
# 3 = refused (nothing below has run yet, so there is nothing to undo). -Check runs its read-only
# doctor over the selected skill dirs instead of installing: 0 = clean, 1 = findings.
function Invoke-Guard([string[]]$GuardArgs) {
  # Function-scoped, so the caller's strictness is untouched: a native command's non-zero exit is
  # this guard's VERDICT, not an error to rethrow (PowerShell 7.4+ would otherwise turn exit 3
  # into a terminating error and lose the code).
  $ErrorActionPreference = "Continue"
  $PSNativeCommandUseErrorActionPreference = $false
  & node $Guard @GuardArgs
  $script:GuardExit = $LASTEXITCODE
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  # [Console]::Error, not Write-Error: an ErrorRecord here would either terminate under the
  # script's "Stop" preference or arrive wrapped in cmdlet formatting. This is plain stderr.
  [Console]::Error.WriteLine(@"
install.ps1: node is not on PATH, so the source-durability check cannot run.
  Every Threadmill tool is a Node script, so Node is required anyway: install it,
  then re-run this installer. Nothing was linked.
"@)
  exit 2
}
if (-not (Test-Path -LiteralPath $Guard)) {
  [Console]::Error.WriteLine(@"
install.ps1: $Guard is missing - that file is the check that keeps the skill dir
  from being pointed at a tree which disappears. Refusing to link without it;
  re-clone or update this checkout. Nothing was linked.
"@)
  exit 2
}

if ($Check) {
  Invoke-Guard (@("--doctor") + $Targets + @("--source", $Root))
  exit $GuardExit
}

Invoke-Guard @("--source", $Root)
if ($GuardExit -ne 0) { exit $GuardExit }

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

# The twin of install.sh's reconcile, over the SAME farm-guard.mjs --reconcile. An install used to
# ADD only, so an entry whose skill this checkout renamed or dropped dangled forever (ticket
# 20260911-0640). After linking, every entry that points into this checkout under a name it no
# longer ships is REPORTED - renamed or dropped - and removed only with -Prune. The guard's exit:
# 0 = nothing stale remains, 1 = stale entries reported and kept (informational, unless -Prune was
# asked for: then a removal failed), 2 = usage. The installer links skills/* and nothing on top:
# the pre-rebrand compat entry it used to add is retired, and the reconcile names one a previous
# install left behind.
$Failed = $false
foreach ($SkillsRoot in $Targets) {
  New-Item -ItemType Directory -Force -Path $SkillsRoot | Out-Null
  foreach ($Skill in $Skills) {
    Install-Link $Skill.FullName (Join-Path $SkillsRoot $Skill.Name)
  }
  $ReconcileArgs = @("--reconcile", $SkillsRoot, "--source", $Root)
  if ($Prune) { $ReconcileArgs += "--prune" }
  Invoke-Guard $ReconcileArgs
  if ($GuardExit -gt 1 -or ($Prune -and $GuardExit -ne 0)) {
    $Failed = $true
    [Console]::Error.WriteLine("Threadmill installation incomplete in $SkillsRoot")
  } else {
    Write-Host "Installed Threadmill skills in $SkillsRoot"
  }
}
if ($Failed) { exit 1 }
