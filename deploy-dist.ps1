# Deploy dist build to main branch
# Usage: .\deploy-dist.ps1 [-CommitMessage "custom message"]

param(
    [string]$CommitMessage = "deploy: update main branch with latest dist build"
)

$Remote = "origin"
$RemoteUrl = (git remote get-url $Remote)
$Branch = "main"
$TempDir = ".deploy-temp"
$ErrorActionPreference = "Stop"

Write-Host "==> 1/6 Building project..." -ForegroundColor Cyan
npm run build
if ($LASTEXITCODE -ne 0) { throw "Build failed" }

Write-Host "==> 2/6 Cloning main branch to temp dir..." -ForegroundColor Cyan
if (Test-Path $TempDir) { Remove-Item -Recurse -Force $TempDir }
git clone --branch $Branch --single-branch $RemoteUrl $TempDir 2>$null
if ($LASTEXITCODE -ne 0) { throw "Clone failed" }

Write-Host "==> 3/6 Cleaning temp dir..." -ForegroundColor Cyan
Get-ChildItem -Path $TempDir -Exclude ".git" | Remove-Item -Recurse -Force

Write-Host "==> 4/6 Copying dist contents..." -ForegroundColor Cyan
Copy-Item -Path "dist\*" -Destination $TempDir -Recurse -Force

Write-Host "==> 5/6 Committing and pushing..." -ForegroundColor Cyan
Push-Location $TempDir
git add -A
$hasChanges = git diff --cached --quiet 2>$null; $LASTEXITCODE -ne 0
if (-not $hasChanges) {
    Write-Host "    No changes, skipping commit" -ForegroundColor Yellow
} else {
    git commit -m $CommitMessage
    git push $RemoteUrl $Branch
    Write-Host "    Push succeeded!" -ForegroundColor Green
}
Pop-Location

Write-Host "==> 6/6 Cleaning up temp dir..." -ForegroundColor Cyan
Remove-Item -Recurse -Force $TempDir

Write-Host "==> Deploy complete!" -ForegroundColor Green
