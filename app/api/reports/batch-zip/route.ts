import { NextRequest, NextResponse } from 'next/server'
import { readFile } from 'fs/promises'
import path from 'path'
import { sql } from '@/lib/db'
// eslint-disable-next-line @typescript-eslint/no-require-imports
const PizZip = require('pizzip')

const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(process.cwd(), 'uploads')

export async function POST(req: NextRequest) {
  try {
    const { ids } = await req.json() as { ids: number[] }
    if (!Array.isArray(ids) || ids.length === 0) {
      return NextResponse.json({ error: 'no ids' }, { status: 400 })
    }

    const { rows } = await sql.query(
      `SELECT id, item_code, report_path FROM intakes WHERE id = ANY($1) AND report_path IS NOT NULL`,
      [ids]
    )

    if (rows.length === 0) {
      return NextResponse.json({ error: '選取的建單皆無報告可下載' }, { status: 400 })
    }

    const zip = new PizZip()
    const usedNames = new Set<string>()
    for (const row of rows) {
      const reportPath = row.report_path as string
      if (!reportPath.startsWith('/api/files/')) continue
      const relativePath = reportPath.slice('/api/files/'.length)
      const fullPath = path.resolve(path.join(UPLOAD_DIR, relativePath))
      if (!fullPath.startsWith(path.resolve(UPLOAD_DIR))) continue
      try {
        const data = await readFile(fullPath)
        let filename = decodeURIComponent(relativePath.split('/').pop() || `${row.item_code}.docx`)
        while (usedNames.has(filename)) {
          filename = `${row.item_code}_${row.id}.docx`
        }
        usedNames.add(filename)
        zip.file(filename, data)
      } catch {
        // 檔案遺失則略過，不中斷整批下載
      }
    }

    const zipBuffer = zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' })
    const zipName = `鑑定報告_${new Date().toISOString().slice(0, 10)}.zip`
    return new NextResponse(zipBuffer, {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(zipName)}`,
      },
    })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error('[batch-zip] error:', msg)
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
