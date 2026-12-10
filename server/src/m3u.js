import { createHash } from 'node:crypto'

function attr(meta, key) {
  const re = new RegExp(key + '\\s*=\\s*("([^"]*)"|\'([^\']*)\'|([^\\s,]+))', 'i')
  const match = meta.match(re)
  if (!match) return ''
  return (match[2] || match[3] || match[4] || '').trim()
}

export function parseM3U(text) {
  const lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/)
  const channels = []
  let pending = null
  let extGroup = ''

  for (const raw of lines) {
    const line = raw.trim()
    if (!line) continue
    if (line.startsWith('#EXTGRP')) {
      extGroup = line.slice(line.indexOf(':') + 1).trim()
      continue
    }
    if (line.startsWith('#EXTINF')) {
      const comma = line.indexOf(',')
      const meta = comma >= 0 ? line.slice(0, comma) : line
      const fallback = comma >= 0 ? line.slice(comma + 1).trim() : ''
      const name = (attr(meta, 'tvg-name') || fallback || 'Sem nome').slice(0, 120)
      pending = {
        name,
        group: (attr(meta, 'group-title') || extGroup || 'Geral').slice(0, 80),
        logo: attr(meta, 'tvg-logo').slice(0, 2000)
      }
      continue
    }
    if (line.startsWith('#')) continue
    const item = pending || { name: 'Sem nome', group: extGroup || 'Geral', logo: '' }
    pending = null
    if (!/^https?:\/\//i.test(line)) continue
    channels.push({ name: item.name, group: item.group, logo: item.logo, url: line })
  }

  return channels
}

export function sectionFor(group) {
  const value = String(group || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
  if (/(^|[^a-z])(filmes?|movies?|cinema)([^a-z]|$)/.test(value)) return 'movies'
  if (/(^|[^a-z])(series|serie|novelas?)([^a-z]|$)/.test(value)) return 'series'
  return 'live'
}

export function groupChannels(channels) {
  const map = new Map()
  for (const channel of channels) {
    const id = createHash('sha1').update(channel.url).digest('hex').slice(0, 12)
    if (!map.has(channel.group)) map.set(channel.group, [])
    map.get(channel.group).push({
      id,
      name: channel.name,
      logo: channel.logo,
      url: channel.url
    })
  }
  return [...map.entries()].map(([name, items]) => ({ name, channels: items }))
}
