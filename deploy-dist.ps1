# 将 dist 构建产物自动推送到 main 分支
# 用法: .\deploy-dist.ps1 [-CommitMessage "自定义提交信息"]

param(
    [string]$CommitMessage = "deploy: update main branch with latest dist build"
)

$Remote = "origin"
$Branch = "main"
$TempDir = ".deploy-temp"
$ErrorActionPreference = "Stop"

Write-Host "==> 1/6 构建项目..." -ForegroundColor Cyan
npm run build
if ($LASTEXITCODE -ne 0) { throw "构建失败" }

Write-Host "==> 2/6 克隆 main 分支到临时目录..." -ForegroundColor Cyan
if (Test-Path $TempDir) { Remove-Item -Recurse -Force $TempDir }
git clone --branch $Branch --single-branch $Remote $TempDir 2>$null
if ($LASTEXITCODE -ne 0) { throw "克隆失败" }

Write-Host "==> 3/6 清空临时目录旧文件..." -ForegroundColor Cyan
Get-ChildItem -Path $TempDir -Exclude ".git" | Remove-Item -Recurse -Force

Write-Host "==> 4/6 复制 dist 内容..." -ForegroundColor Cyan
Copy-Item -Path "dist\*" -Destination $TempDir -Recurse -Force

Write-Host "==> 5/6 提交并推送..." -ForegroundColor Cyan
Push-Location $TempDir
git add -A
$hasChanges = git diff --cached --quiet 2>$null; $LASTEXITCODE -ne 0
if (-not $hasChanges) {
    Write-Host "    没有变更，跳过提交" -ForegroundColor Yellow
} else {
    git commit -m $CommitMessage
    git push $Remote $Branch
    Write-Host "    推送成功!" -ForegroundColor Green
}
Pop-Location

Write-Host "==> 6/6 清理临时目录..." -ForegroundColor Cyan
Remove-Item -Recurse -Force $TempDir

Write-Host "==> 部署完成!" -ForegroundColor Green
