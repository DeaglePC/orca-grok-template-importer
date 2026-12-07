import { createHash } from 'node:crypto'
import { Buffer } from 'node:buffer'

const plain = value => typeof value === 'string' ? value.trim() : ''
const uniqueText = (...values) => [...new Set(values.map(plain).filter(Boolean))].join('\n\n')

function safeSegment(value, fallback) {
  const name = value.normalize('NFKC').replace(/[^\p{L}\p{N}_-]+/gu, '-')
    .replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '')
  return name && !/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(name) ? name : fallback
}

function entries(template, key) {
  const value = template[key]
  if (value == null) return []
  if (!Array.isArray(value) || value.length > 300) throw new Error(key + ' 必须是最多 300 项的数组。')
  return value.map((entry, index) => {
    const raw = typeof entry === 'string' ? { content: entry } : entry
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error(key + ' 第 ' + (index + 1) + ' 项格式错误。')
    const name = plain(raw.name) || plain(raw.title)
    const description = uniqueText(raw.description, raw.summary)
    const body = uniqueText(raw.content, raw.instructions, raw.prompt, raw.text, raw.body)
    const schedule = key === 'routines' ? [raw.schedule, raw.cron, raw.rrule, raw.timezone, raw.trigger]
      .filter(v => v !== undefined && v !== null)
      .map(v => typeof v === 'object' ? JSON.stringify(v, null, 2) : String(v)).join('\n') : ''
    if (!(name || description || body || schedule)) throw new Error(key + ' 第 ' + (index + 1) + ' 项缺少可识别的文本。')
    return { name, description, body, schedule }
  })
}

function section(item, fallback) {
  return '## ' + (item.name || fallback) + '\n\n' + uniqueText(item.description, item.body, item.schedule)
}

export function convert(input, source = '') {
  const raw = input?.template ?? input
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('JSON 顶层应为模板对象，也可以使用 template 字段包裹。')
  const name = plain(raw.name) || plain(raw.botName)
  if (!name || name.length > 160) throw new Error('模板需要 1 到 160 个字符的 name 或 botName。')
  const description = uniqueText(raw.description, raw.summary)
  if (raw.instructions != null && typeof raw.instructions !== 'string') throw new Error('instructions 应为文本。')
  const instructions = plain(raw.instructions)
  const memories = entries(raw, 'memories'), skills = entries(raw, 'skills')
  const routines = entries(raw, 'routines'), integrations = entries(raw, 'integrations')
  if (!(instructions || memories.length || skills.length || routines.length || integrations.length)) {
    throw new Error('模板只有名称或简介。请提供 instructions、memories、skills、routines 或 integrations 至少一项。')
  }
  const files = new Map()
  files.set('SOUL.md', '# ' + name + '\n\n' + uniqueText(description, instructions) + '\n')
  if (memories.length) files.set('MEMORY.md', '# 模板记忆\n\n' + memories.map((v, i) => section(v, '记忆 ' + (i + 1))).join('\n\n') + '\n')
  const usedNames = new Set()
  for (const [index, skill] of skills.entries()) {
    const base = safeSegment((skill.name || '').toLowerCase(), 'skill-' + (index + 1))
    let slug = base
    for (let suffix = 2; usedNames.has(slug.toLowerCase()); suffix++) slug = base + '-' + suffix
    usedNames.add(slug.toLowerCase())
    const title = skill.name || slug
    const summary = (skill.description || skill.body || title).split(/\r?\n/)[0].slice(0, 500)
    const front = ['---', 'name: ' + JSON.stringify(slug), 'description: ' + JSON.stringify(summary), '---']
    files.set('skills/' + slug + '/SKILL.md', front.join('\n') + '\n\n' + '# ' + title + '\n\n' +
      uniqueText(skill.description, skill.body) + '\n')
  }
  if (routines.length) files.set('ROUTINES.md', '# 待配置的自动化\n\n' + routines.map((v,i) => section(v, '自动化 ' + (i+1))).join('\n\n') + '\n')
  if (integrations.length) files.set('INTEGRATIONS.md', '# 所需连接器\n\n' + integrations.map((v,i) => section(v, '连接器 ' + (i+1))).join('\n\n') + '\n')
  const author = plain(raw.creatorName) || plain(raw.sharerName)
  if (source || author) files.set('SOURCE.md', '# 模板来源\n\n' + [source, author && '作者 · ' + author].filter(Boolean).join('\n\n') + '\n')
  const bytes = [...files.values()].reduce((n, text) => n + Buffer.byteLength(text), 0)
  if (bytes > 3 * 1024 * 1024) throw new Error('模板正文超过 3 MiB，请精简后再导入。')
  const id = createHash('sha256').update(JSON.stringify([...files])).digest('hex').slice(0, 24)
  return { id, folder: safeSegment(name, 'Grok-Bot') + '-export', files, info: {
    name, description: description.slice(0, 350), source, author,
    memories: memories.length, skills: skills.length, routines: routines.length, integrations: integrations.length
  } }
}
