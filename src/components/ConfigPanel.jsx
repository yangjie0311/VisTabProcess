import React, { useState, useEffect, useMemo } from 'react'
import { nodeIconMap, X } from '../utils/icons'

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

const configFields = {
  input: (node, files, onChange) => [
    {
      label: '选择数据源',
      type: 'select',
      fieldName: 'fileId',
      options: [
        { value: '', label: '请选择数据源' },
        ...files.map(f => ({ value: f.id, label: f.name }))
      ],
      value: node.data?.config?.fileId || '',
      onChange: (v) => onChange('fileId', v)
    }
  ],

  select_columns: (node, files, onChange) => {
    const nodeConfig = node.data?.config || {}
    const file = files.find(f => f.id === nodeConfig.fileId) || files[0]
    const columns = file?.headers || []
    
    return [
      {
        label: '选择数据源',
        type: 'select',
        fieldName: 'fileId',
        options: [
          { value: '', label: '请选择数据源' },
          ...files.map(f => ({ value: f.id, label: f.name }))
        ],
        value: nodeConfig.fileId || files[0]?.id || '',
        onChange: (v) => onChange('fileId', v)
      },
      {
        label: '选择保留的列',
        type: 'checkbox',
        fieldName: 'columns',
        columns,
        selectAll: true,
        value: nodeConfig.columns || [],
        onChange: (colName, checked) => {
          onChange('columns', [colName, checked], true)
        }
      }
    ]
  },
  
  filter_empty: (node, files, onChange) => {
    const nodeConfig = node.data?.config || {}
    const file = files.find(f => f.id === nodeConfig.fileId) || files[0]
    const columns = file?.headers || []
    
    return [
      {
        label: '选择数据源',
        type: 'select',
        fieldName: 'fileId',
        options: [
          { value: '', label: '请选择数据源' },
          ...files.map(f => ({ value: f.id, label: f.name }))
        ],
        value: nodeConfig.fileId || files[0]?.id || '',
        onChange: (v) => onChange('fileId', v)
      },
      {
        label: '处理范围',
        type: 'select',
        fieldName: 'scope',
        options: [
          { value: 'all', label: '全表' },
          { value: 'selected', label: '选中列' }
        ],
        value: nodeConfig.scope || 'all',
        onChange: (v) => onChange('scope', v)
      },
      ...(nodeConfig.scope === 'selected' ? [{
        label: '目标列（可多选）',
        type: 'checkbox',
        fieldName: 'targetColumns',
        columns,
        selectAll: true,
        value: nodeConfig.targetColumns || [],
        onChange: (colName, checked) => {
          onChange('targetColumns', [colName, checked], true)
        }
      }] : []),
      {
        label: '处理方式',
        type: 'select',
        fieldName: 'action',
        options: [
          { value: 'drop_rows', label: '删除空值所在行' },
          { value: 'drop_cols', label: '删除空值所在列' },
          { value: 'fill_zero', label: '0 值填充' },
          { value: 'fill_mean', label: '平均值填充' },
          { value: 'fill_median', label: '中位数填充' },
          { value: 'fill_ffill', label: '前一个非缺失值填充' },
          { value: 'fill_bfill', label: '后一个非缺失值填充' }
        ],
        value: nodeConfig.action || 'drop_rows',
        onChange: (v) => onChange('action', v)
      }
    ]
  },
  
  filter_condition: (node, files, onChange) => {
    const nodeConfig = node.data?.config || {}
    const file = files.find(f => f.id === nodeConfig.fileId) || files[0]
    const columns = file?.headers || []
    
    return [
      {
        label: '选择数据源',
        type: 'select',
        fieldName: 'fileId',
        options: [
          { value: '', label: '请选择数据源' },
          ...files.map(f => ({ value: f.id, label: f.name }))
        ],
        value: nodeConfig.fileId || files[0]?.id || '',
        onChange: (v) => onChange('fileId', v)
      },
      {
        label: '筛选列',
        type: 'select',
        fieldName: 'column',
        options: [
          { value: '', label: '请选择列' },
          ...columns.map(c => ({ value: c, label: c }))
        ],
        value: nodeConfig.column || '',
        onChange: (v) => onChange('column', v)
      },
      {
        label: '运算符',
        type: 'select',
        fieldName: 'operator',
        options: [
          { value: '==', label: '等于' },
          { value: '!=', label: '不等于' },
          { value: '>', label: '大于' },
          { value: '<', label: '小于' },
          { value: '>=', label: '大于等于' },
          { value: '<=', label: '小于等于' },
          { value: 'contains', label: '包含' },
          { value: 'startswith', label: '开头是' },
          { value: 'endswith', label: '结尾是' }
        ],
        value: nodeConfig.operator || '==',
        onChange: (v) => onChange('operator', v)
      },
      {
        label: '筛选值',
        type: 'input',
        fieldName: 'value',
        value: nodeConfig.value || '',
        onChange: (v) => onChange('value', v)
      }
    ]
  },
  
  add_column: (node, files, onChange) => [
    {
      label: '新列名称',
      type: 'input',
      fieldName: 'name',
      value: node.data?.config?.name || '',
      onChange: (v) => onChange('name', v)
    },
    {
      label: '计算表达式',
      type: 'textarea',
      fieldName: 'expression',
      placeholder: "例如: df['A'] + df['B'] 或 df['A'] * 0.1",
      value: node.data?.config?.expression || '',
      onChange: (v) => onChange('expression', v)
    }
  ],
  
  group_by: (node, files, onChange) => {
    const nodeConfig = node.data?.config || {}
    const file = files.find(f => f.id === nodeConfig.fileId) || files[0]
    const columns = file?.headers || []
    
    return [
      {
        label: '选择数据源',
        type: 'select',
        fieldName: 'fileId',
        options: [
          { value: '', label: '请选择数据源' },
          ...files.map(f => ({ value: f.id, label: f.name }))
        ],
        value: nodeConfig.fileId || files[0]?.id || '',
        onChange: (v) => onChange('fileId', v)
      },
      {
        label: '分组列',
        type: 'select',
        fieldName: 'groupBy',
        options: [
          { value: '', label: '请选择分组列' },
          ...columns.map(c => ({ value: c, label: c }))
        ],
        value: nodeConfig.groupBy || '',
        onChange: (v) => onChange('groupBy', v)
      },
      {
        label: '聚合列',
        type: 'select',
        fieldName: 'aggColumn',
        options: [
          { value: '', label: '请选择聚合列' },
          ...columns.map(c => ({ value: c, label: c }))
        ],
        value: nodeConfig.aggColumn || '',
        onChange: (v) => onChange('aggColumn', v)
      },
      {
        label: '聚合方式',
        type: 'select',
        fieldName: 'aggFunc',
        options: [
          { value: 'sum', label: '求和' },
          { value: 'mean', label: '平均值' },
          { value: 'count', label: '计数' },
          { value: 'min', label: '最小值' },
          { value: 'max', label: '最大值' }
        ],
        value: nodeConfig.aggFunc || 'sum',
        onChange: (v) => onChange('aggFunc', v)
      }
    ]
  },
  
  pivot: (node, files, onChange) => {
    const nodeConfig = node.data?.config || {}
    const file = files.find(f => f.id === nodeConfig.fileId) || files[0]
    const columns = file?.headers || []
    const selectedValues = nodeConfig.values || []
    
    const fieldList = [
      {
        label: '选择数据源',
        type: 'select',
        fieldName: 'fileId',
        options: [
          { value: '', label: '请选择数据源' },
          ...files.map(f => ({ value: f.id, label: f.name }))
        ],
        value: nodeConfig.fileId || files[0]?.id || '',
        onChange: (v) => onChange('fileId', v)
      },
      {
        label: '行索引（可多选）',
        type: 'checkbox',
        fieldName: 'index',
        columns,
        selectAll: true,
        value: nodeConfig.index || [],
        onChange: (colName, checked) => {
          onChange('index', [colName, checked], true)
        }
      },
      {
        label: '列索引（可多选）',
        type: 'checkbox',
        fieldName: 'pivotColumns',
        columns,
        value: nodeConfig.pivotColumns || [],
        onChange: (colName, checked) => {
          onChange('pivotColumns', [colName, checked], true)
        }
      },
      {
        label: '值列（可多选）',
        type: 'checkbox',
        fieldName: 'values',
        columns,
        value: nodeConfig.values || [],
        onChange: (colName, checked) => {
          onChange('values', [colName, checked], true)
        }
      }
    ]
    
    selectedValues.forEach(val => {
      fieldList.push({
        label: `${val} 聚合函数`,
        type: 'aggfunc_select',
        valueCol: val,
        options: [
          { value: 'sum', label: '求和' },
          { value: 'mean', label: '平均值' },
          { value: 'count', label: '计数' },
          { value: 'first', label: '第一个' },
          { value: 'last', label: '最后一个' },
          { value: 'min', label: '最小值' },
          { value: 'max', label: '最大值' }
        ],
        value: (nodeConfig.aggfuncs && nodeConfig.aggfuncs[val]) || 'sum',
        onChange: (v) => onChange(`aggfuncs.${val}`, v)
      })
    })
    
    return fieldList
  },
  
  drop_duplicates: (node, files, onChange) => {
    const nodeConfig = node.data?.config || {}
    const file = files.find(f => f.id === nodeConfig.fileId) || files[0]
    const columns = file?.headers || []
    
    return [
      {
        label: '选择数据源',
        type: 'select',
        fieldName: 'fileId',
        options: [
          { value: '', label: '请选择数据源' },
          ...files.map(f => ({ value: f.id, label: f.name }))
        ],
        value: nodeConfig.fileId || files[0]?.id || '',
        onChange: (v) => onChange('fileId', v)
      },
      {
        label: '去重依据列',
        type: 'checkbox',
        fieldName: 'subset',
        columns,
        selectAll: true,
        value: nodeConfig.subset || [],
        onChange: (colName, checked) => {
          onChange('subset', [colName, checked], true)
        }
      }
    ]
  },
  
  outliers: (node, files, onChange) => {
    const nodeConfig = node.data?.config || {}
    const file = files.find(f => f.id === nodeConfig.fileId) || files[0]
    const columns = file?.headers || []
    
    return [
      {
        label: '选择数据源',
        type: 'select',
        fieldName: 'fileId',
        options: [
          { value: '', label: '请选择数据源' },
          ...files.map(f => ({ value: f.id, label: f.name }))
        ],
        value: nodeConfig.fileId || files[0]?.id || '',
        onChange: (v) => onChange('fileId', v)
      },
      {
        label: '处理范围',
        type: 'select',
        fieldName: 'scope',
        options: [
          { value: 'all', label: '全表' },
          { value: 'selected', label: '选中列' }
        ],
        value: nodeConfig.scope || 'all',
        onChange: (v) => onChange('scope', v)
      },
      ...(nodeConfig.scope === 'selected' ? [{
        label: '目标列（可多选）',
        type: 'checkbox',
        fieldName: 'targetColumns',
        columns,
        selectAll: true,
        value: nodeConfig.targetColumns || [],
        onChange: (colName, checked) => {
          onChange('targetColumns', [colName, checked], true)
        }
      }] : []),
      {
        label: '查找内容',
        type: 'input',
        fieldName: 'findValue',
        placeholder: '输入要查找的异常值，如 #N/A、空格、-999 等',
        value: nodeConfig.findValue || '',
        onChange: (v) => onChange('findValue', v)
      },
      {
        label: '处理方式',
        type: 'select',
        fieldName: 'action',
        options: [
          { value: 'delete', label: '删除所在行' },
          { value: 'replace', label: '替换为指定值' },
          { value: 'replace_nan', label: '替换为空值（NaN）' },
          { value: 'replace_mean', label: '替换为列平均值' },
          { value: 'replace_median', label: '替换为列中位数' }
        ],
        value: nodeConfig.action || 'delete',
        onChange: (v) => onChange('action', v)
      },
      ...(nodeConfig.action === 'replace' ? [{
        label: '替换为',
        type: 'input',
        fieldName: 'replaceValue',
        placeholder: '输入替换后的值',
        value: nodeConfig.replaceValue || '',
        onChange: (v) => onChange('replaceValue', v)
      }] : [])
    ]
  },
  
  merge: (node, files, onChange) => [
    {
      label: '说明',
      type: 'info',
      info: '将上游两个数据表垂直拼接（纵向合并）。\n\n注意：两个表的列名（表头）需保持一致，否则列不对齐的部分会填充为空值，且可能生成多余的列。'
    }
  ],
  
  vlookup: (node, files, onChange) => {
    const nodeConfig = node.data?.config || {}
    const file = files.find(f => f.id === nodeConfig.fileId) || files[0]
    const file2 = files.find(f => f.id === nodeConfig.fileId2) || files[1]
    const columns = file?.headers || []
    const columns2 = file2?.headers || []
    
    return [
      {
        label: '左表数据源',
        type: 'select',
        fieldName: 'fileId',
        options: [
          { value: '', label: '请选择数据源' },
          ...files.map(f => ({ value: f.id, label: f.name }))
        ],
        value: nodeConfig.fileId || files[0]?.id || '',
        onChange: (v) => onChange('fileId', v)
      },
      {
        label: '左表关联列（可多选）',
        type: 'checkbox',
        fieldName: 'leftKey',
        columns,
        value: nodeConfig.leftKey || [],
        onChange: (colName, checked) => {
          onChange('leftKey', [colName, checked], true)
        }
      },
      {
        label: '右表数据源',
        type: 'select',
        fieldName: 'fileId2',
        options: [
          { value: '', label: '请选择数据源' },
          ...files.map(f => ({ value: f.id, label: f.name }))
        ],
        value: nodeConfig.fileId2 || files[1]?.id || '',
        onChange: (v) => onChange('fileId2', v)
      },
      {
        label: '右表关联列（可多选）',
        type: 'checkbox',
        fieldName: 'rightKey',
        columns: columns2,
        value: nodeConfig.rightKey || [],
        onChange: (colName, checked) => {
          onChange('rightKey', [colName, checked], true)
        }
      },
      {
        label: '返回列（可多选）',
        type: 'checkbox',
        fieldName: 'returnColumns',
        columns: columns2,
        value: nodeConfig.returnColumns || [],
        onChange: (colName, checked) => {
          onChange('returnColumns', [colName, checked], true)
        }
      }
    ]
  },
  
  drop_columns: (node, files, onChange) => {
    const nodeConfig = node.data?.config || {}
    const file = files.find(f => f.id === nodeConfig.fileId) || files[0]
    const columns = file?.headers || []
    
    return [
      {
        label: '选择数据源',
        type: 'select',
        fieldName: 'fileId',
        options: [
          { value: '', label: '请选择数据源' },
          ...files.map(f => ({ value: f.id, label: f.name }))
        ],
        value: nodeConfig.fileId || files[0]?.id || '',
        onChange: (v) => onChange('fileId', v)
      },
      {
        label: '选择要删除的列',
        type: 'checkbox',
        fieldName: 'dropCols',
        columns,
        selectAll: true,
        value: nodeConfig.dropCols || [],
        onChange: (colName, checked) => {
          onChange('dropCols', [colName, checked], true)
        }
      }
    ]
  },

  filter_remove: (node, files, onChange) => {
    const nodeConfig = node.data?.config || {}
    const file = files.find(f => f.id === nodeConfig.fileId) || files[0]
    const columns = file?.headers || []
    
    return [
      {
        label: '选择数据源',
        type: 'select',
        fieldName: 'fileId',
        options: [
          { value: '', label: '请选择数据源' },
          ...files.map(f => ({ value: f.id, label: f.name }))
        ],
        value: nodeConfig.fileId || files[0]?.id || '',
        onChange: (v) => onChange('fileId', v)
      },
      {
        label: '筛选列',
        type: 'select',
        fieldName: 'column',
        options: [
          { value: '', label: '请选择列' },
          ...columns.map(c => ({ value: c, label: c }))
        ],
        value: nodeConfig.column || '',
        onChange: (v) => onChange('column', v)
      },
      {
        label: '运算符',
        type: 'select',
        fieldName: 'operator',
        options: [
          { value: '==', label: '等于' },
          { value: '!=', label: '不等于' },
          { value: '>', label: '大于' },
          { value: '<', label: '小于' },
          { value: '>=', label: '大于等于' },
          { value: '<=', label: '小于等于' },
          { value: 'contains', label: '包含' },
          { value: 'startswith', label: '开头是' },
          { value: 'endswith', label: '结尾是' }
        ],
        value: nodeConfig.operator || '==',
        onChange: (v) => onChange('operator', v)
      },
      {
        label: '去除值',
        type: 'input',
        fieldName: 'value',
        value: nodeConfig.value || '',
        onChange: (v) => onChange('value', v)
      }
    ]
  },

  split_column: (node, files, onChange) => {
    const nodeConfig = node.data?.config || {}
    const file = files.find(f => f.id === nodeConfig.fileId) || files[0]
    const columns = file?.headers || []
    
    return [
      {
        label: '选择数据源',
        type: 'select',
        fieldName: 'fileId',
        options: [
          { value: '', label: '请选择数据源' },
          ...files.map(f => ({ value: f.id, label: f.name }))
        ],
        value: nodeConfig.fileId || files[0]?.id || '',
        onChange: (v) => onChange('fileId', v)
      },
      {
        label: '选择要拆分的列',
        type: 'select',
        fieldName: 'column',
        options: [
          { value: '', label: '请选择列' },
          ...columns.map(c => ({ value: c, label: c }))
        ],
        value: nodeConfig.column || '',
        onChange: (v) => onChange('column', v)
      },
      {
        label: '分隔符',
        type: 'input',
        fieldName: 'delimiter',
        placeholder: '如: , 或 - 或 |',
        value: nodeConfig.delimiter || ',',
        onChange: (v) => onChange('delimiter', v)
      },
      {
        label: '新列名前缀',
        type: 'input',
        fieldName: 'prefix',
        placeholder: '留空则自动命名',
        value: nodeConfig.prefix || '',
        onChange: (v) => onChange('prefix', v)
      }
    ]
  },

  find_replace: (node, files, onChange) => {
    const nodeConfig = node.data?.config || {}
    const file = files.find(f => f.id === nodeConfig.fileId) || files[0]
    const columns = file?.headers || []
    
    return [
      {
        label: '选择数据源',
        type: 'select',
        fieldName: 'fileId',
        options: [
          { value: '', label: '请选择数据源' },
          ...files.map(f => ({ value: f.id, label: f.name }))
        ],
        value: nodeConfig.fileId || files[0]?.id || '',
        onChange: (v) => onChange('fileId', v)
      },
      {
        label: '处理范围',
        type: 'select',
        fieldName: 'scope',
        options: [
          { value: 'all', label: '全表' },
          { value: 'selected', label: '选中列' }
        ],
        value: nodeConfig.scope || 'all',
        onChange: (v) => onChange('scope', v)
      },
      ...(nodeConfig.scope === 'selected' ? [{
        label: '目标列（可多选）',
        type: 'checkbox',
        fieldName: 'targetColumns',
        columns,
        selectAll: true,
        value: nodeConfig.targetColumns || [],
        onChange: (colName, checked) => {
          onChange('targetColumns', [colName, checked], true)
        }
      }] : []),
      {
        label: '查找内容',
        type: 'input',
        fieldName: 'findValue',
        placeholder: '字符串、数字、空格、#N/A 等',
        value: nodeConfig.findValue || '',
        onChange: (v) => onChange('findValue', v)
      },
      {
        label: '替换为',
        type: 'input',
        fieldName: 'replaceValue',
        placeholder: '输入替换后的值，留空则删除',
        value: nodeConfig.replaceValue !== undefined ? nodeConfig.replaceValue : '',
        onChange: (v) => onChange('replaceValue', v)
      }
    ]
  },

  rename_columns: (node, files, onChange) => {
    const nodeConfig = node.data?.config || {}
    const file = files.find(f => f.id === nodeConfig.fileId) || files[0]
    const columns = file?.headers || []
    const renames = nodeConfig.renames || []
    
    return [
      {
        label: '选择数据源',
        type: 'select',
        fieldName: 'fileId',
        options: [
          { value: '', label: '请选择数据源' },
          ...files.map(f => ({ value: f.id, label: f.name }))
        ],
        value: nodeConfig.fileId || files[0]?.id || '',
        onChange: (v) => onChange('fileId', v)
      },
      {
        label: '要重命名的列',
        type: 'checkbox',
        fieldName: 'renames_select',
        columns,
        value: renames.map(r => r.old),
        onChange: (colName, checked) => {
          if (checked) {
            onChange('renames', [...renames, { old: colName, new: colName }])
          } else {
            onChange('renames', renames.filter(r => r.old !== colName))
          }
        }
      },
      ...renames.map((r, i) => ({
        label: `"${r.old}" → 新名称`,
        type: 'input',
        fieldName: `renames.${i}.new`,
        value: r.new,
        onChange: (v) => onChange(`renames.${i}.new`, v)
      }))
    ]
  },

  sort: (node, files, onChange) => {
    const nodeConfig = node.data?.config || {}
    const file = files.find(f => f.id === nodeConfig.fileId) || files[0]
    const columns = file?.headers || []
    
    return [
      {
        label: '选择数据源',
        type: 'select',
        fieldName: 'fileId',
        options: [
          { value: '', label: '请选择数据源' },
          ...files.map(f => ({ value: f.id, label: f.name }))
        ],
        value: nodeConfig.fileId || files[0]?.id || '',
        onChange: (v) => onChange('fileId', v)
      },
      {
        label: '排序列（可多选）',
        type: 'checkbox',
        fieldName: 'sortBy',
        columns,
        value: nodeConfig.sortBy || [],
        onChange: (colName, checked) => {
          onChange('sortBy', [colName, checked], true)
        }
      },
      {
        label: '排序方式',
        type: 'select',
        fieldName: 'ascending',
        options: [
          { value: 'true', label: '升序（A→Z）' },
          { value: 'false', label: '降序（Z→A）' }
        ],
        value: nodeConfig.ascending ?? 'true',
        onChange: (v) => onChange('ascending', v)
      }
    ]
  },

  logic_and: (node, files, onChange) => [
    {
      label: '说明',
      type: 'info',
      info: '将上游所有「条件筛选」节点用 AND（与）逻辑组合，仅保留同时满足所有条件的行。\n\n使用方法：将多个条件筛选节点的输出连接到此节点即可。'
    }
  ],

  logic_or: (node, files, onChange) => [
    {
      label: '说明',
      type: 'info',
      info: '将上游所有「条件筛选」节点用 OR（或）逻辑组合，保留满足任一条件的行。\n\n使用方法：将多个条件筛选节点的输出连接到此节点即可。'
    }
  ],

  new_data: (node, files, onChange) => [
    {
      label: '新数据变量名',
      type: 'input',
      fieldName: 'varName',
      placeholder: 'checkpoint_1',
      value: node.data?.config?.varName || 'checkpoint_1',
      onChange: (v) => onChange('varName', v)
    },
    {
      label: '说明',
      type: 'info',
      info: '保存当前数据处理结果为一个新的数据副本。连接线之后的节点将从此数据副本开始处理，而不是从原始数据开始。'
    }
  ],

  output: (node, files, onChange) => {
    const nodeConfig = node.data?.config || {}
    const format = nodeConfig.format || 'csv'
    const filename = nodeConfig.filename || 'output.csv'
    const extMap = { csv: '.csv', excel: '.xlsx', json: '.json' }
    
    return [
      {
        label: '输出格式',
        type: 'select',
        fieldName: 'format',
        options: [
          { value: 'csv', label: 'CSV' },
          { value: 'excel', label: 'Excel' },
          { value: 'json', label: 'JSON' }
        ],
        value: format,
        onChange: (v) => {
          onChange('format', v)
          // 自动更新文件名后缀
          const baseName = filename.replace(/\.[^.]+$/, '') || 'output'
          onChange('filename', baseName + extMap[v])
        }
      },
      {
        label: '输出文件名',
        type: 'input',
        fieldName: 'filename',
        placeholder: 'output.csv',
        value: filename,
        onChange: (v) => onChange('filename', v)
      }
    ]
  }
}

const nodeLabels = {
  input: '数据输入',
  select_columns: '选择列',
  drop_columns: '删除列',
  filter_empty: '清理空行',
  filter_condition: '条件筛选',
  filter_remove: '条件去除',
  add_column: '添加列',
  split_column: '分列',
  sort: '排序',
  group_by: '分类汇总',
  pivot: '透视汇总',
  drop_duplicates: '去重',
  outliers: '异常值处理',
  find_replace: '查找替换',
  rename_columns: '更改列名',
  logic_and: 'AND 与',
  logic_or: 'OR 或',
  new_data: '新数据',
  merge: '垂直拼接',
  vlookup: '关联拼接',
  output: '数据输出'
}

// 根据配置生成节点描述文本
function buildDescription(nodeType, config, files) {
  const getFile = (fileId) => files.find(f => f.id === fileId)?.name || ''
  switch (nodeType) {
    case 'input':
      return config.fileId ? getFile(config.fileId) : '点击配置'
    case 'select_columns': {
      const cols = config.columns
      if (!cols || cols.length === 0) return '未选择列'
      return cols.length <= 3 ? cols.join(', ') : `${cols.slice(0, 3).join(', ')} 等${cols.length}列`
    }
    case 'drop_columns': {
      const dcols = config.dropCols
      if (!dcols || dcols.length === 0) return '未选择列'
      return `删除: ${dcols.length <= 2 ? dcols.join(', ') : `${dcols.slice(0, 2).join(', ')} 等${dcols.length}列`}`
    }
    case 'filter_empty': {
      const actionMap = { drop_rows: '删除行', drop_cols: '删除列', fill_zero: '填0', fill_mean: '填均值', fill_median: '填中位数', fill_ffill: '前值填充', fill_bfill: '后值填充' }
      const scopeText = config.scope === 'all' ? '全表' : '选中列'
      return `${scopeText} ${actionMap[config.action] || config.action}`
    }
    case 'filter_condition':
      return config.column ? `${config.column} ${config.operator || '='} ${config.value || '?'}` : '点击配置'
    case 'filter_remove':
      return config.column ? `去除: ${config.column} ${config.operator || '='} ${config.value || '?'}` : '点击配置'
    case 'add_column':
      return config.name ? `新列: ${config.name}` : '点击配置'
    case 'split_column':
      return config.column ? `拆分: ${config.column} (分隔: ${config.delimiter || ','})` : '点击配置'
    case 'sort': {
      const sortCols = config.sortBy
      if (!sortCols || sortCols.length === 0) return '点击配置'
      const dir = config.ascending === 'false' ? '降序' : '升序'
      return `按 ${sortCols.join(', ')} ${dir}`
    }
    case 'group_by':
      return config.groupBy ? `按 ${config.groupBy} 分组` : '点击配置'
    case 'pivot': {
      const idx = config.index
      const vals = config.values
      if (!idx || idx.length === 0) return '点击配置'
      return `透视: ${idx.join(', ')}, 值: ${vals ? vals.join(', ') : ''}`
    }
    case 'drop_duplicates': {
      const subset = config.subset
      if (!subset || subset.length === 0) return '全列去重'
      return `按 ${subset.join(', ')} 去重`
    }
    case 'outliers':
      return config.findValue ? `异常值: "${config.findValue}" ${config.action === 'delete' ? '删除' : '替换'}` : '点击配置'
    case 'find_replace':
      return config.findValue ? `查找 "${config.findValue}" → "${config.replaceValue}"` : '点击配置'
    case 'rename_columns': {
      const rn = config.renames || []
      if (rn.length === 0) return '点击配置'
      return rn.map(r => `${r.old}→${r.new}`).join(', ')
    }
    case 'merge':
      return '垂直拼接两个数据表'
    case 'vlookup': {
      const lk = config.leftKey
      const rc = config.returnColumns
      if (!lk || lk.length === 0) return '点击配置'
      return `关联: ${lk.join(', ')} → ${rc && rc.length > 0 ? rc.join(', ') : '?'}`
    }
    case 'output':
      return config.filename ? `${config.filename}` : '点击配置'
    case 'logic_and':
      return 'AND: 同时满足所有条件'
    case 'logic_or':
      return 'OR: 满足任一条件'
    case 'new_data':
      return config.varName ? `数据快照: ${config.varName}` : '点击配置'
    default:
      return '点击配置'
  }
}

export default function ConfigPanel({ node, files, nodes, onSave, onClose, onDelete }) {
  // 确保 config 存在，提供默认值
  const safeConfig = node.data?.config || {}
  const [config, setConfig] = useState(safeConfig)
  const [label, setLabel] = useState(node.data?.label || '')
  
  // 首次加载或节点变化时同步 config
  useEffect(() => {
    setConfig(node.data?.config || {})
  }, [node.id])
  
  const nodeType = node.data?.type
  
  // 使用 useMemo 缓存 fields，确保正确响应 config 变化
  const handleConfigChange = (key, value, isCheckbox) => {
    setConfig(prev => {
      if (isCheckbox) {
        // value 是 [colName, checked]
        const [colName, checked] = value
        const current = prev[key] || []
        const newValue = checked
          ? (current.includes(colName) ? current : [...current, colName])
          : current.filter(c => c !== colName)
        return { ...prev, [key]: newValue }
      }
      // 支持嵌套键如 'aggfuncs.val1'
      if (key.startsWith('aggfuncs.')) {
        const valCol = key.substring('aggfuncs.'.length)
        return { ...prev, aggfuncs: { ...(prev.aggfuncs || {}), [valCol]: value } }
      }
      // 支持嵌套键如 'renames.0.new'
      if (key.startsWith('renames.') && key.endsWith('.new')) {
        const parts = key.split('.')
        const idx = parseInt(parts[1])
        const newRenames = [...(prev.renames || [])]
        if (newRenames[idx]) {
          newRenames[idx] = { ...newRenames[idx], new: value }
        }
        return { ...prev, renames: newRenames }
      }
      return { ...prev, [key]: value }
    })
  }
  
  const fields = useMemo(() => {
    // 传入 proxyNode 使 configFields 函数能看到最新的 config 状态
    const proxyNode = { ...node, data: { ...node.data, config } }
    return configFields[nodeType]?.(proxyNode, files, handleConfigChange) || []
  }, [nodeType, files.length, config])

  const handleSave = () => {
    const description = buildDescription(nodeType, config, files)
    onSave({
      ...node,
      data: {
        ...node.data,
        config,
        label: label || nodeLabels[nodeType],
        description
      }
    })
  }

  return (
    <div className="config-overlay" onClick={onClose}>
      <div className="config-panel" onClick={e => e.stopPropagation()}>
        <div className="config-header">
          <h3 className="config-title">
            <span className="config-icon"
              style={{ background: `color-mix(in srgb, ${nodeColorMap[nodeType] || 'var(--text-muted)'} 12%, transparent)`, color: nodeColorMap[nodeType] || 'var(--text-muted)' }}>
              {(() => {
                const Icon = nodeIconMap[nodeType]
                return Icon ? <Icon size={14} strokeWidth={1.8} /> : null
              })()}
            </span>
            {nodeLabels[nodeType] || '配置'}
          </h3>
          <button className="config-close" onClick={onClose}>
            <X size={16} strokeWidth={1.8} />
          </button>
        </div>
        
        <div className="config-body">
          <div className="config-field">
            <label className="config-label">节点名称</label>
            <input
              type="text"
              className="config-input"
              value={label}
              onChange={e => setLabel(e.target.value)}
              placeholder="输入节点名称"
            />
          </div>
          
          {fields.map((field, index) => (
            <div key={index} className="config-field">
              <label className="config-label">{field.label}</label>
              
              {field.type === 'input' && (
                <input
                  type="text"
                  className="config-input"
                  value={field.fieldName ? (config[field.fieldName] ?? field.value ?? '') : (field.value || '')}
                  onChange={e => field.onChange(e.target.value)}
                  placeholder={field.placeholder}
                />
              )}
              
              {field.type === 'textarea' && (
                <textarea
                  className="config-textarea"
                  value={field.fieldName ? (config[field.fieldName] ?? field.value ?? '') : (field.value || '')}
                  onChange={e => field.onChange(e.target.value)}
                  placeholder={field.placeholder}
                />
              )}
              
              {field.type === 'select' && (
                <select
                  className="config-select"
                  value={config[field.fieldName] || field.value || ''}
                  onChange={e => field.onChange(e.target.value)}
                >
                  {field.options.map(opt => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              )}
              
              {field.type === 'checkbox' && field.columns && (
                <div className="checkbox-group">
                  {field.selectAll && (
                    <label className="checkbox-item select-all-item">
                      <input
                        type="checkbox"
                        checked={(config[field.fieldName] || []).length === field.columns.length && field.columns.length > 0}
                        onChange={e => {
                          const allCols = e.target.checked ? [...field.columns] : []
                          setConfig(prev => ({ ...prev, [field.fieldName]: allCols }))
                        }}
                      />
                      <span style={{ fontWeight: 600 }}>全选</span>
                    </label>
                  )}
                  {field.columns.map(col => (
                    <label key={col} className="checkbox-item">
                      <input
                        type="checkbox"
                        checked={(config[field.fieldName] || field.value || []).includes(col)}
                        onChange={e => field.onChange(col, e.target.checked)}
                      />
                      <span>{col}</span>
                    </label>
                  ))}
                </div>
              )}
              
              {field.type === 'aggfunc_select' && (
                <select
                  className="config-select"
                  value={config.aggfuncs?.[field.valueCol] || field.value || 'sum'}
                  onChange={e => field.onChange(e.target.value)}
                >
                  {field.options.map(opt => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              )}
              
              {field.type === 'info' && (
                <div className="config-info">{field.info}</div>
              )}
            </div>
          ))}
        </div>
        
        <div className="config-footer">
          <button className="btn btn-danger" onClick={onDelete}>
            删除节点
          </button>
          <button className="btn btn-primary" onClick={handleSave}>
            保存配置
          </button>
        </div>
      </div>
    </div>
  )
}
