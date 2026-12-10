var ReprodutorM3u = (function () {
  function attr(meta, key) {
    var re = new RegExp(key + '\\s*=\\s*("([^"]*)"|\'([^\']*)\'|([^\\s,]+))', 'i')
    var match = String(meta || '').match(re)
    if (!match) return ''
    return (match[2] || match[3] || match[4] || '').trim()
  }

  function parseM3U(text) {
    var lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/)
    var channels = []
    var pending = null
    var extGroup = ''
    var i
    for (i = 0; i < lines.length; i++) {
      var line = lines[i].trim()
      if (!line) continue
      if (line.indexOf('#EXTGRP') === 0) {
        extGroup = line.slice(line.indexOf(':') + 1).trim()
        continue
      }
      if (line.indexOf('#EXTINF') === 0) {
        var comma = line.indexOf(',')
        var meta = comma >= 0 ? line.slice(0, comma) : line
        var fallback = comma >= 0 ? line.slice(comma + 1).trim() : ''
        pending = {
          name: (attr(meta, 'tvg-name') || fallback || 'Sem nome').slice(0, 120),
          group: (attr(meta, 'group-title') || extGroup || 'Geral').slice(0, 80),
          logo: attr(meta, 'tvg-logo').slice(0, 2000)
        }
        continue
      }
      if (line.charAt(0) === '#') continue
      var item = pending || { name: 'Sem nome', group: extGroup || 'Geral', logo: '' }
      pending = null
      if (!/^https?:\/\//i.test(line)) continue
      channels.push({ name: item.name, group: item.group, logo: item.logo, url: line })
    }
    return channels
  }

  function sectionFor(group) {
    var value = String(group || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    if (/(^|[^a-z])(filmes?|movies?|cinema)([^a-z]|$)/.test(value)) return 'movies'
    if (/(^|[^a-z])(series|serie|novelas?)([^a-z]|$)/.test(value)) return 'series'
    return 'live'
  }

  function catalog(channels) {
    var live = []
    var movies = []
    var series = []
    var i
    for (i = 0; i < channels.length; i++) {
      var channel = channels[i]
      var item = { name: channel.name, logo: channel.logo, url: channel.url }
      var section = sectionFor(channel.group)
      if (section === 'movies') movies.push(item)
      else if (section === 'series') series.push(item)
      else live.push(item)
    }
    return { live: live, movies: movies, series: series }
  }

  function nextItem(items, index) {
    if (!items || index < 0 || index >= items.length) return -1
    var group = String((items[index] && items[index].group) || '')
    var i
    for (i = index + 1; i < items.length; i++) {
      if (String(items[i].group || '') === group) return i
    }
    if (index + 1 < items.length) return index + 1
    return -1
  }

  return { parseM3U: parseM3U, catalog: catalog, nextItem: nextItem }
})()

if (typeof module !== 'undefined' && module.exports) module.exports = ReprodutorM3u
