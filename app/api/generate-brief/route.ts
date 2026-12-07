// 簡述報告（檢驗結果簡述）：主體照 ×2＋中英簡述說明，沒有 XRF 與顯微照。
// 2026-12-07 筱天的控制台新增。完整報告仍是 /api/generate，兩者互不影響。Word 產生邏輯在 lib/briefReport.ts
import { NextRequest, NextResponse } from 'next/server'
import { writeFile, mkdir } from 'fs/promises'
import path from 'path'
import { sql, ensureSchema, logAudit } from '@/lib/db'
import { renderBrief } from '@/lib/briefReport'

const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(process.cwd(), 'uploads')

export async function POST(req: NextRequest) {
  await ensureSchema()
  const { intakeId, operator } = await req.json()
  const { rows } = await sql`SELECT * FROM intakes WHERE id = ${intakeId}`
  const intake = rows[0]
  if (!intake) return NextResponse.json({ error: '找不到建單' }, { status: 404 })
  try {
    const r = await renderBrief(intake)
    if ('error' in r) return NextResponse.json({ error: r.error }, { status: 400 })
    const date = new Date().toISOString().slice(0, 10).replace(/-/g, '')
    const rel = `reports/${date}/${r.filename}`
    await mkdir(path.dirname(path.join(UPLOAD_DIR, rel)), { recursive: true })
    await writeFile(path.join(UPLOAD_DIR, rel), r.buffer)
    const url = `/api/files/${rel}`
    await sql`UPDATE intakes SET brief_report_path = ${url}, updated_at = NOW() WHERE id = ${intakeId}`
    await logAudit(intakeId, operator ?? '', '生成簡述報告', url)
    return NextResponse.json({ success: true, report_url: url, warnings: r.warnings })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error('[generate-brief] error:', msg)
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
