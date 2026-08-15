'use client'
import { useState } from 'react'
import Link from 'next/link'
import { parseXrfText, type XrfElements } from '@/lib/parseXrf'

interface MatchResult {
  送驗編號: string
  品名: string
  材質: string | null
  形制: string | null
  鑑定結果: string | null
  鑑定說明: string | null
  分類: string
  距離分數: number
  高信心: boolean
}

export default function XrfMatchPage() {
  const [rawText, setRawText] = useState('')
  const [elements, setElements] = useState<XrfElements | null>(null)
  const [results, setResults] = useState<MatchResult[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function handleParse() {
    const parsed = parseXrfText(rawText)
    const count = Object.keys(parsed).length
    if (count === 0) {
      setError('沒有從貼上的文字裡抓到任何元素數據，請確認是否完整複製了 XRF 報告的表格內容')
      setElements(null)
      return
    }
    setError(null)
    setElements(parsed)
  }

  async function handleSearch() {
    if (!elements) return
    setLoading(true)
    setError(null)
    setResults(null)
    try {
      const res = await fetch('/api/xrf-match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ elements }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || '比對失敗')
        return
      }
      setResults(data.matches || [])
    } catch {
      setError('連線失敗，請稍後再試')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="max-w-3xl mx-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">XRF 比對鑑別</h1>
        <Link href="/" className="text-sm text-gray-500 hover:text-gray-800">
          ← 回首頁
        </Link>
      </div>

      <p className="text-sm text-gray-500">
        將 XRF PDF 報告裡的元素數據表格反白複製，貼在下面，系統會從本機比對資料庫找出最相近的歷史紀錄。
        比對僅回傳單筆查詢結果，資料庫本體不會離開公司內部電腦。
      </p>

      <div className="space-y-2">
        <textarea
          className="w-full h-40 border border-gray-300 rounded-lg p-3 text-sm font-mono text-gray-900"
          placeholder="貼上 XRF 元素數據文字..."
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
        />
        <button
          onClick={handleParse}
          className="px-4 py-2 bg-gray-800 text-white rounded-lg text-sm hover:bg-gray-900"
        >
          解析數據
        </button>
      </div>

      {elements && (
        <div className="border border-gray-200 rounded-lg p-4 space-y-3">
          <div className="text-sm text-gray-600">
            已解析出 <span className="font-semibold text-gray-900">{Object.keys(elements).length}</span> 個元素
          </div>
          <button
            onClick={handleSearch}
            disabled={loading}
            className="px-4 py-2 bg-amber-600 text-white rounded-lg text-sm hover:bg-amber-700 disabled:opacity-50"
          >
            {loading ? '比對中...' : '開始比對'}
          </button>
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg p-3">{error}</div>
      )}

      {results && (
        <div className="space-y-3">
          <h2 className="font-semibold text-gray-900">比對結果（依相似度排序）</h2>
          {results.length === 0 && (
            <div className="text-sm text-gray-500">目前資料庫中找不到共同元素足夠比對的紀錄。</div>
          )}
          {results.map((r, i) => (
            <div
              key={r.送驗編號 + i}
              className={`border rounded-lg p-4 space-y-1 ${r.高信心 ? 'border-green-300 bg-green-50' : 'border-gray-200 bg-gray-50'}`}
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-gray-900">{r.品名}</span>
                <span
                  className={`text-xs px-2 py-0.5 rounded-full ${r.高信心 ? 'bg-green-200 text-green-800' : 'bg-gray-200 text-gray-600'}`}
                >
                  {r.高信心 ? '高信心' : '低信心（僅供參考）'} · 距離 {r.距離分數}
                </span>
              </div>
              <div className="text-xs text-gray-500">送驗編號：{r.送驗編號}　分類：{r.分類}</div>
              {r.材質 && <div className="text-sm text-gray-700">材質：{r.材質}</div>}
              {r.鑑定結果 && <div className="text-sm text-gray-700">鑑定結果：{r.鑑定結果}</div>}
              {r.鑑定說明 && <div className="text-sm text-gray-600 whitespace-pre-wrap">{r.鑑定說明}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
