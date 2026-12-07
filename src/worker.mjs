import { homedir } from 'node:os'
import { join } from 'node:path'
import { Buffer } from 'node:buffer'
import { readCatalog, readLink } from './source.mjs'
import { convert } from './convert.mjs'
import { listTemplates, listTeams, readEntry, save, saveTeam } from './library.mjs'
import { prepareNativeImport } from './native-import.mjs'

function reportNetworkError(error) {
  if (error.name === 'TimeoutError' || error.name === 'AbortError' || error.message === 'fetch failed') {
    throw new Error('无法连接 Grok 官方站点。请检查网络后重试，或选择模板 JSON 文件。')
  }
  throw error
}

export function handlers(root = join(homedir(), 'Orca Templates', 'Grok'), prepare = prepareNativeImport) {
  let preparing = false
  return {
    'market.list': () => readCatalog().catch(reportNetworkError),
    'library.list': async () => listTemplates(root),
    'teams.list': () => listTeams(root),
    'teams.save': ({ name, ids }) => saveTeam(root, name, ids),
    'bots.prepare': async ({ id }, ctx) => {
      if (preparing) throw new Error('已有一个 Bot 创建表单正在填写。')
      preparing = true
      try { return await prepare(await readEntry(root, id), undefined, ctx?.signal) }
      finally { preparing = false }
    },
    'library.import': async ({ link, template }) => {
      let raw = template
      let source = ''
      if (typeof link === 'string' && link.trim()) {
        const result = await readLink(link).catch(reportNetworkError)
        raw = result.raw
        source = result.source
      } else if (!raw || Buffer.byteLength(JSON.stringify(raw)) > 200 * 1024) {
        throw new Error('请选择 200 KiB 以内的模板 JSON 文件。')
      }
      return save(root, convert(raw, source))
    }
  }
}

export default function activate(orca) {
  for (const [name, handler] of Object.entries(handlers())) orca.panels.handle(name, handler)
}
