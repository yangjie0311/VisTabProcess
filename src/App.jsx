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
import { RotateCcw } from './utils/icons'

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
  const reactFlowWrapper = useRef(null)
  const [reactFlowInstance, setReactFlowInstance] = useState(null)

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
          const data = new Uint8Array(e.target.result)
          const workbook = XLSX.read(data, { type: 'array', cellDates: true })
          
          if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
            alert(`文件 "${file.name}" 没有工作表`)
            return
          }
          
          const firstSheet = workbook.Sheets[workbook.SheetNames[0]]
          if (!firstSheet) {
            alert(`文件 "${file.name}" 无法读取第一个工作表`)
            return
          }
          
          const headers = XLSX.utils.sheet_to_json(firstSheet, { header: 1 })[0] || []
          
          const newFile = {
            id: `file-${Date.now()}-${Math.random()}`,
            name: file.name,
            headers: headers.map(h => String(h)),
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
      />

      {showConfig && selectedNode && (
        <ConfigPanel
          node={selectedNode}
          files={files}
          nodes={nodes}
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
