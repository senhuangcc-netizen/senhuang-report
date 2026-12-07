// 簡述報告的 Word 產生（不碰資料庫，方便測試）。2026-12-07 筱天的控制台新增
import { readFile } from 'fs/promises'
import path from 'path'
import { BRIEF_DOCX_B64, BRIEF_IMAGE_SIZE } from '@/lib/brief_template'
import { buildBriefDescription, isFakeResult } from '@/lib/briefText'
// eslint-disable-next-line @typescript-eslint/no-require-imports
const sharp = require('sharp')
// eslint-disable-next-line @typescript-eslint/no-require-imports
const PizZip = require('pizzip')
// eslint-disable-next-line @typescript-eslint/no-require-imports
const Docxtemplater = require('docxtemplater')
// eslint-disable-next-line @typescript-eslint/no-require-imports
const DocUtils = require('docxtemplater').DocUtils
if (!DocUtils.convertPixelsToEmus) {
  DocUtils.convertPixelsToEmus = (px: number) => Math.round(px * 9525)
}
// eslint-disable-next-line @typescript-eslint/no-require-imports
const ImageModuleRaw = require('docxtemplater-image-module-free')
const ImageModule = ImageModuleRaw.default ?? ImageModuleRaw

const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(process.cwd(), 'uploads')
type CD = Record<string, string | string[]>

const cdVal = (cd: CD, key: string) => {
  const v = cd[key]
  return Array.isArray(v) ? v.join('、') : typeof v === 'string' ? v : ''
}
const cdList = (cd: CD, key: string): string[] => {
  const v = cd[key]
  return Array.isArray(v) ? v : typeof v === 'string' && v ? [v] : []
}

function groupZhEn(texts: string[]): string {
  const zh: string[] = []; const en: string[] = []
  for (const t of texts) {
    const cleaned = t.replace(/\s*\[.*?\]/g, '').replace(/_/g, ' ').trim()
    for (const token of cleaned.split(/\s+/)) {
      if (!token) continue
      if (/[一-鿿]/.test(token)) zh.push(token)
      else en.push(token)
    }
  }
  return [zh.join(''), en.join(' ')].filter(Boolean).join(' ')
}

// 形制、材質的組法跟完整報告一致
function buildCategory(cd: CD): string {
  const final = cdVal(cd, '形制_final')
  if (final) return final
  const keys = ['師父出處','師傅出處','形制','形制_器形','形制_年代','形制_朝代','形制_紋飾','形制_材質','期數','期數紀年']
  return groupZhEn(keys.map(k => cdVal(cd, k)).filter(Boolean))
}
function buildMaterial(cd: CD): string {
  const final = cdVal(cd, '材質_final')
  if (final) return final
  return groupZhEn(cdList(cd, '材質'))
}

function fmtDate(s?: string): string {
  if (!s) return ''
  const [y, m, d] = s.split('-')
  const mn = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
  return `${d}/${mn[parseInt(m) - 1].toUpperCase()}/${y}`   // 範本用大寫月份（15/JAN/2026）
}

const BLANK_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')

async function fetchImage(url: string | null): Promise<Buffer> {
  if (!url) return BLANK_PNG
  try {
    if (url.startsWith('/api/files/')) return await readFile(path.join(UPLOAD_DIR, url.slice('/api/files/'.length)))
    const res = await fetch(url, { signal: AbortSignal.timeout(15000) })
    return res.ok ? Buffer.from(await res.arrayBuffer()) : BLANK_PNG
  } catch { return BLANK_PNG }
}

async function fitPhoto(buf: Buffer, [w, h]: [number, number]): Promise<Buffer> {
  if (!buf || buf === BLANK_PNG || buf.length < 100) return buf
  try {
    return await sharp(buf).resize(w, h, { fit: 'cover', position: 'centre' }).jpeg({ quality: 92 }).toBuffer()
  } catch { return buf }
}


// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function renderBrief(intake: any) {
  const cd: CD = JSON.parse(intake.category_data || '{}')
  const photos: { category: string; path: string }[] = JSON.parse(intake.photos || '[]')
  const body = photos.filter(p => p.category === '主體照').map(p => p.path)
  const desc = buildBriefDescription(cdList(cd, '說明C'), intake.appraisal_result || '')
  if (desc.noConclusion) return { error: '說明 C 還沒勾選結論，簡述報告需要結論那一句' } as const

  const imgs: Record<string, Buffer> = {
    photo_front: await fitPhoto(await fetchImage(body[0] ?? null), BRIEF_IMAGE_SIZE.photo_front),
    photo_back: await fitPhoto(await fetchImage(body[1] ?? null), BRIEF_IMAGE_SIZE.photo_back),
  }
  const imageModule = new ImageModule({
    centered: false,
    getImage: (key: string) => imgs[key] ?? BLANK_PNG,
    getSize: (_img: Buffer, _val: unknown, tag: string) =>
      (imgs[tag] === BLANK_PNG ? [1, 1] : BRIEF_IMAGE_SIZE[tag]) ?? [300, 250],
  })
  const doc = new Docxtemplater(new PizZip(Buffer.from(BRIEF_DOCX_B64, 'base64')), {
    modules: [imageModule], paragraphLoop: true, linebreaks: true,
  })
  const category = buildCategory(cd)
  const sizeUnit = ['古銅器', '瓷器'].includes(intake.building_type || '') ? 'cm' : 'mm'
  doc.render({
    item_code: intake.item_code || '',
    submission_date: fmtDate(intake.submission_date),
    report_date: fmtDate(intake.report_date),
    presumed: category || intake.genuine_preset || '',
    category,
    material: buildMaterial(cd),
    size_unit: sizeUnit,
    size: intake.size || '—',
    weight: intake.weight || '—',
    description: desc.zh,
    description_en: desc.en,
    result: intake.appraisal_result || '—',
    note: intake.note || '',
    photo_front: 'photo_front',
    photo_back: 'photo_back',
  })
  const buffer: Buffer = doc.getZip().generate({ type: 'nodebuffer', compression: 'DEFLATE' })
  const presumedZh = (category || intake.genuine_preset || '').match(/[一-鿿㐀-䶿]+/g)?.join('') || ''
  const prefix = isFakeResult(intake.appraisal_result || '') ? 'S-F-' : 'S-'   // 筱天 2026-12-07
  const filename = `${prefix}${intake.item_code || 'intake_' + intake.id}${presumedZh ? '_' + presumedZh : ''}.docx`
  const warnings = [
    ...(body.length < 2 ? [`主體照只有 ${body.length} 張，第二格留白`] : []),
    ...desc.missing.map(s => `說明 C「${s}」還沒有英文對照，英文那段會顯示 [English translation pending]`),
  ]
  return { buffer, filename, warnings } as const
}
