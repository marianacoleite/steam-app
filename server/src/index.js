import http from 'node:http'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { openStore } from './store.js'
import { parseM3U } from './m3u.js'
import { isLoopback, lanTvUrls } from './net.js'
import { httpError } from './passwords.js'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const tvRoot = path.join(repoRoot, 'tizen')
const adminFile = path.join(repoRoot, 'server', 'public', 'admin.html')

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.xml': 'application/xml',
  '.svg': 'image/svg+xml'
}

export function loadEnv(file) {
  return readFile(file, 'utf8')
    .then((text) => {
      const env = {}
      for (const line of text.split(/\r?\n/)) {
        const trimmed = line.trim()
        if (!trimmed || trimmed.startsWith('#')) continue
        const eq = trimmed.indexOf('=')
        if (eq < 1) continue
        env[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim()
      }
      return env
    })
    .catch((error) => {
      if (error.code === 'ENOENT') return {}
      throw error
    })
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > limit) {
        reject(httpError(413, 'Arquivo grande demais.'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

function send(res, status, body, extra) {
  const data = Buffer.from(JSON.stringify(body))
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': data.length,
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Cache-Control': 'no-store',
    ...(extra || {})
  })
  res.end(data)
}

function sendFile(res, file, body) {
  const ext = path.extname(file).toLowerCase()
  res.writeHead(200, {
    'Content-Type': TYPES[ext] || 'application/octet-stream',
    'Content-Length': body.length,
    'Cache-Control': 'no-store'
  })
  res.end(body)
}

function bearer(req) {
  const header = req.headers.authorization || ''
  const match = /^Bearer\s+(.+)$/i.exec(header)
  return match ? match[1].trim() : ''
}

function publicM3uUrl(url, allowLoopback) {
  let parsed
  try {
    parsed = new URL(String(url || ''))
  } catch {
    throw httpError(400, 'Endereço da lista inválido.')
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw httpError(400, 'A lista precisa ser um endereço http ou https.')
  }
  const host = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase()
  const loopback = host === 'localhost' || host.endsWith('.localhost') || host === '::1' || host === '0.0.0.0' || host.startsWith('127.')
  if (host === '169.254.169.254' || (loopback && !allowLoopback)) {
    throw httpError(400, 'Esse endereço não pode ser usado.')
  }
  return parsed
}

async function fetchPlaylist(url) {
  const parsed = publicM3uUrl(url, true)
  const response = await fetch(parsed, { redirect: 'follow', signal: AbortSignal.timeout(20000) })
  if (!response.ok) throw httpError(502, 'Não consegui baixar a lista.')
  const raw = await response.text()
  if (raw.length > 5_000_000) throw httpError(413, 'Arquivo grande demais.')
  return raw
}

async function fetchM3uText(url, allowLoopback) {
  let current = publicM3uUrl(url, allowLoopback)
  for (let hop = 0; hop < 4; hop++) {
    const response = await fetch(current, { redirect: 'manual', signal: AbortSignal.timeout(20000) })
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location')
      if (response.body) await response.body.cancel()
      if (!location) throw httpError(502, 'Não consegui baixar a lista.')
      current = publicM3uUrl(new URL(location, current).href, allowLoopback)
      continue
    }
    if (!response.ok) throw httpError(502, 'Não consegui baixar a lista.')
    const raw = await response.text()
    if (raw.length > 5_000_000) throw httpError(413, 'Arquivo grande demais.')
    return raw
  }
  throw httpError(502, 'Não consegui baixar a lista.')
}

function safeTvFile(pathname) {
  const rel = pathname.slice('/tv/'.length)
  const file = path.resolve(tvRoot, rel || 'index.html')
  const rootWithSep = tvRoot.endsWith(path.sep) ? tvRoot : tvRoot + path.sep
  if (file !== tvRoot && !file.startsWith(rootWithSep)) return null
  return rel ? file : path.join(tvRoot, 'index.html')
}

export async function startServer(options) {
  const dataDir = options.dataDir
  const store = await openStore(dataDir, {
    adminUser: options.adminUser,
    adminPassword: options.adminPassword
  })
  const attempts = new Map()
  const pulls = new Map()

  function allowPull(ip) {
    const now = Date.now()
    const row = pulls.get(ip)
    if (!row || row.reset <= now) {
      pulls.set(ip, { count: 1, reset: now + 15 * 60 * 1000 })
      return true
    }
    if (row.count >= 30) return false
    row.count += 1
    return true
  }

  function rateLimit(ip) {
    const now = Date.now()
    const row = attempts.get(ip)
    if (row && row.reset > now && row.fails >= 8) return false
    return true
  }

  function markFail(ip) {
    const now = Date.now()
    const row = attempts.get(ip)
    if (!row || row.reset <= now) attempts.set(ip, { fails: 1, reset: now + 15 * 60 * 1000 })
    else row.fails += 1
  }

  function markOk(ip) {
    attempts.delete(ip)
  }

  async function requireAdmin(req) {
    const user = store.userForToken(bearer(req))
    if (!user) throw httpError(401, 'Entre com o usuário admin.')
    if (user.role !== 'admin' || !isLoopback(req.socket.remoteAddress)) {
      throw httpError(403, 'O admin só abre neste computador.')
    }
    return user
  }

  async function refreshFromUrl() {
    const info = store.playlistInfo()
    if (info.sourceType !== 'url' || !info.sourceUrl) {
      throw httpError(400, 'Não há link de lista para atualizar.')
    }
    const raw = await fetchPlaylist(info.sourceUrl)
    const count = await store.setPlaylist(raw, 'url', info.sourceUrl)
    return count
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', 'http://localhost')
      const pathname = decodeURIComponent(url.pathname)
      const method = req.method || 'GET'

      if (method === 'OPTIONS' && pathname.startsWith('/api/')) {
        send(res, 204, {})
        return
      }

      if (method === 'GET' && (pathname === '/' || pathname === '/tv')) {
        res.writeHead(302, { Location: '/tv/' })
        res.end()
        return
      }

      if (method === 'GET' && (pathname === '/admin' || pathname === '/admin/')) {
        if (!isLoopback(req.socket.remoteAddress)) {
          send(res, 403, { error: 'O admin só abre neste computador.' })
          return
        }
        sendFile(res, adminFile, await readFile(adminFile))
        return
      }

      if (method === 'GET' && (pathname === '/tv/' || pathname.startsWith('/tv/'))) {
        const file = safeTvFile(pathname === '/tv/' ? '/tv/' : pathname)
        if (!file) {
          send(res, 403, { error: 'Caminho inválido.' })
          return
        }
        try {
          sendFile(res, file, await readFile(file))
        } catch (error) {
          if (error.code === 'ENOENT') send(res, 404, { error: 'Não encontrado.' })
          else throw error
        }
        return
      }

      if (method === 'GET' && pathname === '/api/health') {
        send(res, 200, { ok: true, name: 'Reprodutor' })
        return
      }

      if (method === 'POST' && pathname === '/api/login') {
        const ip = req.socket.remoteAddress || ''
        if (!rateLimit(ip)) {
          send(res, 429, { error: 'Muitas tentativas. Espere um pouco.' })
          return
        }
        const body = JSON.parse((await readBody(req, 64_000)).toString('utf8') || '{}')
        const session = await store.login(String(body.username || '').trim(), String(body.password || ''))
        if (!session) {
          markFail(ip)
          send(res, 401, { error: 'Usuário ou senha incorretos.' })
          return
        }
        markOk(ip)
        send(res, 200, session)
        return
      }

      if (method === 'POST' && pathname === '/api/m3u') {
        const ip = req.socket.remoteAddress || ''
        if (!allowPull(ip)) {
          send(res, 429, { error: 'Muitas tentativas. Espere um pouco.' })
          return
        }
        const body = JSON.parse((await readBody(req, 64_000)).toString('utf8') || '{}')
        const raw = await fetchM3uText(String(body.url || ''), isLoopback(ip))
        const count = parseM3U(raw).length
        if (!count) {
          send(res, 400, { error: 'A lista não tem endereços http.' })
          return
        }
        send(res, 200, { ok: true, raw, channelCount: count })
        return
      }

      if (method === 'GET' && pathname === '/api/playlist') {
        const user = store.userForToken(bearer(req))
        if (!user) {
          send(res, 401, { error: 'Entre de novo.' })
          return
        }
        const info = store.playlistInfo()
        const catalog = store.catalog()
        send(res, 200, { updatedAt: info.updatedAt, groups: store.groups(), ...catalog })
        return
      }

      if (pathname.startsWith('/api/admin/')) {
        const admin = await requireAdmin(req)
        if (method === 'GET' && pathname === '/api/admin/status') {
          const info = store.playlistInfo()
          const address = server.address()
          send(res, 200, {
            playlist: info,
            channelCount: store.channelCount(),
            users: store.listUsers(),
            tvUrls: lanTvUrls(address && address.port ? address.port : options.port)
          })
          return
        }
        if (method === 'POST' && pathname === '/api/admin/access') {
          const body = JSON.parse((await readBody(req, 64_000)).toString('utf8') || '{}')
          await store.setAccess(body)
          send(res, 200, { ok: true, playlist: store.playlistInfo() })
          return
        }
        if (method === 'POST' && pathname === '/api/admin/playlist/refresh') {
          const count = await refreshFromUrl()
          send(res, 200, { ok: true, channelCount: count })
          return
        }
        if (method === 'POST' && pathname === '/api/admin/playlist') {
          const type = String(req.headers['content-type'] || '')
          if (type.includes('application/json')) {
            const body = JSON.parse((await readBody(req, 64_000)).toString('utf8') || '{}')
            const raw = await fetchPlaylist(String(body.url || ''))
            const count = await store.setPlaylist(raw, 'url', String(body.url || '').trim())
            send(res, 200, { ok: true, channelCount: count })
            return
          }
          const raw = (await readBody(req, 5_000_000)).toString('utf8')
          const count = await store.setPlaylist(raw, 'file', '')
          send(res, 200, { ok: true, channelCount: count })
          return
        }
        if (method === 'POST' && pathname === '/api/admin/users') {
          const body = JSON.parse((await readBody(req, 64_000)).toString('utf8') || '{}')
          await store.upsertUser(body.username, body.password, body.role)
          send(res, 200, { ok: true, users: store.listUsers() })
          return
        }
        const userPath = pathname.match(/^\/api\/admin\/users\/([^/]+)$/)
        if (method === 'DELETE' && userPath) {
          await store.deleteUser(userPath[1], admin.username)
          send(res, 200, { ok: true, users: store.listUsers() })
          return
        }
        send(res, 404, { error: 'Não encontrado.' })
        return
      }

      send(res, 404, { error: 'Não encontrado.' })
    } catch (error) {
      if (error instanceof SyntaxError) {
        send(res, 400, { error: 'JSON inválido.' })
        return
      }
      const status = error.status || 500
      if (status === 500) console.error(error)
      send(res, status, { error: status === 500 ? 'Erro interno.' : error.message })
    }
  })

  let playlistWarning = null
  const playlistUrl = String(options.playlistUrl || '').trim()
  if (playlistUrl && store.playlistInfo().sourceType === 'empty') {
    try {
      const raw = await fetchPlaylist(playlistUrl)
      await store.setPlaylist(raw, 'url', playlistUrl)
    } catch (error) {
      playlistWarning = error.message
    }
  }

  await new Promise((resolve) => {
    server.listen(options.port, options.host, resolve)
  })

  if (store.playlistInfo().sourceType === 'url') {
    refreshFromUrl().catch((error) => console.error('Lista:', error.message))
    const timer = setInterval(() => {
      refreshFromUrl().catch((error) => console.error('Lista:', error.message))
    }, 30 * 60 * 1000)
    timer.unref?.()
  }

  return { server, store, playlistWarning }
}

async function main() {
  const fileEnv = await loadEnv(path.join(repoRoot, '.env'))
  const env = { ...fileEnv, ...process.env }
  const port = Number(env.PORT || 8787)
  const { server, store, playlistWarning } = await startServer({
    port,
    host: '0.0.0.0',
    dataDir: path.join(repoRoot, 'server', 'data'),
    adminUser: env.ADMIN_USER || 'admin',
    adminPassword: env.ADMIN_PASSWORD || '',
    playlistUrl: env.PLAYLIST_URL || ''
  })
  if (playlistWarning) console.error('Lista:', playlistWarning)
  const address = server.address()
  const realPort = address && address.port ? address.port : port
  console.log('Reprodutor no ar.')
  console.log('Neste PC: http://127.0.0.1:' + realPort + '/admin')
  const tvs = lanTvUrls(realPort)
  if (tvs.length) {
    console.log('Na TV, abra:')
    for (const item of tvs) console.log('  ' + item)
  } else {
    console.log('Na TV, abra http://IP-DESTE-PC:' + realPort + '/tv/')
  }
  if (store.createdAdmin) {
    console.log('Usuário admin: ' + store.createdAdmin.username)
    if (store.createdAdmin.generated) console.log('Senha inicial: ' + store.createdAdmin.password)
  }
}

const isMain = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url
if (isMain) {
  main().catch((error) => {
    console.error(error)
    process.exit(1)
  })
}
