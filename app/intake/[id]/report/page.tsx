'use client'
import { useEffect, useRef, useState } from 'react'
import { useRouter, useParams } from 'next/navigation'

interface Intake {
  id: number
  customer_name: string
  item_code: string
  card_number?: string
  building_type?: string
  appraisal_result?: string
  size?: string
  weight?: string
  submission_date?: string
  report_date?: string
  note?: string
  category_data?: string
  genuine_preset?: string
  photos?: string
  xrf_pdf_url?: string
  xrf_chart_url?: string
  operator?: string
  status?: string
  report_path?: string
  brief_report_path?: string
}

type CD = Record<string, string | string[]>
type Photo = { category: string; path: string }

function cdVal(cd: CD, key: string): string {
  const v = cd[key]
  if (Array.isArray(v)) return v.join('、')
  return typeof v === 'string' ? v : ''
}

function materialField(cd: CD): string {
  const final = cdVal(cd, '材質_final')
  if (final) return final
  const v = cd['材質']
  const items: string[] = Array.isArray(v) ? v as string[] : (v ? [v as string] : [])
  if (!items.length) return ''
  const zh: string[] = []; const en: string[] = []
  for (const item of items) {
    const cleaned = item.replace(/_/g, ' ').trim()
    for (const token of cleaned.split(/\s+/)) {
      if (!token) continue
      if (/[一-鿿]/.test(token)) zh.push(token)
      else en.push(token)
    }
  }
  return [zh.join(''), en.join(' ')].filter(Boolean).join(' ')
}

function categoryField(cd: CD): string {
  const final = cdVal(cd, '形制_final')
  if (final) return final
  const order = ['師父出處', '師傅出處', '形制', '形制_器形', '形制_年代', '形制_朝代', '形制_紋飾', '形制_材質', '期數', '期數紀年']
  const values = order.map(k => cdVal(cd, k)).filter(Boolean)
  const zhParts: string[] = []
  const enParts: string[] = []
  for (const val of values) {
    const cleaned = val.replace(/\s*\[.*?\]/g, '').trim()
    for (const token of cleaned.split(/\s+/)) {
      if (!token) continue
      if (/[一-鿿]/.test(token)) zhParts.push(token)
      else enParts.push(token)
    }
  }
  return [zhParts.join(''), enParts.join(' ')].filter(Boolean).join(' ')
}

function description(cd: CD): string {
  const final = cdVal(cd, '鑑定說明_final')
  if (final) return final
  const parts: string[] = []
  ;['說明A', '說明B', '說明C'].forEach(k => {
    const v = cd[k]
    if (Array.isArray(v) && v.length) parts.push(...v)
    else if (typeof v === 'string' && v) parts.push(v)
  })
  return parts.join('，')
}

function microscopic(cd: CD): string { return cdVal(cd, '顯微特徵') }

// ── docx-preview 渲染元件（僅在有 report_path 時使用）──
function DocxViewer({ url }: { url: string }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    if (!containerRef.current) return
    import('docx-preview').then(({ renderAsync }) => {
      fetch(url)
        .then(r => r.arrayBuffer())
        .then(buf => renderAsync(buf, containerRef.current!, undefined, {
          className: 'docx-preview',
          inWrapper: true,
          ignoreWidth: false,
          ignoreHeight: false,
          ignoreFonts: false,
          breakPages: true,
          ignoreLastRenderedPageBreak: true,
          experimental: false,
          trimXmlDeclaration: true,
          useBase64URL: true,
          renderChanges: false,
          renderHeaders: true,
          renderFooters: true,
          renderFootnotes: true,
          renderEndnotes: true,
        }))
        .catch(() => setErr('無法載入 .docx 檔案'))
    })
  }, [url])

  if (err) return <p className="text-center text-red-400 text-sm py-8">{err}</p>
  return <div ref={containerRef} className="docx-wrapper" />
}

// ── HTML 草稿預覽（沒有 report_path 時的備用方案）──
function DraftPreview({ intake }: { intake: Intake }) {
  let cd: CD = {}
  try { cd = JSON.parse(intake.category_data || '{}') } catch { /* noop */ }

  let photos: Photo[] = []
  try { photos = JSON.parse(intake.photos || '[]') } catch { /* noop */ }

  const front  = photos.find(p => p.category === '主體照')?.path
  const micro1 = photos.filter(p => p.category === '顯微照')[0]?.path
  const micro2 = photos.filter(p => p.category === '顯微照')[1]?.path

  const desc   = description(cd)
  const mat    = materialField(cd)
  const cat    = categoryField(cd)
  const micro  = microscopic(cd)
  const result = intake.appraisal_result || ''
  const resultShort = result.split('，')[0] || ''
  const presumed = cat || intake.genuine_preset || ''

  const isCC = resultShort.includes('C.C.')
  const isIC = resultShort.includes('I.C.')
  const resultBg     = isCC ? '#dcfce7' : isIC ? '#fee2e2' : '#fff7ed'
  const resultBorder = isCC ? '#16a34a' : isIC ? '#dc2626' : '#ea580c'

  const sizeLabel = ['古銅器', '瓷器'].includes(intake.building_type || '') ? 'cm' : 'mm'

  const fmtDate = (s?: string) => {
    if (!s) return ''
    const [y, m, d] = s.split('-')
    const mn = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
    return `${d}/${mn[parseInt(m)-1]}/${y}`
  }

  const FONT  = '"PMingLiU", "新細明體", "MingLiU", "細明體", "SimSun", serif'
  const KAITI = '"BiauKai", "標楷體", "KaiTi", cursive'
  const PT12: React.CSSProperties = { fontSize: '11pt', lineHeight: '1.1', color: '#111' }
  const PT12_HDR: React.CSSProperties = { ...PT12, lineHeight: '1.2', marginBottom: '1pt' }
  const En = ({ children }: { children: React.ReactNode }) => (
    <span style={{ color: '#aaa' }}>{children}</span>
  )

  const td: React.CSSProperties = {
    border: '1px solid #888',
    padding: '2pt 5pt 5pt',
    verticalAlign: 'top',
    ...PT12,
  }
  const tdPhoto: React.CSSProperties = {
    border: '1px solid #888',
    padding: 0,
    verticalAlign: 'top',
    overflow: 'hidden',
  }
  const label: React.CSSProperties = {
    ...PT12,
    display: 'block',
    marginBottom: '1pt',
  }

  const PhotoCell = ({ src, alt, placeholder, height }: { src?: string; alt: string; placeholder: string; height: number }) => (
    <div style={{ width: '100%', height, overflow: 'hidden', background: '#f3f4f6', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      {src
        ? <img src={src} alt={alt} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
        : <span style={{ fontSize: '9pt', color: '#bbb' }}>{placeholder}</span>
      }
    </div>
  )

  return (
    <ScaledA4Wrapper>
    <div id="draft-report"
      style={{ width: '718px', minHeight: '1123px', margin: '0 auto', background: '#fff', boxShadow: '0 2px 12px rgba(0,0,0,0.15)', padding: '91px', fontFamily: FONT, position: 'relative', boxSizing: 'border-box', color: '#111' }}>

      {/* 標題 */}
      <div style={{ textAlign: 'center', marginBottom: '4pt' }}>
        <div style={{ fontSize: '13pt', fontWeight: 'bold', color: '#111', textDecoration: 'underline', lineHeight: '1.2' }}>
          東方森煌古物鑑定所檢驗報告
        </div>
        <div style={{ fontSize: '11pt', fontWeight: 'bold', color: '#111', lineHeight: '1.2' }}>
          Asia SenHuang Authentication Analysis Report
        </div>
      </div>

      {/* 標頭資訊 */}
      <div style={PT12_HDR}>送驗編號 <En>NO</En>：{intake.item_code}</div>
      <div style={{ display: 'flex', justifyContent: 'space-between', ...PT12_HDR }}>
        <span>送檢日期 <En>S Date</En>：{fmtDate(intake.submission_date)}</span>
        <span>報告日期 <En>R Date</En>：{fmtDate(intake.report_date)}</span>
      </div>
      {presumed && (
        <div style={PT12_HDR}>顧客推估年代/形制 <En>Presumed by customers</En>：{presumed}</div>
      )}
      <div style={{ ...PT12_HDR, marginBottom: '4pt' }}>送檢相關圖片 <En>Item Pix</En>：</div>

      {/* 主表格 */}
      <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
        <colgroup>
          <col style={{ width: '44%' }} />
          <col style={{ width: '22%' }} />
          <col style={{ width: '34%' }} />
        </colgroup>

        {/* 照片行 */}
        <tr>
          <td style={tdPhoto}><PhotoCell src={front} alt="主體照" placeholder="主體照" height={275} /></td>
          <td colSpan={2} style={tdPhoto}>
            {intake.xrf_chart_url ? (
              <div style={{ width: '100%', height: 275, overflow: 'hidden', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', background: '#fff' }}>
                <img src={intake.xrf_chart_url} alt="XRF 定量分析" style={{ width: '100%', objectFit: 'contain', display: 'block' }} />
              </div>
            ) : intake.xrf_pdf_url ? (
              <a href={intake.xrf_pdf_url} target="_blank" rel="noopener noreferrer"
                style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-start', height: 275, textDecoration: 'none', color: '#2563eb', paddingTop: '8pt' }}>
                <span style={{ fontSize: '32pt' }}>📄</span>
                <span style={{ fontSize: '9pt', marginTop: '4pt', textAlign: 'center' }}>XRF 定量分析<br/>點擊查看 PDF</span>
              </a>
            ) : (
              <div style={{ height: 275, background: '#f9fafb', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', paddingTop: '8pt' }}>
                <span style={{ fontSize: '9pt', color: '#bbb' }}>XRF 元素分析數據圖</span>
              </div>
            )}
          </td>
        </tr>

        {/* 顯微照行 */}
        <tr>
          <td style={tdPhoto}><PhotoCell src={micro1} alt="顯微照 1" placeholder="顯微照 1" height={255} /></td>
          <td colSpan={2} style={tdPhoto}><PhotoCell src={micro2} alt="顯微照 2" placeholder="顯微照 2" height={255} /></td>
        </tr>

        {/* 尺寸 / 重量 */}
        <tr>
          <td colSpan={2} style={{ ...td, textAlign: 'center', lineHeight: '1.1' }}>
            <span style={{ ...label, textAlign: 'left' }}>尺寸 <En>Size</En>：{sizeLabel}</span>
            {intake.size || '—'}
          </td>
          <td style={{ ...td, textAlign: 'center', lineHeight: '1.1' }}>
            <span style={{ ...label, textAlign: 'left' }}>重量 <En>Weight：gram</En></span>
            {intake.weight || '—'}
          </td>
        </tr>

        {/* 材質 / 形制 */}
        <tr>
          <td style={{ ...td, textAlign: 'center' }}>
            <span style={{ ...label, textAlign: 'left' }}>材質 <En>Material</En>：</span>
            {mat || '—'}
          </td>
          <td colSpan={2} style={td}>
            <span style={label}>形制 <En>Category</En>：</span>
            {cat || '—'}
          </td>
        </tr>

        {/* 鑑定說明 */}
        <tr>
          <td colSpan={3} style={td}>
            <span style={label}>鑑定說明 <En>Description</En>：</span>
            {desc
              ? <span style={{ lineHeight: '1.1', fontFamily: KAITI }}>{desc}</span>
              : <span style={{ color: '#bbb', fontStyle: 'italic' }}>（待生成鑑定說明）</span>
            }
          </td>
        </tr>

        {/* 鑑定結果 / 備註 */}
        <tr>
          <td colSpan={2} style={{ ...td, background: resultBg }}>
            <span style={label}>鑑定結果 <En>Result</En>：</span>
            <strong style={{ color: '#111', fontSize: '11pt', fontFamily: FONT }}>{result || '—'}</strong>
          </td>
          <td style={td}>
            <span style={label}>備註 <En>Note</En>：</span>
            {intake.note || ''}
          </td>
        </tr>
      </table>

      <div style={{ marginTop: '2pt', textAlign: 'center', fontSize: '9pt', color: '#111', lineHeight: '1.1' }}>
        TEL: +8862-82602664 &nbsp;｜&nbsp; Web: www.senhuang.org &nbsp;｜&nbsp; Email: info@senhuang.org
      </div>

      {/* 草稿浮水印（列印時顯示） */}
      <div style={{
        position: 'absolute', top: '50%', left: '50%',
        transform: 'translate(-50%, -50%) rotate(-30deg)',
        fontSize: '80pt', color: 'rgba(0,0,0,0.04)',
        fontWeight: 'bold', pointerEvents: 'none', userSelect: 'none', whiteSpace: 'nowrap',
      }}>
        草稿預覽
      </div>
    </div>
    </ScaledA4Wrapper>
  )
}

// ── 手機縮放 wrapper：保持 794px 寬度但等比縮小到螢幕寬 ──
function ScaledA4Wrapper({ children }: { children: React.ReactNode }) {
  const REPORT_WIDTH = 794
  const ref = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => {
      const available = el.parentElement?.clientWidth ?? window.innerWidth
      setScale(Math.min(1, available / REPORT_WIDTH))
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  return (
    <div ref={ref} style={{ width: '100%' }}>
      <div className="report-scale-wrapper" style={{ zoom: scale } as React.CSSProperties}>
        {children}
      </div>
    </div>
  )
}

const WP_FILL_URL = 'https://www.senhuang.org/wp-admin/admin.php?page=senhuang-admin-page.php&new_record=add'

function DraggableBookmarklet({ code }: { code: string }) {
  const linkRef = useRef<HTMLAnchorElement>(null)
  useEffect(() => {
    if (linkRef.current) linkRef.current.setAttribute('href', code)
  }, [code])
  return (
    <a ref={linkRef} draggable
      className="inline-block bg-amber-500 hover:bg-amber-600 text-white font-bold px-5 py-2.5 rounded-lg text-sm cursor-grab select-none"
      onClick={e => e.preventDefault()}>
      🔖 森煌填表助手
    </a>
  )
}

// 書籤腳本（靜態，安裝一次）
const BOOKMARKLET = `javascript:(function(){const h=location.hash.slice(1);if(!h.startsWith('autofill='))return alert('請先從建單系統點「填表到官網」');try{const d=JSON.parse(decodeURIComponent(h.slice(9)));const s=(n,v)=>{const e=document.querySelector('[name="'+n+'"]');if(e){e.value=v||'';e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));}};s('card_number',d.n);s('card_type',d.t);s('card_date',d.d);s('card_size',d.s);s('card_weight',d.w);s('card_note',d.no);s('card_material',d.m);s('card_category',d.c);s('card_result',d.r);s('report_number',d.rn);s('card_input_person',d.p);const ph=d.ph||[];if(ph.length){const box=document.createElement('div');box.style.cssText='position:fixed;bottom:20px;right:20px;z-index:99999;background:#fff;border:2px solid #f59e0b;border-radius:12px;padding:12px 16px;box-shadow:0 4px 20px rgba(0,0,0,.2);font-family:sans-serif;font-size:13px;min-width:200px';box.innerHTML='<div style="font-weight:bold;margin-bottom:8px;color:#92400e">📷 照片連結（右鍵另存）</div>'+ph.map((u,i)=>'<div style="margin:4px 0"><a href="'+u+'" target="_blank" style="color:#d97706;text-decoration:underline">照片 '+(i+1)+'：開啟另存</a></div>').join('')+'<div style="margin-top:8px;text-align:right"><button onclick="this.parentNode.remove()" style="font-size:11px;color:#999;cursor:pointer;border:none;background:none">關閉</button></div>';document.body.appendChild(box);}else{alert('✅ 填表完成！請手動上傳照片後按 Save');}}catch(e){alert('填表失敗：'+e);}})();`

function WpFillModal({ intake, onClose }: { intake: Intake; onClose: () => void }) {
  const [step, setStep] = useState<'setup' | 'ready'>(() =>
    typeof localStorage !== 'undefined' && localStorage.getItem('wp_bookmarklet_installed') === '1' ? 'ready' : 'setup'
  )

  let cd: CD = {}
  try { cd = JSON.parse(intake.category_data || '{}') } catch { /* noop */ }

  let photos: Photo[] = []
  try { photos = JSON.parse(intake.photos || '[]') } catch { /* noop */ }
  const BASE = 'https://senhuang-report-production.up.railway.app'
  const toAbs = (p: string) => p.startsWith('http') ? p : BASE + p
  const photoFront  = photos.find(p => p.category === '主體照')
  const photoMicros = photos.filter(p => p.category === '顯微照')

  const data = {
    n: intake.card_number || '',
    t: intake.building_type || '',
    d: intake.submission_date ? intake.submission_date.slice(0, 10) : '',
    s: intake.size ? (/[a-zA-Z]/.test(intake.size) ? intake.size : intake.size + 'mm') : '',
    w: intake.weight ? (/[a-zA-Z]/.test(intake.weight) ? intake.weight : intake.weight + 'g') : '',
    no: intake.note || '',
    m: materialField(cd),
    c: categoryField(cd),
    r: intake.appraisal_result || '',
    rn: intake.item_code || '',
    p: intake.operator || '',
    ph: [
      photoFront  ? toAbs(photoFront.path)  : '',
      ...photoMicros.slice(0, 2).map(p => toAbs(p.path)),
    ].filter(Boolean),
  }

  const hash = 'autofill=' + encodeURIComponent(JSON.stringify(data))
  const wpUrl = `${WP_FILL_URL}#${hash}`

  const markInstalled = () => {
    localStorage.setItem('wp_bookmarklet_installed', '1')
    setStep('ready')
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-bold text-gray-900">填表到官網後台</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl leading-none">×</button>
        </div>

        {step === 'setup' ? (
          <>
            <p className="text-sm text-gray-600 mb-4">首次使用需安裝書籤腳本（一次即可）：</p>
            <ol className="text-sm text-gray-700 space-y-3 mb-5">
              <li className="flex gap-2">
                <span className="flex-shrink-0 w-5 h-5 bg-amber-500 text-white rounded-full text-xs flex items-center justify-center font-bold">1</span>
                <span>確認書籤列已顯示（<kbd className="bg-gray-100 px-1 rounded text-xs">⌘+Shift+B</kbd>）</span>
              </li>
              <li className="flex gap-2">
                <span className="flex-shrink-0 w-5 h-5 bg-amber-500 text-white rounded-full text-xs flex items-center justify-center font-bold">2</span>
                <span>將下方按鈕<strong>拖曳到書籤列</strong></span>
              </li>
            </ol>
            <div className="flex justify-center mb-5">
              <DraggableBookmarklet code={BOOKMARKLET} />
            </div>
            <button onClick={markInstalled}
              className="w-full text-sm text-gray-500 underline hover:text-gray-700">
              已安裝完成，繼續下一步 →
            </button>
          </>
        ) : (
          <>
            <p className="text-sm text-gray-600 mb-4">資料已備好，請按照步驟操作：</p>
            <ol className="text-sm text-gray-700 space-y-3 mb-5">
              <li className="flex gap-2">
                <span className="flex-shrink-0 w-5 h-5 bg-amber-500 text-white rounded-full text-xs flex items-center justify-center font-bold">1</span>
                <span>點下方按鈕開啟官網後台填表頁</span>
              </li>
              <li className="flex gap-2">
                <span className="flex-shrink-0 w-5 h-5 bg-amber-500 text-white rounded-full text-xs flex items-center justify-center font-bold">2</span>
                <span>在後台頁面點書籤列的「森煌填表助手」</span>
              </li>
              <li className="flex gap-2">
                <span className="flex-shrink-0 w-5 h-5 bg-amber-500 text-white rounded-full text-xs flex items-center justify-center font-bold">3</span>
                <span>確認欄位後手動上傳照片，再按 Save</span>
              </li>
            </ol>
            <a href={wpUrl} target="_blank" rel="noopener noreferrer"
              className="block w-full text-center bg-amber-600 hover:bg-amber-700 text-white font-bold py-2.5 rounded-lg text-sm mb-3">
              開啟官網後台填表頁 →
            </a>
            <button onClick={() => setStep('setup')}
              className="w-full text-xs text-gray-400 hover:text-gray-600 underline">
              重新安裝書籤腳本
            </button>
          </>
        )}
      </div>
    </div>
  )
}

// ── 主頁面 ──
export default function ReportPreviewPage() {
  const router = useRouter()
  const params = useParams()
  const id = params.id as string

  const [intake, setIntake] = useState<Intake | null>(null)
  const [loading, setLoading] = useState(true)
  const [cropping, setCropping] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [genError, setGenError] = useState('')
  const [briefGenerating, setBriefGenerating] = useState(false)
  const [briefNotice, setBriefNotice] = useState('')
  const [showWpModal, setShowWpModal] = useState(false)

  useEffect(() => {
    fetch(`/api/intakes/${id}`)
      .then(r => r.json())
      .then(d => { setIntake(d.error ? null : d); setLoading(false) })
      .catch(() => setLoading(false))
  }, [id])

  const generateReport = async () => {
    if (!intake) return
    setGenerating(true)
    setGenError('')
    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ intakeId: intake.id, operator: intake.operator }),
      })
      const data = await res.json()
      if (data.success && data.report_url) {
        setIntake(prev => prev ? { ...prev, report_path: data.report_url } : prev)
      } else {
        setGenError(data.error || '生成失敗，請稍後再試')
      }
    } catch {
      setGenError('生成失敗，請稍後再試')
    } finally {
      setGenerating(false)
    }
  }

  // 簡述報告（2026-12-07）：主體照 ×2＋中英簡述說明，跟完整報告分開產生
  const generateBrief = async () => {
    if (!intake) return
    setBriefGenerating(true)
    setGenError('')
    setBriefNotice('')
    try {
      const res = await fetch('/api/generate-brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ intakeId: intake.id, operator: intake.operator }),
      })
      const data = await res.json()
      if (data.success && data.report_url) {
        setIntake(prev => prev ? { ...prev, brief_report_path: data.report_url } : prev)
        if (data.warnings?.length) setBriefNotice(data.warnings.join('；'))
      } else {
        setGenError(data.error || '簡述報告生成失敗，請稍後再試')
      }
    } catch {
      setGenError('簡述報告生成失敗，請稍後再試')
    } finally {
      setBriefGenerating(false)
    }
  }

  const reCropXrf = async () => {
    if (!intake?.xrf_pdf_url) return
    setCropping(true)
    try {
      const cr = await fetch('/api/crop-xrf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pdfUrl: intake.xrf_pdf_url }),
      })
      if (cr.ok) {
        const { chartUrl } = await cr.json()
        await fetch(`/api/intakes/${id}/xrf-chart`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ xrfChartUrl: chartUrl }),
        })
        setIntake(prev => prev ? { ...prev, xrf_chart_url: chartUrl } : prev)
      }
    } catch { /* ignore */ }
    setCropping(false)
  }

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center text-gray-400 text-sm">載入中...</div>
  )
  if (!intake) return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-3 text-gray-400">
      <p>找不到此建單</p>
      <button onClick={() => router.push('/')} className="text-amber-600 text-sm hover:underline">← 返回</button>
    </div>
  )

  const hasDocx = !!intake.report_path

  return (
    <div id="report-page-root" style={{ background: '#e5e7eb', minHeight: '100vh' }}>
      <style>{`
        @media print {
          @page { size: A4; margin: 0; }
          html, body { background: white !important; margin: 0 !important; padding: 0 !important; }
          #report-page-root {
            background: white !important;
            min-height: 0 !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          .report-scale-wrapper { zoom: 1 !important; }
          #draft-report {
            position: fixed !important;
            top: 1cm !important;
            left: 1cm !important;
            width: calc(210mm - 2cm) !important;
            height: calc(297mm - 2cm) !important;
            margin: 0 !important;
            padding: 91px !important;
            box-shadow: none !important;
            box-sizing: border-box !important;
            overflow: hidden !important;
            background: white !important;
          }
        }
        .docx-wrapper { background: #e5e7eb !important; padding: 24px 0; }
        .docx-wrapper section.docx { box-shadow: 0 2px 12px rgba(0,0,0,0.15); margin: 0 auto; }
      `}</style>
      {/* 工具列 */}
      <div className="print:hidden sticky top-0 z-40 bg-white border-b shadow-sm px-4 py-3 flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button onClick={() => router.push(`/intake/${id}`)} className="text-gray-400 hover:text-gray-600 text-lg">←</button>
            <h1 className="font-bold text-gray-900 text-sm">報告預覽</h1>
            {!hasDocx && (
              <span className="text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full">草稿</span>
            )}
          </div>
          <div className="flex gap-2 flex-wrap justify-end">
            {!hasDocx && intake.xrf_pdf_url && !intake.xrf_chart_url && (
              <button onClick={reCropXrf} disabled={cropping}
                className="px-3 py-1.5 text-sm border border-amber-400 text-amber-700 rounded-lg hover:bg-amber-50 disabled:opacity-50">
                {cropping ? '截取中...' : '截取 XRF 圖表'}
              </button>
            )}
            {!hasDocx && (
              <button onClick={generateReport} disabled={generating}
                className="px-3 py-1.5 text-sm bg-amber-600 text-white rounded-lg hover:bg-amber-700 disabled:opacity-50 font-medium">
                {generating ? '生成中...' : '生成報告 .docx'}
              </button>
            )}
            {hasDocx && (
              <>
                <a href={intake.report_path!} target="_blank" rel="noopener noreferrer"
                  className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium">
                  下載 .docx
                </a>
                <button onClick={generateReport} disabled={generating}
                  className="px-3 py-1.5 text-sm border border-gray-300 text-gray-600 rounded-lg hover:bg-gray-50 disabled:opacity-50">
                  {generating ? '生成中...' : '重新生成'}
                </button>
              </>
            )}
            <button onClick={generateBrief} disabled={briefGenerating}
              className="px-3 py-1.5 text-sm border border-emerald-500 text-emerald-700 rounded-lg hover:bg-emerald-50 disabled:opacity-50 font-medium">
              {briefGenerating ? '生成中...' : intake.brief_report_path ? '重新生成簡述報告' : '生成簡述報告'}
            </button>
            {intake.brief_report_path && (
              <a href={intake.brief_report_path} target="_blank" rel="noopener noreferrer"
                className="px-3 py-1.5 text-sm bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 font-medium">
                下載簡述 .docx
              </a>
            )}
            <button onClick={() => setShowWpModal(true)}
              className="px-3 py-1.5 text-sm border border-amber-400 text-amber-700 rounded-lg hover:bg-amber-50 font-medium">
              填表到官網
            </button>
            <button onClick={() => window.print()}
              className="px-3 py-1.5 text-sm border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50">
              列印
            </button>
            <button onClick={() => {
              const prev = document.title
              document.title = intake.item_code || '鑑定報告'
              window.print()
              document.title = prev
            }}
              className="px-3 py-1.5 text-sm bg-gray-700 text-white rounded-lg hover:bg-gray-900">
              存 PDF
            </button>
          </div>
        </div>
        {briefNotice && (
          <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">簡述報告已產生，但要注意：{briefNotice}</p>
        )}
        {genError && (
          <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{genError}</p>
        )}
      </div>

      {/* 報告內容 */}
      {hasDocx ? (
        // 有正式 .docx → 用 docx-preview 渲染，完全還原
        <div className="py-6 px-4">
          <style>{`
            .docx-wrapper { background: #e5e7eb !important; padding: 24px 0; }
            .docx-wrapper section.docx { box-shadow: 0 2px 12px rgba(0,0,0,0.15); margin: 0 auto; }
          `}</style>
          <DocxViewer url={intake.report_path!} />
        </div>
      ) : (
        // 草稿 → HTML 預覽表格
        <>
          <DraftPreview intake={intake} />
          <p className="print:hidden text-center text-xs text-gray-400 pb-6">
            此為草稿預覽。送出建單後點「生成報告」即可產出正式 Word 文件，預覽將自動切換為完整版面。
          </p>
        </>
      )}

      {showWpModal && intake && (
        <WpFillModal intake={intake} onClose={() => setShowWpModal(false)} />
      )}
    </div>
  )
}
