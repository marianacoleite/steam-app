import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { startServer } from '../src/index.js'

const playlist = `#EXTM3U
#EXTINF:-1 group-title="Canais",Noticias
https://exemplo.test/a.m3u8
#EXTINF:-1 group-title="Filmes",Filme
https://exemplo.test/b.mp4
#EXTINF:-1 group-title="Séries",Episodio
https://exemplo.test/c.mp4
`

async function boot(playlistUrl) {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), 'reprodutor-'))
  const { server } = await startServer({
    port: 0,
    host: '127.0.0.1',
    dataDir,
    adminUser: 'admin',
    adminPassword: 'senha-admin',
    playlistUrl: playlistUrl || ''
  })
  const port = server.address().port
  const base = 'http://127.0.0.1:' + port
  return {
    base,
    dataDir,
    close: async () => {
      await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())))
      await rm(dataDir, { recursive: true, force: true })
    }
  }
}

async function login(base, username, password) {
  const response = await fetch(base + '/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  })
  const body = await response.json()
  return { status: response.status, body }
}

test('login, lista e admin local', async () => {
  const app = await boot()
  try {
    const health = await fetch(app.base + '/api/health')
    assert.equal((await health.json()).name, 'Reprodutor')

    const bad = await login(app.base, 'admin', 'errada')
    assert.equal(bad.status, 401)

    const session = await login(app.base, 'admin', 'senha-admin')
    assert.equal(session.status, 200)
    const token = session.body.token

    const empty = await fetch(app.base + '/api/playlist', { headers: { Authorization: 'Bearer ' + token } })
    assert.equal(empty.status, 200)
    assert.deepEqual((await empty.json()).live, [])

    const saved = await fetch(app.base + '/api/admin/playlist', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'text/plain' },
      body: playlist
    })
    assert.equal(saved.status, 200)
    assert.equal((await saved.json()).channelCount, 3)

    const listed = await fetch(app.base + '/api/playlist', { headers: { Authorization: 'Bearer ' + token } })
    const catalog = await listed.json()
    assert.equal(catalog.live[0].name, 'Noticias')
    assert.equal(catalog.movies[0].name, 'Filme')
    assert.equal(catalog.series[0].name, 'Episodio')
    assert.equal(catalog.lists[0].name, 'Lista')
    assert.equal(catalog.groups[0].name, 'Canais')
    assert.equal(catalog.groups[0].channels[0].logo, '')
    assert.equal(catalog.groups[1].channels[0].name, 'Filme')

    const access = await fetch(app.base + '/api/admin/access', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Casa', mac: 'AA:BB:CC:DD:EE:FF', password: 'segredo' })
    })
    assert.equal(access.status, 200)
    const again = await fetch(app.base + '/api/playlist', { headers: { Authorization: 'Bearer ' + token } })
    const savedList = (await again.json()).lists[0]
    assert.equal(savedList.mac, 'AA:BB:CC:DD:EE:FF')
    assert.equal(savedList.password, 'segredo')

    const cousin = await fetch(app.base + '/api/admin/users', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'primo', password: 'senha-primo', role: 'viewer' })
    })
    assert.equal(cousin.status, 200)

    const primo = await login(app.base, 'primo', 'senha-primo')
    const denied = await fetch(app.base + '/api/admin/status', {
      headers: { Authorization: 'Bearer ' + primo.body.token }
    })
    assert.equal(denied.status, 403)

    const tv = await fetch(app.base + '/tv/')
    assert.equal(tv.status, 200)
    const html = await tv.text()
    assert.match(html, /Reprodutor/)

    const root = await fetch(app.base + '/', { redirect: 'manual' })
    assert.equal(root.status, 302)
    assert.equal(root.headers.get('location'), '/tv/')
  } finally {
    await app.close()
  }
})

test('a tela da TV existe no pacote Samsung', async () => {
  const html = await readFile(new URL('../../tizen/index.html', import.meta.url), 'utf8')
  const player = await readFile(new URL('../../tizen/js/player.js', import.meta.url), 'utf8')
  const android = await readFile(new URL('../../android/app/src/main/java/com/casa/reprodutor/PlayerActivity.kt', import.meta.url), 'utf8')
  const gradle = await readFile(new URL('../../android/app/build.gradle.kts', import.meta.url), 'utf8')
  const tizenApi = await readFile(new URL('../../tizen/js/api.js', import.meta.url), 'utf8')
  const androidApi = await readFile(new URL('../../android/app/src/main/java/com/casa/reprodutor/Api.kt', import.meta.url), 'utf8')
  assert.match(html, /js\/app.js/)
  assert.match(player, /avplay/)
  assert.match(player, /node\.src = url/)
  assert.match(android, /APPLICATION_M3U8/)
  assert.match(android, /VIDEO_MP2T/)
  assert.match(gradle, /media3-exoplayer-hls/)
  assert.match(gradle, /media3-extractor/)
  assert.match(tizenApi, /\/api\/playlist/)
  assert.match(tizenApi, /\/api\/m3u/)
  assert.match(androidApi, /\/api\/playlist/)
  const appJs = await readFile(new URL('../../tizen/js/app.js', import.meta.url), 'utf8')
  assert.match(appJs, /renderMenu/)
  assert.match(appJs, /Adicionar/)
  assert.doesNotMatch(appJs, /renderLogin/)
})

test('a TV baixa a lista M3U pelo endereço', async () => {
  const sample = '#EXTM3U\n#EXTINF:-1 group-title="Casa",Canal\nhttps://exemplo.test/ao-vivo.m3u8\n'
  const source = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/vnd.apple.mpegurl' })
    res.end(sample)
  })
  await new Promise((resolve) => source.listen(0, '127.0.0.1', resolve))
  const sourcePort = source.address().port
  const app = await boot()
  try {
    const loaded = await fetch(app.base + '/api/m3u', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'http://127.0.0.1:' + sourcePort + '/lista.m3u' })
    })
    const body = await loaded.json()
    assert.equal(loaded.status, 200)
    assert.equal(body.channelCount, 1)
    assert.match(body.raw, /ao-vivo\.m3u8/)

    const blocked = await fetch(app.base + '/api/m3u', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'http://169.254.169.254/latest' })
    })
    assert.equal(blocked.status, 400)
  } finally {
    source.close()
    await app.close()
  }
})

test('PLAYLIST_URL carrega a lista na subida', async () => {
  const sample = '#EXTM3U\n#EXTINF:-1 group-title="Casa",Canal\nhttps://exemplo.test/ao-vivo.m3u8\n'
  const source = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/vnd.apple.mpegurl' })
    res.end(sample)
  })
  await new Promise((resolve) => source.listen(0, '127.0.0.1', resolve))
  const sourcePort = source.address().port
  const app = await boot('http://127.0.0.1:' + sourcePort + '/lista.m3u')
  try {
    const session = await login(app.base, 'admin', 'senha-admin')
    const listed = await fetch(app.base + '/api/playlist', {
      headers: { Authorization: 'Bearer ' + session.body.token }
    })
    const body = await listed.json()
    assert.equal(body.groups[0].channels[0].name, 'Canal')
    assert.match(body.groups[0].channels[0].url, /\.m3u8$/)
    assert.equal(body.live[0].url, body.groups[0].channels[0].url)
  } finally {
    await app.close()
    await new Promise((resolve, reject) => source.close((error) => (error ? reject(error) : resolve())))
  }
})
