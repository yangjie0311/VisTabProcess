import React, { useState, useEffect } from 'react'
import Loader from '@monaco-editor/loader'
import { Code2, Copy, Download, ChevronDown, ChevronUp, Sparkles, Loader2 } from '../utils/icons'

export default function CodePanel({ code, collapsed, onToggle, onCopy, onDownload, onOptimize, optimizing }) {
  const [EditorComponent, setEditorComponent] = useState(null)

  useEffect(() => {
    if (!collapsed && !EditorComponent) {
      // 配置 Monaco Editor 禁用 Web Worker（避免 CSP 限制导致加载失败）
      Loader.config({
        paths: { vs: 'https://cdn.jsdelivr.net/npm/monaco-editor@0.44.0/min/vs' },
        'vs/nls': { availableLanguages: { '*': 'zh-cn' } },
        // 使用内联 worker 或禁用 worker
        'vs/base/worker/workerMain': ''
      })
      
      import('@monaco-editor/react').then(module => {
        setEditorComponent(() => module.default)
      }).catch(err => {
        console.warn('Monaco Editor 加载失败，使用备用显示', err)
      })
    }
  }, [collapsed, EditorComponent])

  const lineCount = code ? code.split('\n').length : 0

  return (
    <div className={`bottom-panel ${collapsed ? 'collapsed' : ''}`}>
      <div className="panel-header" onClick={onToggle}>
        <div className="panel-title">
          <span className="panel-icon"><Code2 size={15} strokeWidth={1.8} /></span>
          <span>代码预览</span>
          {!collapsed && (
            <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 4, fontWeight: 400 }}>
              {lineCount > 0 ? `${lineCount} 行` : '暂无代码'}
            </span>
          )}
        </div>
        <div className="panel-actions" onClick={e => e.stopPropagation()}>
          {!collapsed && (
            <>
              <button className="btn btn-sm btn-secondary" onClick={onCopy} disabled={!code}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Copy size={12} strokeWidth={1.8} />
                复制
              </button>
              <button className="btn btn-sm btn-secondary" onClick={onOptimize} disabled={!code || optimizing}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--accent)' }}
                title="使用 AI 优化代码">
                {optimizing ? <Loader2 size={12} strokeWidth={1.8} className="spin" /> : <Sparkles size={12} strokeWidth={1.8} />}
                {optimizing ? '优化中...' : 'AI 优化'}
              </button>
              <button className="btn btn-sm btn-primary" onClick={onDownload} disabled={!code}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Download size={12} strokeWidth={1.8} />
                下载
              </button>
            </>
          )}
          <button className="btn-ghost" onClick={onToggle} style={{ cursor: 'pointer', display: 'flex' }}>
            {collapsed ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="panel-content">
          {EditorComponent ? (
            <EditorComponent
              height="100%"
              defaultLanguage="python"
              value={code || '# 在左侧添加节点以生成代码'}
              theme="vs-dark"
              options={{
                readOnly: true,
                minimap: { enabled: false },
                fontSize: 13,
                fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
                lineNumbers: 'on',
                scrollBeyondLastLine: false,
                wordWrap: 'on',
                padding: { top: 12 },
                renderLineHighlight: 'none',
                scrollbar: { verticalScrollbarSize: 6, horizontalScrollbarSize: 6 }
              }}
            />
          ) : (
            <pre className="code-preview">
              <code>{code || '# 在左侧添加节点以生成代码'}</code>
            </pre>
          )}
        </div>
      )}
    </div>
  )
}
