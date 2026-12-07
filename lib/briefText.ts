// 簡述報告的鑑定說明（2026-12-07 筱天確認，不用 AI，照勾選直接組句）
//   真（C.C.／R.C.）：本物件未偵測到現代化合物的加工殘留，並據多樣檢測及交叉分析，＋說明C＋。
//   假（I.C.）     ：本物件偵測到現代化合物的加工殘留，並據多樣檢測及交叉分析，＋說明C＋。
// 英文：前綴英文＋說明C英文。說明C的英文對照在下面 C_EN；系統裡自己新增的選項要在這裡補英文。
// 中英對照草稿：sh-admin/05_點子與規劃/鑑定簡述報告_中英選項清單.md（待所長審閱）

const PREFIX = {
  real: {
    zh: '本物件未偵測到現代化合物的加工殘留，並據多樣檢測及交叉分析，',
    en: 'Analyses reveal no modern chemical residues. Comprehensive testing and cross-analysis identify this as ',
  },
  fake: {
    zh: '本物件偵測到現代化合物的加工殘留，並據多樣檢測及交叉分析，',
    en: 'Analyses reveal modern chemical residues. Comprehensive testing and cross-analysis identify this as ',
  },
}

// 說明C 中文 → 英文（接在前綴英文後面）
const C_EN: Record<string, string> = {
  // 古玉器
  '本件應為公元前4000至前1800年（B.C.4000~1800）之新石器文化晚期古玉器': 'a Late Neolithic jade artifact (4000–1800 B.C.)',
  '本件應為公元前5千年至前3千年（B.C.5000~3000）之紅山文化古玉器': 'a Hongshan culture jade artifact (5000–3000 B.C.)',
  '本件應為公元前3千年至前2千年（B.C.3300~2000）之良渚文化古玉器': 'a Liangzhu culture jade artifact (3300–2000 B.C.)',
  '本件應為公元前2,300年至1,800年（B.C.2300~1800）之齊家文化古玉器': 'a Qijia culture jade artifact (2300–1800 B.C.)',
  '本件應為公元前17世紀至前11世紀（B.C.17th~11th）之商代古玉器': 'a Shang dynasty jade artifact (17th–11th century B.C.)',
  '本件應為公元前11世紀至前8世紀（B.C.11th~8th）之西周古玉器': 'a Western Zhou jade artifact (11th–8th century B.C.)',
  '本件應為公元前8至前3世紀（B.C.8th~3th）之春秋戰國古玉器': 'a Spring and Autumn to Warring States jade artifact (8th–3rd century B.C.)',
  '本件應為公元前3世紀至西元3世紀（B.C.3th~A.D.3th）漢代古玉器': 'a Han dynasty jade artifact (3rd century B.C.–3rd century A.D.)',
  '本件應為3世紀至6世紀（A.D.3rd~6th）之六朝時期古玉器': 'a Six Dynasties jade artifact (3rd–6th century A.D.)',
  '本件應為7世紀至10世紀（A.D.7th~10th）之唐代古玉器': 'a Tang dynasty jade artifact (7th–10th century A.D.)',
  '本件應為10世紀至13世紀（A.D.10th~13th）之宋代古玉器': 'a Song dynasty jade artifact (10th–13th century A.D.)',
  '本件應為10世紀至13世紀（A.D.10th~13th）之遼金時期古玉器': 'a Liao–Jin period jade artifact (10th–13th century A.D.)',
  '本件應為13世紀至14世紀（A.D.13th~14th）之元代古玉器': 'a Yuan dynasty jade artifact (13th–14th century A.D.)',
  '本件應為14世紀至17世紀（A.D.14th~17th）之明代古玉器': 'a Ming dynasty jade artifact (14th–17th century A.D.)',
  '本件應為17世紀至19世紀（A.D.17th~19th）之清代古玉器': 'a Qing dynasty jade artifact (17th–19th century A.D.)',
  '本件應為19世紀至20世紀（A.D.19th~20th）之清晚期玉器': 'a Late Qing jade artifact (19th–20th century A.D.)',
  // 古銅器
  '本件應為商代(B.C.17th～11th)時期之古青銅器': 'an ancient bronze of the Shang dynasty (17th–11th century B.C.)',
  '本件應為商代晚期(B.C.14th～11th)之古青銅器': 'an ancient bronze of the Late Shang dynasty (14th–11th century B.C.)',
  '本件應為西周(B.C.11th～8th)時期之古青銅器': 'an ancient bronze of the Western Zhou (11th–8th century B.C.)',
  '本件應為東周時期(B.C.8th～3th)之古青銅器': 'an ancient bronze of the Eastern Zhou (8th–3rd century B.C.)',
  '本件應為春秋時期(B.C.8th～5th)之古銅器': 'an ancient bronze of the Spring and Autumn period (8th–5th century B.C.)',
  '本件應為戰國時期(B.C.5th～3th)之古銅器': 'an ancient bronze of the Warring States period (5th–3rd century B.C.)',
  '本件應為漢至六朝時期(B.C.2th～A.D.6th)之古銅器': 'an ancient bronze of the Han to Six Dynasties period (2nd century B.C.–6th century A.D.)',
  '本件應為隋唐時期(A.D.6th～10th)之古銅器': 'an ancient bronze of the Sui–Tang period (6th–10th century A.D.)',
  '本件應為宋代(A.D.10th～13th)時期之古銅器': 'an ancient bronze of the Song dynasty (10th–13th century A.D.)',
  '本件應為明代(A.D.14th～17th)時期之古銅器': 'a bronze of the Ming dynasty (14th–17th century A.D.)',
  '本件應為清代(A.D.17th～19th)時期之古銅器': 'a bronze of the Qing dynasty (17th–19th century A.D.)',
  '本件應為清代晚期(A.D.19th～20th)之古銅器': 'a bronze of the Late Qing dynasty (19th–20th century A.D.)',
  '本件為現代新製品': 'a modern production',
  // 瓷器
  '本件應為8~10世紀(A.D.10th)之唐代古陶瓷': 'a Tang dynasty ceramic (8th–10th century A.D.)',
  '本件應為9~11世紀(A.D.11th)之唐宋古陶瓷': 'a Tang–Song period ceramic (9th–11th century A.D.)',
  '本件應為11~12世紀(A.D.12th)之宋代窯口瓷器': 'a Song dynasty kiln porcelain (11th–12th century A.D.)',
  '本件應為11~13世紀(A.D.13th)之宋代窯口瓷器': 'a Song dynasty kiln porcelain (11th–13th century A.D.)',
  '本件應為2~10世紀(A.D.10th)之越窯瓷器': 'a Yue ware porcelain (2nd–10th century A.D.)',
  '本件應為13~14世紀(A.D.14th)之元代瓷器': 'a Yuan dynasty porcelain (13th–14th century A.D.)',
  '本件應為14~17世紀(A.D.17th)之明代瓷器': 'a Ming dynasty porcelain (14th–17th century A.D.)',
  '本件應為17~20世紀(A.D.20th)之清代瓷器': 'a Qing dynasty porcelain (17th–20th century A.D.)',
  '本件為西元前2世紀至1世紀(B.C.2nd~A.D.1st)之漢代陶器': 'a Han dynasty pottery (2nd century B.C.–1st century A.D.)',
  '本件為西元前5世紀至前1世紀(B.C.5th~2nd)之文化期陶器': 'a Neolithic-period pottery (5th–2nd century B.C.)',
  // 佛牌（粉質／金屬共用）
  '本件應為19世紀(A.D.19th)中晚期之古老佛牌，距今逾百年': 'an antique Thai amulet from the mid-to-late 19th century A.D., over 100 years old',
  '本件應為20世紀(A.D.20th)早期之古老佛牌，距今約百年': 'an antique Thai amulet from the early 20th century A.D., about 100 years old',
  '本件應為20世紀(A.D.20th)中晚期之佛牌': 'a Thai amulet from the mid-to-late 20th century A.D.',
  '本件應為16~17世紀以前(A.D.16~17th)之古老佛牌': 'an antique Thai amulet from before the 16th–17th century A.D.',
  '本件乃近代出塔之早期佛牌': 'an early Thai amulet recently recovered from a stupa',
  '本件或為近代其他師父之製品': 'possibly a modern work by another master',
  // 共用
  '本件為近代仿品': 'a modern imitation',
  '本件為現代新品': 'a modern production',
}

// 只在數據分析版用的開頭，簡述版略過
const SKIP_C = ['綜觀前述跡證']

// 比對時忽略空白、全形半形括號與波浪號的差異
const norm = (s: string) => s.replace(/\s/g, '').replace(/（/g, '(').replace(/）/g, ')').replace(/～/g, '~').replace(/，/g, ',')
const C_EN_NORM: Record<string, string> = Object.fromEntries(Object.entries(C_EN).map(([k, v]) => [norm(k), v]))

export function isFakeResult(result: string): boolean {
  const r = (result || '').toUpperCase().replace(/\s/g, '')
  return r.startsWith('IC') || r.startsWith('I.C')
}

/** 回傳中英文簡述說明，以及缺英文對照的說明C（提醒補上）。 */
export function buildBriefDescription(cItems: string[], result: string) {
  const prefix = isFakeResult(result) ? PREFIX.fake : PREFIX.real
  const items = cItems.map(s => s.trim()).filter(s => s && !SKIP_C.includes(s))
  const missing: string[] = []
  const en = items.map(s => {
    const hit = C_EN_NORM[norm(s)]
    if (!hit) missing.push(s)
    return hit ?? '[English translation pending]'
  })
  const zhBody = items.join('，')
  return {
    zh: prefix.zh + zhBody + (zhBody ? '。' : ''),
    en: prefix.en + (en.length ? en.join('; ') : '[conclusion pending]') + '.',
    missing,
    noConclusion: items.length === 0,
  }
}
