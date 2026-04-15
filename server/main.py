"""
VisTabProcess AI Code Optimization API

轻量 FastAPI 后端，仅暴露 /api/optimize 接口。
LLM API Key 存储在环境变量中，前端无感知。

环境变量:
  LLM_API_KEY   - LLM API 密钥 (必填)
  LLM_API_BASE  - API 基础 URL (默认 https://api.openai.com/v1)
  LLM_MODEL     - 模型名称 (默认 gpt-4o-mini)
"""

import os
import time
import logging
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from openai import OpenAI

# ─── 日志配置 ───────────────────────────────────────────────
logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("vistabprocess-api")

# ─── 环境变量 ───────────────────────────────────────────────
LLM_API_KEY = os.environ.get("LLM_API_KEY", "")
LLM_API_BASE = os.environ.get("LLM_API_BASE", "https://api.siliconflow.cn/v1")
LLM_MODEL = os.environ.get("LLM_MODEL", "Qwen/Qwen2.5-Coder-32B-Instruct")

# ─── FastAPI 实例 ───────────────────────────────────────────
app = FastAPI(title="VisTabProcess API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["POST", "GET"],
    allow_headers=["*"],
)

# ─── 简易频率限制 ───────────────────────────────────────────
_rate_limit_store: dict[str, list[float]] = {}
RATE_LIMIT_WINDOW = 60  # 秒
RATE_LIMIT_MAX = 20     # 每窗口最大请求数


def _check_rate_limit(client_ip: str) -> None:
    now = time.time()
    timestamps = _rate_limit_store.get(client_ip, [])
    # 清理过期记录
    timestamps = [t for t in timestamps if now - t < RATE_LIMIT_WINDOW]
    if len(timestamps) >= RATE_LIMIT_MAX:
        raise HTTPException(status_code=429, detail="请求过于频繁，请稍后再试")
    timestamps.append(now)
    _rate_limit_store[client_ip] = timestamps


# ─── 请求/响应模型 ─────────────────────────────────────────
class OptimizeRequest(BaseModel):
    code: str
    context: str = ""  # 可选：流程图结构摘要，帮助 LLM 理解上下文


class OptimizeResponse(BaseModel):
    optimized_code: str
    explanation: str


# ─── 系统提示词 ─────────────────────────────────────────────
SYSTEM_PROMPT = """你是一个 Python/pandas 代码优化专家。你的任务是优化用户通过可视化流程编排器生成的 Python 数据处理代码。

优化原则：
1. **性能优化**: 合并冗余操作、使用向量化替代循环、避免链式复制
2. **代码质量**: 添加必要的注释、改善变量命名、遵循 PEP 8
3. **健壮性**: 添加异常处理、类型检查、边界情况处理
4. **可读性**: 保持代码结构清晰，逻辑易于理解

输出格式要求（严格遵守）：
- 第一部分：优化后的完整代码，用 ```python 和 ``` 包裹
- 第二部分：简短的优化说明（3-5 条要点），用 ```markdown 和 ``` 包裹

注意：
- 不要改变代码的核心逻辑和处理顺序
- 保持所有 pandas 操作的语义不变
- 如果代码已经足够好，只需做微调并说明"""


# ─── API 路由 ───────────────────────────────────────────────
@app.get("/api/health")
async def health_check():
    return {
        "status": "ok",
        "llm_configured": bool(LLM_API_KEY),
        "model": LLM_MODEL,
    }


@app.post("/api/optimize", response_model=OptimizeResponse)
async def optimize_code(request: OptimizeRequest, http_request: Request):
    # 频率限制
    client_ip = http_request.client.host if http_request.client else "unknown"
    _check_rate_limit(client_ip)

    if not LLM_API_KEY:
        raise HTTPException(status_code=503, detail="LLM API 未配置，请设置 LLM_API_KEY 环境变量")

    if not request.code.strip():
        raise HTTPException(status_code=400, detail="代码不能为空")

    # 构建用户消息
    user_message = f"请优化以下 Python/pandas 数据处理代码：\n\n```python\n{request.code}\n```"
    if request.context:
        user_message += f"\n\n流程上下文：{request.context}"

    try:
        client = OpenAI(api_key=LLM_API_KEY, base_url=LLM_API_BASE)
        logger.info(f"调用 LLM: model={LLM_MODEL}, code_length={len(request.code)}")

        response = client.chat.completions.create(
            model=LLM_MODEL,
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": user_message},
            ],
            temperature=0.3,
            max_tokens=4096,
        )

        content = response.choices[0].message.content
        logger.info(f"LLM 响应长度: {len(content)}")

    except Exception as e:
        logger.error(f"LLM 调用失败: {e}")
        raise HTTPException(status_code=502, detail=f"LLM 调用失败: {str(e)}")

    # 解析响应
    optimized_code = ""
    explanation = ""

    # 提取 python 代码块
    import re
    python_blocks = re.findall(r"```python\n(.*?)```", content, re.DOTALL)
    if python_blocks:
        optimized_code = python_blocks[0].strip()

    # 提取 markdown 说明块
    md_blocks = re.findall(r"```markdown\n(.*?)```", content, re.DOTALL)
    if md_blocks:
        explanation = md_blocks[0].strip()
    elif not optimized_code:
        # 如果格式不符合预期，整体返回
        optimized_code = request.code
        explanation = content
    else:
        # 没有专门的说明块，提取代码块之外的内容
        remaining = content
        for block in python_blocks:
            remaining = remaining.replace(f"```python\n{block}```", "")
        explanation = remaining.strip() or "代码已优化"

    return OptimizeResponse(
        optimized_code=optimized_code or request.code,
        explanation=explanation or "代码已优化",
    )


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
