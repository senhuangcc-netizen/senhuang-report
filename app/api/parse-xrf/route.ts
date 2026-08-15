import { NextRequest, NextResponse } from 'next/server'
import { readFile } from 'fs/promises'
import path from 'path'

const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(process.cwd(), 'uploads')

// 呼叫既有的 xrf-crop 服務（Railway 上的 Python/PyMuPDF），解析出結構化元素數據，
// 給「真品模組」比對用。跟 /api/crop-xrf 共用同一個服務，只是不同端點。
export async function POST(req: NextRequest) {
  const { pdfUrl } = await req.json()
  if (!pdfUrl) return NextResponse.json({ error: '缺少 pdfUrl' }, { status: 400 })

  const renderUrl = (process.env.RENDER_SERVICE_URL || '').replace(/\/$/, '')
  if (!renderUrl) return NextResponse.json({ error: '未設定 RENDER_SERVICE_URL' }, { status: 500 })

  let pdfB64: string | null = null
  if (pdfUrl.startsWith('/api/files/')) {
    try {
      const segments = pdfUrl.replace('/api/files/', '').split('/')
      const filePath = path.join(UPLOAD_DIR, ...segments)
      const pdfBytes = await readFile(filePath)
      pdfB64 = pdfBytes.toString('base64')
    } catch {
      // fallback to URL download if file not found locally
    }
  }

  const body = pdfB64
    ? { pdf_b64: pdfB64 }
    : { pdf_url: pdfUrl.startsWith('/') ? `${req.nextUrl.protocol}//${req.nextUrl.host}${pdfUrl}` : pdfUrl }

  const res = await fetch(`${renderUrl}/parse-xrf`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-webhook-secret': process.env.WEBHOOK_SECRET || '',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60000),
  })

  const data = await res.json()
  if (!res.ok) return NextResponse.json({ error: data.detail || '解析失敗' }, { status: res.status })
  return NextResponse.json(data)
}
