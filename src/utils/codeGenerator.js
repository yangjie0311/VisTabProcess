// 安全：转义字符串中的反斜杠和单引号，防止 Python 代码注入
function sanitizeStr(str) {
  if (str == null) return ''
  return String(str).replace(/\\/g, '\\\\').replace(/'/g, "\\'")
}

// 安全的 Python 变量名：只保留字母数字和下划线，不以数字开头
function safeVarName(str) {
  if (!str) return ''
  return str.replace(/[^\w]/g, '_').replace(/^(\d)/, '_$1')
}

export function generatePythonCode(nodes, edges, files) {
  if (nodes.length <= 1) {
    return `# VisTabProcess - 可视化表格处理代码生成器
# 请在左侧添加处理节点来生成代码

import pandas as pd
# import numpy as np   如果需要再去掉"#"号

# 示例: 读取数据
# df = pd.read_csv('your_file.csv')
`
  }

  const inputNodes = nodes.filter(n => n.data.type === 'input')
  const outputNodes = nodes.filter(n => n.data.type === 'output')

  // 构建节点顺序（拓扑排序）
  const nodeOrder = []
  const visited = new Set()

  const addNodeAndDeps = (nodeId) => {
    if (visited.has(nodeId)) return
    visited.add(nodeId)
    edges.filter(e => e.target === nodeId).forEach(edge => addNodeAndDeps(edge.source))
    const node = nodes.find(n => n.id === nodeId)
    if (node) nodeOrder.push(node)
  }

  // 从输出节点反向查找（包含 output 节点本身）
  outputNodes.forEach(node => {
    addNodeAndDeps(node.id)
  })

  // 添加未连接的输入节点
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
# import numpy as np   如果需要再去掉"#"号

# ============================================================
# 数据读取
# ============================================================
`

  // 变量追踪：记录每个节点处理后使用的变量名
  const nodeVarMap = {}
  // fileId -> varName 映射（向后兼容，用于无上游连接时的回退）
  const fileVars = {}
  // 已生成的文件读取（避免重复读取相同文件+Sheet组合）
  const readFiles = new Map() // "fileId::sheetName" -> varName
  let readCounter = 0

  // 数据缩减节点的变量命名计数器：按节点类型分组计数
  // 如第一个条件筛选 → df_条件筛选_1，第二个条件筛选 → df_条件筛选_2
  const nodeTypeCounters = {}
  const nodeLabelMap = {
    filter_condition: 'filter_condition',
    filter_remove: 'filter_remove',
    group_by: 'group_by',
    pivot: 'pivot',
    merge: 'merge',
    vlookup: 'vlookup',
    filter_empty: 'filter_empty',
    outliers: 'outliers',
    drop_duplicates: 'drop_duplicates',
    logic_and: 'logic_and',
    logic_or: 'logic_or',
    skip_rows: 'skip_rows',
    explode: 'explode',
  }

  // 判断节点是否为数据缩减型（处理后不再是全量数据，需要独立变量名）
  const isReducingNode = (type) => [
    'filter_condition', 'filter_remove', 'group_by', 'pivot',
    'merge', 'vlookup', 'filter_empty', 'outliers',
    'drop_duplicates', 'logic_and', 'logic_or',
    'skip_rows', 'explode'
  ].includes(type)

  // 为数据缩减型节点生成独立变量名
  const assignNewVar = (node) => {
    const type = node.data.type
    const label = nodeLabelMap[type] || node.data.label || type
    if (!nodeTypeCounters[type]) nodeTypeCounters[type] = 0
    nodeTypeCounters[type]++
    const newVar = `df_${safeVarName(label)}_${nodeTypeCounters[type]}`
    nodeVarMap[node.id] = newVar
    return newVar
  }

  // 为每个输入节点生成读取代码并映射到 nodeVarMap
  inputNodes.forEach(inputNode => {
    const config = inputNode.data.config || {}
    const fileId = config.fileId
    if (!fileId) {
      nodeVarMap[inputNode.id] = 'df'
      return
    }

    const file = files.find(f => f.id === fileId)
    if (!file) {
      nodeVarMap[inputNode.id] = 'df'
      return
    }

      const sheet = config.sheetName || ''
      const headerRow = config.headerRow ?? 0
      const fileKey = `${fileId}::${sheet}::${headerRow}`

    let varName
    if (readFiles.has(fileKey)) {
      varName = readFiles.get(fileKey)
    } else {
      varName = readCounter === 0 ? 'df' : `df${readCounter + 1}`
      readCounter++
      readFiles.set(fileKey, varName)

      if (file.type === 'xlsx') {
        const sheetLabel = sheet || file.sheetNames?.[0] || ''
        code += `# ${file.name}${sheetLabel ? ` [${sheetLabel}]` : ''}\n`
        const headerParam = headerRow !== 0 ? `, header=${headerRow}` : ''
        if (sheetLabel) {
          code += `${varName} = pd.read_excel('${sanitizeStr(file.name)}', sheet_name='${sanitizeStr(sheetLabel)}'${headerParam})\n`
        } else {
          code += `${varName} = pd.read_excel('${sanitizeStr(file.name)}'${headerParam})\n`
        }
      } else {
        code += `# ${file.name}\n`
        const headerParam = headerRow !== 0 ? `, header=${headerRow}` : ''
        code += `${varName} = pd.read_csv('${sanitizeStr(file.name)}'${headerParam})\n`
      }
    }

    nodeVarMap[inputNode.id] = varName
    if (!fileVars[fileId]) fileVars[fileId] = varName
  })

  if (readCounter === 0) {
    code += `# 请在左侧上传表格文件\ndf = pd.DataFrame()  # 示例\n`
    fileVars['default'] = 'df'
  }

  // 获取节点应使用的变量名（从上游链路追踪，管道核心）
  const getVarForNode = (nodeId) => {
    if (nodeVarMap[nodeId]) return nodeVarMap[nodeId]
    const incoming = edges.filter(e => e.target === nodeId)
    for (const edge of incoming) {
      const v = nodeVarMap[edge.source]
      if (v) return v
    }
    return null
  }

  // 通过指定 targetHandle 获取变量（用于双输入端口节点）
  const getVarForHandle = (nodeId, handleId) => {
    const edge = edges.find(e => e.target === nodeId && e.targetHandle === handleId)
    if (!edge) return null
    return nodeVarMap[edge.source] || null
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

  let condCounter = 0

  code += `\n# ============================================================\n`
  code += `# 数据处理流程\n`
  code += `# ============================================================\n\n`

  const processedNodes = new Set()

  const generateCondition = (dfName, config) => {
    const col = config.column
    const op = config.operator
    const val = config.value

    if (!col || !op) return null

    if (op === 'notnull') {
      return `${dfName}['${col}'].notna()`
    } else if (op === 'isnull') {
      return `${dfName}['${col}'].isna()`
    } else if (op === 'contains') {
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

    // 核心：优先从上游管道获取变量，无上游时回退到 config.fileId
    let dfName = getVarForNode(node.id)
    if (!dfName) {
      const fileId = config.fileId || Object.keys(fileVars)[0]
      dfName = fileVars[fileId] || 'df'
    }

    // 数据缩减型节点：分配独立变量名，避免覆盖原始数据
    let outVar = dfName
    if (isReducingNode(node.data.type)) {
      outVar = assignNewVar(node)
      // outVar 是当前节点输出的变量名（新变量）
      // dfName 仍然是上游输入变量名
    }

    switch (node.data.type) {
      case 'select_columns':
        if (config.columns?.length > 0) {
          code += `# ${node.data.label}\n`
          code += `${dfName} = ${dfName}[[${config.columns.map(c => `'${sanitizeStr(c)}'`).join(', ')}]]\n`
        }
        break

      case 'drop_columns':
        if (config.dropCols?.length > 0) {
          code += `# ${node.data.label}\n`
          code += `${dfName} = ${dfName}.drop(columns=[${config.dropCols.map(c => `'${sanitizeStr(c)}'`).join(', ')}])\n`
        }
        break

      case 'filter_empty': {
        code += `# ${node.data.label}\n`
        const emptyAction = config.action || 'drop_rows'
        const emptyScope = config.scope || 'all'
        const emptyCols = config.targetColumns || []

        if (emptyScope === 'selected' && emptyCols.length > 0) {
          const colsStr = emptyCols.map(c => `'${sanitizeStr(c)}'`).join(', ')
          switch (emptyAction) {
            case 'drop_rows':
              code += `${outVar} = ${dfName}.dropna(subset=[${colsStr}])\n`; break
            case 'drop_cols':
              code += `${outVar} = ${dfName}.dropna(subset=[${colsStr}], axis=1, how='all')\n`; break
            case 'fill_zero':
              code += `${outVar} = ${dfName}.copy()\n`
              code += `${outVar}[[${colsStr}]] = ${outVar}[[${colsStr}]].fillna(0)\n`; break
            case 'fill_mean':
              code += `${outVar} = ${dfName}.copy()\n`
              code += `for _col in [${colsStr}]:\n`
              code += `    if ${outVar}[_col].dtype in ['float64', 'int64']:\n`
              code += `        ${outVar}[_col] = ${outVar}[_col].fillna(${outVar}[_col].mean())\n`; break
            case 'fill_median':
              code += `${outVar} = ${dfName}.copy()\n`
              code += `for _col in [${colsStr}]:\n`
              code += `    if ${outVar}[_col].dtype in ['float64', 'int64']:\n`
              code += `        ${outVar}[_col] = ${outVar}[_col].fillna(${outVar}[_col].median())\n`; break
            case 'fill_ffill':
              code += `${outVar} = ${dfName}.copy()\n`
              code += `${outVar}[[${colsStr}]] = ${outVar}[[${colsStr}]].ffill()\n`; break
            case 'fill_bfill':
              code += `${outVar} = ${dfName}.copy()\n`
              code += `${outVar}[[${colsStr}]] = ${outVar}[[${colsStr}]].bfill()\n`; break
          }
        } else {
          switch (emptyAction) {
            case 'drop_rows':
              code += `${outVar} = ${dfName}.dropna()\n`; break
            case 'drop_cols':
              code += `${outVar} = ${dfName}.dropna(axis=1, how='all')\n`; break
            case 'fill_zero':
              code += `${outVar} = ${dfName}.fillna(0)\n`; break
            case 'fill_mean':
              code += `${outVar} = ${dfName}.fillna(${dfName}.mean(numeric_only=True))\n`; break
            case 'fill_median':
              code += `${outVar} = ${dfName}.fillna(${dfName}.median(numeric_only=True))\n`; break
            case 'fill_ffill':
              code += `${outVar} = ${dfName}.ffill()\n`; break
            case 'fill_bfill':
              code += `${outVar} = ${dfName}.bfill()\n`; break
          }
        }
        break
      }

      case 'filter_condition': {
        const condition = generateCondition(dfName, config)
        if (condition) {
          code += `# ${node.data.label}\n`
          if (consumedFilters.has(node.id)) {
            condCounter++
            code += `cond_${condCounter} = ${condition}\n`
            // 被消费的条件筛选节点不产生新变量，变量仍为上游变量
            nodeVarMap[node.id] = dfName
          } else {
            code += `${outVar} = ${dfName}[${condition}].reset_index(drop=True)\n`
          }
        }
        break
      }

      case 'filter_remove': {
        const condition = generateCondition(dfName, config)
        if (condition) {
          code += `# ${node.data.label}\n`
          code += `${outVar} = ${dfName}[~(${condition})].reset_index(drop=True)\n`
        }
        break
      }

      case 'add_column':
        if (config.name && config.expression) {
          code += `# ${node.data.label}\n`
          const safeExpr = config.expression.replace(/\bdf\b/g, dfName)
          code += `${dfName}['${sanitizeStr(config.name)}'] = ${safeExpr}\n`
        }
        break

      case 'split_column':
        if (config.column && config.delimiter) {
          code += `# ${node.data.label}\n`
          const prefix = config.prefix || config.column
          code += `split_result = ${dfName}['${sanitizeStr(config.column)}'].str.split('${sanitizeStr(config.delimiter)}', expand=True)\n`
          code += `split_result.columns = [f'${sanitizeStr(prefix)}_{i+1}' for i in range(split_result.shape[1])]\n`
          code += `${dfName} = pd.concat([${dfName}.drop(columns=['${sanitizeStr(config.column)}']), split_result], axis=1)\n`
        }
        break

      case 'sort':
        if (config.sortBy?.length > 0) {
          code += `# ${node.data.label}\n`
          const ascending = config.ascending !== 'false'
          code += `${dfName} = ${dfName}.sort_values(by=[${config.sortBy.map(c => `'${sanitizeStr(c)}'`).join(', ')}], ascending=${ascending})\n`
          code += `${dfName} = ${dfName}.reset_index(drop=True)\n`
        }
        break

      case 'group_by':
        if (config.groupBy && config.aggColumn) {
          code += `# ${node.data.label}\n`
          const aggFunc = config.aggFunc || 'sum'
          const aggCol = sanitizeStr(config.aggColumn)
          const groupCol = sanitizeStr(config.groupBy)
          // 映射聚合函数到 pandas 方法
          const aggFuncMap = {
            'sum': 'sum',
            'mean': 'mean',
            'median': 'median',
            'min': 'min',
            'max': 'max',
            'count': 'count',
            'std': 'std',
            'var': 'var',
            'first': 'first',
            'last': 'last',
            'nunique': 'nunique'
          }
          const pandasFunc = aggFuncMap[aggFunc] || 'sum'
          if (aggFunc === 'count') {
            code += `${outVar} = ${dfName}.groupby('${groupCol}')['${aggCol}'].count().reset_index(name='${aggCol}')\n`
          } else if (aggFunc === 'nunique') {
            code += `${outVar} = ${dfName}.groupby('${groupCol}')['${aggCol}'].nunique().reset_index(name='${aggCol}')\n`
          } else {
            code += `${outVar} = ${dfName}.groupby('${groupCol}')['${aggCol}'].${pandasFunc}().reset_index()\n`
          }
        }
        break

      case 'pivot': {
        const indexCols = config.index || []
        const pivotCols = config.pivotColumns || []
        const valueCols = config.values || []
        const aggfuncs = config.aggfuncs || {}

        if (indexCols.length > 0 && valueCols.length > 0) {
          code += `# ${node.data.label}\n`

          if (valueCols.length === 1) {
            const aggfuncStr = `'${aggfuncs[valueCols[0]] || 'sum'}'`
            code += `${outVar} = pd.pivot_table(\n    ${dfName},\n    index=[${indexCols.map(c => `'${sanitizeStr(c)}'`).join(', ')}],\n`
            if (pivotCols.length > 0) {
              code += `    columns=[${pivotCols.map(c => `'${sanitizeStr(c)}'`).join(', ')}],\n`
            }
            code += `    values=[${valueCols.map(v => `'${sanitizeStr(v)}'`).join(', ')}],\n    aggfunc=${aggfuncStr}\n).reset_index()\n`
          } else {
            const entries = valueCols.map(v => `    '${sanitizeStr(v)}': '${aggfuncs[v] || 'sum'}'`).join(',\n')
            code += `${outVar} = pd.pivot_table(\n    ${dfName},\n    index=[${indexCols.map(c => `'${sanitizeStr(c)}'`).join(', ')}],\n`
            if (pivotCols.length > 0) {
              code += `    columns=[${pivotCols.map(c => `'${sanitizeStr(c)}'`).join(', ')}],\n`
            }
            code += `    values=[${valueCols.map(v => `'${sanitizeStr(v)}'`).join(', ')}],\n    aggfunc={\n${entries}\n}\n).reset_index()\n`
          }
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

          if (frScope === 'selected' && frCols.length > 0) {
            const assignParts = frCols.map(c => {
              const col = sanitizeStr(c)
              const replaceVal = frReplace === '' ? '""' : `"${sanitizeStr(frReplace)}"`
              return `${col}=${dfName}["${col}"].astype(str).str.replace("${sanitizeStr(frFind)}", ${replaceVal}, regex=False)`
            })
            code += `${dfName} = ${dfName}.assign(${assignParts.join(', ')})\n`
          } else {
            code += `for _col in ${dfName}.columns:\n`
            const replaceVal = frReplace === '' ? '""' : `"${sanitizeStr(frReplace)}"`
            code += `    ${dfName} = ${dfName}.assign(**{_col: ${dfName}[_col].astype(str).str.replace("${sanitizeStr(frFind)}", ${replaceVal}, regex=False)})\n`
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
            code += `    '${sanitizeStr(r.old)}': '${sanitizeStr(r.new)}',\n`
          })
          code += `})\n`
        }
        break
      }

      case 'drop_duplicates':
        code += `# ${node.data.label}\n`
        if (config.subset?.length > 0) {
          code += `${outVar} = ${dfName}.drop_duplicates(subset=[${config.subset.map(c => `'${sanitizeStr(c)}'`).join(', ')}]).reset_index(drop=True)\n`
        } else {
          code += `${outVar} = ${dfName}.drop_duplicates().reset_index(drop=True)\n`
        }
        break

      case 'outliers': {
        const outFind = config.findValue
        if (outFind) {
          code += `# ${node.data.label}\n`
          const outAction = config.action || 'delete'
          const outScope = config.scope || 'all'
          const outCols = config.targetColumns || []

          const colsList = outScope === 'selected' && outCols.length > 0
            ? outCols.map(c => `'${sanitizeStr(c)}'`).join(', ')
            : `${dfName}.columns.tolist()`

          code += `# 查找异常值: "${outFind}"\n`

          if (outAction === 'delete') {
            code += `${outVar} = ${dfName}.copy()\n`
            code += `for _col in [${colsList}]:\n`
            code += `    _mask = ${outVar}[_col].astype(str).str.strip() == '${sanitizeStr(outFind)}'\n`
            code += `    ${outVar} = ${outVar}[~_mask]\n`
            code += `${outVar} = ${outVar}.reset_index(drop=True)\n`
          } else if (outAction === 'replace') {
            code += `${outVar} = ${dfName}.copy()\n`
            const outReplace = config.replaceValue || ''
            code += `for _col in [${colsList}]:\n`
            code += `    _mask = ${outVar}[_col].astype(str).str.strip() == '${sanitizeStr(outFind)}'\n`
            code += `    ${outVar}.loc[_mask, _col] = '${sanitizeStr(outReplace)}'\n`
          } else if (outAction === 'replace_nan') {
            code += `${outVar} = ${dfName}.copy()\n`
            code += `for _col in [${colsList}]:\n`
            code += `    _mask = ${outVar}[_col].astype(str).str.strip() == '${sanitizeStr(outFind)}'\n`
            code += `    ${outVar}.loc[_mask, _col] = np.nan\n`
          } else if (outAction === 'replace_mean') {
            code += `${outVar} = ${dfName}.copy()\n`
            code += `for _col in [${colsList}]:\n`
            code += `    _mask = ${outVar}[_col].astype(str).str.strip() == '${sanitizeStr(outFind)}'\n`
            code += `    _col_mean = pd.to_numeric(${outVar}[~_mask][_col], errors='coerce').mean()\n`
            code += `    ${outVar}.loc[_mask, _col] = _col_mean\n`
          } else if (outAction === 'replace_median') {
            code += `${outVar} = ${dfName}.copy()\n`
            code += `for _col in [${colsList}]:\n`
            code += `    _mask = ${outVar}[_col].astype(str).str.strip() == '${sanitizeStr(outFind)}'\n`
            code += `    _col_median = pd.to_numeric(${outVar}[~_mask][_col], errors='coerce').median()\n`
            code += `    ${outVar}.loc[_mask, _col] = _col_median\n`
          }
        }
        break
      }

      case 'logic_and':
      case 'logic_or': {
        const isAnd = node.data.type === 'logic_and'
        const opSymbol = isAnd ? ' & ' : ' | '

        const upstreamEdges = edges.filter(e => e.target === node.id)
        const conditions = upstreamEdges.map(edge => {
          const src = nodes.find(n => n.id === edge.source)
          if (!src) return null
          const srcConfig = src.data.config || {}
          const srcDf = getVarForNode(src.id) || dfName
          return generateCondition(srcDf, srcConfig)
        }).filter(Boolean)

        if (conditions.length > 0) {
          code += `# ${node.data.label} (${isAnd ? 'AND' : 'OR'})\n`
          const joinedCondition = conditions.length > 1
            ? conditions.map(c => `(${c})`).join(opSymbol)
            : conditions[0]
          code += `${outVar} = ${dfName}[${joinedCondition}].reset_index(drop=True)\n`
        }
        break
      }

      case 'new_data': {
        const varName = config.varName || 'checkpoint_1'
        code += `# ${node.data.label} - 保存数据快照\n`
        code += `${varName} = ${dfName}.copy()\n`
        nodeVarMap[node.id] = varName
        processedNodes.add(node.id)
        return
      }

      case 'merge': {
        code += `# ${node.data.label} - 垂直拼接\n`
        // 通过 targetHandle 区分左右数据源
        let leftVar = getVarForHandle(node.id, 'input-left') || getVarForNode(node.id) || 'df'
        let topVar = getVarForHandle(node.id, 'input-top')

        if (leftVar && topVar) {
          // 如果两个输入变量名相同，先复制一份避免冲突
          if (leftVar === topVar) {
            const savedVar = `saved_${leftVar.replace(/\d+$/, '')}_${condCounter++}`
            code += `${savedVar} = ${topVar}.copy()\n`
            topVar = savedVar
          }
          code += `${outVar} = pd.concat([${leftVar}, ${topVar}], ignore_index=True)\n`
        } else if (leftVar) {
          code += `# 仅连接了一个数据源，复制数据\n`
          code += `${outVar} = ${leftVar}.copy()\n`
        } else {
          code += `${outVar} = pd.DataFrame()  # 未连接数据源\n`
        }
        // outVar 已在 assignNewVar 中设置到 nodeVarMap
        processedNodes.add(node.id)
        return
      }

      case 'vlookup': {
        const leftKey = config.leftKey || []
        const rightKey = config.rightKey || []
        const returnCols = config.returnColumns || []
        if (leftKey.length > 0 && rightKey.length > 0) {
          code += `# ${node.data.label}\n`
          // 左表：从 input-left 端口追踪上游
          let leftVar = getVarForHandle(node.id, 'input-left') || getVarForNode(node.id) || 'df'
          // 右表：从 input-top 端口追踪上游，无连接时回退到 fileId2
          let topVar = getVarForHandle(node.id, 'input-top') || fileVars[config.fileId2] || 'df2'

          // 如果左右表变量名相同，先复制一份避免 pd.merge 自引用问题
          if (leftVar === topVar) {
            const savedVar = `saved_${topVar.replace(/\d+$/, '')}_${condCounter++}`
            code += `${savedVar} = ${topVar}.copy()\n`
            topVar = savedVar
          }

          const rightCols = [...new Set([...rightKey, ...returnCols])]
          code += `${outVar} = pd.merge(\n    ${leftVar},\n    ${topVar}[[${rightCols.map(c => `'${sanitizeStr(c)}'`).join(', ')}]],\n`
          if (leftKey.length === 1 && rightKey.length === 1) {
            code += `    left_on='${sanitizeStr(leftKey[0])}', right_on='${sanitizeStr(rightKey[0])}', how='left'\n`
          } else {
            code += `    left_on=[${leftKey.map(k => `'${sanitizeStr(k)}'`).join(', ')}], right_on=[${rightKey.map(k => `'${sanitizeStr(k)}'`).join(', ')}], how='left'\n`
          }
          code += `)\n`
          // 删除右表匹配键列（避免重复列）
          code += `${outVar} = ${outVar}.drop(columns=[${rightKey.map(k => `'${sanitizeStr(k)}'`).join(', ')}]).reset_index(drop=True)\n`
          // outVar 已在 assignNewVar 中设置到 nodeVarMap
          processedNodes.add(node.id)
          return
        }
        break
      }

      case 'skip_rows': {
        const skipCount = parseInt(config.skipCount) || 0
        if (skipCount > 0) {
          code += `# ${node.data.label}\n`
          code += `${outVar} = ${dfName}.iloc[${skipCount}:].reset_index(drop=True)\n`
        }
        break
      }

      case 'explode': {
        const col = config.column
        if (col) {
          code += `# ${node.data.label}\n`
          const sep = config.separator || ''
          code += `${outVar} = ${dfName}.copy()\n`
          if (sep) {
            code += `${outVar}['${sanitizeStr(col)}'] = ${outVar}['${sanitizeStr(col)}'].astype(str).str.split('${sanitizeStr(sep)}')\n`
          }
          code += `${outVar} = ${outVar}.explode('${sanitizeStr(col)}').reset_index(drop=True)\n`
          if (sep) {
            code += `${outVar}['${sanitizeStr(col)}'] = ${outVar}['${sanitizeStr(col)}'].str.strip()\n`
          }
        }
        break
      }

      case 'custom_code': {
        const customCode = (config.code || '').trim()
        if (customCode) {
          code += `# ${node.data.label} - 自定义代码\n`
          const lines = customCode.split('\n')
          lines.forEach(line => {
            code += line.replace(/\bdf\b/g, outVar) + '\n'
          })
          code += `\n`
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

    // 记录当前节点使用的变量，供下游节点查询（管道传递核心）
    if (!nodeVarMap[node.id]) {
      nodeVarMap[node.id] = outVar
    }

    processedNodes.add(node.id)
  }

  // 按顺序处理所有节点
  nodeOrder.forEach(node => {
    if (node.data.type !== 'input') {
      processNode(node)
    }
  })

  // 如果没有输出节点，添加默认输出
  const hasOutput = nodeOrder.some(n => n.data.type === 'output')
  if (!hasOutput) {
    const finalVar = nodeVarMap[nodeOrder[nodeOrder.length - 1]?.id] || 'df'
    code += `\n# ============================================================\n`
    code += `# 数据输出（默认）\n`
    code += `# ============================================================\n`
    code += `${finalVar}.to_csv('output.csv', index=False, encoding='utf-8-sig')\n`
  }

  code += `\n# ============================================================\n`
  code += `# 处理完成\n`
  const lastNode = nodeOrder.filter(n => n.data.type !== 'output' && n.data.type !== 'logic_and' && n.data.type !== 'logic_or').pop()
  const finalDf = lastNode ? (nodeVarMap[lastNode.id] || 'df') : 'df'
  code += `print("数据处理完成！")\n`
  code += `print(f"最终数据形状: {${finalDf}.shape}")\n`
  code += `print(${finalDf}.head())\n`

  return code
}
