import { Buffer } from 'node:buffer'

const SHARE_ORIGIN = 'https://x.ai'
const MARKET_ORIGIN = 'https://grok.com'
const MARKET = MARKET_ORIGIN + '/marketplace'
const REDIRECTS = new Set([301, 302, 303, 307, 308])
const MAX_REDIRECTS = 3
const TOKEN = /^[\w-]{1,128}$/
const LIMIT = 5 * 1024 * 1024
const clean = value => typeof value === 'string' ? value.trim() : ''
const privateMessage = '这个分享页没有提供可导入的模板详情。请使用 Grok 官方市场的详情页，或在 Grok 中导出指令、记忆和技能为 JSON 后导入。'

export function parseLink(value) {
  let url
  try { url = new URL(value.trim()) } catch { throw new Error('请输入完整的 Grok Bot 模板链接。') }
  if (url.username || url.password || url.port) throw new Error('模板链接不能包含身份信息或自定义端口。')
  if (url.protocol === 'grokbot:' && url.hostname === 'app' && url.pathname === '/v1/bot-template') {
    const id = url.searchParams.get('id') || ''
    if (TOKEN.test(id)) return { id, market: false }
  }
  if (url.origin === MARKET_ORIGIN && url.protocol === 'https:') {
    const match = /^\/marketplace\/bots\/([\w-]{1,128})\/?$/.exec(url.pathname)
    if (match) return { id: match[1], market: true }
  }
  if (url.origin === SHARE_ORIGIN && url.protocol === 'https:') {
    const match = /^\/bot\/(marketplace\/bots\/)?([\w-]{1,128})\/?$/.exec(url.pathname)
    if (match && match[2] !== 'marketplace') return { id: match[2], market: Boolean(match[1]) }
  }
  throw new Error('支持 grok.com/marketplace/bots/…、旧版 x.ai/bot/… 及 grokbot 模板链接。')
}

// The marketplace publishes its template data in Next's Flight stream. Parse JSON and length-prefixed
// UTF-8 text rows as data; a long instruction can be a reference to a separate text row.
export function pageData(html) {
  const pieces = []
  for (const match of html.matchAll(/<script\b[^>]*>\s*self\.__next_f\.push\(([\s\S]*?)\)\s*;?\s*<\/script\s*>/gi)) {
    try {
      const [kind, piece] = JSON.parse(match[1])
      if (kind === 1 && typeof piece === 'string') pieces.push(piece)
    } catch { /* Metadata and other scripts do not carry template records. */ }
  }
  const bytes = Buffer.from(pieces.join(''))
  const strings = new Map()
  const rows = new Map()
  for (let start = 0; start < bytes.length;) {
    const header = /^([0-9a-f]+):T([0-9a-f]+),/i.exec(bytes.toString('ascii', start, start + 32))
    if (header) {
      const offset = start + header[0].length
      const end = offset + parseInt(header[2], 16)
      if (end > bytes.length) throw new Error('模板网页内容不完整，请重试。')
      strings.set(header[1], bytes.toString('utf8', offset, end))
      start = end
      continue
    }
    const newline = bytes.indexOf(10, start)
    const end = newline < 0 ? bytes.length : newline
    const line = bytes.toString('utf8', start, end)
    start = end + 1
    const row = /^([0-9a-f]+):([[{].*)$/i.exec(line)
    if (!row) continue
    try { rows.set(row[1], JSON.parse(row[2])) } catch { /* Flight also carries non-JSON rows. */ }
  }
  const props = []
  const elements = []
  const stack = [...rows.values()]
  while (stack.length) {
    const item = stack.pop()
    if (!item || typeof item !== 'object') continue
    if (Array.isArray(item) && item[0] === '$' && item[3]) elements.push(item)
    if (item.template?.name || Array.isArray(item.templates) || item.botName) props.push(item)
    for (const value of Object.values(item)) if (value && typeof value === 'object') stack.push(value)
  }
  const expand = (obj) => JSON.parse(JSON.stringify(obj), (_key, v) => {
    if (typeof v !== 'string') return v
    if (v.startsWith('$$')) return v.slice(1)
    if (v === '$undefined') return undefined
    if (/^\$[a-f\d]+$/i.test(v)) {
      if (!strings.has(v.slice(1))) throw new Error('网页引用的模板正文缺失，请使用模板 JSON。')
      return strings.get(v.slice(1))
    }
    return v
  })
  const catalogs = props.filter(p => Array.isArray(p.templates))
  return {
    catalog: () => {
      if (!catalogs.length) throw new Error('官方页面未返回模板目录，请稍后刷新。')
      const items = new Map()
      for (const { templates } of catalogs) {
        for (const raw of templates) {
          if (!raw || typeof raw.id !== 'string' || !TOKEN.test(raw.id) || items.has(raw.id)) continue
          const { name, creatorName, description, summary, categories } = expand({
            name: raw.name, creatorName: raw.creatorName, description: raw.description,
            summary: raw.summary, categories: raw.categories
          })
          if (!clean(name)) continue
          items.set(raw.id, {
            link: MARKET + '/bots/' + raw.id,
            name: clean(name), author: clean(creatorName),
            description: clean(description) || clean(summary),
            categories: Array.isArray(categories) ? [...new Set(categories.map(clean).filter(Boolean))] : []
          })
        }
      }
      if (!items.size && catalogs.some(c => c.templates.length)) throw new Error('未能识别官方目录里的模板，请稍后刷新。')
      return [...items.values()]
    },
    detail: slug => {
      const value = props.find(p => p.template?.name)?.template || props.find(p => p.botName)
      return value ? expand(value) : renderedDetail(slug, elements, rows, strings)
    },
    marketSlug: (id) => {
      for (const row of catalogs) {
        const path = '/bot/' + id
        const listing = row.templates.find(t => t?.addHref === path || t?.addHref === SHARE_ORIGIN + path)
        if (typeof listing?.id === 'string' && TOKEN.test(listing.id)) return listing.id
      }
    }
  }
}

// Current detail pages contain rendered sections instead of the old template object.
// Walk only child elements and local Flight references, without running page scripts.
function renderedDetail(slug, elements, rows, strings) {
  if (!slug || !elements.some(el => el[3]['data-track'] === 'marketplace.add.' + slug)) return
  function* walk(root) {
    const pending = [root]
    const seen = new Set()
    while (pending.length) {
      const node = pending.pop()
      if (Array.isArray(node)) {
        if (node[0] === '$') {
          yield node
          pending.push(node[3]?.children)
        } else {
          for (let i = node.length - 1; i >= 0; i--) pending.push(node[i])
        }
      } else if (typeof node === 'string') {
        const ref = /^\$L?([a-f0-9]+)$/i.exec(node)
        if (!ref) {
          if (node !== '$undefined') yield node.startsWith('$$') ? node.slice(1) : node
        } else if (strings.has(ref[1])) {
          yield strings.get(ref[1])
        } else if (!seen.has(ref[1])) {
          seen.add(ref[1])
          pending.push(rows.get(ref[1]))
        }
      }
    }
  }
  const textOf = node => [...walk(node)].filter(part => typeof part === 'string').join('').trim()
  const name = textOf(elements.find(el => el[1] === 'h1'))
  if (!name) return
  const description = elements.find(el => el[1] === 'meta' && el[3].name === 'description')?.[3].content
  const byline = elements.map(el => el[3].children).find(pair => Array.isArray(pair) &&
    pair[0]?.[1] === 'dt' && textOf(pair[0]) === 'Made by' && pair[1]?.[1] === 'dd')
  const template = { name, description: textOf(description), creatorName: textOf(byline?.[1]) }
  for (const section of elements.filter(el => el[1] === 'section')) {
    const key = section[3]['aria-labelledby']
    if (key === 'knows') {
      const notes = [...walk(section)].find(el => Array.isArray(el) && Array.isArray(el[3]?.notes))
      template.memories = (notes?.[3].notes ?? []).map(textOf).filter(Boolean)
    } else if (['skills', 'routines', 'integrations'].includes(key)) {
      template[key] = []
      for (const li of walk(section)) {
        if (!Array.isArray(li) || li[1] !== 'li') continue
        const paragraphs = [...walk(li)].filter(el => Array.isArray(el) && el[1] === 'p')
        const title = textOf(paragraphs[0])
        if (title) template[key].push({ name: title, description: paragraphs.slice(1).map(textOf).join('\n\n') })
      }
    }
  }
  return template
}

export async function getPage(url, signal, request = fetch) {
  let target = new URL(url)
  let response
  for (let hops = 0; ; hops++) {
    if (target.protocol !== 'https:' || target.username || target.password || target.port ||
        (target.origin !== SHARE_ORIGIN && target.origin !== MARKET_ORIGIN)) {
      throw new Error('已拒绝访问非白名单或带身份信息的模板地址。')
    }
    response = await request(target.href, { redirect: 'manual', signal, headers: { Accept: 'text/html' } })
    if (!REDIRECTS.has(response.status)) break
    await response.body?.cancel()
    if (hops >= MAX_REDIRECTS) throw new Error('模板网页重定向超过 3 次。')
    const location = response.headers.get('location')
    if (!location?.trim()) throw new Error('模板网页重定向缺少目标地址。')
    target = new URL(location, target)
  }
  if (!response.ok) {
    await response.body?.cancel()
    throw new Error(target.hostname + ' 返回 HTTP ' + response.status + '。请检查模板是否公开，或改用 JSON。')
  }
  const parts = []
  let size = 0
  for await (const part of response.body) {
    size += part.length
    if (size > LIMIT) throw new Error('网页超过 5 MiB，请使用模板 JSON。')
    parts.push(part)
  }
  return pageData(Buffer.concat(parts).toString('utf8'))
}

export async function readLink(value, readPage = getPage) {
  const { id, market } = parseLink(value)
  const signal = AbortSignal.timeout(22000)
  let slug = market ? id : undefined
  if (!market) {
    // Public share previews often expose the name only. Match the exact share ID in the
    // official index before requesting details. Names alone do not identify a template.
    const source = SHARE_ORIGIN + '/bot/' + id
    const page = await readPage(source, signal)
    const shared = page.detail()
    if (hasConfiguration(shared)) return { raw: shared, source }
    slug = (await readPage(MARKET, signal)).marketSlug(id)
    if (!slug) throw new Error(privateMessage)
  }
  const source = MARKET + '/bots/' + slug
  const raw = (await readPage(source, signal)).detail(slug)
  if (!raw || !hasConfiguration(raw)) throw new Error(privateMessage)
  return { raw, source }
}

export async function readCatalog(readPage = getPage) {
  const page = await readPage(MARKET, AbortSignal.timeout(22000))
  return page.catalog()
}

export function hasConfiguration(raw) {
  if (!raw) return false
  return Boolean(typeof raw.instructions === 'string' && raw.instructions.trim()) ||
    ['memories', 'skills', 'routines', 'integrations'].some(key => Array.isArray(raw[key]) && raw[key].length > 0)
}
