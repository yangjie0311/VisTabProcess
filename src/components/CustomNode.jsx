import React, { memo } from 'react'
import { Handle, Position } from 'reactflow'
import { nodeIconMap } from '../utils/icons'

const nodeColorMap = {
  input: 'var(--node-input)',
  output: 'var(--node-output)',
  select_columns: 'var(--node-process)',
  drop_columns: 'var(--node-danger)',
  filter_empty: 'var(--node-filter)',
  filter_condition: 'var(--node-filter)',
  filter_remove: 'var(--node-danger)',
  add_column: 'var(--node-process)',
  split_column: 'var(--node-split)',
  sort: 'var(--node-sort)',
  group_by: 'var(--node-process)',
  pivot: 'var(--node-process)',
  drop_duplicates: 'var(--node-process)',
  outliers: 'var(--node-danger)',
  merge: 'var(--node-merge)',
  vlookup: 'var(--node-merge)',
  logic_and: 'var(--node-logic)',
  logic_or: 'var(--node-logic)',
  new_data: 'var(--node-data)',
  find_replace: 'var(--node-filter)',
  rename_columns: 'var(--node-process)',
}

function CustomNode({ id, data, selected }) {
  const color = nodeColorMap[data.type] || 'var(--text-muted)'
  const isDualInput = data.type === 'logic_and' || data.type === 'logic_or' || data.type === 'merge' || data.type === 'vlookup'
  const IconComponent = nodeIconMap[data.icon] || nodeIconMap[data.type]

  const handleBodyClick = (e) => {
    e.stopPropagation()
    window.dispatchEvent(new CustomEvent('open-node-config', { detail: { nodeId: id } }))
  }

  return (
    <div className={`custom-node ${selected ? 'selected' : ''}`}>
      {isDualInput ? (
        <>
          <Handle type="target" position={Position.Left} id="input-left"
            style={{ background: 'var(--surface)', borderColor: color, top: '35%' }} />
          <Handle type="target" position={Position.Top} id="input-top"
            style={{ background: 'var(--surface)', borderColor: color, left: '35%' }} />
        </>
      ) : data.type !== 'input' && (
        <Handle type="target" position={Position.Top}
          style={{ background: 'var(--surface)', borderColor: color }} />
      )}

      <div className="custom-node-header">
        <div className="custom-node-icon"
          style={{ background: `color-mix(in srgb, ${color} 12%, transparent)`, color }}>
          {IconComponent ? <IconComponent size={14} strokeWidth={1.8} /> : <span style={{fontSize: 12}}>{data.label.charAt(0)}</span>}
        </div>
        <span className="custom-node-title">{data.label}</span>
      </div>

      <div className="custom-node-body" onClick={handleBodyClick}>
        <div className="custom-node-input">
          {data.description || '点击配置'}
        </div>
      </div>

      {data.type !== 'output' && (
        <Handle type="source" position={Position.Bottom}
          style={{ background: 'var(--surface)', borderColor: color }} />
      )}
    </div>
  )
}

export default memo(CustomNode)
