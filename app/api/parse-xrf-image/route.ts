import { NextRequest, NextResponse } from 'next/server'

// 給「真品模組」貼截圖用：截圖沒有文字層，PDF 的文字解析法救不回來，
// 改把圖片轉交給既有的 xrf-crop 服務用 Claude 視覺讀出元素數據，
// 回傳格式與 /api/parse-xrf 相同，前端可共用同一套比對流程。
export async function POST(req: NextRequest) {
  const { imageB64, mediaType } = await req.json()
  if (!imageB64) return NextResponse.json({ error: '缺少 imageB64' }, { status: 400 })

  const renderUrl = (process.env.RENDER_SERVICE_URL || '').replace(/\/$/, '')
  if (!renderUrl) return NextResponse.json({ error: '未設定 RENDER_SERVICE_URL' }, { status: 500 })

  const res = await fetch(`${renderUrl}/parse-xrf-image`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-webhook-secret': process.env.WEBHOOK_SECRET || '',
    },
    body: JSON.stringify({ image_b64: imageB64, media_type: mediaType || 'image/png' }),
    signal: AbortSignal.timeout(60000),
  })

  const data = await res.json()
  if (!res.ok) return NextResponse.json({ error: data.detail || '截圖解析失敗' }, { status: res.status })
  return NextResponse.json(data)
}
