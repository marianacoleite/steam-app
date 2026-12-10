import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { randomBytes } from 'node:crypto'
import { groupChannels, parseM3U, sectionFor } from './m3u.js'
import { hashPassword, httpError, verifyPassword } from './passwords.js'

const TOKEN_MS = 30 * 24 * 60 * 60 * 1000

function emptyDb() {
  return {
    users: [],
    tokens: [],
    playlist: {
      raw: '',
      sourceType: 'empty',
      sourceUrl: '',
      updatedAt: null,
      name: 'Lista',
      mac: '',
      listPassword: ''
    }
  }
}

export async function openStore(dataDir, env) {
  await mkdir(dataDir, { recursive: true })
  const file = path.join(dataDir, 'db.json')
  let db = emptyDb()
  try {
    db = { ...emptyDb(), ...JSON.parse(await readFile(file, 'utf8')) }
    db.playlist = { ...emptyDb().playlist, ...(db.playlist || {}) }
    db.users = db.users || []
    db.tokens = db.tokens || []
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }

  let createdAdmin = null
  let chain = Promise.resolve()
  let cached = null

  function update(fn) {
    const run = chain.then(fn, fn)
    chain = run.then(() => {}, () => {})
    return run
  }

  async function save() {
    const next = path.join(dataDir, 'db.json.tmp')
    await writeFile(next, JSON.stringify(db, null, 2))
    await rename(next, file)
    cached = null
  }

  if (db.users.length === 0) {
    const username = (env.adminUser || 'admin').trim()
    const password = env.adminPassword || randomBytes(9).toString('base64url')
    const hashed = await hashPassword(password)
    db.users.push({ username, salt: hashed.salt, hash: hashed.hash, role: 'admin' })
    await save()
    createdAdmin = { username, password, generated: !env.adminPassword }
  }

  function groups() {
    if (!cached) cached = groupChannels(parseM3U(db.playlist.raw || ''))
    return cached
  }

  function publicUser(user) {
    return { username: user.username, role: user.role }
  }

  async function login(username, password) {
    const user = db.users.find((item) => item.username === username)
    if (!user) return null
    const ok = await verifyPassword(password, user.salt, user.hash)
    if (!ok) return null
    const token = randomBytes(32).toString('hex')
    db.tokens = db.tokens.filter((item) => item.expiresAt > Date.now())
    db.tokens.push({ token, username: user.username, expiresAt: Date.now() + TOKEN_MS })
    await update(save)
    return { token, username: user.username, role: user.role }
  }

  function userForToken(token) {
    if (!token) return null
    const found = db.tokens.find((item) => item.token === token && item.expiresAt > Date.now())
    if (!found) return null
    const user = db.users.find((item) => item.username === found.username)
    return user ? publicUser(user) : null
  }

  function assertPlaylist(raw) {
    const count = parseM3U(raw).length
    if (!count) throw httpError(400, 'A lista não tem endereços http.')
    return count
  }

  return {
    createdAdmin,
    login,
    userForToken,
    groups,
    channelCount() {
      return groups().reduce((sum, group) => sum + group.channels.length, 0)
    },
    playlistInfo() {
      return {
        sourceType: db.playlist.sourceType,
        sourceUrl: db.playlist.sourceUrl || '',
        updatedAt: db.playlist.updatedAt,
        name: db.playlist.name || 'Lista',
        mac: db.playlist.mac || '',
        password: db.playlist.listPassword || ''
      }
    },
    catalog() {
      const live = []
      const movies = []
      const series = []
      for (const group of groups()) {
        const bucket = sectionFor(group.name) === 'movies' ? movies : sectionFor(group.name) === 'series' ? series : live
        for (const channel of group.channels) bucket.push(channel)
      }
      const info = db.playlist
      const hasList = info.sourceType !== 'empty' || info.mac || info.listPassword
      const lists = hasList
        ? [{ name: info.name || 'Lista', mac: info.mac || '', password: info.listPassword || '' }]
        : []
      return { live, movies, series, lists }
    },
    async setPlaylist(raw, sourceType, sourceUrl, access) {
      const count = assertPlaylist(raw)
      await update(async () => {
        const prev = db.playlist
        const next = {
          raw,
          sourceType,
          sourceUrl: sourceUrl || '',
          updatedAt: new Date().toISOString(),
          name: prev.name || 'Lista',
          mac: prev.mac || '',
          listPassword: prev.listPassword || ''
        }
        if (access) {
          if (access.name != null) next.name = String(access.name).trim().slice(0, 80) || 'Lista'
          if (access.mac != null) next.mac = String(access.mac).trim().slice(0, 80)
          if (access.password != null) next.listPassword = String(access.password).slice(0, 120)
        }
        db.playlist = next
        await save()
      })
      return count
    },
    async setAccess(access) {
      await update(async () => {
        db.playlist.name = String(access.name || '').trim().slice(0, 80) || 'Lista'
        db.playlist.mac = String(access.mac || '').trim().slice(0, 80)
        db.playlist.listPassword = String(access.password == null ? '' : access.password).slice(0, 120)
        await save()
      })
    },
    listUsers() {
      return db.users.map(publicUser)
    },
    async upsertUser(username, password, role) {
      const name = String(username || '').trim()
      if (!/^[a-zA-Z0-9._-]{3,32}$/.test(name)) {
        throw httpError(400, 'Usuário: 3 a 32 letras, números, ponto, _ ou -.')
      }
      if (!password || String(password).length < 6) {
        throw httpError(400, 'A senha precisa ter pelo menos 6 caracteres.')
      }
      const nextRole = role === 'admin' ? 'admin' : 'viewer'
      const hashed = await hashPassword(String(password))
      await update(async () => {
        const existing = db.users.find((item) => item.username === name)
        const admins = db.users.filter((item) => item.role === 'admin')
        if (existing && existing.role === 'admin' && nextRole !== 'admin' && admins.length < 2) {
          throw httpError(400, 'Tem que ficar pelo menos um admin.')
        }
        if (existing) {
          existing.salt = hashed.salt
          existing.hash = hashed.hash
          existing.role = nextRole
        } else {
          db.users.push({ username: name, salt: hashed.salt, hash: hashed.hash, role: nextRole })
        }
        await save()
      })
    },
    async deleteUser(username, actor) {
      await update(async () => {
        const existing = db.users.find((item) => item.username === username)
        if (!existing) throw httpError(404, 'Usuário não encontrado.')
        const admins = db.users.filter((item) => item.role === 'admin')
        if (existing.role === 'admin' && admins.length < 2) {
          throw httpError(400, 'Tem que ficar pelo menos um admin.')
        }
        if (existing.username === actor) throw httpError(400, 'Apague outro usuário, não o seu.')
        db.users = db.users.filter((item) => item.username !== username)
        db.tokens = db.tokens.filter((item) => item.username !== username)
        await save()
      })
    }
  }
}
