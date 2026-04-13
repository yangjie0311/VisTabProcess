import {
  Upload, Columns3, Trash2, Eraser, Filter, XCircle,
  PlusCircle, Split, ArrowUpDown, BarChart3, Grid3x3,
  Copy, AlertTriangle, Link, Search, GitMerge, GitFork,
  Database, Download, FileSpreadsheet, FolderOpen,
  ChevronDown, ChevronUp, X, Code2, Settings,
  PanelBottomOpen, PanelBottomClose, RotateCcw, Play,
  Replace, Type, SkipForward, UnfoldVertical,
  Sparkles, Loader2,
  Download as DownloadIcon, Upload as UploadIcon
} from 'lucide-react'

export const nodeIconMap = {
  input: Upload,
  skip_rows: SkipForward,
  select_columns: Columns3,
  drop_columns: Trash2,
  filter_empty: Eraser,
  filter_condition: Filter,
  filter_remove: XCircle,
  add_column: PlusCircle,
  split_column: Split,
  sort: ArrowUpDown,
  group_by: BarChart3,
  pivot: Grid3x3,
  drop_duplicates: Copy,
  outliers: AlertTriangle,
  merge: Link,
  vlookup: Search,
  logic_and: GitMerge,
  logic_or: GitFork,
  new_data: Database,
  output: Download,
  find_replace: Replace,
  rename_columns: Type,
  explode: UnfoldVertical,
  custom_code: Code2,
}

export {
  ChevronDown, ChevronUp, X, Code2, FileSpreadsheet,
  FolderOpen, Download, Settings, PanelBottomOpen,
  PanelBottomClose, RotateCcw, Play, Copy,
  DownloadIcon, UploadIcon, Sparkles, Loader2
}
