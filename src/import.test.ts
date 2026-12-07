import { assert, test } from 'orca/testing'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { Buffer } from 'node:buffer'
import { rejects, throws } from 'node:assert/strict'
import { convert } from './convert.mjs'
import { listTemplates, listTeams, save, saveTeam } from './library.mjs'
import { getPage, parseLink, pageData, readCatalog, readLink } from './source.mjs'
import { prepareNativeImport } from './native-import.mjs'
import { handlers } from './worker.mjs'

test('preserves Unicode, duplicate skill names, memories, schedules and connectors', async () => {
  const converted = convert({
    template: { name: '复盘', instructions: '先整理现象', skills: [
      { name: '../同名', content: '正文 A' }, { name: '同名', content: '正文 B' }
    ], memories: ['第一条'], routines: [{ name: '日报', cron: '0 9 * * *', prompt: '汇总' }],
    integrations: [{ name: 'Slack' }] }
  })
  assert.equal(converted.files.get('skills/同名/SKILL.md').includes('正文 A'), true)
  assert.equal(converted.files.get('skills/同名-2/SKILL.md').includes('正文 B'), true)
  assert.equal(converted.files.get('ROUTINES.md').includes('0 9 * * *'), true)
  assert.equal(converted.files.get('INTEGRATIONS.md').includes('Slack'), true)
  const root = await mkdtemp(join(tmpdir(),'grok-import-test-'))
  try {
    const results = await Promise.all([save(root, converted), save(root, converted)])
    assert.equal(results.filter(v => v.existing).length, 1)
    const [entry] = await listTemplates(root)
    assert.equal(entry.name, '复盘')
    assert.equal((await readFile(join(entry.path,'MEMORY.md'),'utf8')).includes('第一条'), true)
    await save(root, convert({ name: '复盘', instructions: '更新后的正文' }))
    assert.equal((await listTemplates(root)).length, 2)
    assert.equal((await readdir(root)).filter(v => v.startsWith('.import-')).length, 0)
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('resolves Flight UTF-8 text references and preserves escaped dollar values', () => {
  const body = '第一行 🐳\n正文'
  const row = '1:' + JSON.stringify({ template: { name: '小助手', instructions: '$a', description: '$$20' } }) + '\n'
  const stream = row + 'a:T' + Buffer.byteLength(body).toString(16) + ',' + body
  const html = [stream.slice(0, 12),stream.slice(12)].map(s => '<script>self.__next_f.push(' + JSON.stringify([1,s]) + ')</script>').join('')
  assert.deepEqual(pageData(html).detail(), { name: '小助手', instructions: body, description: '$20' })
})

test('persists an ordered team of imported members and reuses the same team on retry', async () => {
  const root = await mkdtemp(join(tmpdir(), 'grok-team-test-'))
  try {
    const ids = []
    for (const name of ['Research', 'Editor']) {
      const { entry } = await save(root, convert({ name, instructions: name }))
      ids.push(entry.id)
    }
    const team = await saveTeam(root, '编辑团队', [ids[0], ids[1], ids[0]])
    assert.deepEqual(team.members.map(m => m.name), ['Research', 'Editor'])
    assert.equal((await saveTeam(root, '编辑团队', ids)).id, team.id)
    let refused = false
    try { await saveTeam(root, '不完整', [ids[0], 'f'.repeat(24)]) } catch { refused = true }
    assert.equal(refused, true)
    assert.deepEqual(await listTeams(root), [team])
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('uses the exact share ID to resolve its marketplace template', async () => {
  const urls: string[] = []
  const result = await readLink('grokbot://app/v1/bot-template?id=AbC', async (url: string) => {
    urls.push(url)
    return {
      detail: () => url.endsWith('/bots/desk') ? { name: 'Desk', skills: ['Review'] } : { botName: 'Desk' },
      marketSlug: (id: string) => id === 'AbC' ? 'desk' : undefined
    }
  })
  assert.deepEqual(urls, ['https://x.ai/bot/AbC','https://grok.com/marketplace','https://grok.com/marketplace/bots/desk'])
  assert.equal(result.raw.name,'Desk')
})

test('reads the official index, resolves text and emits one importable link per valid listing', async () => {
  const name = '项目助手'
  const row = { id: 'project-desk', name: '$b', creatorName: 'Jane', summary: 'Review work', categories: ['Product', 'Product'], addHref: 'https://x.ai/bot/AbC' }
  const flight = '1:' + JSON.stringify({ templates: [row, row, null, { ...row, id: '../wrong' }] }) + '\n' +
    'b:T' + Buffer.byteLength(name).toString(16) + ',' + name
  const html = '<script>self.__next_f.push(' + JSON.stringify([1,flight]) + ')</script>'
  const items = await readCatalog(async (url: string) => {
    assert.equal(url, 'https://grok.com/marketplace')
    return pageData(html)
  })
  assert.deepEqual(items, [{
    link: 'https://grok.com/marketplace/bots/project-desk', name, author: 'Jane',
    description: 'Review work', categories: ['Product']
  }])
  assert.deepEqual(parseLink(items[0].link), { id: 'project-desk', market: true })
  assert.equal(pageData(html).marketSlug('AbC'), 'project-desk')
  assert.equal(pageData(html).marketSlug('abc'), undefined)
})

test('accepts both market URLs, legacy share links and Grok Bot app links', async () => {
  const current = 'https://grok.com/marketplace/bots/a-b'
  for (const url of [current, 'https://x.ai/bot/marketplace/bots/a-b/?ref=old']) {
    assert.deepEqual(parseLink(url), { id: 'a-b', market: true })
    const result = await readLink(url, async (requested: string) => {
      assert.equal(requested, current)
      return { detail: () => ({ name: 'A', instructions: 'Test' }) }
    })
    assert.equal(result.source, current)
  }
  for (const url of ['https://x.ai/bot/AbC', 'grokbot://app/v1/bot-template?id=AbC']) {
    assert.deepEqual(parseLink(url), { id: 'AbC', market: false })
  }
  for (const url of ['https://user:pw@grok.com/marketplace/bots/a', 'https://grok.com:8443/marketplace/bots/a',
    'https://x.ai:8443/bot/a', 'http://grok.com/marketplace/bots/a', 'https://grok.com.example/marketplace/bots/a',
    'grokbot://user@app/v1/bot-template?id=a', 'grokbot://app:444/v1/bot-template?id=a']) {
    throws(() => parseLink(url))
  }
})

test('follows three approved redirects including a cross-origin 308 with one deadline', async () => {
  const start = 'https://x.ai/bot/marketplace'
  const signal = AbortSignal.timeout(22000)
  const calls: string[] = []
  const locations = ['https://grok.com/marketplace', './marketplace/', 'bots/desk']
  const page = await getPage(start, signal, async (url: string, opts: RequestInit) => {
    assert.equal(opts.redirect, 'manual')
    assert.equal(opts.signal, signal)
    calls.push(url)
    const location = locations.shift()
    if (location) return new Response(null, { status: 308, headers: { location } })
    const flight = '1:' + JSON.stringify({ template: { name: 'Desk', instructions: 'Review' } }) + '\n'
    return new Response('<script>self.__next_f.push(' + JSON.stringify([1, flight]) + ')</script>')
  })
  assert.deepEqual(calls, [start, 'https://grok.com/marketplace', 'https://grok.com/marketplace/', 'https://grok.com/marketplace/bots/desk'])
  assert.equal(page.detail().name, 'Desk')
})

test('blocks an unsafe second redirect before requesting it', async () => {
  for (const location of ['//outside.example/marketplace', 'http://grok.com/path',
    'https://u:p@x.ai/path', 'https://grok.com:8443/path', 'blob:https://grok.com/id']) {
    const calls: string[] = []
    await rejects(getPage('https://x.ai/bot/A', AbortSignal.timeout(22000), async (url: string) => {
      calls.push(url)
      return new Response(null, { status: 308, headers: { location: calls.length === 1 ? 'https://grok.com/marketplace' : location } })
    }), /白名单/)
    assert.deepEqual(calls, ['https://x.ai/bot/A', 'https://grok.com/marketplace'])
  }
})

test('limits redirect chains, rejects missing Location and enforces 5 MiB after a redirect', async () => {
  const url = 'https://grok.com/marketplace'
  const signal = AbortSignal.timeout(22000)
  let calls = 0
  await rejects(getPage(url, signal, async () => {
    calls++
    return new Response(null, { status: 302, headers: { location: url } })
  }), /超过 3 次/)
  assert.equal(calls, 4)
  await rejects(getPage(url, signal, async () => new Response(null, { status: 307 })), /缺少目标/)
  await rejects(getPage(url, signal, async (target: string) => target === url
    ? new Response(null, { status: 301, headers: { location: '/large' } })
    : new Response(new Uint8Array(5 * 1024 * 1024 + 1))), /5 MiB/)
})

test('extracts rendered public detail sections and resolves lazy rows and UTF-8 notes', () => {
  const el = (tag: string, props: object) => ['$', tag, null, props]
  const section = (id: string, children: unknown) => el('section', { 'aria-labelledby': id, children })
  const item = (name: string, description: string) => el('li', { children: [
    el('p', { children: name }), el('p', { children: description })] })
  const note = '保存审阅记录。'
  const root = [el('h1', { children: 'Desk' }), el('a', { 'data-track': 'marketplace.add.desk' }),
    el('meta', { name: 'description', content: 'Summary' }),
    section('knows', el('$L2', { notes: ['$c'] })), section('skills', ['$La']),
    section('routines', item('Weekly', 'Each Friday')), section('integrations', item('Docs', 'Read documents')),
    section('related', item('Unrelated template', 'Ignore'))]
  const flight = '1:' + JSON.stringify(root) + '\na:' + JSON.stringify(item('Review', 'Read first')) +
    '\nc:T' + Buffer.byteLength(note).toString(16) + ',' + note
  const page = pageData('<script>self.__next_f.push(' + JSON.stringify([1, flight]) + ')</script>')
  assert.deepEqual(page.detail('desk'), { name: 'Desk', description: 'Summary', creatorName: '',
    memories: [note], skills: [{ name: 'Review', description: 'Read first' }],
    routines: [{ name: 'Weekly', description: 'Each Friday' }],
    integrations: [{ name: 'Docs', description: 'Read documents' }] })
  assert.equal(page.detail('different'), undefined)
})

test('rejects unsupported hosts and metadata-only templates', () => {
  for (const url of ['https://elsewhere.example/bot/abc','https://u:p@x.ai/bot/abc','https://x.ai/bot/marketplace']) {
    let refused = false
    try { parseLink(url) } catch { refused = true }
    assert.equal(refused, true)
  }
  let refused = false
  try { convert({ name: 'Preview', description: 'Summary' }) } catch { refused = true }
  assert.equal(refused, true)
})

test('pins every desktop operation to Orca even when Chrome has the Orca repository open', async () => {
  const entry = { path: join(tmpdir(), 'Grok-测试-export'), name: 'Grok 测试' }
  const orca = { name: 'Orca', bundleId: 'Orca', pid: 56, isRunning: true }
  const chrome = { name: 'chrome', bundleId: 'chrome', pid: 81, isRunning: true,
    title: 'DeaglePC/orca-grok-template-importer - Google Chrome' }
  const views = [
    '3 按钮 新建 bot 或群组, Secondary Actions: Expand',
    '4 菜单项 新建 bot, Secondary Actions: Expand',
    '4 菜单项 新建 bot, Secondary Actions: Expand',
    '5 菜单项 从其他应用导入…',
    '7 对话框 从其他应用导入\n\t8 按钮 选择文件夹…',
    '1 对话框 选择文件夹\n\t9 编辑 文件夹:, Secondary Actions: SetValue\n\t10 按钮 选择文件夹',
    '1 对话框 选择文件夹\n\t9 编辑 文件夹:, Value: ' + entry.path + ', Secondary Actions: SetValue\n\t10 按钮 选择文件夹',
    '7 对话框 从其他应用导入\n\t11 文本 ' + entry.path + '\n\t12 编辑 名称, Secondary Actions: SetValue',
    '7 对话框 从其他应用导入\n\t11 文本 ' + entry.path + '\n\t12 编辑 名称, Value: ' + entry.name + '\n\t13 按钮 创建 ' + entry.name
  ]
  const clicked: string[] = []
  const inputs: string[] = []
  const run = async (args: string[], options: { input?: string }) => {
    if (args[0] === 'list-apps') {
      assert.deepEqual(args, ['list-apps'])
      return { apps: [chrome, orca] }
    }
    assert.equal(args[args.indexOf('--app') + 1], 'pid:56')
    if (args[0] === 'list-windows') return { app: orca, windows: [{ app: orca, id: 42, title: 'Orca' }] }
    assert.equal(args[args.indexOf('--window-id') + 1], '42')
    if (args[0] === 'get-app-state') return { snapshot: {
      app: orca, window: { id: 42 }, treeText: views.shift(), disabledElementIndexes: []
    } }
    if (args[0] === 'click') clicked.push(args[args.indexOf('--element-index') + 1])
    if (args[0] === 'set-value') inputs.push(options.input!)
    return {}
  }
  assert.deepEqual(await prepareNativeImport(entry, run), { name: entry.name })
  assert.deepEqual(clicked, ['5', '8', '10'])
  assert.deepEqual(inputs, [entry.path, entry.name])
})

test('stops before window discovery when there is no unique running Orca PID', async () => {
  const entry = { name: 'Preview', path: tmpdir() }
  const app = { name: 'Orca', bundleId: 'Orca', pid: 42, isRunning: true }
  for (const apps of [
    [{ ...app, name: 'chrome', bundleId: 'chrome', title: 'Orca' }],
    [{ ...app, pid: 0 }], [{ ...app, isRunning: false }], [app, { ...app, pid: 43 }]
  ]) {
    const calls: string[] = []
    await rejects(prepareNativeImport(entry, async (args: string[]) => {
      calls.push(args[0])
      return { apps }
    }), /Orca 桌面进程/)
    assert.deepEqual(calls, ['list-apps'])
  }
})

test('stops before input if the window list or snapshot identifies a different target', async () => {
  const orca = { name: 'Orca', bundleId: 'Orca', pid: 17, isRunning: true }
  const other = { name: 'chrome', bundleId: 'chrome', pid: 38 }
  for (const mismatch of ['list owner', 'window owner', 'snapshot owner', 'reused pid', 'window ID']) {
    const actions: string[] = []
    const run = async (args: string[]) => {
      if (args[0] === 'list-apps') return { apps: [orca] }
      assert.equal(args[args.indexOf('--app') + 1], 'pid:17')
      if (args[0] === 'list-windows') return {
        app: mismatch === 'list owner' ? other : orca,
        windows: [{ id: 51, title: 'Orca', app: mismatch === 'window owner' ? other : orca }]
      }
      if (args[0] === 'get-app-state') return { snapshot: {
        app: mismatch === 'snapshot owner' ? other : mismatch === 'reused pid' ? { ...other, pid: orca.pid } : orca,
        window: { id: mismatch === 'window ID' ? 52 : 51 },
        treeText: '3 按钮 新建 bot 或群组, Secondary Actions: Expand'
      } }
      actions.push(args[0])
      throw new Error('unexpected desktop input')
    }
    await rejects(prepareNativeImport({ name: 'Preview', path: tmpdir() }, run), /无法确认窗口|窗口已变化/)
    assert.deepEqual(actions, [])
  }
})

test('opens only saved library IDs and permits retry after a desktop error', async () => {
  const root = await mkdtemp(join(tmpdir(), 'grok-native-test-'))
  try {
    const { entry } = await save(root, convert({ name: '测试', instructions: '预览' }))
    let calls = 0
    const api = handlers(root, async (received: typeof entry) => {
      calls++
      assert.equal(received.path, entry.path)
      if (calls === 1) throw new Error('desktop unavailable')
      return { name: received.name }
    })
    for (const id of ['../bad', entry.id]) {
      let failed = false
      try { await api['bots.prepare']({ id }) } catch { failed = true }
      assert.equal(failed, true)
    }
    assert.deepEqual(await api['bots.prepare']({ id: entry.id }), { name: entry.name })
    assert.equal(calls, 2)
  } finally { await rm(root, { recursive: true, force: true }) }
})
