import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

// Only act on named controls in Orca's local window and its own folder picker.
// The owner submits the native form. No action in this module submits it.
const button = /^(按钮|button)$/i
const item = /^(菜单项|menu item|menuitem)$/i
const edit = /^(编辑|edit)$/i
const folderTitle = /^(选择文件夹|选择文件夹…|Select Folder|Choose (?:a )?Folder|Pick Folder)$/i
const importItem = /^(从其他应用导入|Import from another app)(?:…|\.\.\.)?$/i
const newMenu = /^(新建 bot 或群组|New bot or group)$/i
const newBot = /^(新建 bot|New bot)$/i
const choose = /^(选择文件夹|choose a folder)(?:…|\.\.\.)?$/i
const exportMode = /^(从导出(?:文件夹)?导入|来自导出|从导出|From export)$/i
const nameLabel = /^(名称|Name)$/i

function controls(snapshot) {
  const disabled = new Set(snapshot.disabledElementIndexes)
  return snapshot.treeText.split('\n').flatMap(line => {
    const m = /^(\s*)(\d+) (menu item|\S+) (.*)$/i.exec(line.trimEnd())
    if (!m) return []
    const [, indent, index, role, rest] = m
    const text = rest.split(', Secondary Actions:')[0]
    const divider = text.indexOf(', Value: ')
    const label = divider < 0 ? text : text.slice(0, divider)
    const value = divider < 0 ? undefined : text.slice(divider + ', Value: '.length)
    return [{ index: Number(index), role, label, value, depth: indent.length,
      disabled: disabled.has(Number(index)) || label.startsWith('(disabled)') }]
  })
}

function find(rows, role, label) {
  return rows.find(row => !row.disabled && role.test(row.role) && label.test(row.label))
}

function dialogControls(rows, title) {
  const i = rows.findIndex(r => /^(对话框|dialog)$/i.test(r.role) && (!title || title.test(r.label)))
  if (i < 0) return []
  const children = []
  for (const r of rows.slice(i + 1)) {
    if (r.depth <= rows[i].depth) break
    children.push(r)
  }
  return children
}

function runCli(args, { input, signal } = {}) {
  const cli = process.env.ORCA_CLI_COMMAND || join(process.env.LOCALAPPDATA || '', 'Programs', 'orca', 'resources', 'bin', 'orca.exe')
  return new Promise((resolve, reject) => {
    const child = execFile(cli, ['computer', ...args, '--environment', 'local', '--json'], {
      windowsHide: true, encoding: 'utf8', timeout: 12000, maxBuffer: 4 * 1024 * 1024, signal
    }, (error, stdout) => {
      let data
      try { data = JSON.parse(stdout) } catch {}
      if (data?.ok) return resolve(data.result)
      const code = data?.error?.code || error?.code || ''
      reject(new Error('Orca 桌面操作未完成' + (code ? '（' + code + '）' : '') + '。'))
    })
    child.stdin.on('error', () => {})
    child.stdin.end(input)
  })
}

async function waitFor(read, message) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const value = await read()
    if (value) return value
    await delay(220)
  }
  throw new Error(message)
}

function isOrcaApp(app) {
  return /^orca(?:\.exe)?$/i.test(app?.name) && /^(?:orca(?:\.exe)?|com\.stablyai\.orca)$/i.test(app?.bundleId)
}

export async function prepareNativeImport(entry, run = runCli, requestSignal) {
  if (process.platform !== 'win32' && run === runCli) throw new Error('自动填写目前支持 Windows 版 Orca。')
  const signal = requestSignal ? AbortSignal.any([requestSignal, AbortSignal.timeout(75000)]) : AbortSignal.timeout(75000)
  const session = randomUUID()
  // A name selector can match another app's window title (e.g. a GitHub tab).
  const { apps } = await run(['list-apps'], { signal })
  const candidates = apps.filter(app => app.isRunning && isOrcaApp(app) && Number.isSafeInteger(app.pid) && app.pid > 0)
  if (!candidates.length) throw new Error('未找到正在运行的 Orca 桌面进程。请打开 Orca 后重试。')
  if (candidates.length !== 1) throw new Error('检测到多个 Orca 桌面进程。请仅保留要导入的实例后重试。')
  const pid = candidates[0].pid
  const target = ['--app', 'pid:' + pid]
  const checkOwner = app => {
    if (app?.pid !== pid || !isOrcaApp(app)) throw new Error('无法确认窗口属于当前 Orca 进程。自动填写已停止，请重试。')
  }
  const windows = async () => {
    const result = await run(['list-windows', ...target], { signal })
    checkOwner(result.app)
    for (const window of result.windows) checkOwner(window.app)
    return result.windows
  }
  const initial = await windows()
  const main = initial.filter(w => !w.isMinimized && !w.isOffscreen && !folderTitle.test(w.title))
  if (main.length !== 1 || initial.some(w => folderTitle.test(w.title))) {
    throw new Error('请在一个可见的 Orca 主窗口中操作，并先关闭已有文件夹选择框。')
  }
  const mainId = main[0].id
  const act = (command, id, args = [], input) => run([command, ...target, '--window-id', String(id),
    '--session', session, '--no-screenshot', ...args], { input, signal })
  const snapshot = async id => {
    const { snapshot: state } = await act('get-app-state', id)
    checkOwner(state?.app)
    if (state.window?.id !== id) throw new Error('Orca 当前窗口已变化。请重新打开模板后重试。')
    return controls(state)
  }
  const click = (id, target) => act('click', id, ['--element-index', String(target.index), '--restore-window'])
  const fill = (id, target, value) => act('set-value', id, ['--element-index', String(target.index), '--value-stdin'], value)
  const rows = await snapshot(mainId)
  const plus = find(rows, button, newMenu)
  if (dialogControls(rows).length) throw new Error('Orca 窗口中已有弹窗。请关闭后重试。')
  if (!plus) throw new Error('Orca 左侧的「新建 bot 或群组」按钮不可用。请显示侧边栏并展开 Bots 后重试。')
  await act('perform-secondary-action', mainId, ['--element-index', String(plus.index), '--action', 'Expand'])
  const menuRead = () => snapshot(mainId)
  await waitFor(async () => find(await menuRead(), item, newBot), '未找到 Orca 的新建 Bot 菜单。')
  await act('press-key', mainId, ['--key', 'Down', '--restore-window'])
  if (!find(await menuRead(), item, newBot)) throw new Error('新建菜单已关闭。')
  await act('press-key', mainId, ['--key', 'Right', '--restore-window'])
  const fromApp = await waitFor(async () => find(await menuRead(), item, importItem), '未找到 Orca 的「从其他应用导入」菜单。')
  await click(mainId, fromApp)
  const readForm = async () => dialogControls(await snapshot(mainId))
  let form = await waitFor(async () => {
    const r = await readForm()
    return (find(r, button, choose) || find(r, button, exportMode)) && r
  }, '未找到 Orca 的导出文件夹导入表单。')
  if (!find(form, button, choose)) {
    await click(mainId, find(form, button, exportMode))
    form = await readForm()
  }
  const pickerButton = find(form, button, choose)
  if (!pickerButton) throw new Error('请在导入表单中选择从导出文件夹导入。')
  await click(mainId, pickerButton)
  const picker = await waitFor(async () => {
    const nested = dialogControls(await snapshot(mainId), folderTitle)
    if (nested.length) return { id: mainId, nested: true, rows: nested }
    const separate = (await windows()).find(w => folderTitle.test(w.title))
    return separate && { id: separate.id, nested: false, rows: await snapshot(separate.id) }
  }, '请在 Orca 弹出的选择框中选择下方模板路径。')
  const field = find(picker.rows, edit, /^(文件夹|文件夹名|Folder(?: name)?|File name|文件名)[:：]?\s*$/i)
  if (!field) throw new Error('请把模板路径粘贴到当前文件夹选择框。')
  await fill(picker.id, field, entry.path)
  const pickerState = await snapshot(picker.id)
  const checked = picker.nested ? dialogControls(pickerState, folderTitle) : pickerState
  const select = find(checked, button, folderTitle)
  if (!select || !checked.some(r => edit.test(r.role) && r.value === entry.path)) throw new Error('请在当前选择框确认模板路径。')
  await act('click', picker.id, ['--element-index', String(select.index)])
  const selected = await waitFor(async () => {
    const r = await readForm()
    return r.some(v => /^(文本|text)$/i.test(v.role) && v.label === entry.path) && r
  }, '请确认文件夹选择框，并核对导入表单中的模板路径。')
  const fieldName = find(selected, edit, nameLabel)
  if (!fieldName) throw new Error('请在 Orca 导入表单里填写 Bot 名称。')
  const name = entry.name.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 64).replace(/[\ud800-\udbff]$/, '').trimEnd()
  if (!name) throw new Error('请在 Orca 表单中填写一个有效的 Bot 名称。')
  await fill(mainId, fieldName, name)
  const final = await readForm()
  const actual = find(final, edit, nameLabel)?.value
  const ready = actual === name && final.some(r => button.test(r.role) && !r.disabled &&
    ['创建', 'Create', '导入', 'Import', '创建 ' + actual, 'Create ' + actual].includes(r.label))
  if (!ready || !final.some(r => r.label === entry.path)) throw new Error('请在 Orca 导入表单里核对名称、运行位置和文件夹。')
  return { name: actual }
}
