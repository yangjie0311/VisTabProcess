import React, { useState, useCallback, useRef, useEffect } from 'react'
import ReactFlow, {
  addEdge,
  Background,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  ReactFlowProvider
} from 'reactflow'
import 'reactflow/dist/style.css'
import * as XLSX from 'xlsx'
import { saveAs } from 'file-saver'
import CustomNode from './components/CustomNode'
import ConfigPanel from './components/ConfigPanel'
import Sidebar from './components/Sidebar'
import CodePanel from './components/CodePanel'
import { generatePythonCode } from './utils/codeGenerator'
import { getColumnsByNodeId, buildDescription } from './components/ConfigPanel'
import { RotateCcw, DownloadIcon, UploadIcon } from './utils/icons'

const nodeTypes = {
  custom: CustomNode
}

const initialNodes = [
  {
    id: 'input-1',
    type: 'custom',
    position: { x: 100, y: 200 },
    data: {
      type: 'input',
      label: '数据输入',
      icon: 'Upload',
      description: '选择数据源',
      config: { fileId: '' }
    }
  }
]

function Flow() {
  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState([])
  const [files, setFiles] = useState([])
  const [selectedFile, setSelectedFile] = useState(null)
  const [selectedNode, setSelectedNode] = useState(null)
  const [showConfig, setShowConfig] = useState(false)
  const [code, setCode] = useState('')
  const [codePanelCollapsed, setCodePanelCollapsed] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [optimizing, setOptimizing] = useState(false)
  const reactFlowWrapper = useRef(null)
  const [reactFlowInstance, setReactFlowInstance] = useState(null)
  // 用于防止数据流同步的无限循环
  const lastSyncHash = useRef('')

  // 检查从 startId 出发能否到达 targetId（存在路径则说明会形成环）
  const hasPath = useCallback((startId, targetId, edges) => {
    const visited = new Set()
    const queue = [startId]
    while (queue.length > 0) {
      const current = queue.shift()
      if (current === targetId) return true
      if (visited.has(current)) continue
      visited.add(current)
      edges.forEach(e => {
        if (e.source === current && !visited.has(e.target)) {
          queue.push(e.target)
        }
      })
    }
    return false
  }, [])

  const onConnect = useCallback((params) => {
    // 环检测：如果 target → source 已有路径，则不允许连接
    if (hasPath(params.target, params.source, edges)) return
    // 不允许重复连线
    if (edges.some(e => e.source === params.source && e.target === params.target)) return
    setEdges((eds) => addEdge({ 
      ...params, 
      type: 'smoothstep',
      animated: true,
      style: { stroke: '#3B82F6', strokeWidth: 2 }
    }, eds))
  }, [setEdges, edges, hasPath])

  const handleFileUpload = (event) => {
    const uploadedFiles = Array.from(event.target.files)
    
    uploadedFiles.forEach(file => {
      const reader = new FileReader()
      reader.onload = (e) => {
        try {
          const rawData = new Uint8Array(e.target.result)
          const isCSV = file.name.endsWith('.csv')
          let readOption = { type: 'array', cellDates: true }
          let readData = rawData
          
          // CSV 文件：依次尝试 UTF-8、GBK 解码，将解码后的字符串直接传给 XLSX
          if (isCSV) {
            let csvText = null
            
            // 尝试 UTF-8
            try {
              csvText = new TextDecoder('utf-8', { fatal: true }).decode(rawData)
            } catch {
              // UTF-8 失败，尝试 GBK（浏览器 GBK 解码器包含 GB2312）
              try {
                csvText = new TextDecoder('gbk').decode(rawData)
              } catch {
                try {
                  csvText = new TextDecoder('gb2312').decode(rawData)
                } catch {
                  // 全部失败，作为原始二进制让 XLSX 自行处理
                }
              }
            }
            
            if (typeof csvText === 'string') {
              // 移除 BOM 头
              if (csvText.charCodeAt(0) === 0xFEFF) {
                csvText = csvText.slice(1)
              }
              readOption = { type: 'string', cellDates: true }
              readData = csvText
            }
          }
          
          const workbook = XLSX.read(readData, readOption)
          
          if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
            alert(`文件 "${file.name}" 没有工作表`)
            return
          }
          
          // 解析所有工作表，记录所有行数据用于列名行选择
          const sheets = workbook.SheetNames.map(sheetName => {
            const sheet = workbook.Sheets[sheetName]
            if (!sheet) return { name: sheetName, headers: [], previewRows: [], startRow: 0 }
            // 修正 !ref：某些 XLSX 文件的 !ref 范围不包含前几行（如参数模板文件的表头行），
            // 需要将起始行扩展到第 1 行，确保 sheet_to_json 能读取到所有行
            if (sheet['!ref']) {
              try {
                const range = XLSX.utils.decode_range(sheet['!ref'])
                if (range.s.r > 0) {
                  range.s.r = 0
                  sheet['!ref'] = XLSX.utils.encode_range(range)
                }
              } catch (e) { /* ignore */ }
            }
            const allRows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', blankrows: true }) || []
            const previewRows = allRows.slice(0, 20).map(row => row.map(h => String(h ?? '')))
            const headers = allRows[0] ? allRows[0].map(h => String(h)) : []
            return { name: sheetName, headers, previewRows, startRow: 0 }
          })
          
          const newFile = {
            id: `file-${Date.now()}-${Math.random()}`,
            name: file.name,
            headers: sheets[0].headers,
            sheetNames: workbook.SheetNames,
            sheets,
            type: file.name.endsWith('.xlsx') || file.name.endsWith('.xls') ? 'xlsx' : 'csv'
          }
          
          setFiles(prev => [...prev, newFile])
        } catch (err) {
          console.error('文件读取错误:', err)
          alert(`无法读取文件 "${file.name}"，请确保是有效的 Excel 或 CSV 文件`)
        }
      }
      reader.onerror = () => {
        alert(`文件 "${file.name}" 读取失败`)
      }
      reader.readAsArrayBuffer(file)
    })
  }

  const removeFile = (fileId) => {
    setFiles(prev => prev.filter(f => f.id !== fileId))
    if (selectedFile?.id === fileId) {
      setSelectedFile(null)
    }
  }

  const onNodeClick = (event, node) => {
    // 仅选中节点，不打开配置（点击body区域由CustomNode自行触发open-node-config事件）
    setSelectedNode(node)
  }

  // 监听CustomNode body点击事件，打开配置面板
  useEffect(() => {
    const handler = (e) => {
      const { nodeId } = e.detail
      const node = nodes.find(n => n.id === nodeId)
      if (node) {
        setSelectedNode(node)
        setShowConfig(true)
      }
    }
    window.addEventListener('open-node-config', handler)
    return () => window.removeEventListener('open-node-config', handler)
  }, [nodes])

  const onNodeDragStop = useCallback(() => {
    // 拖拽结束后代码会通过 useEffect 自动更新
  }, [])

  // ReactFlow Controls/MiniMap 中文提示
  useEffect(() => {
    const timer = setTimeout(() => {
      const titleMap = {
        'zoom in': '放大',
        'zoom out': '缩小',
        'fit view': '适应画布',
        'lock position': '锁定位置',
        'unlock position': '解锁位置',
      }
      document.querySelectorAll('.react-flow__controls button').forEach(btn => {
        const en = btn.getAttribute('title') || ''
        if (titleMap[en.toLowerCase()]) {
          btn.setAttribute('title', titleMap[en.toLowerCase()])
        }
      })
    }, 200)
    return () => clearTimeout(timer)
  }, [])

  const updateCode = useCallback(() => {
    const newCode = generatePythonCode(nodes, edges, files)
    setCode(newCode)
  }, [nodes, edges, files])

  // 节点、连接线或文件变化时自动更新代码预览
  useEffect(() => {
    updateCode()
  }, [updateCode])

  // 数据流同步：当图结构或节点配置变化时，自动清理下游节点的失效配置
  useEffect(() => {
    if (nodes.length === 0) return

    // 生成当前状态的快速哈希，用于防止无限循环
    const configHash = JSON.stringify(nodes.map(n => ({ id: n.id, c: n.data?.config })))
    if (configHash === lastSyncHash.current) return

    let hasChanges = false
    const updatedNodes = nodes.map(node => {
      const type = node.data?.type
      const cfg = node.data?.config || {}
      let newConfig = { ...cfg }
      let changed = false

      // 获取当前节点可用的上游列
      const { columns: availableCols } = getColumnsByNodeId(node.id, files, nodes, edges, node.id)

      switch (type) {
        case 'select_columns': {
          if (cfg.columns?.length > 0) {
            const filtered = cfg.columns.filter(c => availableCols.includes(c))
            if (filtered.length !== cfg.columns.length) {
              newConfig.columns = filtered
              changed = true
            }
          }
          break
        }
        case 'drop_columns': {
          if (cfg.dropCols?.length > 0) {
            const filtered = cfg.dropCols.filter(c => availableCols.includes(c))
            if (filtered.length !== cfg.dropCols.length) {
              newConfig.dropCols = filtered
              changed = true
            }
          }
          break
        }
        case 'filter_condition':
        case 'filter_remove': {
          if (cfg.column && !availableCols.includes(cfg.column)) {
            newConfig.column = ''
            newConfig.value = ''
            changed = true
          }
          break
        }
        case 'sort': {
          if (cfg.sortBy?.length > 0) {
            const filtered = cfg.sortBy.filter(c => availableCols.includes(c))
            if (filtered.length !== cfg.sortBy.length) {
              newConfig.sortBy = filtered
              changed = true
            }
          }
          break
        }
        case 'group_by': {
          if (cfg.groupBy && !availableCols.includes(cfg.groupBy)) {
            newConfig.groupBy = ''
            changed = true
          }
          if (cfg.aggColumn && !availableCols.includes(cfg.aggColumn)) {
            newConfig.aggColumn = ''
            changed = true
          }
          break
        }
        case 'pivot': {
          if (cfg.index?.length > 0) {
            const filtered = cfg.index.filter(c => availableCols.includes(c))
            if (filtered.length !== cfg.index.length) {
              newConfig.index = filtered
              changed = true
            }
          }
          if (cfg.pivotColumns?.length > 0) {
            const filtered = cfg.pivotColumns.filter(c => availableCols.includes(c))
            if (filtered.length !== cfg.pivotColumns.length) {
              newConfig.pivotColumns = filtered
              changed = true
            }
          }
          if (cfg.values?.length > 0) {
            const filtered = cfg.values.filter(c => availableCols.includes(c))
            if (filtered.length !== cfg.values.length) {
              newConfig.values = filtered
              if (newConfig.aggfuncs) {
                const newAggfuncs = {}
                filtered.forEach(v => {
                  if (newConfig.aggfuncs[v]) newAggfuncs[v] = newConfig.aggfuncs[v]
                })
                newConfig.aggfuncs = newAggfuncs
              }
              changed = true
            }
          }
          break
        }
        case 'drop_duplicates': {
          if (cfg.subset?.length > 0) {
            const filtered = cfg.subset.filter(c => availableCols.includes(c))
            if (filtered.length !== cfg.subset.length) {
              newConfig.subset = filtered
              changed = true
            }
          }
          break
        }
        case 'filter_empty': {
          if (cfg.scope === 'selected' && cfg.targetColumns?.length > 0) {
            const filtered = cfg.targetColumns.filter(c => availableCols.includes(c))
            if (filtered.length !== cfg.targetColumns.length) {
              newConfig.targetColumns = filtered
              changed = true
            }
          }
          break
        }
        case 'split_column': {
          if (cfg.column && !availableCols.includes(cfg.column)) {
            newConfig.column = ''
            changed = true
          }
          break
        }
        case 'rename_columns': {
          if (cfg.renames?.length > 0) {
            const filtered = cfg.renames.filter(r => availableCols.includes(r.old))
            if (filtered.length !== cfg.renames.length) {
              newConfig.renames = filtered
              changed = true
            }
          }
          break
        }
        case 'find_replace': {
          if (cfg.scope === 'selected' && cfg.targetColumns?.length > 0) {
            const filtered = cfg.targetColumns.filter(c => availableCols.includes(c))
            if (filtered.length !== cfg.targetColumns.length) {
              newConfig.targetColumns = filtered
              changed = true
            }
          }
          break
        }
        case 'outliers': {
          if (cfg.scope === 'selected' && cfg.targetColumns?.length > 0) {
            const filtered = cfg.targetColumns.filter(c => availableCols.includes(c))
            if (filtered.length !== cfg.targetColumns.length) {
              newConfig.targetColumns = filtered
              changed = true
            }
          }
          break
        }
        case 'explode': {
          if (cfg.column && !availableCols.includes(cfg.column)) {
            newConfig.column = ''
            changed = true
          }
          break
        }
        case 'vlookup': {
          const leftEdge = edges.find(e => e.target === node.id && e.targetHandle === 'input-left')
          const topEdge = edges.find(e => e.target === node.id && e.targetHandle === 'input-top')
          const leftCols = leftEdge ? getColumnsByNodeId(leftEdge.source, files, nodes, edges).columns : []
          const rightCols = topEdge ? getColumnsByNodeId(topEdge.source, files, nodes, edges).columns : []

          if (cfg.leftKey?.length > 0) {
            const filtered = cfg.leftKey.filter(c => leftCols.includes(c))
            if (filtered.length !== cfg.leftKey.length) {
              newConfig.leftKey = filtered
              changed = true
            }
          }
          if (cfg.rightKey?.length > 0) {
            const filtered = cfg.rightKey.filter(c => rightCols.includes(c))
            if (filtered.length !== cfg.rightKey.length) {
              newConfig.rightKey = filtered
              changed = true
            }
          }
          if (cfg.returnColumns?.length > 0) {
            const filtered = cfg.returnColumns.filter(c => rightCols.includes(c))
            if (filtered.length !== cfg.returnColumns.length) {
              newConfig.returnColumns = filtered
              changed = true
            }
          }
          break
        }
        default:
          break
      }

      if (changed) {
        hasChanges = true
        const description = buildDescription(type, newConfig, files)
        return { ...node, data: { ...node.data, config: newConfig, description } }
      }
      return node
    })

    if (hasChanges) {
      // 记录同步后的配置哈希，下次进入时如果一致则跳过
      const newHash = JSON.stringify(updatedNodes.map(n => ({ id: n.id, c: n.data?.config })))
      lastSyncHash.current = newHash
      setNodes(updatedNodes)
    } else {
      // 没有变更，更新哈希以标记此状态已处理
      lastSyncHash.current = configHash
    }
  }, [nodes, edges, files, setNodes])

  const handleDragOver = useCallback((event) => {
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
  }, [])

  const handleDrop = useCallback((event) => {
    event.preventDefault()
    const nodeData = event.dataTransfer.getData('application/reactflow')
    
    if (!nodeData) return
    
    const { type, label, icon, configTemplate } = JSON.parse(nodeData)
    const reactFlowBounds = reactFlowWrapper.current.getBoundingClientRect()
    const position = reactFlowInstance.project({
      x: event.clientX - reactFlowBounds.left,
      y: event.clientY - reactFlowBounds.top
    })
    
    const newNode = {
      id: `${type}-${Date.now()}`,
      type: 'custom',
      position,
      data: {
        type: type,
        label: label,
        icon: icon,
        description: configTemplate.description,
        config: configTemplate.defaultConfig || {}
      }
    }
    
    setNodes((nds) => [...nds, newNode])
  }, [reactFlowInstance, setNodes])

  const handleConfigSave = (updatedNode) => {
    setNodes((nds) =>
      nds.map(node =>
        node.id === updatedNode.id
          ? { ...node, data: { ...node.data, config: updatedNode.data.config, label: updatedNode.data.label, description: updatedNode.data.description } }
          : node
      )
    )
    setShowConfig(false)
    setSelectedNode(null)
  }

  const handleDeleteNode = (nodeId) => {
    setNodes((nds) => nds.filter(n => n.id !== nodeId))
    setEdges((eds) => eds.filter(e => e.source !== nodeId && e.target !== nodeId))
  }

  const downloadCode = () => {
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' })
    saveAs(blob, 'process_data.py')
  }

  // AI 优化代码
  const handleOptimizeCode = async () => {
    if (!code.trim() || optimizing) return
    setOptimizing(true)
    try {
      const response = await fetch('/api/optimize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      })
      if (!response.ok) {
        const err = await response.json().catch(() => ({}))
        throw new Error(err.detail || `请求失败 (${response.status})`)
      }
      const data = await response.json()
      if (data.optimized_code) {
        setCode(data.optimized_code)
        if (data.explanation) {
          alert('优化完成：\n\n' + data.explanation)
        }
      }
    } catch (err) {
      console.error('AI 优化失败:', err)
      alert('AI 优化失败：' + err.message)
    } finally {
      setOptimizing(false)
    }
  }

  // 导出流程图为 JSON 文件
  const exportFlow = () => {
    const flowData = {
      version: 1,
      timestamp: new Date().toISOString(),
      nodes: nodes.map(n => ({
        id: n.id,
        type: n.type,
        position: n.position,
        data: n.data
      })),
      edges: edges.map(e => ({
        id: e.id,
        source: e.source,
        target: e.target,
        sourceHandle: e.sourceHandle || null,
        targetHandle: e.targetHandle || null,
        type: e.type,
        animated: e.animated,
        style: e.style
      })),
      files: files.map(f => ({
        id: f.id,
        name: f.name,
        headers: f.headers,
        sheetNames: f.sheetNames,
        sheets: f.sheets,
        type: f.type
      }))
    }
    const blob = new Blob([JSON.stringify(flowData, null, 2)], { type: 'application/json;charset=utf-8' })
    saveAs(blob, `flowchart_${new Date().toISOString().slice(0, 10)}.json`)
  }

  // 导入流程图 JSON 文件
  const importFlow = (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (e) => {
      try {
        const flowData = JSON.parse(e.target.result)
        if (!flowData.nodes || !Array.isArray(flowData.nodes)) {
          alert('无效的流程图文件：缺少节点数据')
          return
        }
        // 先恢复文件数据（必须在节点之前，否则数据流同步会清除列选择）
        if (flowData.files && Array.isArray(flowData.files)) {
          setFiles(flowData.files)
        }
        // 恢复节点
        setNodes(flowData.nodes.map(n => ({
          id: n.id,
          type: n.type || 'custom',
          position: n.position || { x: 0, y: 0 },
          data: n.data || {}
        })))
        // 恢复连线
        setEdges((flowData.edges || []).map(e => ({
          id: e.id || `e-${Date.now()}-${Math.random()}`,
          source: e.source,
          target: e.target,
          sourceHandle: e.sourceHandle || null,
          targetHandle: e.targetHandle || null,
          type: e.type || 'smoothstep',
          animated: e.animated !== false,
          style: e.style || { stroke: '#3B82F6', strokeWidth: 2 }
        })))
      } catch (err) {
        console.error('导入流程图失败:', err)
        alert('导入流程图失败：文件格式不正确')
      }
    }
    reader.readAsText(file)
    // 重置 input value，允许重复选择同一文件
    event.target.value = ''
  }

  return (
    <div className="app">
      <header className="header">
        <div className="logo">
          <div className="logo-icon">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/><path d="M9 3v18"/><path d="M15 3v18"/></svg>
          </div>
          <span className="logo-text">VisTabProcess</span>
        </div>
        <div className="header-actions">
          <button className="btn btn-secondary" onClick={exportFlow} title="导出流程图" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <DownloadIcon size={13} strokeWidth={1.8} />
            导出
          </button>
          <button className="btn btn-secondary" onClick={() => document.getElementById('import-flow-input').click()} title="导入流程图" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <UploadIcon size={13} strokeWidth={1.8} />
            导入
          </button>
          <input id="import-flow-input" type="file" accept=".json" style={{ display: 'none' }} onChange={importFlow} />
          <button className="btn btn-secondary" onClick={() => {
            setNodes(initialNodes)
            setEdges([])
            setCode('')
          }} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <RotateCcw size={13} strokeWidth={1.8} />
            清空
          </button>
        </div>
      </header>

      <div className="main-content">
        <Sidebar
          files={files}
          selectedFile={selectedFile}
          onFileUpload={handleFileUpload}
          onFileSelect={setSelectedFile}
          onFileRemove={removeFile}
          onDragStart={(e, nodeData) => {
            e.dataTransfer.setData('application/reactflow', JSON.stringify(nodeData))
            e.dataTransfer.effectAllowed = 'move'
          }}
          collapsed={sidebarCollapsed}
          onToggle={() => setSidebarCollapsed(!sidebarCollapsed)}
        />

        <div className="flow-container" ref={reactFlowWrapper}>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onInit={setReactFlowInstance}
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onNodeClick={onNodeClick}
            onNodeDragStop={onNodeDragStop}
            nodeTypes={nodeTypes}
            fitView
            snapToGrid
            snapGrid={[15, 15]}
            deleteKeyCode="Delete"
          >
            <Background color="#CBD5E1" gap={20} />
            <Controls />
            <MiniMap 
              nodeColor={(node) => {
                const colors = {
                  input: '#8B5CF6',
                  process: '#3B82F6',
                  output: '#10B981',
                  condition: '#F59E0B'
                }
                return colors[node.data?.type] || '#64748B'
              }}
            />
          </ReactFlow>
        </div>
      </div>

      <CodePanel
        code={code}
        collapsed={codePanelCollapsed}
        onToggle={() => setCodePanelCollapsed(!codePanelCollapsed)}
        onCopy={() => navigator.clipboard.writeText(code)}
        onDownload={downloadCode}
        onOptimize={handleOptimizeCode}
        optimizing={optimizing}
      />

      {showConfig && selectedNode && (
        <ConfigPanel
          node={selectedNode}
          files={files}
          nodes={nodes}
          edges={edges}
          onSave={handleConfigSave}
          onClose={() => {
            setShowConfig(false)
            setSelectedNode(null)
          }}
          onDelete={() => {
            handleDeleteNode(selectedNode.id)
            setShowConfig(false)
            setSelectedNode(null)
          }}
        />
      )}
    </div>
  )
}

export default function App() {
  return (
    <ReactFlowProvider>
      <Flow />
    </ReactFlowProvider>
  )
}
