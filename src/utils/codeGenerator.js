// 安全：转义字符串中的反斜杠和单引号，防止 Python 代码注入
function sanitizeStr(str) {
  if (str == null) return ''
  return String(str).replace(/\\/g, '\\\\').replace(/'/g, "\\'")
}

export function generatePythonCode(nodes, edges, files) {
  if (nodes.length <= 1) {
    return `# VisTabProcess - 可视化表格处理代码生成器
# 请在左侧添加处理节点来生成代码

import pandas as pd
import numpy as np

# 示例: 读取数据
# df = pd.read_csv('your_file.csv')
`
  }

  // 找到所有输入节点
  const inputNodes = nodes.filter(n => n.data.type === 'input')
  const processNodes = nodes.filter(n => n.data.type !== 'input' && n.data.type !== 'output')
  const outputNodes = nodes.filter(n => n.data.type === 'output')

  // 构建节点顺序（拓扑排序）
  const nodeOrder = []
  const visited = new Set()
  
  const addNodeAndDeps = (nodeId) => {
    if (visited.has(nodeId)) return
    visited.add(nodeId)
    
    const incomingEdges = edges.filter(e => e.target === nodeId)
    incomingEdges.forEach(edge => addNodeAndDeps(edge.source))
    
    const node = nodes.find(n => n.id === nodeId)
    if (node) nodeOrder.push(node)
  }
  
  // 从输出节点反向查找
  outputNodes.forEach(node => {
    const incomingEdges = edges.filter(e => e.target === node.id)
    incomingEdges.forEach(edge => addNodeAndDeps(edge.source))
  })
  
  // 添加所有输入节点
  inputNodes.forEach(node => {
    if (!visited.has(node.id)) {
      nodeOrder.push(node)
    }
  })

  // 生成代码头部
  let code = `"""
VisTabProcess 自动生成的表格处理代码
"""
import pandas as pd
import numpy as np

# ============================================================
# 数据读取
# ============================================================
`

  // 生成数据读取代码
  const fileVars = {}
  files.forEach((file, index) => {
    const varName = `df${index === 0 ? '' : index + 1}`
    const ext = file.type === 'xlsx' ? 'xlsx' : 'csv'
    code += `# ${file.name}\n`
    code += `${varName} = pd.read_${ext === 'xlsx' ? 'excel' : 'csv'}('${sanitizeStr(file.name)}')\n`
    fileVars[file.id] = varName
  })
  
  if (files.length === 0) {
    code += `# 请在左侧上传表格文件\ndf = pd.DataFrame()  # 示例\n`
    fileVars['default'] = 'df'
  }

  // 变量追踪：记录每个节点处理后使用的变量名
  const nodeVarMap = {}

  // 获取节点应使用的变量名（从上游链路追踪）
  const getVarForNode = (nodeId) => {
    if (nodeVarMap[nodeId]) return nodeVarMap[nodeId]
    const incoming = edges.filter(e => e.target === nodeId)
    for (const edge of incoming) {
      const v = nodeVarMap[edge.source]
      if (v) return v
    }
    return null
  }

  // 找出被 AND/OR 消费的 filter_condition 节点
  const consumedFilters = new Set()
  nodes.filter(n => n.data.type === 'logic_and' || n.data.type === 'logic_or').forEach(logicNode => {
    edges.filter(e => e.target === logicNode.id).forEach(edge => {
      const src = nodes.find(n => n.id === edge.source)
      if (src && src.data.type === 'filter_condition') {
        consumedFilters.add(src.id)
      }
    })
  })

  // 为被消费的 filter 生成条件变量的计数器
  let condCounter = 0
  
  code += `\n# ============================================================\n`
  code += `# 数据处理流程\n`
  code += `# ============================================================\n\n`

  // 按照拓扑排序处理节点
  const processedNodes = new Set()
  
  const generateCondition = (dfName, config) => {
    const col = config.column
    const op = config.operator
    const val = config.value
    
    if (!col || !op) return null
    
    if (op === 'contains') {
      return `${dfName}['${col}'].str.contains('${sanitizeStr(val)}', na=False)`
    } else if (op === 'startswith') {
      return `${dfName}['${col}'].str.startswith('${sanitizeStr(val)}', na=False)`
    } else if (op === 'endswith') {
      return `${dfName}['${col}'].str.endswith('${sanitizeStr(val)}', na=False)`
    } else if (['==', '!=', '>', '<', '>=', '<='].includes(op)) {
      const numVal = isNaN(Number(val)) ? `'${sanitizeStr(val)}'` : val
      return `${dfName}['${col}'] ${op} ${numVal}`
    }
    return null
  }
  
  const processNode = (node) => {
    if (processedNodes.has(node.id)) return
    
    const config = node.data.config || {}
    const fileId = config.fileId || Object.keys(fileVars)[0]
    let dfName = fileVars[fileId] || 'df'
    
    // 从上游链路获取变量覆盖
    const varOverride = getVarForNode(node.id)
    if (varOverride) {
      dfName = varOverride
    }
    
    switch (node.data.type) {
      case 'select_columns':
        if (config.columns?.length > 0) {
          code += `# ${node.data.label}\n`
          code += `${dfName} = ${dfName}[${config.columns.map(c => `'${c}'`).join(', ')}]\n`
        }
        break
        
      case 'drop_columns':
        if (config.dropCols?.length > 0) {
          code += `# ${node.data.label}\n`
          code += `${dfName} = ${dfName}.drop(columns=${config.dropCols.map(c => `'${c}'`).join(', ')})\n`
        }
        break
        
      case 'filter_empty': {
        code += `# ${node.data.label}\n`
        const emptyAction = config.action || 'drop_rows'
        const emptyScope = config.scope || 'all'
        const emptyCols = config.targetColumns || []
        
        if (emptyScope === 'selected' && emptyCols.length > 0) {
          const colsStr = emptyCols.map(c => `'${c}'`).join(', ')
          switch (emptyAction) {
            case 'drop_rows':
              code += `${dfName} = ${dfName}.dropna(subset=[${colsStr}])\n`
              break
            case 'drop_cols':
              code += `${dfName} = ${dfName}.dropna(subset=[${colsStr}], axis=1, how='all')\n`
              break
            case 'fill_zero':
              code += `${dfName}[${colsStr}] = ${dfName}[${colsStr}].fillna(0)\n`
              break
            case 'fill_mean':
              code += `for col in [${colsStr}]:\n`
              code += `    ${dfName}[col] = ${dfName}[col].fillna(${dfName}[col].mean())\n`
              break
            case 'fill_median':
              code += `for col in [${colsStr}]:\n`
              code += `    ${dfName}[col] = ${dfName}[col].fillna(${dfName}[col].median())\n`
              break
            case 'fill_ffill':
              code += `${dfName}[${colsStr}] = ${dfName}[${colsStr}].ffill()\n`
              break
            case 'fill_bfill':
              code += `${dfName}[${colsStr}] = ${dfName}[${colsStr}].bfill()\n`
              break
          }
        } else {
          switch (emptyAction) {
            case 'drop_rows':
              code += `${dfName} = ${dfName}.dropna()\n`
              break
            case 'drop_cols':
              code += `${dfName} = ${dfName}.dropna(axis=1, how='all')\n`
              break
            case 'fill_zero':
              code += `${dfName} = ${dfName}.fillna(0)\n`
              break
            case 'fill_mean':
              code += `${dfName} = ${dfName}.fillna(${dfName}.mean(numeric_only=True))\n`
              break
            case 'fill_median':
              code += `${dfName} = ${dfName}.fillna(${dfName}.median(numeric_only=True))\n`
              break
            case 'fill_ffill':
              code += `${dfName} = ${dfName}.ffill()\n`
              break
            case 'fill_bfill':
              code += `${dfName} = ${dfName}.bfill()\n`
              break
          }
        }
        break
      }
        
      case 'filter_condition': {
        const condition = generateCondition(dfName, config)
        if (condition) {
          code += `# ${node.data.label}\n`
          if (consumedFilters.has(node.id)) {
            // 被 AND/OR 消费：只生成条件变量，不应用筛选
            condCounter++
            code += `cond_${condCounter} = ${condition}\n`
          } else {
            code += `${dfName} = ${dfName}[${condition}]\n`
          }
        }
        break
      }
        
      case 'filter_remove': {
        const condition = generateCondition(dfName, config)
        if (condition) {
          code += `# ${node.data.label}\n`
          code += `${dfName} = ${dfName}[~(${condition})]\n`
        }
        break
      }
        
      case 'add_column':
        if (config.name && config.expression) {
          code += `# ${node.data.label}\n`
          code += `${dfName}['${config.name}'] = ${config.expression.replace(/df/g, dfName)}\n`
        }
        break
        
      case 'split_column':
        if (config.column && config.delimiter) {
          code += `# ${node.data.label}\n`
          const prefix = config.prefix || config.column
          const delim = config.delimiter === ',' ? "','" : config.delimiter
          code += `split_result = ${dfName}['${config.column}'].str.split('${delim}', expand=True)\n`
          code += `for i, col in enumerate(split_result.columns):\n`
          code += `    ${dfName}['${prefix}_' + str(i + 1)] = split_result[col]\n`
          code += `${dfName} = ${dfName}.drop(columns=['${config.column}'])\n`
        }
        break
        
      case 'sort':
        if (config.sortBy?.length > 0) {
          code += `# ${node.data.label}\n`
          const ascending = config.ascending !== 'false'
          code += `${dfName} = ${dfName}.sort_values(by=[${config.sortBy.map(c => `'${c}'`).join(', ')}], ascending=${ascending})\n`
          code += `${dfName} = ${dfName}.reset_index(drop=True)\n`
        }
        break
        
      case 'group_by':
        if (config.groupBy && config.aggColumn) {
          code += `# ${node.data.label}\n`
          code += `${dfName} = ${dfName}.groupby('${config.groupBy}')['${config.aggColumn}'].${config.aggFunc}().reset_index()\n`
        }
        break
        
      case 'pivot': {
        const indexCols = config.index || []
        const pivotCols = config.pivotColumns || []
        const valueCols = config.values || []
        const aggfuncs = config.aggfuncs || {}
        
        if (indexCols.length > 0 && valueCols.length > 0) {
          code += `# ${node.data.label}\n`
          
          const idxParam = indexCols.map(c => `'${c}'`).join(', ')
          const colsParam = pivotCols.length > 0 ? `columns=[${pivotCols.map(c => `'${c}'`).join(', ')}], ` : ''
          
          // 构建聚合函数字典
          let aggfuncStr
          if (valueCols.length === 1) {
            aggfuncStr = `'${aggfuncs[valueCols[0]] || 'sum'}'`
          } else {
            const entries = valueCols.map(v => `    '${v}': '${aggfuncs[v] || 'sum'}'`).join(',\n')
            aggfuncStr = `{\n${entries}\n}`
          }
          
          code += `${dfName} = pd.pivot_table(\n`
          code += `    ${dfName},\n`
          code += `    index=[${idxParam}],\n`
          if (pivotCols.length > 0) {
            code += `    columns=[${pivotCols.map(c => `'${c}'`).join(', ')}],\n`
          }
          code += `    values=[${valueCols.map(v => `'${v}'`).join(', ')}],\n`
          code += `    aggfunc=${aggfuncStr}\n`
          code += `).reset_index()\n`
        }
        break
      }
        
      case 'find_replace': {
        const frFind = config.findValue
        if (frFind !== undefined && frFind !== '') {
          code += `# ${node.data.label}\n`
          const frScope = config.scope || 'all'
          const frCols = config.targetColumns || []
          const frReplace = config.replaceValue !== undefined ? config.replaceValue : ''
          
          const frColsList = frScope === 'selected' && frCols.length > 0
            ? frCols.map(c => `'${c}'`).join(', ')
            : `${dfName}.columns.tolist()`
          
          if (frReplace === '') {
            // 删除（替换为空字符串）
            code += `for col in [${frColsList}]:\n`
            code += `    ${dfName}[col] = ${dfName}[col].astype(str).str.replace('${sanitizeStr(frFind)}', '', regex=False)\n`
          } else {
            code += `for col in [${frColsList}]:\n`
            code += `    ${dfName}[col] = ${dfName}[col].astype(str).str.replace('${sanitizeStr(frFind)}', '${sanitizeStr(frReplace)}', regex=False)\n`
          }
        }
        break
      }
        
      case 'rename_columns': {
        const renames = config.renames || []
        const validRenames = renames.filter(r => r.old && r.new && r.old !== r.new)
        if (validRenames.length > 0) {
          code += `# ${node.data.label}\n`
          code += `${dfName} = ${dfName}.rename(columns={\n`
          validRenames.forEach(r => {
            code += `    '${r.old}': '${r.new}',\n`
          })
          code += `})\n`
        }
        break
      }
        
      case 'drop_duplicates':
        if (config.subset?.length > 0) {
          code += `# ${node.data.label}\n`
          code += `${dfName} = ${dfName}.drop_duplicates(subset=[${config.subset.map(c => `'${c}'`).join(', ')}])\n`
        } else {
          code += `# ${node.data.label}\n`
          code += `${dfName} = ${dfName}.drop_duplicates()\n`
        }
        break
        
      case 'outliers': {
        const outFind = config.findValue
        if (outFind) {
          code += `# ${node.data.label}\n`
          const outAction = config.action || 'delete'
          const outScope = config.scope || 'all'
          const outCols = config.targetColumns || []
          
          // 构建查找条件
          const colsList = outScope === 'selected' && outCols.length > 0
            ? outCols.map(c => `'${c}'`).join(', ')
            : `${dfName}.columns.tolist()`
          
          code += `# 查找异常值: "${outFind}"\n`
          
          if (outAction === 'delete') {
            code += `for col in [${colsList}]:\n`
            code += `    mask = ${dfName}[col].astype(str).str.strip() == '${sanitizeStr(outFind)}'\n`
            code += `    ${dfName} = ${dfName}[~mask]\n`
          } else if (outAction === 'replace') {
            const outReplace = config.replaceValue || ''
            code += `for col in [${colsList}]:\n`
            code += `    ${dfName}[col] = ${dfName}[col].astype(str).str.strip().replace('${sanitizeStr(outFind)}', '${sanitizeStr(outReplace)}')\n`
          } else if (outAction === 'replace_nan') {
            code += `for col in [${colsList}]:\n`
            code += `    mask = ${dfName}[col].astype(str).str.strip() == '${sanitizeStr(outFind)}'\n`
            code += `    ${dfName}[col] = ${dfName}[col].where(~mask, np.nan)\n`
          } else if (outAction === 'replace_mean') {
            code += `for col in [${colsList}]:\n`
            code += `    mask = ${dfName}[col].astype(str).str.strip() == '${sanitizeStr(outFind)}'\n`
            code += `    ${dfName}[col] = ${dfName}[col].where(~mask, pd.to_numeric(${dfName}[col], errors='coerce').mean())\n`
          } else if (outAction === 'replace_median') {
            code += `for col in [${colsList}]:\n`
            code += `    mask = ${dfName}[col].astype(str).str.strip() == '${sanitizeStr(outFind)}'\n`
            code += `    ${dfName}[col] = ${dfName}[col].where(~mask, pd.to_numeric(${dfName}[col], errors='coerce').median())\n`
          }
        }
        break
      }
        
      case 'logic_and':
      case 'logic_or': {
        const isAnd = node.data.type === 'logic_and'
        const opSymbol = isAnd ? ' & ' : ' | '
        
        // 收集上游条件
        const upstreamEdges = edges.filter(e => e.target === node.id)
        const conditions = upstreamEdges.map(edge => {
          const src = nodes.find(n => n.id === edge.source)
          if (!src) return null
          
          // 从已生成的条件变量中查找
          const filterIdx = [...consumedFilters].indexOf(src.id)
          // 被消费的 filter 按 condCounter 顺序生成，需要查找
          // 简化：从上游 filter 节点直接生成条件
          const srcConfig = src.data.config || {}
          const srcFileId = srcConfig.fileId || Object.keys(fileVars)[0]
          let srcDf = fileVars[srcFileId] || 'df'
          const srcOverride = getVarForNode(src.id)
          if (srcOverride) srcDf = srcOverride
          
          return generateCondition(srcDf, srcConfig)
        }).filter(Boolean)
        
        if (conditions.length > 0) {
          code += `# ${node.data.label} (${isAnd ? 'AND' : 'OR'})\n`
          code += `${dfName} = ${dfName}[${conditions.join(opSymbol)}]\n`
        }
        break
      }
        
      case 'new_data': {
        const varName = config.varName || 'checkpoint_1'
        code += `# ${node.data.label} - 保存数据快照\n`
        code += `${varName} = ${dfName}.copy()\n`
        // new_data 节点输出新变量名
        nodeVarMap[node.id] = varName
        processedNodes.add(node.id)
        return // 提前返回，不走下面的通用 nodeVarMap 设置
      }
        
      case 'merge': {
        code += `# ${node.data.label} - 垂直拼接\n`
        code += `# 注意：两个表的列名（表头）需保持一致\n`
        // 从上游连接获取变量
        const mergeUpstreams = edges.filter(e => e.target === node.id)
        const mergeVars = mergeUpstreams.map(e => nodeVarMap[e.source] || fileVars[e.source] || 'df').filter(Boolean)
        if (mergeVars.length >= 2) {
          code += `df = pd.concat([${mergeVars.join(', ')}], ignore_index=True)\n`
        } else if (mergeVars.length === 1) {
          code += `# 仅连接了一个数据源\n`
          code += `df = ${mergeVars[0]}.copy()\n`
        } else {
          code += `df = pd.DataFrame()  # 未连接数据源\n`
        }
        nodeVarMap[node.id] = 'df'
        processedNodes.add(node.id)
        return
      }
        
      case 'vlookup': {
        const leftKeys = config.leftKey || []
        const rightKeys = config.rightKey || []
        const returnCols = config.returnColumns || []
        if (leftKeys.length > 0 && rightKeys.length > 0) {
          code += `# ${node.data.label}\n`
          const rightFile = fileVars[config.fileId2] || 'df2'
          const rightCols = [...new Set([...rightKeys, ...returnCols])]
          code += `df = pd.merge(${dfName}, ${rightFile}[${rightCols.map(c => `'${c}'`).join(', ')}], `
          if (leftKeys.length === 1 && rightKeys.length === 1) {
            code += `left_on='${leftKeys[0]}', right_on='${rightKeys[0]}', how='left')\n`
          } else {
            code += `left_on=[${leftKeys.map(k => `'${k}'`).join(', ')}], right_on=[${rightKeys.map(k => `'${k}'`).join(', ')}], how='left')\n`
          }
          // 删除右表关联列（已合并到左表）
          code += `df = df.drop(columns=[${rightKeys.map(k => `'${k}'`).join(', ')}])\n`
          nodeVarMap[node.id] = 'df'
          processedNodes.add(node.id)
          return
        }
        break
      }
        
      case 'output': {
        code += `\n# ============================================================\n`
        code += `# 数据输出\n`
        code += `# ============================================================\n`
        const outputFile = config.filename || 'output.csv'
        const format = config.format || 'csv'
        code += `# 保存结果到 ${outputFile}\n`
        if (format === 'csv') {
          code += `${dfName}.to_csv('${sanitizeStr(outputFile)}', index=False, encoding='utf-8-sig')\n`
        } else if (format === 'excel') {
          code += `${dfName}.to_excel('${sanitizeStr(outputFile)}', index=False)\n`
        } else {
          code += `${dfName}.to_json('${sanitizeStr(outputFile)}', orient='records', force_ascii=False)\n`
        }
        break
      }
        
      default:
        break
    }
    
    // 记录当前节点使用的变量，供下游节点查询
    if (!nodeVarMap[node.id]) {
      nodeVarMap[node.id] = dfName
    }
    
    processedNodes.add(node.id)
  }

  // 按顺序处理所有节点
  nodeOrder.forEach(node => {
    if (node.data.type !== 'input') {
      processNode(node)
    }
  })

  // 如果有输出节点没有在处理流程中，添加默认输出
  const hasOutput = nodeOrder.some(n => n.data.type === 'output')
  if (!hasOutput) {
    // 确定最终变量名
    const finalVar = nodeVarMap[nodeOrder[nodeOrder.length - 1]?.id] || 'df'
    code += `\n# ============================================================\n`
    code += `# 数据输出（默认）\n`
    code += `# ============================================================\n`
    code += `${finalVar}.to_csv('output.csv', index=False, encoding='utf-8-sig')\n`
  }

  code += `\n# ============================================================\n`
  code += `# 处理完成\n`
  // 确定最终的 df 变量名
  const lastNode = nodeOrder.filter(n => n.data.type !== 'output' && n.data.type !== 'logic_and' && n.data.type !== 'logic_or').pop()
  const finalDf = lastNode ? (nodeVarMap[lastNode.id] || 'df') : 'df'
  code += `print("数据处理完成！")\n`
  code += `print(f"最终数据形状: {${finalDf}.shape}")\n`
  code += `print(${finalDf}.head())\n`

  return code
}
