import warnings
from pathlib import Path

import pandas as pd

warnings.filterwarnings("ignore")

INPUT_FILE = Path(__file__).parent / "RANCM-自定义参数模板.xlsx"
OUTPUT_FILE = Path(__file__).parent / "process_table.xlsx"


def clean_series(series):
    """对 Series 中的值去除首尾空白并去掉 .0 后缀。"""
    return series.astype(str).str.strip().str.replace(r"\.0$", "", regex=True)


def read_sheet(file, sheet, keep_cols):
    df = pd.read_excel(file, sheet_name=sheet, header=1).iloc[3:].reset_index(drop=True)
    return df[keep_cols].copy()


def _clean_id_cols(df, cols):
    for c in cols:
        df[c] = clean_series(df[c])
    return df


def extract_ldn_cl(series):
    return clean_series(series.astype(str).str.split(",EUtranCellMeasFDDLTE").str[0])


def process_step1(input_file):
    df = read_sheet(input_file, "CUEUtranCellFDDLTE",
                   ["网元ID", "LDN", "用户标识", "小区标识", "下行链路的中心载频", "PLMN列表"])
    _clean_id_cols(df, ["网元ID", "LDN"])
    df["连接键"] = df["网元ID"] + "+" + df["LDN"]
    print(f"  第一步: {len(df)} 行 × {len(df.columns)} 列")
    return df


def process_step2(input_file):
    df = read_sheet(input_file, "EUtranCellMeasFDDLTE",
                   ["网元ID", "LDN", "测量配置索引组ID", "异频载频数", "运营商自定义用户策略配置索引组ID"])
    _clean_id_cols(df, ["网元ID", "LDN", "测量配置索引组ID"])
    df["连接键"] = df["网元ID"] + "+" + df["测量配置索引组ID"]
    print(f"  第二步: {len(df)} 行 × {len(df.columns)} 列")
    return df


def process_step3(input_file):
    df = read_sheet(input_file, "CellMeasGroupLTE",
                   ["网元ID", "LDN", "关闭频间/系统间测量的测量配置", "打开频间测量的测量配置",
                    "基于覆盖的异频切换测量配置"])
    _clean_id_cols(df, ["网元ID", "LDN"])
    # 取分号分隔的第一项并清理
    for col in ("关闭频间/系统间测量的测量配置", "打开频间测量的测量配置"):
        df[col] = clean_series(df[col].astype(str).str.split(";").str[0])
    # 基于覆盖最多保留15项
    df["基于覆盖的异频切换测量配置"] = df["基于覆盖的异频切换测量配置"].astype(str).apply(
        lambda x: ";".join(x.split(";")[:15]) if x not in ("nan", "") else x
    )
    df["连接键"] = df["网元ID"] + "+" + df["LDN"]
    print(f"  第三步: {len(df)} 行 × {len(df.columns)} 列")
    return df


def process_step4(input_file):
    df = read_sheet(input_file, "UeEUtranMeasurementLTE",
                   ["网元ID", "测量配置号", "测量配置功能", "事件触发量", "事件标识",
                    "事件判决的RSRP门限", "A5事件判决的RSRP绝对门限2", "判决迟滞范围", "A3事件偏移"])
    _clean_id_cols(df, ["网元ID", "测量配置号"])
    df["连接键"] = df["网元ID"] + "+" + df["测量配置号"]
    print(f"  第四步: {len(df)} 行 × {len(df.columns)} 列")
    return df


def process_step5(input_file):
    df = read_sheet(input_file, "EUtranMeasFDDLTE",
                   ["网元ID", "LDN", "Eutran频点测量配置索引号", "异频允许的最大测量带宽",
                    "下行载频所在的频段指示", "异频载频", "Intra-LTE负荷均衡异频频点优先级",
                    "EUTRAN频点的PSHO测量指示", "EUTRAN频点VTHO测量指示",
                    "Intra-LTE驻留态负荷均衡异频频点优先级",
                    "SA用户异频PSHO测量指示", "SA用户EUTRAN频点VTHO测量指示"])
    _clean_id_cols(df, ["网元ID", "Eutran频点测量配置索引号"])
    df["LDN_cl"] = extract_ldn_cl(df["LDN"])
    df["连接键1"] = df["网元ID"] + "+" + df["LDN_cl"]

    # 同一网元下，按原始索引升序排列后从1开始重新编号
    df["_orig_idx"] = pd.to_numeric(df["Eutran频点测量配置索引号"], errors="coerce")
    df.sort_values(["连接键1", "_orig_idx"], ascending=True, inplace=True)
    df["Eutran频点测量配置索引号"] = df.groupby("连接键1").cumcount() + 1
    df.drop(columns=["_orig_idx"], inplace=True)

    df["连接键2"] = df["连接键1"] + "+" + df["Eutran频点测量配置索引号"].astype(str)
    print(f"  第五步: {len(df)} 行 × {len(df.columns)} 列")
    return df


def build_process_table(step2, step3, step4):
    # 6a. step2 关联 step3
    pt = step2.merge(step3, on="连接键", how="left", suffixes=("", "_cmg"))
    pt.drop(columns=["连接键_cmg", "网元ID_cmg", "LDN_cmg"], inplace=True, errors="ignore")

    # 6b. 基于覆盖的异频切换测量配置 展开为多行（向量化替代 iterrows）
    pt["LDN_cl"] = extract_ldn_cl(pt["LDN"])
    config_col = "基于覆盖的异频切换测量配置"
    pt[config_col] = pt[config_col].astype(str).str.strip()
    # 每行按分号拆分为列表
    pt["_items"] = pt[config_col].str.split(";")
    # 过滤空值后展开
    pt = pt.explode("_items")
    # 去掉展开后的空白并重新编号
    pt["_items"] = pt["_items"].str.strip()
    pt[config_col] = pt["_items"]
    pt["配置索引号"] = pt.groupby(level=0).cumcount() + 1
    pt = pt.reset_index(drop=True).drop(columns=["_items"])

    # 构造连接键
    pt["连接键1_关闭频间"] = pt["网元ID"].astype(str) + "+" + pt["关闭频间/系统间测量的测量配置"].astype(str)
    pt["连接键2_打开频间"] = pt["网元ID"].astype(str) + "+" + pt["打开频间测量的测量配置"].astype(str)
    pt["连接键3_基于覆盖"] = pt["网元ID"].astype(str) + "+" + pt["基于覆盖的异频切换测量配置"].astype(str)
    pt["连接键4_关联"] = pt["网元ID"].astype(str) + "+" + pt["LDN_cl"].astype(str) + "+" + pt["配置索引号"].astype(str)

    # 6c/6d/6e. 三次关联 step4
    rename_maps = [
        ("连接键1_关闭频间", {"事件标识": "关闭频间_事件标识", "事件判决的RSRP门限": "关闭频间_事件判决的RSRP门限"}),
        ("连接键2_打开频间", {"事件标识": "打开频间_事件标识", "事件判决的RSRP门限": "打开频间_事件判决的RSRP门限"}),
        ("连接键3_基于覆盖", {"事件标识": "基于覆盖_事件标识", "事件判决的RSRP门限": "基于覆盖_事件判决的RSRP门限",
                               "A5事件判决的RSRP绝对门限2": "基于覆盖_A5事件判决的RSRP绝对门限2",
                               "判决迟滞范围": "基于覆盖_判决迟滞范围", "A3事件偏移": "基于覆盖_A3事件偏移"}),
    ]
    s4_base = step4[["连接键", "事件标识", "事件判决的RSRP门限",
                      "A5事件判决的RSRP绝对门限2", "判决迟滞范围", "A3事件偏移"]].copy()
    for key_col, rename in rename_maps:
        pick_cols = [c for c in s4_base.columns if c in rename or c == "连接键"]
        s4_subset = s4_base[pick_cols].rename(columns={"连接键": key_col, **rename})
        pt = pt.merge(s4_subset, on=key_col, how="left")

    pt.drop(columns=["连接键1_关闭频间", "连接键2_打开频间", "连接键3_基于覆盖"], inplace=True, errors="ignore")
    print(f"  第六步: {len(pt)} 行 × {len(pt.columns)} 列")
    return pt


def build_process_table1(step1, step5, process_table):
    # 统一连接键列为字符串
    for df in (step1, step5, process_table):
        key_cols = [c for c in df.columns if "连接键" in c]
        if key_cols:
            df[key_cols] = df[key_cols].astype(str)

    # 7a. step5 关联 process_table
    pt_right = process_table.drop(columns=["网元ID", "LDN_cl"], errors="ignore").rename(
        columns={"连接键4_关联": "连接键2"})
    result = step5.merge(pt_right, on="连接键2", how="left", suffixes=("", "_s6"))

    # 7b. 关联 step1
    s1_right = step1[["连接键", "用户标识", "小区标识", "下行链路的中心载频", "PLMN列表"]].rename(
        columns={"连接键": "连接键1"})
    result = result.merge(s1_right, on="连接键1", how="left", suffixes=("", "_s1"))

    # LDN_cl → ECI
    result["ECI"] = (
        result["LDN_cl"].astype(str)
        .str.replace("ENBCUCPFunction=460-11_", "", regex=False)
        .str.replace(",CULTE=1,CUEUtranCellFDDLTE=", "-", regex=False)
    )

    # 清除辅助列
    result.drop(columns=["LDN_cl", "连接键1", "连接键2", "LDN_s6", "连接键"], inplace=True, errors="ignore")

    result.sort_values("LDN", ascending=True, inplace=True)
    result.reset_index(drop=True, inplace=True)

    print(f"  第七步: {len(result)} 行 × {len(result.columns)} 列")
    return result


def main():
    print("=" * 50)
    step1 = process_step1(INPUT_FILE)
    step2 = process_step2(INPUT_FILE)
    step3 = process_step3(INPUT_FILE)
    step4 = process_step4(INPUT_FILE)
    step5 = process_step5(INPUT_FILE)
    print("=" * 50)
    process_table = build_process_table(step2, step3, step4)
    print("=" * 50)
    process_table1 = build_process_table1(step1, step5, process_table)

    print("=" * 50)
    print(f"最终 process_table1: {len(process_table1)} 行 × {len(process_table1.columns)} 列")
    print(f"列名: {list(process_table1.columns)}")
    process_table1.to_excel(OUTPUT_FILE, index=False, engine="openpyxl")
    print(f"已保存: {OUTPUT_FILE}")


if __name__ == "__main__":
    main()
