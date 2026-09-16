'use client'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { BUILDING_TYPES, BuildingType, APPRAISAL_RESULTS, GENUINE_PRESETS } from '@/lib/formData'
import { parseXrfText } from '@/lib/parseXrf'
import SearchableSelect from '@/components/SearchableSelect'
import CategoryFields from '@/components/CategoryFields'
import PhotoUpload, { PhotoItem } from '@/components/PhotoUpload'
import SimplePhotoUpload from '@/components/SimplePhotoUpload'
import BarcodeScanner from '@/components/BarcodeScanner'
import OperatorManager from '@/components/OperatorManager'

const MONTH_ABBR = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC']

// 單位：古銅器/瓷器 → cm，其餘 → mm
const CM_TYPES: string[] = ['古銅器', '瓷器']

interface XrfMatchResult {
  送驗編號: string
  品名: string
  材質: string | null
  形制: string | null
  建檔類型: string | null
  鑑定結果: string | null
  鑑定說明: string | null
  分類: string
  距離分數: number
  高信心: boolean
}

export default function NewIntakePage() {
  const router = useRouter()
  const today = new Date().toISOString().slice(0, 10)

  // 草稿追蹤
  const [draftId,    setDraftId]    = useState<number | null>(null)
  const [draftSaved, setDraftSaved] = useState(false)
  const [draftSaving,setDraftSaving]= useState(false)
  const [existingPhotoData, setExistingPhotoData] = useState<{ category: string; path: string }[]>([])

  // 操作人員（動態從 API 載入）
  const [operators, setOperators] = useState<string[]>([])
  const [operator, setOperator] = useState('')
  const [showOperatorManager, setShowOperatorManager] = useState(false)

  useEffect(() => {
    fetch('/api/operators')
      .then(r => r.json())
      .then((list: string[]) => {
        setOperators(list)
        setOperator(prev => prev || list[0] || '')
      })
    fetch('/api/inspection-units')
      .then(r => r.json())
      .then(list => { if (Array.isArray(list)) setInspectionUnits(list) })
  }, [])

  // 客戶（含當月自動完成）
  const [customerName, setCustomerName] = useState('')
  const [customerSuggestions, setCustomerSuggestions] = useState<string[]>([])

  useEffect(() => {
    const now = new Date()
    const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`
    fetch(`/api/customers?ym=${ym}`)
      .then(r => r.json())
      .then((list: string[]) => setCustomerSuggestions(list))
  }, [])

  // 編碼：四段欄位
  const [itemPrefix,   setItemPrefix]   = useState('C26')
  const [itemBracket,  setItemBracket]  = useState('')
  const [itemSequence, setItemSequence] = useState('')

  // 月份+日期：建檔當下自動生成（唯讀）
  const [itemMonthDay] = useState(() => {
    const now = new Date()
    const mm = now.getMonth()
    const dd = String(now.getDate()).padStart(2, '0')
    return (MONTH_ABBR[mm] ?? '') + dd
  })

  // 客戶名稱變動時自動產生第④欄序號（A-Z + 件序）
  // 若正在編輯既有草稿（draftId 已設定），不覆蓋已載入的編碼
  useEffect(() => {
    if (!customerName.trim()) { setItemSequence(''); return }
    if (draftId) return
    fetch(`/api/next-code?customerName=${encodeURIComponent(customerName)}`)
      .then(r => r.json())
      .then(d => { if (d.code) setItemSequence(d.code) })
      .catch(() => {})
  }, [customerName])

  // 完整編碼（唯讀組合）
  const itemCode = [`${itemPrefix}${itemMonthDay}`, itemBracket, itemSequence].filter(Boolean).join('-')

  // 送檢日
  const [submissionDate, setSubmissionDate] = useState('')

  // 鑑定卡號：前綴字母（預設 C）+ 6 位數字
  const [cardPrefix, setCardPrefix] = useState('C')
  const [cardDigits, setCardDigits] = useState('')
  const cardNumber = cardPrefix + cardDigits

  const [cardStatus, setCardStatus] = useState('')
  const [cardInfo,   setCardInfo]   = useState<Record<string, string> | null>(null)
  const [cardLoading,setCardLoading]= useState(false)

  // 鑑定
  const [buildingType,    setBuildingType]    = useState<BuildingType | ''>('')
  const [appraisalResult, setAppraisalResult] = useState('')
  const [size,   setSize]   = useState('')
  const [weight, setWeight] = useState('')
  const [reportDate] = useState(today)
  const [note,   setNote]   = useState('')
  const [categoryData, setCategoryData] = useState<Record<string, unknown>>({})
  const [genuinePreset, setGenuinePreset] = useState('')

  // XRF 比對鑑別
  const [xrfCategories, setXrfCategories] = useState<{ name: string; count: number }[]>([])
  const [xrfMatchCategory, setXrfMatchCategory] = useState('')
  const [xrfRawText, setXrfRawText] = useState('')
  const [xrfMatches, setXrfMatches] = useState<XrfMatchResult[] | null>(null)
  const [xrfMatchLoading, setXrfMatchLoading] = useState(false)
  const [xrfMatchError, setXrfMatchError] = useState('')
  const [appliedMatchCode, setAppliedMatchCode] = useState('')
  const [xrfImageAnalyzing, setXrfImageAnalyzing] = useState(false)

  // 案件進度 + 送檢單位 + 拍照子進度

  const [inspectionUnit,  setInspectionUnit]  = useState('')
  const [inspectionUnits, setInspectionUnits] = useState<string[]>([])
  const [addingUnit,      setAddingUnit]      = useState(false)
  const [newUnitName,     setNewUnitName]     = useState('')
  const addNewUnit = async () => {
    if (!newUnitName.trim()) return
    const name = newUnitName.trim()
    const res = await fetch('/api/inspection-units', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    })
    setInspectionUnits(await res.json())
    setInspectionUnit(name)
    setNewUnitName('')
    setAddingUnit(false)
  }

  // 收件照（SimplePhotoUpload，路徑陣列）
  const [intakePhotos,         setIntakePhotos]         = useState<string[]>([])
  const [intakePhotosUploading,setIntakePhotosUploading] = useState(false)

  // 照片 / XRF
  const [photos,       setPhotos]       = useState<PhotoItem[]>([])
  const [xrfPdfUrl,    setXrfPdfUrl]    = useState('')
  const [xrfChartUrl,  setXrfChartUrl]  = useState('')
  const [xrfUploading, setXrfUploading] = useState(false)
  const [xrfCropping,  setXrfCropping]  = useState(false)
  const xrfFileRef = useRef<HTMLInputElement>(null)
  const [xrfDragging, setXrfDragging] = useState(false)
  const [folderName,   setFolderName]   = useState('')

  // UI
  const [showScanner, setShowScanner] = useState(false)
  const [barcode,     setBarcode]     = useState('')
  const [submitting,  setSubmitting]  = useState(false)
  const [error,       setError]       = useState('')

  // 尺寸單位
  const sizeUnit = CM_TYPES.includes(buildingType) ? 'cm' : 'mm'

  // 真品模組：依鑑定結果過濾
  const activeResultType = appraisalResult.startsWith('C.C.') ? 'CC'
    : appraisalResult.startsWith('R.C.') ? 'RC' : null
  const isIC = appraisalResult.startsWith('I.C.')
  const filteredPresets = Object.entries(GENUINE_PRESETS).filter(
    ([, p]) => !activeResultType || p.resultType === activeResultType
  )

  // 切換鑑定結果時，若模組不符則清除
  useEffect(() => {
    if (!genuinePreset || !activeResultType) return
    const p = GENUINE_PRESETS[genuinePreset]
    if (p && p.resultType !== activeResultType) setGenuinePreset('')
  }, [appraisalResult])

  // 每種建檔類型對應的兩個來源欄位
  const BRACKET_KEYS: Record<string, [string, string]> = {
    '古玉器':   ['形制_朝代', '形制_器形'],
    '古銅器':   ['形制_年代', '形制_器形'],
    '瓷器':     ['形制_朝代', '形制_器形'],
    '粉質佛牌': ['師父出處',  '形制'],
    '金屬佛牌': ['師傅出處',  '形制'],
  }
  const [_k1, _k2] = BRACKET_KEYS[buildingType] ?? ['', '']
  const _bracketSrc1 = (_k1 ? (categoryData[_k1] || '') : '') as string
  const _bracketSrc2 = (_k2 ? (categoryData[_k2] || '') : '') as string

  useEffect(() => {
    const makeAbbrev = (s: string): string => {
      if (!s) return ''
      // 有中括號：直接取括號內英文字母，最多4碼
      const bm = s.match(/\[([^\]]+)\]/)
      if (bm) return bm[1].replace(/[^A-Za-z]/g, '').slice(0, 4).toUpperCase()
      // 無中括號：從英文部分自動縮寫
      const skip = new Set(['to', 'of', 'and', 'the', 'a', 'an', 'in', 'at', 'by'])
      const english = s.replace(/[^\x20-\x7E]/g, ' ').replace(/\s+/g, ' ').trim()
      const words = english.split(/[\s\-&\/]+/).filter(w => w.length > 0 && !skip.has(w.toLowerCase()))
      if (words.length === 0) return ''
      if (words.length === 1) return words[0].slice(0, 4).toUpperCase()
      return words.map(w => w[0]).join('').slice(0, 4).toUpperCase()
    }
    const b1raw = makeAbbrev(_bracketSrc1)
    const b2raw = makeAbbrev(_bracketSrc2)
    // 兩個來源都有值：各取最多 2 碼（平均分配 4 碼額度）
    // 只有一個來源：最多取 4 碼
    const combined = (b1raw && b2raw)
      ? b1raw.slice(0, 2) + b2raw.slice(0, 2)
      : (b1raw || b2raw).slice(0, 4)
    setItemBracket(combined.slice(0, 4))
  }, [_bracketSrc1, _bracketSrc2])

  // 預填客戶名（URL ?customer=NAME）
  useEffect(() => {
    const name = new URLSearchParams(window.location.search).get('customer')
    if (name) setCustomerName(decodeURIComponent(name))
  }, [])

  // 載入 XRF 比對分類清單（即時向橋接服務要，分類數量會隨資料庫成長自動更新）
  useEffect(() => {
    fetch('/api/xrf-match')
      .then(r => r.json())
      .then(data => setXrfCategories(data.categories || []))
      .catch(() => setXrfCategories([]))
  }, [])

  // 載入草稿（URL ?edit=ID）
  useEffect(() => {
    const editId = new URLSearchParams(window.location.search).get('edit')
    if (!editId) return
    fetch(`/api/intakes/${editId}`)
      .then(r => r.json())
      .then(data => {
        if (data.error) return
        setDraftId(data.id)
        setCustomerName(data.customer_name || '')
        if (data.operator) setOperator(data.operator)

        // 解析編碼
        const code = data.item_code || ''
        const m = code.match(/^([A-Z]\d+)([A-Z]{3}\d{2})-?(.*)$/)
        if (m) {
          setItemPrefix(m[1] || 'C26')
          const rest = m[3] || ''
          const parts = rest.split('-')
          if (parts.length >= 2) {
            setItemBracket(parts[0])
            setItemSequence(parts.slice(1).join('-'))
          } else {
            setItemBracket('')
            setItemSequence(rest)
          }
        } else {
          setItemSequence(code)
        }

        // 解析鑑定卡號
        const cn = data.card_number || ''
        if (cn && /^[A-Za-z]/.test(cn)) {
          setCardPrefix(cn[0].toUpperCase())
          setCardDigits(cn.slice(1))
        } else {
          setCardDigits(cn)
        }

        setCardStatus(data.card_status || '')
        setBuildingType((data.building_type as BuildingType) || '')
        setAppraisalResult(data.appraisal_result || '')
        setSize(data.size || '')
        setWeight(data.weight || '')
        setSubmissionDate(data.submission_date || '')
        setNote(data.note || '')
        setGenuinePreset(data.genuine_preset || '')
        setFolderName(data.folder_name || '')
        try { setCategoryData(JSON.parse(data.category_data || '{}')) } catch { /* noop */ }
        try {
          const saved: { category: string; path: string }[] = JSON.parse(data.photos || '[]')
          setExistingPhotoData(saved)
          setIntakePhotos(saved.filter(p => p.category === '收件照').map(p => p.path))
          setPhotos(saved.filter(p => p.category !== '收件照').map(p => ({
            category: p.category as '主體照' | '顯微照' | '360照',
            preview: p.path,
            file: new File([], p.path.split('/').pop() || 'photo'),
            uploaded: true,
            savedPath: p.path,
          })))
        } catch { /* noop */ }
        setXrfPdfUrl(data.xrf_pdf_url || '')
        setXrfChartUrl(data.xrf_chart_url || '')
        setInspectionUnit(data.inspection_unit || '')
      })
  }, [])

  const uploadXrf = async (file: File) => {
    if (!file || file.type !== 'application/pdf') return
    setXrfUploading(true)
    const fd = new FormData()
    fd.append('file', file)
    fd.append('folder', folderName || 'xrf')
    fd.append('category', 'xrf')
    const res = await fetch('/api/upload', { method: 'POST', body: fd })
    if (!res.ok) { setXrfUploading(false); return }
    const { path } = await res.json()
    setXrfPdfUrl(path)
    setXrfUploading(false)

    // 自動裁切 XRF 圖表（背景執行，Render 冷啟動可能需要 30-60 秒）
    setXrfCropping(true)
    try {
      const cr = await fetch('/api/crop-xrf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pdfUrl: path }),
      })
      if (cr.ok) {
        const { chartUrl } = await cr.json()
        setXrfChartUrl(chartUrl)
        // 裁切完立刻回存 DB（不需用戶手動暫存）
        if (draftId && chartUrl) {
          fetch(`/api/intakes/${draftId}/xrf-chart`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ xrfChartUrl: chartUrl }),
          }).catch(() => {/* ignore */})
        }
      }
    } catch { /* 裁切失敗不影響主流程 */ }
    setXrfCropping(false)
  }

  // 山衛/台大截圖：截圖本身就是同仁手動截好的那一筆樣品數據，不需要再裁切，
  // 直接存成 xrfChartUrl（跟台大 PDF 自動裁切出來的圖表走同一個欄位、同一套報告嵌入邏輯），
  // 同時送去 Claude 視覺辨識出元素數據做比對。
  const uploadXrfImage = async (file: File) => {
    if (!file || !file.type.startsWith('image/')) return
    setXrfMatchError('')
    setXrfMatches(null)
    setXrfUploading(true)
    try {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('folder', folderName || 'xrf')
      fd.append('category', 'xrf_chart')
      const res = await fetch('/api/upload', { method: 'POST', body: fd })
      if (!res.ok) return
      const { path } = await res.json()
      setXrfPdfUrl('')
      setXrfChartUrl(path)
      if (draftId) {
        fetch(`/api/intakes/${draftId}/xrf-chart`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ xrfChartUrl: path }),
        }).catch(() => {/* ignore */})
      }
    } finally {
      setXrfUploading(false)
    }

    setXrfImageAnalyzing(true)
    try {
      const imageB64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve((reader.result as string).split(',')[1])
        reader.onerror = reject
        reader.readAsDataURL(file)
      })
      const res = await fetch('/api/parse-xrf-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageB64, mediaType: file.type }),
      })
      const data = await res.json()
      if (!res.ok) {
        setXrfMatchError(data.error || '截圖解析失敗')
        return
      }
      const samples = data.samples || []
      if (samples.length === 0) {
        setXrfMatchError('沒有從截圖裡讀出任何元素數據')
        return
      }
      await runXrfMatch(samples[0].elements)
    } catch {
      setXrfMatchError('連線失敗，請稍後再試')
    } finally {
      setXrfImageAnalyzing(false)
    }
  }

  const buildPayload = (status = 'draft') => ({
    customerName,
    itemCode,
    barcode,
    cardNumber,
    cardStatus,
    buildingType,
    appraisalResult,
    size,
    weight,
    submissionDate,
    reportDate,
    note,
    categoryData,
    genuinePreset,
    photos: [
      ...intakePhotos.map(p => ({ category: '收件照', path: p })),
      ...photos.filter(p => p.savedPath).map(p => ({ category: p.category, path: p.savedPath! })),
    ],
    xrfPdfUrl,
    xrfChartUrl,
    operator,
    status,
    inspectionUnit,
  })

  const lookupCard = async () => {
    if (!cardDigits) return
    setCardLoading(true)
    try {
      const res = await fetch(`/api/card?number=${encodeURIComponent(cardNumber.trim())}`)
      if (res.ok) {
        const data = await res.json()
        setCardInfo(data)
        setCardStatus(data.status)
      } else {
        setCardInfo(null)
        setCardStatus('查無此卡號')
      }
    } finally {
      setCardLoading(false)
    }
  }

  const applyGenuinePreset = (preset: string) => {
    setGenuinePreset(preset)
    if (!preset) return
    const p = GENUINE_PRESETS[preset]
    if (p?.buildingType) setBuildingType(p.buildingType)
  }

  const runXrfMatch = async (elements: Record<string, unknown>) => {
    setXrfMatchLoading(true)
    try {
      const res = await fetch('/api/xrf-match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ elements, category: xrfMatchCategory || undefined }),
      })
      const data = await res.json()
      if (!res.ok) {
        setXrfMatchError(data.error || '比對失敗')
        return
      }
      setXrfMatches(data.matches || [])
    } catch {
      setXrfMatchError('連線失敗，請稍後再試')
    } finally {
      setXrfMatchLoading(false)
    }
  }

  const handleXrfAnalyze = async () => {
    setXrfMatchError('')
    setXrfMatches(null)
    const elements = parseXrfText(xrfRawText)
    if (Object.keys(elements).length === 0) {
      setXrfMatchError('沒有從貼上的文字裡抓到任何元素數據，請確認是否完整複製了 XRF 報告的表格內容')
      return
    }
    await runXrfMatch(elements)

    // 貼文字沒有實際圖片可以放進報告的 XRF 圖表欄位，改用解析出來的數據
    // 本機畫成一張表格圖存進去（不覆蓋已經有的 PDF 截圖/截圖上傳結果）
    if (!xrfChartUrl) {
      try {
        const res = await fetch('/api/render-xrf-table', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ elements, folder: folderName || 'xrf' }),
        })
        if (res.ok) {
          const { path } = await res.json()
          setXrfChartUrl(path)
          if (draftId) {
            fetch(`/api/intakes/${draftId}/xrf-chart`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ xrfChartUrl: path }),
            }).catch(() => {/* ignore */})
          }
        }
      } catch { /* 表格圖產生失敗不影響比對結果 */ }
    }
  }

  const handleXrfPdfAnalyze = async () => {
    if (!xrfPdfUrl) return
    setXrfMatchError('')
    setXrfMatches(null)
    setXrfMatchLoading(true)
    try {
      const res = await fetch('/api/parse-xrf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pdfUrl: xrfPdfUrl }),
      })
      const data = await res.json()
      if (!res.ok) {
        setXrfMatchError(data.error || 'PDF 解析失敗')
        setXrfMatchLoading(false)
        return
      }
      const samples = data.samples || []
      if (samples.length === 0) {
        setXrfMatchError('沒有從 PDF 裡解析出任何元素數據')
        setXrfMatchLoading(false)
        return
      }
      // 多筆樣品（山衛多測點）先用第一筆，其餘留待進階版本再處理
      await runXrfMatch(samples[0].elements)
    } catch {
      setXrfMatchError('連線失敗，請稍後再試')
      setXrfMatchLoading(false)
    }
  }

  const handleXrfImagePaste = async (e: React.ClipboardEvent<HTMLElement>) => {
    const item = Array.from(e.clipboardData.items).find(i => i.type.startsWith('image/'))
    if (!item) return // 一般文字貼上照舊走 onChange
    e.preventDefault()
    const file = item.getAsFile()
    if (!file) return
    await uploadXrfImage(file)
  }

  const applyXrfMatch = (m: XrfMatchResult) => {
    setAppliedMatchCode(m.送驗編號)
    if (m.建檔類型 && BUILDING_TYPES.includes(m.建檔類型 as BuildingType)) {
      setBuildingType(m.建檔類型 as BuildingType)
    }
    setCategoryData(prev => ({
      ...prev,
      ...(m.材質 ? { 材質_final: m.材質 } : {}),
      ...(m.形制 ? { 形制_final: m.形制 } : {}),
      ...(m.鑑定說明 ? { 鑑定說明_final: m.鑑定說明 } : {}),
    }))
    if (m.鑑定結果 && APPRAISAL_RESULTS.includes(m.鑑定結果)) {
      setAppraisalResult(m.鑑定結果)
    }
  }

  const saveDraft = async () => {
    if (intakePhotosUploading) {
      setError('收件照上傳中，請稍後再儲存')
      setTimeout(() => setError(''), 2500)
      return
    }
    setDraftSaving(true)
    try {
      let currentDraftId = draftId
      let currentFolderName = folderName

      if (!currentDraftId) {
        // 先建立草稿取得 folderName
        const res = await fetch('/api/intakes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(buildPayload()),
        })
        const data = await res.json()
        currentDraftId = data.id
        currentFolderName = data.folderPath?.split('/').pop() || ''
        setDraftId(currentDraftId)
        setFolderName(currentFolderName)
        window.history.replaceState({}, '', `/new?edit=${currentDraftId}`)
      }

      // 上傳尚未存入 Blob 的照片
      const updatedPhotos = [...photos]
      if (currentFolderName) {
        for (let i = 0; i < updatedPhotos.length; i++) {
          const p = updatedPhotos[i]
          if (!p.savedPath && p.file.size > 0) {
            const fd = new FormData()
            fd.append('file', p.file)
            fd.append('folder', currentFolderName)
            fd.append('category', p.category)
            const r = await fetch('/api/upload', { method: 'POST', body: fd })
            if (r.ok) {
              const { path } = await r.json()
              updatedPhotos[i] = { ...p, savedPath: path, uploaded: true }
            }
          }
        }
        setPhotos(updatedPhotos)
      }

      // PATCH 儲存（含完整照片清單，含收件照）
      await fetch(`/api/intakes/${currentDraftId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...buildPayload(),
          photos: [
            ...intakePhotos.map(p => ({ category: '收件照', path: p })),
            ...updatedPhotos.filter(p => p.savedPath).map(p => ({ category: p.category, path: p.savedPath! })),
          ],
        }),
      })

      setDraftSaved(true)
      setTimeout(() => setDraftSaved(false), 3000)
    } catch {
      setError('暫存失敗，請再試一次')
    } finally {
      setDraftSaving(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!customerName || !itemSequence || !buildingType || !appraisalResult || !submissionDate || !operator) {
      setError('請填寫所有必填欄位（*）')
      return
    }
    setSubmitting(true)
    setError('')
    try {
      if (draftId) {
        await fetch(`/api/intakes/${draftId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(buildPayload('submitted')),
        })
      } else {
        await fetch('/api/intakes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(buildPayload('submitted')),
        })
      }
      router.push('/')
    } catch {
      setError('送出失敗，請再試一次')
    } finally {
      setSubmitting(false)
    }
  }

  const cardStatusColor = cardInfo?.status === '正常' ? 'text-green-600 bg-green-50'
    : cardInfo?.status === '作廢' ? 'text-red-600 bg-red-50' : 'text-orange-600 bg-orange-50'

  return (
    <div className="min-h-screen bg-gray-50">
      {/* 頂部導覽 */}
      <div className="sticky top-0 bg-white border-b z-40 px-4 py-3 shadow-sm space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/" className="text-gray-400 hover:text-gray-600">←</Link>
            <h1 className="font-bold text-gray-900 whitespace-nowrap">{draftId ? `編輯草稿 #${draftId}` : '新增建單'}</h1>
          </div>
          <div className="flex items-center gap-1">
            <select
              value={operator}
              onChange={e => setOperator(e.target.value)}
              className="text-sm border border-gray-200 rounded-lg px-2 py-1.5 bg-white text-gray-900"
            >
              {operators.map(o => <option key={o} value={o} className="text-gray-900">{o}</option>)}
            </select>
            <button
              type="button"
              onClick={() => setShowOperatorManager(true)}
              className="text-gray-400 hover:text-gray-600 p-1.5 rounded-lg hover:bg-gray-100"
              title="管理人員"
            >
              ⚙️
            </button>
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={saveDraft}
            disabled={draftSaving}
            className="px-3 py-1.5 border border-gray-300 text-gray-700 text-sm rounded-lg font-medium hover:bg-gray-50 disabled:opacity-50"
          >
            {draftSaving ? '暫存中...' : draftSaved ? '✓ 已暫存' : '暫存草稿'}
          </button>
          {draftId && (
            <a
              href={`/intake/${draftId}/report`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 border border-amber-400 text-amber-700 text-sm rounded-lg font-medium hover:bg-amber-50"
            >
              預覽報告
            </a>
          )}
          <button
            form="intake-form"
            type="submit"
            disabled={submitting}
            className="px-4 py-1.5 bg-amber-600 text-white text-sm rounded-lg font-medium hover:bg-amber-700 disabled:opacity-50"
          >
            {submitting ? '送出中...' : '送出建單'}
          </button>
        </div>
      </div>

      <form id="intake-form" onSubmit={handleSubmit} className="max-w-2xl mx-auto p-4 space-y-6 pb-24">
        {error && <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-3 text-sm">{error}</div>}


        {/* 收件照 */}
        <section className="bg-white rounded-2xl p-4 shadow-sm">
          <h2 className="font-semibold text-gray-800 border-b pb-2 mb-3">收件照</h2>
          <SimplePhotoUpload
            paths={intakePhotos}
            onChange={setIntakePhotos}
            onUploadingChange={setIntakePhotosUploading}
            folder={folderName || 'intake_photos'}
            category="收件照"
            collapseWhenFilled
          />
        </section>

        {/* 真品模組：XRF 比對鑑別（本機比對資料庫，單筆查詢） */}
        <section className="bg-amber-50 border border-amber-200 rounded-2xl p-4 space-y-3">
          <h2 className="font-semibold text-amber-800 flex items-center gap-2">
            <span>⭐</span> 真品模組（XRF 比對鑑別）
          </h2>

          <div>
            <label className="block text-xs font-medium text-amber-700 mb-1">
              分類（先搜尋品項/材質，縮小比對範圍，共 {xrfCategories.length} 個分類）
            </label>
            <SearchableSelect
              options={xrfCategories.map(c => `${c.name}（${c.count}）`)}
              value={xrfMatchCategory ? `${xrfMatchCategory}（${xrfCategories.find(c => c.name === xrfMatchCategory)?.count ?? ''}）` : ''}
              onChange={(v) => setXrfMatchCategory(v.replace(/（\d+）$/, ''))}
              placeholder="輸入品項名稱或材質，例如：龍婆班崇迪..."
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-amber-700 mb-1">
              XRF 分析報告（PDF 或截圖）— 上傳/貼上後會自動放進報告圖表欄位，也可直接用來比對
            </label>
            <div className="flex items-center gap-3">
              <div
                tabIndex={0}
                onDragOver={e => { e.preventDefault(); setXrfDragging(true) }}
                onDragLeave={() => setXrfDragging(false)}
                onDrop={async e => {
                  e.preventDefault(); setXrfDragging(false)
                  const file = e.dataTransfer.files?.[0]
                  if (!file) return
                  if (file.type === 'application/pdf') await uploadXrf(file)
                  else if (file.type.startsWith('image/')) await uploadXrfImage(file)
                }}
                onPaste={handleXrfImagePaste}
                onClick={() => xrfFileRef.current?.click()}
                className={`flex-1 flex flex-col items-center justify-center gap-1 border-2 border-dashed rounded-xl py-4 cursor-pointer transition-colors bg-white outline-none ${
                  xrfDragging ? 'border-amber-400 bg-amber-50' :
                  (xrfPdfUrl || xrfChartUrl) ? 'border-green-400 bg-green-50' :
                                'border-gray-200 hover:border-amber-400'
                }`}
              >
                <input
                  ref={xrfFileRef}
                  type="file"
                  accept="application/pdf,image/*"
                  className="hidden"
                  disabled={xrfUploading}
                  onChange={async e => {
                    const f = e.target.files?.[0]
                    if (!f) return
                    if (f.type === 'application/pdf') await uploadXrf(f)
                    else if (f.type.startsWith('image/')) await uploadXrfImage(f)
                  }}
                />
                {xrfUploading ? (
                  <span className="text-sm text-gray-600">上傳中...</span>
                ) : xrfCropping ? (
                  <span className="text-sm text-amber-600">截取 XRF 圖表中...</span>
                ) : xrfPdfUrl ? (
                  <span className="text-sm text-green-600">{xrfChartUrl ? '✓ PDF 已上傳・圖表已截取' : '✓ PDF 已上傳（圖表截取中）'}</span>
                ) : xrfChartUrl ? (
                  <span className="text-sm text-green-600">✓ 報告圖表已就緒</span>
                ) : (
                  <>
                    <span className="text-sm text-gray-600">拖拉 PDF／截圖至此，點擊選擇檔案，或點此後貼上（Cmd/Ctrl+V）</span>
                    <span className="text-xs text-gray-500">接受 .pdf 或圖片格式</span>
                  </>
                )}
              </div>
              {(xrfPdfUrl || xrfChartUrl) && (
                <button type="button" onClick={() => { setXrfPdfUrl(''); setXrfChartUrl('') }} className="text-red-400 hover:text-red-600 text-sm px-2">
                  移除
                </button>
              )}
            </div>
          </div>

          {xrfPdfUrl && (
            <button
              type="button"
              onClick={handleXrfPdfAnalyze}
              disabled={xrfMatchLoading}
              className="px-4 py-2 bg-amber-600 text-white rounded-lg text-sm hover:bg-amber-700 disabled:opacity-50"
            >
              {xrfMatchLoading ? '分析中...' : '用已上傳的 XRF PDF 比對'}
            </button>
          )}

          <div>
            <label className="block text-xs font-medium text-amber-700 mb-1">
              或貼上 XRF 元素數據（文字，或直接貼截圖）— 貼文字比對成功後會自動畫一張數據表格圖存入報告
            </label>
            <textarea
              value={xrfRawText}
              onChange={e => setXrfRawText(e.target.value)}
              onPaste={handleXrfImagePaste}
              placeholder="從 XRF PDF 反白複製貼上文字，或直接貼截圖（Cmd/Ctrl+V）..."
              className="w-full h-28 border border-amber-200 rounded-xl p-2 text-xs font-mono text-gray-900 bg-white"
            />
            {xrfImageAnalyzing && (
              <span className="text-xs text-amber-600">讀取截圖中的元素數據...</span>
            )}
          </div>

          <button
            type="button"
            onClick={handleXrfAnalyze}
            disabled={xrfMatchLoading || !xrfRawText}
            className="px-4 py-2 bg-amber-600 text-white rounded-lg text-sm hover:bg-amber-700 disabled:opacity-50"
          >
            {xrfMatchLoading ? '分析中...' : '資料分析'}
          </button>

          {xrfMatchError && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg p-2">{xrfMatchError}</div>
          )}

          {xrfMatches && (
            <div className="space-y-2">
              {xrfMatches.length === 0 && (
                <div className="text-xs text-amber-600">找不到共同元素足夠比對的歷史紀錄。</div>
              )}
              {xrfMatches.map((m, i) => (
                <div
                  key={m.送驗編號 + i}
                  className={`border rounded-lg p-3 text-xs space-y-1 bg-white ${appliedMatchCode === m.送驗編號 ? 'border-green-400 ring-1 ring-green-300' : 'border-gray-200'}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-gray-900">{m.品名}</span>
                    <span className={`px-2 py-0.5 rounded-full ${m.高信心 ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                      {m.高信心 ? '高信心' : '低信心'} · 距離 {m.距離分數}
                    </span>
                  </div>
                  <div className="text-gray-500">{m.送驗編號}　材質：{m.材質 || '—'}</div>
                  {m.鑑定結果 && <div className="text-gray-700">{m.鑑定結果}</div>}
                  <button
                    type="button"
                    onClick={() => applyXrfMatch(m)}
                    className="mt-1 px-3 py-1 bg-gray-800 text-white rounded-md hover:bg-gray-900"
                  >
                    {appliedMatchCode === m.送驗編號 ? '已套用 ✓' : '套用這筆'}
                  </button>
                </div>
              ))}
            </div>
          )}
          {appliedMatchCode && (
            <p className="text-xs text-amber-600">已套用「{appliedMatchCode}」的材質/形制/鑑定說明/鑑定結果 — 仍需檢查並填寫尺寸、重量、照片</p>
          )}
        </section>

        {/* 基本資料 */}
        <section className="bg-white rounded-2xl p-4 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b pb-2">
            <h2 className="font-semibold text-gray-800">基本資料</h2>
            <button
              type="button"
              onClick={() => setShowScanner(true)}
              className="flex items-center gap-1.5 px-3 py-1 text-xs border border-gray-300 rounded-lg text-gray-600 hover:bg-gray-50"
            >
              掃描標籤
            </button>
          </div>

          {/* 已掃描標籤碼 */}
          {barcode && (
            <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
              <span className="text-xs text-amber-700 font-medium">標籤碼</span>
              <span className="font-mono text-sm text-amber-900 flex-1">{barcode}</span>
              <button type="button" onClick={() => setBarcode('')} className="text-amber-400 hover:text-amber-600 text-lg leading-none">×</button>
            </div>
          )}

          {/* 客戶名稱（含當月已有客戶自動完成） */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">客戶名稱 *</label>
            <input
              type="text"
              list="customer-suggestions"
              value={customerName}
              onChange={e => setCustomerName(e.target.value)}
              required
              placeholder={customerSuggestions.length > 0 ? '輸入或選擇當月客戶...' : '輸入客戶姓名'}
              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm text-gray-900 focus:outline-none focus:border-amber-500"
            />
            {customerSuggestions.length > 0 && (
              <datalist id="customer-suggestions">
                {customerSuggestions.map(name => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            )}
            {customerSuggestions.length > 0 && (
              <p className="text-xs text-gray-600 mt-1">↑ 選擇當月已有客戶可合入同一資料夾</p>
            )}
          </div>

          {/* 編碼 */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">編碼 *</label>
            <div className="flex gap-1 items-stretch flex-wrap">
              {/* ① 前綴 */}
              <input
                type="text"
                value={itemPrefix}
                onChange={e => setItemPrefix(e.target.value.toUpperCase())}
                placeholder="C26"
                maxLength={4}
                className="w-14 border border-gray-200 rounded-xl px-2 py-2 text-sm text-gray-900 text-center font-mono focus:outline-none focus:border-amber-500"
              />
              {/* ② 月份+日期（自動唯讀） */}
              <div className="w-20 border border-dashed border-gray-300 rounded-xl px-2 py-2 text-sm text-gray-500 font-mono text-center bg-gray-50 flex items-center justify-center">
                {itemMonthDay || <span className="text-gray-300 text-xs">月日</span>}
              </div>
              <span className="flex items-center text-gray-400 font-mono">-</span>
              {/* ③ 類型碼（從下拉自動生成，可手動覆蓋） */}
              <input
                type="text"
                value={itemBracket}
                onChange={e => setItemBracket(e.target.value.toUpperCase())}
                placeholder="類型碼"
                maxLength={4}
                className="w-24 border border-amber-200 rounded-xl px-2 py-2 text-sm text-gray-900 font-mono text-center bg-amber-50 focus:outline-none focus:border-amber-500"
                title="從建檔類型下拉的 [bracket] 自動生成，可手動修改"
              />
              <span className="flex items-center text-gray-400 font-mono">-</span>
              {/* ④ 序號（自動 A-Z+件序，可手動覆蓋） */}
              <input
                type="text"
                value={itemSequence}
                onChange={e => setItemSequence(e.target.value.toUpperCase())}
                required
                placeholder="K6"
                maxLength={10}
                className="flex-1 min-w-16 border border-blue-200 rounded-xl px-3 py-2 text-sm text-gray-900 font-mono bg-blue-50 focus:outline-none focus:border-blue-500"
                title="依客戶資料夾自動分配字母+序號，可手動覆蓋"
              />
            </div>
            {itemCode && (
              <p className="text-xs text-gray-600 mt-1 font-mono">
                完整編碼：<span className="text-gray-600">{itemCode}</span>
              </p>
            )}
          </div>

          {/* 鑑定卡號 */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">鑑定卡號</label>
            <div className="flex gap-2">
              {/* 字母前綴，預設 C */}
              <input
                type="text"
                value={cardPrefix}
                onChange={e => setCardPrefix(e.target.value.toUpperCase().slice(0, 1) || 'C')}
                maxLength={1}
                placeholder="C"
                className="w-12 border border-gray-200 rounded-xl px-3 py-2 text-sm text-gray-900 text-center font-mono font-bold focus:outline-none focus:border-amber-500"
              />
              {/* 數字 */}
              <input
                type="text"
                value={cardDigits}
                onChange={e => setCardDigits(e.target.value.replace(/\D/g, '').slice(0, 6))}
                onKeyDown={e => e.key === 'Enter' && lookupCard()}
                maxLength={6}
                placeholder="5XXXXX"
                className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm text-gray-900 font-mono focus:outline-none focus:border-amber-500"
              />
              <button
                type="button"
                onClick={lookupCard}
                disabled={cardLoading || !cardDigits}
                className="px-3 py-2 bg-gray-100 hover:bg-gray-200 rounded-xl text-sm text-gray-700 disabled:opacity-40"
              >
                {cardLoading ? '…' : '查詢'}
              </button>
            </div>
            {cardInfo && (
              <div className={`mt-2 rounded-xl p-3 text-sm ${cardStatusColor}`}>
                <span className="font-medium">{cardInfo.status}</span>
                {cardInfo.holder   && <span className="ml-2 text-gray-600">持有人：{cardInfo.holder}</span>}
                {cardInfo.category && <span className="ml-2 text-gray-600">品項：{cardInfo.category}</span>}
              </div>
            )}
          </div>

          {/* 日期 + 送檢單位 */}
          <div className="grid grid-cols-1 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">送檢日 *</label>
              <input
                type="date"
                value={submissionDate}
                onChange={e => setSubmissionDate(e.target.value)}
                required
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm text-gray-900 focus:outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">送檢單位</label>
              <div className="flex items-center gap-1 flex-wrap min-h-[32px]">
                {inspectionUnits.map(u => (
                  <button key={u} type="button"
                    onClick={() => setInspectionUnit(inspectionUnit === u ? '' : u)}
                    className={`text-xs px-2 py-0.5 rounded-lg border transition-colors ${
                      inspectionUnit === u
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'border-gray-200 text-gray-600 hover:border-blue-400'
                    }`}>
                    {u}
                  </button>
                ))}
                {addingUnit ? (
                  <div className="flex items-center gap-1">
                    <input autoFocus value={newUnitName} onChange={e => setNewUnitName(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') addNewUnit(); if (e.key === 'Escape') { setAddingUnit(false); setNewUnitName('') } }}
                      className="text-xs border border-gray-300 rounded-lg px-2 py-0.5 w-24 focus:outline-none focus:border-blue-400" placeholder="單位名稱" />
                    <button type="button" onClick={addNewUnit} className="text-xs text-blue-600 hover:text-blue-800">確認</button>
                    <button type="button" onClick={() => { setAddingUnit(false); setNewUnitName('') }} className="text-xs text-gray-400 hover:text-gray-600">✕</button>
                  </div>
                ) : (
                  <button type="button" onClick={() => { setAddingUnit(true); setNewUnitName('') }}
                    className="text-xs px-2 py-0.5 rounded-lg border border-dashed border-gray-300 text-gray-400 hover:border-blue-400 hover:text-blue-500">+ 新增</button>
                )}
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">報告日（預設今日）</label>
              <input
                type="date"
                value={reportDate}
                readOnly
                className="w-full border border-gray-100 rounded-xl px-3 py-2 text-sm bg-gray-50 text-gray-500"
              />
            </div>
          </div>

          {/* 尺寸/重量（單位依建檔類型） */}
          <div className="grid grid-cols-1 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                尺寸 ({sizeUnit})
              </label>
              <input
                type="text"
                value={size}
                onChange={e => setSize(e.target.value)}
                placeholder={sizeUnit === 'mm' ? '例：29.6*14.7*8.6' : '例：8.5*5.2*3.1'}
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm text-gray-900 focus:outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">重量 (gram)</label>
              <input
                type="text"
                value={weight}
                onChange={e => setWeight(e.target.value)}
                placeholder="例：3.2"
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm text-gray-900 focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          {/* 鑑定結果（下拉） */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">鑑定結果 *</label>
            <select
              value={appraisalResult}
              onChange={e => setAppraisalResult(e.target.value)}
              required
              className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-gray-900 bg-white focus:outline-none focus:border-amber-500"
            >
              <option value="" className="text-gray-400">— 選擇鑑定結果 —</option>
              {APPRAISAL_RESULTS.map(r => (
                <option key={r} value={r} className="text-gray-900">{r}</option>
              ))}
            </select>
          </div>

          {/* 備註 */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">備註</label>
            <textarea
              value={note}
              onChange={e => setNote(e.target.value)}
              rows={2}
              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm text-gray-900 focus:outline-none focus:border-amber-500 resize-none"
            />
          </div>
        </section>

        {/* 建檔類型 */}
        <section className="bg-white rounded-2xl p-4 shadow-sm space-y-4">
          <h2 className="font-semibold text-gray-800 border-b pb-2">建檔類型 *</h2>
          <div className="grid grid-cols-2 gap-2">
            {BUILDING_TYPES.map(t => (
              <button
                key={t}
                type="button"
                onClick={() => { setBuildingType(t); setCategoryData({}) }}
                className={`py-2 text-sm rounded-xl border transition-colors font-medium ${
                  buildingType === t
                    ? 'bg-amber-600 text-white border-amber-600'
                    : 'bg-white border-gray-200 text-gray-700 hover:border-amber-400'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          {buildingType && (
            <CategoryFields buildingType={buildingType} data={categoryData} onChange={setCategoryData} />
          )}
        </section>

        {/* 照片 */}
        <section className="bg-white rounded-2xl p-4 shadow-sm space-y-3">
          <h2 className="font-semibold text-gray-800 border-b pb-2">照片上傳</h2>
          <PhotoUpload photos={photos} onChange={setPhotos} folderName={folderName || undefined} />
        </section>

        {/* 掃描器 */}
        {showScanner && (
          <BarcodeScanner onScan={text => { setBarcode(text); setShowScanner(false) }} onClose={() => setShowScanner(false)} />
        )}
      </form>

      {/* 人員管理 Modal */}
      {showOperatorManager && (
        <OperatorManager
          operators={operators}
          onUpdate={list => { setOperators(list); if (!list.includes(operator)) setOperator(list[0] || '') }}
          onClose={() => setShowOperatorManager(false)}
        />
      )}
    </div>
  )
}
