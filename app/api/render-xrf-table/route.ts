import { NextRequest, NextResponse } from 'next/server'
import { writeFile, mkdir, readFile } from 'fs/promises'
import path from 'path'
import sharp from 'sharp'

const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(process.cwd(), 'uploads')

// Railway 的容器映像沒有裝任何字型，sharp/librsvg 找不到系統字型畫文字時
// 全部變成空白方框（中英文都一樣）。改成把字型檔內嵌進 SVG（base64 data URI），
// 完全不依賴容器裡有沒有裝字型，本機/雲端畫出來保證一致。
let fontDataUri: string | null = null
async function getFontDataUri(): Promise<string> {
  if (!fontDataUri) {
    const fontPath = path.join(process.cwd(), 'assets/fonts/xrf-table-font.woff2')
    const b64 = (await readFile(fontPath)).toString('base64')
    fontDataUri = `data:font/woff2;base64,${b64}`
  }
  return fontDataUri
}

type XrfElement = { value: number | null; lod: number | null; flag: 'out_of_range' | null }

function fmtValue(el: XrfElement): string {
  if (el.value === null) {
    return el.lod !== null ? `< LOD (${el.lod})` : 'ND'
  }
  const v = `${el.value}%`
  return el.flag === 'out_of_range' ? `${v} *` : v
}

function escapeXml(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

// 貼文字比對成功後，沒有任何截圖/PDF 可以放進報告的 XRF 圖表欄位，
// 改用解析出來的元素數據本機畫成一張簡單表格圖，跟截圖/PDF 走同一個
// xrf_chart_url 欄位、同一套報告嵌入邏輯，不需要呼叫任何 AI。
export async function POST(req: NextRequest) {
  const { elements, sampleId, folder } = await req.json() as {
    elements: Record<string, XrfElement>
    sampleId?: string
    folder?: string
  }
  if (!elements || Object.keys(elements).length === 0) {
    return NextResponse.json({ error: '缺少元素數據' }, { status: 400 })
  }

  const rows = Object.entries(elements).sort(([a], [b]) => a.localeCompare(b))
  const rowH = 22
  const headerH = sampleId ? 60 : 40
  const width = 320
  const height = headerH + rows.length * rowH + 12

  const rowsSvg = rows.map(([el, data], i) => {
    const y = headerH + i * rowH
    const bg = i % 2 === 0 ? '#f7f7f7' : '#ffffff'
    return `
      <rect x="0" y="${y}" width="${width}" height="${rowH}" fill="${bg}"/>
      <text x="16" y="${y + rowH / 2 + 5}" font-size="13" fill="#111">${escapeXml(el)}</text>
      <text x="140" y="${y + rowH / 2 + 5}" font-size="13" fill="#111">${escapeXml(fmtValue(data))}</text>
    `
  }).join('')

  const fontUri = await getFontDataUri()
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
      <style>
        @font-face { font-family: 'XrfTableFont'; src: url(${fontUri}) format('woff2'); }
        text { font-family: 'XrfTableFont'; }
      </style>
      <rect width="${width}" height="${height}" fill="#ffffff"/>
      <text x="16" y="24" font-size="15" font-weight="bold" fill="#111">XRF Element Analysis</text>
      ${sampleId ? `<text x="16" y="44" font-size="12" fill="#666">SAMPLE ${escapeXml(sampleId)}</text>` : ''}
      <line x1="0" y1="${headerH - 4}" x2="${width}" y2="${headerH - 4}" stroke="#ccc"/>
      ${rowsSvg}
    </svg>
  `

  const png = await sharp(Buffer.from(svg)).png().toBuffer()

  const relativePath = `intakes/${folder || 'xrf'}/xrf_chart/${Date.now()}.png`
  const fullPath = path.join(UPLOAD_DIR, relativePath)
  await mkdir(path.dirname(fullPath), { recursive: true })
  await writeFile(fullPath, png)

  return NextResponse.json({ path: `/api/files/${relativePath}` })
}
