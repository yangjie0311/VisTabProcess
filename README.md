# VisTabProcess - 可视化表格处理流程编排器

通过拖拽式可视化界面编排表格处理流程，自动生成可运行的 Python (pandas) 代码。

## 功能特性

### 单表格处理（21 种节点）

**行列操作**
- 📋 **选择列** - 从原数据中选出需保留的列
- 🗑️ **删除列** - 删除指定列
- ➕ **添加列** - 通过表达式计算新列
- ✏️ **更改列名** - 重命名列
- ✂️ **分列** - 按分隔符拆分列为多列
- ⏭️ **跳过行** - 跳过前 N 行数据
- 🔃 **排序** - 按列排序（升序/降序）
- 🔍 **条件筛选** - 保留满足条件的行（支持 11 种运算符）
- ❌ **条件去除** - 移除满足条件的行
- ✨ **去重** - 按列删除重复行
- 📤 **行展开** - 将列表值展开为多行
- 🧩 **自定义代码** - 直接输入 pandas 代码

**数值操作**
- 🧹 **空值处理** - 删除空行/空列、0值/均值/中位数/前后值填充
- ⚠️ **异常值处理** - 查找异常值并删除或替换（NaN/均值/中位数/指定值）
- 🔎 **查找替换** - 全表或指定列内查找并替换内容

**汇总统计**
- 📊 **分类汇总** - 按列分组聚合（sum/mean/count/min/max 等）
- 🔄 **透视汇总** - 数据透视表（支持多值列各自指定聚合函数）

### 多表格处理
- 🔗 **垂直拼接** - 纵向合并多个表格
- 🔎 **关联拼接** - 根据关键列匹配数据（类似 VLOOKUP）

### 流程控制
- 🔀 **AND 与** - 将多个条件筛选用 AND 逻辑组合
- 🔀 **OR 或** - 将多个条件筛选用 OR 逻辑组合
- 💾 **新数据** - 保存当前数据快照，供后续分支使用

### 数据输入/输出
- 📥 **数据输入** - 支持 CSV/Excel，多 Sheet 选择，自定义列名行号
- 📤 **数据输出** - 输出为 CSV/Excel/JSON

### 核心能力
- **实时代码生成** - 流程图变化时自动生成 Python/pandas 代码
- **AI 代码优化** - 一键调用 LLM 优化生成的代码（性能、健壮性、可读性）
- **列名自动推断** - 沿节点链路追踪上游列变换，智能提示可选列
- **数据流自动同步** - 上游节点配置变更时自动清理下游失效的列引用
- **环路检测** - 连线时自动检测并阻止循环依赖
- **流程图导入/导出** - 将完整流程图保存为 JSON 文件并恢复
- **CSV 编码兼容** - 自动尝试 UTF-8 / GBK / GB2312 解码，支持 BOM 头
- **多 Sheet 支持** - Excel 文件可选择工作表和列名所在行

## 快速开始

### 前端

```bash
npm install
npm run dev          # 开发模式，端口 3000
```

### 后端（AI 优化功能）

```bash
cd server
pip install -r requirements.txt

# 配置环境变量
cp .env.example .env   # 编辑 .env 填入 LLM_API_KEY

# 启动（端口 8000）
python main.py
```

开发时 Vite 会自动将 `/api` 请求代理到 `localhost:8000`。

### 构建生产版本
```bash
npm run build
```

## 使用说明

1. **上传表格文件**：点击左侧面板上传 CSV 或 Excel 文件（仅读取表头，保护数据安全）
2. **拖拽节点**：从左侧节点库拖拽处理节点到画布
3. **配置节点**：点击节点打开配置面板，设置处理参数
4. **连接节点**：拖拽节点连接点形成处理流程（自动检测环路）
5. **查看代码**：底部面板实时显示生成的 Python 代码
6. **AI 优化**：点击"AI 优化"按钮，自动优化代码性能与健壮性（需配置后端）
7. **下载代码**：点击"下载"按钮保存为 `.py` 文件
8. **导入/导出**：顶部按钮可导出/导入完整流程图为 JSON 文件

## 部署

### Docker 部署（推荐）

```bash
docker build -t vistabprocess .
docker run -d -p 80:80 \
  -e LLM_API_KEY=your-key \
  -e LLM_API_BASE=https://api.openai.com/v1 \
  -e LLM_MODEL=gpt-4o-mini \
  --name vistabprocess vistabprocess
```

Docker 内置 Nginx + Uvicorn，`/api` 请求自动转发到后端。

### Nginx + Uvicorn 部署

1. 构建前端：`npm run build`
2. 将 `dist` 目录内容复制到 Nginx 根目录
3. 启动后端：`cd server && LLM_API_KEY=xxx python main.py`
4. 配置 Nginx 将 `/api/` 代理到 `127.0.0.1:8000`（参考 `nginx.conf`）

### 纯静态部署（无 AI 功能）

将构建后的 `dist` 目录内容上传到任何 Web 服务器即可运行，AI 优化按钮将优雅降级。

## 项目结构

```
src/
├── main.jsx                          # 应用入口
├── App.jsx                           # 主组件（流程编辑器核心 + AI 优化调用）
├── index.css                         # 全局样式 + CSS 变量设计系统
├── components/
│   ├── CustomNode.jsx                # ReactFlow 自定义节点（颜色/端口/交互）
│   ├── ConfigPanel.jsx               # 节点配置面板（21 种节点表单 + 列名推断引擎）
│   ├── Sidebar.jsx                   # 侧边栏（文件管理 + 节点库）
│   └── CodePanel.jsx                 # 底部代码预览面板（Monaco Editor + AI 优化按钮）
└── utils/
    ├── codeGenerator.js              # Python/pandas 代码生成器（拓扑排序 + 管道变量追踪）
    └── icons.jsx                     # Lucide 图标映射

server/
├── main.py                           # FastAPI 后端（/api/optimize + 频率限制）
├── requirements.txt                  # Python 依赖
└── .env.example                      # 环境变量模板
```

## 技术栈

| 技术 | 用途 |
|------|------|
| React 18 | UI 框架 |
| ReactFlow | 流程图 DAG 编辑器 |
| Monaco Editor | Python 语法高亮代码预览 |
| SheetJS (xlsx) | CSV/Excel 文件解析 |
| file-saver | 代码/流程图文件下载 |
| lucide-react | 统一图标体系 |
| Vite | 构建工具 |
| FastAPI | 后端 API（AI 优化） |
| OpenAI SDK | LLM 调用 |
| Uvicorn | ASGI 服务器 |

## 许可证

MIT
