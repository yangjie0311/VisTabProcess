"""VisTabProcess AI Code Optimization - Vercel Serverless Function"""

import os
import re
import logging
from openai import OpenAI

logger = logging.getLogger("vistabprocess-api")

# ─── 环境变量 ───────────────────────────────────────────────
LLM_API_KEY = os.environ.get("LLM_API_KEY", "")
LLM_API_BASE = os.environ.get("LLM_API_BASE", "https://api.siliconflow.cn/v1")
LLM_MODEL = os.environ.get("LLM_MODEL", "THUDM/GLM-Z1-9B-0414")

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


def _parse_llm_response(content: str, original_code: str):
    """解析 LLM 响应，提取优化代码和说明"""
    optimized_code = ""
    explanation = ""

    python_blocks = re.findall(r"```python\n(.*?)```", content, re.DOTALL)
    if python_blocks:
        optimized_code = python_blocks[0].strip()

    md_blocks = re.findall(r"```markdown\n(.*?)```", content, re.DOTALL)
    if md_blocks:
        explanation = md_blocks[0].strip()
    elif not optimized_code:
        optimized_code = original_code
        explanation = content
    else:
        remaining = content
        for block in python_blocks:
            remaining = remaining.replace(f"```python\n{block}```", "")
        explanation = remaining.strip() or "代码已优化"

    return optimized_code or original_code, explanation or "代码已优化"


def handler(event, context):
    """Vercel Serverless Function 入口"""
    import json

    # CORS headers
    cors_headers = {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
    }

    # 处理 OPTIONS 预检请求
    if event.get("httpMethod") == "OPTIONS":
        return {"statusCode": 200, "headers": cors_headers, "body": ""}

    # 健康检查
    if event.get("httpMethod") == "GET":
        return {
            "statusCode": 200,
            "headers": {**cors_headers, "Content-Type": "application/json"},
            "body": json.dumps({
                "status": "ok",
                "llm_configured": bool(LLM_API_KEY),
                "model": LLM_MODEL,
            }),
        }

    # POST - 代码优化
    if event.get("httpMethod") != "POST":
        return {
            "statusCode": 405,
            "headers": {**cors_headers, "Content-Type": "application/json"},
            "body": json.dumps({"detail": "Method Not Allowed"}),
        }

    try:
        body = json.loads(event.get("body", "{}"))
    except json.JSONDecodeError:
        return {
            "statusCode": 400,
            "headers": {**cors_headers, "Content-Type": "application/json"},
            "body": json.dumps({"detail": "无效的请求体"}),
        }

    code = body.get("code", "").strip()
    context_text = body.get("context", "")

    if not code:
        return {
            "statusCode": 400,
            "headers": {**cors_headers, "Content-Type": "application/json"},
            "body": json.dumps({"detail": "代码不能为空"}),
        }

    if not LLM_API_KEY:
        return {
            "statusCode": 503,
            "headers": {**cors_headers, "Content-Type": "application/json"},
            "body": json.dumps({"detail": "LLM API 未配置，请设置 LLM_API_KEY 环境变量"}),
        }

    # 构建用户消息
    user_message = f"请优化以下 Python/pandas 数据处理代码：\n\n```python\n{code}\n```"
    if context_text:
        user_message += f"\n\n流程上下文：{context_text}"

    try:
        client = OpenAI(api_key=LLM_API_KEY, base_url=LLM_API_BASE)
        logger.info(f"调用 LLM: model={LLM_MODEL}, code_length={len(code)}")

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
        return {
            "statusCode": 502,
            "headers": {**cors_headers, "Content-Type": "application/json"},
            "body": json.dumps({"detail": f"LLM 调用失败: {str(e)}"}),
        }

    optimized_code, explanation = _parse_llm_response(content, code)

    return {
        "statusCode": 200,
        "headers": {**cors_headers, "Content-Type": "application/json"},
        "body": json.dumps({
            "optimized_code": optimized_code,
            "explanation": explanation,
        }),
    }
