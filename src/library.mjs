import { mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { dirname, join, basename } from 'node:path'

const ID = /^[0-9a-f]{24}$/

export async function readEntry(root, id) {
  if (typeof id !== 'string' || !ID.test(id)) throw new Error('模板标识无效。')
  const info = JSON.parse(await readFile(join(root, id, 'entry.json'), 'utf8'))
  if (typeof info.folder !== 'string' || basename(info.folder) !== info.folder || !info.folder.endsWith('-export')) throw new Error('模板目录信息有误。')
  return { ...info, id, path: join(root, id, info.folder) }
}

export async function listTemplates(root) {
  let dirs
  try { dirs = await readdir(root, { withFileTypes: true }) }
  catch (error) { if (error.code === 'ENOENT') return []; throw error }
  const entries = []
  for (const dir of dirs) if (dir.isDirectory() && ID.test(dir.name)) entries.push(await readEntry(root, dir.name))
  return entries.sort((a,b) => b.savedAt.localeCompare(a.savedAt))
}

export async function saveTeam(root, name, ids) {
  if (typeof name !== 'string' || !name.trim()) throw new Error('请填写团队名称。')
  if (!Array.isArray(ids) || ids.some(id => typeof id !== 'string' || !ID.test(id))) throw new Error('团队成员标识无效。')
  const members = await Promise.all([...new Set(ids)].map(id => readEntry(root, id)))
  if (members.length < 2) throw new Error('团队至少需要两个不同的成员。')
  if (new Set(members.map(m => m.name.trim().toLowerCase())).size !== members.length) throw new Error('同一 Orca 群组中的成员需要使用不同的 Bot 名称。')
  const team = { name: name.trim(), members: members.map(({ id, name, source, path }) => ({ id, name, source, path })) }
  const id = createHash('sha256').update(JSON.stringify([team.name, members.map(m => m.id)])).digest('hex').slice(0, 24)
  const parent = join(root, 'teams')
  const file = join(parent, id + '.json')
  await mkdir(parent, { recursive: true })
  const stage = await mkdtemp(join(parent, '.saving-'))
  try {
    const tempFile = join(stage, 'team.json')
    await writeFile(tempFile, JSON.stringify(team, null, 2), 'utf8')
    await rename(tempFile, file)
  } finally { await rm(stage, { recursive: true, force: true }) }
  return { id, ...team }
}

export async function listTeams(root) {
  const dir = join(root, 'teams')
  let files
  try { files = await readdir(dir) } catch (error) {
    if (error.code === 'ENOENT') return []
    throw error
  }
  const teams = await Promise.all(files.filter(f => /^[0-9a-f]{24}\.json$/.test(f)).map(async file => ({
    ...JSON.parse(await readFile(join(dir, file), 'utf8')), id: file.slice(0, -5)
  })))
  return teams.sort((a,b) => a.name.localeCompare(b.name))
}

export async function save(root, template) {
  const { id, folder, files, info } = template
  await mkdir(root, { recursive: true })
  try { return { entry: await readEntry(root, id), existing: true } }
  catch (error) { if (error.code !== 'ENOENT') throw error }
  const stage = await mkdtemp(join(root, '.import-'))
  try {
    for (const [relative, content] of files) {
      const path = join(stage, folder, relative)
      await mkdir(dirname(path), { recursive: true })
      await writeFile(path, content, { encoding: 'utf8', flag: 'wx' })
    }
    const entry = { ...info, savedAt: new Date().toISOString(), folder }
    await writeFile(join(stage, 'entry.json'), JSON.stringify(entry), 'utf8')
    try { await rename(stage, join(root, id)) }
    catch (error) {
      // Two panels can finish the same import at once; the first complete folder wins.
      if (!['EEXIST', 'ENOTEMPTY', 'EPERM', 'EACCES'].includes(error.code)) throw error
      return { entry: await readEntry(root, id), existing: true }
    }
    return { entry: { ...entry, id, path: join(root, id, folder) }, existing: false }
  } finally { await rm(stage, { recursive: true, force: true }) }
}
