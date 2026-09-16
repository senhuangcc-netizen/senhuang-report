import { NextRequest, NextResponse } from 'next/server'
import { writeFile, mkdir } from 'fs/promises'
import path from 'path'
import { createCanvas, GlobalFonts } from '@napi-rs/canvas'

const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(process.cwd(), 'uploads')

// Railway 容器映像沒裝任何字型，sharp/librsvg 畫 SVG 文字時全部變空白方框
// （試過內嵌 base64 字型也沒用，容器上的 librsvg 版本不支援 @font-face）。
// 改用 @napi-rs/canvas：自帶文字排版引擎，明確 registerFont 指定字型檔，
// 完全不依賴系統/容器裝了什麼字型，本機跟雲端保證畫出一樣的結果。
let fontRegistered = false
function ensureFont() {
  if (!fontRegistered) {
    GlobalFonts.registerFromPath(path.join(process.cwd(), 'assets/fonts/xrf-table-font.ttf'), 'XrfTableFont')
    fontRegistered = true
  }
}

type XrfElement = { value: number | null; lod: number | null; flag: 'out_of_range' | null }

function fmtValue(el: XrfElement): string {
  if (el.value === null) {
    return el.lod !== null ? `< LOD (${el.lod})` : 'ND'
  }
  const v = `${el.value}%`
  return el.flag === 'out_of_range' ? `${v} *` : v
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

  ensureFont()

  const rows = Object.entries(elements).sort(([a], [b]) => a.localeCompare(b))
  const rowH = 22
  const headerH = sampleId ? 60 : 40
  const width = 320
  const height = headerH + rows.length * rowH + 12

  const canvas = createCanvas(width, height)
  const ctx = canvas.getContext('2d')

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)

  ctx.fillStyle = '#111111'
  ctx.font = 'bold 15px XrfTableFont'
  ctx.fillText('XRF Element Analysis', 16, 24)

  if (sampleId) {
    ctx.fillStyle = '#666666'
    ctx.font = '12px XrfTableFont'
    ctx.fillText(`SAMPLE ${sampleId}`, 16, 44)
  }

  ctx.strokeStyle = '#cccccc'
  ctx.beginPath()
  ctx.moveTo(0, headerH - 4)
  ctx.lineTo(width, headerH - 4)
  ctx.stroke()

  rows.forEach(([el, data], i) => {
    const y = headerH + i * rowH
    ctx.fillStyle = i % 2 === 0 ? '#f7f7f7' : '#ffffff'
    ctx.fillRect(0, y, width, rowH)
    ctx.fillStyle = '#111111'
    ctx.font = '13px XrfTableFont'
    ctx.fillText(el, 16, y + rowH / 2 + 5)
    ctx.fillText(fmtValue(data), 140, y + rowH / 2 + 5)
  })

  const png = canvas.toBuffer('image/png')

  const relativePath = `intakes/${folder || 'xrf'}/xrf_chart/${Date.now()}.png`
  const fullPath = path.join(UPLOAD_DIR, relativePath)
  await mkdir(path.dirname(fullPath), { recursive: true })
  await writeFile(fullPath, png)

  return NextResponse.json({ path: `/api/files/${relativePath}` })
}
