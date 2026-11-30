# Read-only Git overview. Resolve this checkout from the script, never the caller's cwd.
[CmdletBinding()]
param([switch]$AsJson)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$repository = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))

function Read-Git([string[]]$Arguments) {
    $result = @(& git --no-optional-locks -C $repository @Arguments 2>&1)
    if ($LASTEXITCODE -ne 0) {
        throw ('Git read failed: ' + ($Arguments -join ' ') + [Environment]::NewLine + ($result -join [Environment]::NewLine))
    }
    return @($result | ForEach-Object { $_.ToString() })
}

$actualRoot = [IO.Path]::GetFullPath((Read-Git @('rev-parse', '--show-toplevel') | Select-Object -First 1))
if (-not [string]::Equals($actualRoot.TrimEnd('/','\'), $repository.TrimEnd('/','\'), [StringComparison]::OrdinalIgnoreCase)) {
    throw "This folder is not the Git root. Expected '$repository', found '$actualRoot'."
}

$commonDirectory = (Read-Git @('rev-parse', '--path-format=absolute', '--git-common-dir') | Select-Object -First 1)
$branch = (Read-Git @('branch', '--show-current')) -join ''
if ([string]::IsNullOrWhiteSpace($branch)) { $branch = '(detached HEAD)' }
$state = [ordered]@{
    repository = $actualRoot
    commonGitDirectory = $commonDirectory
    branch = $branch
    commit = (Read-Git @('rev-parse', 'HEAD') | Select-Object -First 1)
    changes = @(Read-Git @('status', '--porcelain=v1', '--untracked-files=normal'))
    worktrees = @(Read-Git @('worktree', 'list'))
    remotes = @(Read-Git @('remote', '-v'))
    recentCommits = @(Read-Git @('log', '-8', '--oneline', '--decorate'))
}

if ($AsJson) {
    $state | ConvertTo-Json -Depth 4
} else {
    "Repository: $($state.repository)"
    "Shared Git data: $($state.commonGitDirectory)"
    "Branch: $($state.branch)"
    "HEAD: $($state.commit)"
    ''
    'Changes:'
    if ($state.changes.Count) { $state.changes } else { '  clean' }
    ''
    'Worktrees:'
    $state.worktrees
    ''
    'Remotes:'
    if ($state.remotes.Count) { $state.remotes } else { '  none configured' }
    ''
    'Recent commits:'
    $state.recentCommits
}
