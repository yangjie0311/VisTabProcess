import React, { useRef, useState } from 'react'
import { FileSpreadsheet, FolderOpen } from '../utils/icons'

const nodeLibrary = [
  {
    category: '数据',
    items: [
      { type: 'input', label: '数据输入', icon: 'Upload', description: '选择数据源', configTemplate: { description: '选择数据源', defaultConfig: { fileId: '' } } },
      { type: 'output', label: '数据输出', icon: 'Download', description: '保存结果', configTemplate: { description: '配置输出', defaultConfig: { filename: 'output.csv' } } },
    ]
  },
  {
    category: '逻辑控制',
    items: [
      { type: 'logic_and', label: 'AND', icon: 'GitMerge', description: '同时满足', configTemplate: { description: '所有上游条件同时满足', defaultConfig: {} } },
      { type: 'logic_or', label: 'OR', icon: 'GitFork', description: '满足任一', configTemplate: { description: '满足任一上游条件', defaultConfig: {} } },
      { type: 'new_data', label: '新数据', icon: 'Database', description: '数据快照', configTemplate: { description: '保存当前数据副本', defaultConfig: { varName: 'checkpoint_1' } } },
    ]
  },
  {
    category: '行列操作',
    items: [
      { type: 'skip_rows', label: '跳过行', icon: 'SkipForward', description: '跳过前N行', configTemplate: { description: '跳过前N行数据', defaultConfig: { skipCount: 0 } } },
      { type: 'select_columns', label: '选择列', icon: 'Columns3', description: '选择需保留的列', configTemplate: { description: '选择要保留的列', defaultConfig: { columns: [] } } },
      { type: 'drop_columns', label: '删除列', icon: 'Trash2', description: '删除指定列', configTemplate: { description: '选择要删除的列', defaultConfig: { dropCols: [] } } },
      { type: 'add_column', label: '添加列', icon: 'PlusCircle', description: '计算新列', configTemplate: { description: '定义新列计算公式', defaultConfig: { name: '', expression: '' } } },
      { type: 'rename_columns', label: '更改列名', icon: 'Type', description: '重命名列', configTemplate: { description: '修改列名称', defaultConfig: { renames: [] } } },
      { type: 'filter_condition', label: '条件筛选', icon: 'Filter', description: '保留满足条件', configTemplate: { description: '设置筛选条件', defaultConfig: { column: '', operator: '==', value: '' } } },
      { type: 'filter_remove', label: '条件去除', icon: 'XCircle', description: '移除满足条件', configTemplate: { description: '移除满足条件的行', defaultConfig: { column: '', operator: '==', value: '' } } },
      { type: 'sort', label: '排序', icon: 'ArrowUpDown', description: '数据排序', configTemplate: { description: '设置排序列和方式', defaultConfig: { sortBy: [], ascending: 'true' } } },
      { type: 'drop_duplicates', label: '去重', icon: 'Copy', description: '删除重复', configTemplate: { description: '按列去重', defaultConfig: { subset: [] } } },
      { type: 'explode', label: '行展开', icon: 'UnfoldVertical', description: '列表展开为多行', configTemplate: { description: '将列表值展开为多行', defaultConfig: { column: '', separator: '' } } },
      { type: 'custom_code', label: '自定义代码', icon: 'Code2', description: '输入Python代码', configTemplate: { description: '自定义pandas代码', defaultConfig: { code: '' } } },
    ]
  },
  {
    category: '数值操作',
    items: [
      { type: 'find_replace', label: '查找替换', icon: 'Replace', description: '查找并替换', configTemplate: { description: '查找替换内容', defaultConfig: { fileId: '', targetColumns: [], scope: 'all', findValue: '', replaceValue: '' } } },
      { type: 'split_column', label: '分列', icon: 'Split', description: '拆分列', configTemplate: { description: '按分隔符拆分列', defaultConfig: { column: '', delimiter: ',', prefix: '' } } },
      { type: 'filter_empty', label: '空值处理', icon: 'Eraser', description: '处理缺失值', configTemplate: { description: '处理缺失值', defaultConfig: { fileId: '', targetColumns: [], scope: 'all', action: 'drop_rows' } } },
      { type: 'outliers', label: '异常值处理', icon: 'AlertTriangle', description: '处理异常值', configTemplate: { description: '查找并处理异常值', defaultConfig: { fileId: '', targetColumns: [], scope: 'all', findValue: '', action: 'delete', replaceValue: '' } } },
      ]
  },
  {
    category: '汇总统计',
    items: [
      { type: 'group_by', label: '分类汇总', icon: 'BarChart3', description: '分组聚合', configTemplate: { description: '设置分组和聚合', defaultConfig: { groupBy: '', aggColumn: '', aggFunc: 'sum' } } },
      { type: 'pivot', label: '透视汇总', icon: 'Grid3x3', description: '数据透视', configTemplate: { description: '配置透视表', defaultConfig: { index: [], pivotColumns: [], values: [], aggfuncs: {} } } },
    ]
  },
  {
    category: '两表拼接',
    items: [
      { type: 'merge', label: '垂直拼接', icon: 'Link', description: '纵向合并', configTemplate: { description: '垂直拼接多个表格', defaultConfig: {} } },
      { type: 'vlookup', label: '关联拼接', icon: 'Search', description: '按关键列', configTemplate: { description: '根据关键列关联匹配', defaultConfig: { fileId: '', fileId2: '', leftKey: [], rightKey: [], returnColumns: [] } } },
    ]
  },
]

export default function Sidebar({ 
  files, selectedFile, onFileUpload, onFileSelect, onFileRemove,
  onDragStart, collapsed, onToggle
}) {
  const fileInputRef = useRef()
  const [fileInputKey, setFileInputKey] = useState(0)

  const handleFileChange = (e) => {
    onFileUpload(e)
    setFileInputKey(prev => prev + 1)
  }

  return (
    <div className={`sidebar ${collapsed ? 'collapsed' : ''}`}>
      <div className="sidebar-section">
        <div className="sidebar-header">
          {!collapsed && <span className="sidebar-title">数据源</span>}
          <button className="sidebar-toggle" onClick={onToggle}>
            {collapsed ? <span style={{fontSize: 12}}>&#9654;</span> : <span style={{fontSize: 12}}>&#9664;</span>}
          </button>
        </div>
        {!collapsed && (
          <div className="sidebar-content">
            <div 
              className="upload-area"
              onClick={() => fileInputRef.current?.click()}
            >
              <div className="upload-icon">
                <FolderOpen size={22} strokeWidth={1.5} />
              </div>
              <div className="upload-text">上传文件</div>
              <div className="upload-hint">CSV / Excel，仅读取表头</div>
              <input
                key={fileInputKey}
                ref={fileInputRef}
                type="file"
                accept=".csv,.xlsx,.xls"
                multiple
                style={{ display: 'none' }}
                onChange={handleFileChange}
              />
            </div>

            {files.length > 0 && (
              <div className="file-list">
                {files.map(file => (
                  <div 
                    key={file.id}
                    className={`file-item ${selectedFile?.id === file.id ? 'active' : ''}`}
                    onClick={() => {
                      if (selectedFile?.id === file.id) {
                        onFileSelect(null)
                      } else {
                        onFileSelect(file)
                      }
                    }}
                  >
                    <span className="file-icon">
                      <FileSpreadsheet size={14} strokeWidth={1.5} />
                    </span>
                    <span className="file-name">{file.name}</span>
                    <button
                      className="file-remove"
                      onClick={(e) => {
                        e.stopPropagation()
                        onFileRemove(file.id)
                      }}
                    >
                      <span style={{fontSize: 14}}>&times;</span>
                    </button>
                  </div>
                ))}
              </div>
            )}

            {selectedFile && (
              <div className="column-preview">
                <div className="column-preview-title">
                  {selectedFile.headers.length} 列
                </div>
                <div className="column-tags">
                  {selectedFile.headers.map((header, i) => (
                    <span key={i} className="column-tag">{header}</span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="sidebar-section" style={{ flex: 1, overflow: 'auto' }}>
        <div className="sidebar-header">
          {!collapsed && <span className="sidebar-title">节点</span>}
        </div>
        {!collapsed && (
          <div className="sidebar-content">
            <div className="node-library">
              {nodeLibrary.map(category => (
                <div key={category.category} className="node-category">
                  <div className="node-category-title">{category.category}</div>
                  <div className="node-items">
                    {category.items.map(item => (
                      <div
                        key={item.type}
                        className="node-item"
                        draggable
                        onDragStart={(e) => onDragStart(e, item)}
                      >
                        <span className="node-item-icon">{item.label.charAt(0)}</span>
                        {item.label}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
