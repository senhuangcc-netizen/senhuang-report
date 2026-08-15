// 解析從 XRF PDF 反白複製貼上的文字，抓出「元素:含量」數據。
// 對應 xrf_match_builder.py 的解析規則（山衛 Thermo XL3 / 台大 EDX-7000 兩種格式）。

export type XrfElement = { value: number | null; lod: number | null; flag: 'out_of_range' | null }
export type XrfElements = Record<string, XrfElement>

// 山衛格式："Zn 30.375 +/- 0.143" 或 "Sb < LOD : 0.014"
const SHANWEI_LINE = /^([A-Za-z]{1,3})\s+(<\s*LOD|\*?\d+\.\d+)\s*[:+/-]+\s*([\d.]+)\s*$/gm

// 台大格式："Mg 60.833 % [ 1.592] ..." 或 "Ti ND % [...]"
const TAIDA_LINE = /^([A-Za-z]{1,3})\s+(ND|\*?[\d.]+)\s*%/

export function parseXrfText(raw: string): XrfElements {
  const elements: XrfElements = {}

  // 先試山衛格式
  let matched = false
  for (const m of raw.matchAll(SHANWEI_LINE)) {
    matched = true
    const [, el, val, err] = m
    if (val.trim().toUpperCase().startsWith('<')) {
      elements[el] = { value: null, lod: parseFloat(err), flag: null }
    } else {
      const flagged = val.startsWith('*')
      elements[el] = {
        value: parseFloat(flagged ? val.slice(1) : val),
        lod: null,
        flag: flagged ? 'out_of_range' : null,
      }
    }
  }
  if (matched) return elements

  // 退回台大格式（逐行比對，从「定量结果/定量結果」之後的區塊開始）
  const idx = raw.indexOf('定量')
  const block = idx !== -1 ? raw.slice(idx) : raw
  for (const line of block.split('\n')) {
    const m = TAIDA_LINE.exec(line.trim())
    if (!m) continue
    const [, el, val] = m
    if (val === 'ND') {
      elements[el] = { value: null, lod: null, flag: null }
    } else {
      const flagged = val.startsWith('*')
      elements[el] = { value: parseFloat(flagged ? val.slice(1) : val), lod: null, flag: null }
    }
  }
  return elements
}
