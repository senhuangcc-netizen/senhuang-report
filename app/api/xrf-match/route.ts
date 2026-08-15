import { NextRequest, NextResponse } from 'next/server'

// 呼叫公司內部 Mac mini 上的橋接服務（透過 Cloudflare Tunnel 對外開放），
// 只轉送「單筆查詢」，資料庫本體不經過這裡、也不落地存進 intake-app 的資料庫。

export async function GET() {
  const bridgeUrl = (process.env.XRF_BRIDGE_URL || '').replace(/\/$/, '')
  const bridgeToken = process.env.XRF_BRIDGE_TOKEN || ''
  if (!bridgeUrl) {
    return NextResponse.json({ error: '未設定 XRF_BRIDGE_URL' }, { status: 500 })
  }
  try {
    const res = await fetch(`${bridgeUrl}/categories`, {
      headers: { Authorization: `Bearer ${bridgeToken}` },
      signal: AbortSignal.timeout(15000),
    })
    const data = await res.json()
    if (!res.ok) return NextResponse.json({ error: data.error || '取得分類失敗' }, { status: res.status })
    return NextResponse.json(data)
  } catch {
    return NextResponse.json(
      { error: '無法連線到比對服務，請確認公司內部電腦是否開機並連線中' },
      { status: 503 }
    )
  }
}

export async function POST(req: NextRequest) {
  const bridgeUrl = (process.env.XRF_BRIDGE_URL || '').replace(/\/$/, '')
  const bridgeToken = process.env.XRF_BRIDGE_TOKEN || ''

  if (!bridgeUrl) {
    return NextResponse.json({ error: '未設定 XRF_BRIDGE_URL' }, { status: 500 })
  }

  const body = await req.json()
  if (!body.elements) {
    return NextResponse.json({ error: '缺少 elements（XRF 元素數據）' }, { status: 400 })
  }

  try {
    const res = await fetch(`${bridgeUrl}/match`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bridgeToken}`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    })

    const data = await res.json()
    if (!res.ok) {
      return NextResponse.json({ error: data.error || '比對服務回應錯誤' }, { status: res.status })
    }
    return NextResponse.json(data)
  } catch {
    return NextResponse.json(
      { error: '無法連線到比對服務，請確認公司內部電腦是否開機並連線中' },
      { status: 503 }
    )
  }
}
