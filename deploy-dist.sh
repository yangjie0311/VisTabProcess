#!/bin/bash
# 将 dist 构建产物自动推送到 main 分支
# 用法: bash deploy-dist.sh [commit message]

set -e

COMMIT_MSG="${1:-deploy: update main branch with latest dist build}"
REMOTE="origin"
BRANCH="main"
TEMP_DIR=".deploy-temp"

echo "==> 1/6 构建项目..."
npm run build

echo "==> 2/6 克隆 main 分支到临时目录..."
rm -rf "$TEMP_DIR"
git clone --branch "$BRANCH" --single-branch "$REMOTE" "$TEMP_DIR" 2>/dev/null

echo "==> 3/6 清空临时目录旧文件..."
# 保留 .git 目录，删除其他所有文件
find "$TEMP_DIR" -mindepth 1 -not -path "$TEMP_DIR/.git*" -delete

echo "==> 4/6 复制 dist 内容..."
cp -r dist/* "$TEMP_DIR/"

echo "==> 5/6 提交并推送..."
cd "$TEMP_DIR"
git add -A
if git diff --cached --quiet; then
  echo "    没有变更，跳过提交"
else
  git commit -m "$COMMIT_MSG"
  git push "$REMOTE" "$BRANCH"
  echo "    推送成功!"
fi
cd ..

echo "==> 6/6 清理临时目录..."
rm -rf "$TEMP_DIR"

echo "==> 部署完成!"
