"""
從「簡述報告」Word 樣本產生 templates/brief.docx（docxtemplater 範本）＋ lib/brief_template.ts
執行：python3 scripts/create_brief_template.py <簡述報告樣本.docx>
樣本是筱天提供的真實報告（Y26JAN15-ZDG-13），版面照抄，內容換成欄位代碼；樣本本身不存進 repo。
2026-12-07 筱天的控制台新增
"""
import base64
import re
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).parent.parent
OUT_DOCX = ROOT / "templates" / "brief.docx"
OUT_TS = ROOT / "lib" / "brief_template.ts"

RUN_RE = re.compile(r"<w:r[ >].*?</w:r>", re.S)
T_RE = re.compile(r"(<w:t(?: [^>]*)?>)([^<]*)(</w:t>)")


def set_runs(para, values):
    """values：每個 run 的新文字（None＝不動）。text 一律加 xml:space=preserve。"""
    runs = RUN_RE.findall(para)
    assert len(values) <= len(runs), (len(values), len(runs))
    out = para
    for run, val in zip(runs, values):
        if val is None:
            continue
        first = [True]

        def sub(m):
            if first[0]:
                first[0] = False
                return f'<w:t xml:space="preserve">{val}</w:t>'
            return ""
        out = out.replace(run, T_RE.sub(sub, run), 1)
    return out


def blackify(para):
    """鑑定說明全黑（筱天 2026-12-07）：拿掉顏色、粗體、底色。"""
    para = re.sub(r"<w:color [^>]*/>", "", para)
    para = re.sub(r"<w:highlight [^>]*/>", "", para)
    para = re.sub(r"<w:b/>|<w:bCs/>|<w:b w:val=\"[^\"]*\"/>|<w:bCs w:val=\"[^\"]*\"/>", "", para)
    return para


def image_para(para, tag):
    """把圖片段落換成 {%tag}，保留段落格式（置中等）。回傳新段落與圖片尺寸（px）。"""
    m = re.search(r'<wp:extent cx="(\d+)" cy="(\d+)"', para)
    w, h = (round(int(m.group(1)) / 9525), round(int(m.group(2)) / 9525)) if m else (400, 300)
    ppr = re.search(r"<w:pPr>.*?</w:pPr>", para, re.S)
    open_tag = re.match(r"<w:p[^>]*>", para).group(0)
    return f'{open_tag}{ppr.group(0) if ppr else ""}<w:r><w:t>{{%{tag}}}</w:t></w:r></w:p>', (w, h)


def main(src):
    zin = zipfile.ZipFile(src)
    x = zin.read("word/document.xml").decode("utf-8")
    paras = re.findall(r"<w:p[ >].*?</w:p>", x, re.S)
    texted = []   # 只算有文字或圖片的段落，順序同 Word 由上到下
    for p in paras:
        txt = "".join(m.group(2) for m in T_RE.finditer(p))
        if txt.strip() or "<w:drawing>" in p:
            texted.append(p)
    P = {i: p for i, p in enumerate(texted)}
    new = dict(P)
    E = ""
    new[0] = re.sub(r"<w:color [^>]*/>", "", P[0])   # 標題「結果簡述」原本淺藍，改黑
    new[2] = set_runs(P[2], [None, None, "{item_code}"])
    new[3] = set_runs(P[3], [None, " S Date：{submission_date}"])
    new[4] = set_runs(P[4], [None, None, "{report_date}", E, E])
    new[5] = set_runs(P[5], [None, None, "{presumed}", E, E, E, E, E, E])
    new[6], size_front = image_para(P[6], "photo_front")
    new[7], size_back = image_para(P[7], "photo_back")
    new[8] = set_runs(P[8], [None, None, "{size_unit}"])
    new[9] = set_runs(P[9], ["{size}"])
    new[11] = set_runs(P[11], ["{weight}"])
    new[13] = set_runs(P[13], ["{material}"])
    new[15] = set_runs(P[15], ["{category}"] + [E] * 7)
    new[17] = blackify(set_runs(P[17], ["{description}"] + [E] * 19))
    new[18] = blackify(set_runs(P[18], ["{description_en}", E]))
    new[20] = set_runs(P[20], ["{result}"])
    # 備註：樣本沒有內容，接在標題後面換行放 {note}
    new[21] = P[21].replace("</w:p>", '<w:r><w:br/><w:t xml:space="preserve">{note}</w:t></w:r></w:p>')
    for i, p in P.items():
        x = x.replace(p, new[i], 1)
    for k in ("{item_code}", "{%photo_front}", "{%photo_back}", "{description}", "{description_en}", "{note}"):
        assert k in x, k
    OUT_DOCX.parent.mkdir(exist_ok=True)
    with zipfile.ZipFile(OUT_DOCX, "w", zipfile.ZIP_DEFLATED) as zout:
        for item in zin.infolist():
            data = x.encode("utf-8") if item.filename == "word/document.xml" else zin.read(item.filename)
            zout.writestr(item, data)
    b64 = base64.b64encode(OUT_DOCX.read_bytes()).decode()
    OUT_TS.write_text(
        "// 由 scripts/create_brief_template.py 產生，勿手動編輯（簡述報告範本）\n"
        f"export const BRIEF_DOCX_B64 = \"{b64}\"\n"
        f"export const BRIEF_IMAGE_SIZE: Record<string, [number, number]> = "
        f"{{ photo_front: [{size_front[0]}, {size_front[1]}], photo_back: [{size_back[0]}, {size_back[1]}] }}\n",
        encoding="utf-8")
    print("OK", OUT_DOCX, "照片尺寸", size_front, size_back)


if __name__ == "__main__":
    main(sys.argv[1])
