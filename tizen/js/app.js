var ReprodutorApp = (function () {
  var DISCLAIMER = 'Software reprodutor de mídia. Não vendemos listas, canais nem conteúdo.'
  var screen = 'home'
  var zone = 'side'
  var sideIndex = 0
  var railIndex = 0
  var cardIndex = 0
  var formIndex = 0
  var nav = [
    { id: 'home', label: 'Início', icon: 'home' },
    { id: 'live', label: 'Ao vivo', icon: 'live' },
    { id: 'movies', label: 'Filmes', icon: 'movies' },
    { id: 'series', label: 'Séries', icon: 'series' },
    { id: 'lista', label: 'Minha lista', icon: 'list' },
    { id: 'settings', label: 'Configurações', icon: 'settings' }
  ]
  var catalog = { live: [], movies: [], series: [] }
  var recent = []
  var listMeta = null
  var viewRails = []
  var viewCards = []
  var draftName = ''
  var draftUrl = ''
  var query = ''
  var message = ''
  var messageOk = false
  var current = null
  var returnScreen = 'home'
  var queue = []
  var queueIndex = -1
  var countdownTimer = null
  var countdownLeft = 0

  function app() { return document.getElementById('app') }

  function read(key) { try { return localStorage.getItem(key) || '' } catch (error) { return '' } }
  function write(key, value) { try { localStorage.setItem(key, value); return true } catch (error) { return false } }

  function base() { return ReprodutorApi.trimBase(read('reprodutor.base') || defaultBase()) }

  function defaultBase() {
    var saved = read('reprodutor.base')
    if (saved) return saved
    if (location.protocol === 'http:' || location.protocol === 'https:') return location.origin
    return ''
  }

  function el(tag, className, text) {
    var node = document.createElement(tag)
    if (className) node.className = className
    if (text != null) node.textContent = text
    return node
  }

  function svgWrap(markup, className) {
    var span = el('span', className || 'ico')
    span.innerHTML = markup
    return span
  }

  function icon(name) {
    var paths = {
      home: '<path d="M4 10.5 12 4l8 6.5V20h-6v-6H10v6H4z"/>',
      live: '<path d="M3 7h13a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1zm16 3.2 4-2.2v9l-4-2.2z"/>',
      movies: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 5v14M17 5v14M3 9h4M17 9h4M3 15h4M17 15h4"/>',
      series: '<rect x="3" y="7" width="13" height="10" rx="1.5"/><path d="M16 10h5v8a1 1 0 0 1-1 1H8"/><path d="M8 4h9a1 1 0 0 1 1 1v2"/>',
      search: '<circle cx="11" cy="11" r="6"/><path d="m16 16 4 4"/>',
      list: '<path d="M7 6h11M7 12h11M7 18h11"/><path d="M4 6h.01M4 12h.01M4 18h.01"/>',
      settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.8 5.8l1.6 1.6M16.6 16.6l1.6 1.6M18.2 5.8l-1.6 1.6M7.4 16.6l-1.6 1.6"/>'
    }
    return svgWrap('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">' + paths[name] + '</svg>')
  }

  function listCount() {
    return catalog.live.length + catalog.movies.length + catalog.series.length
  }

  function navIndex(id) {
    var i
    for (i = 0; i < nav.length; i++) if (nav[i].id === id) return i
    return 0
  }

  function kindLabel(kind) {
    if (kind === 'movies') return 'Filme'
    if (kind === 'series') return 'Série'
    if (kind === 'live') return 'Ao vivo'
    return 'Sua lista'
  }

  function tagItems(list, kind) {
    var out = []
    var i
    for (i = 0; i < list.length; i++) {
      out.push({
        name: list[i].name,
        logo: list[i].logo,
        url: list[i].url,
        group: list[i].group || '',
        kind: kind
      })
    }
    return out
  }

  function itemsOf(kind) {
    if (kind === 'live') return tagItems(catalog.live, 'live')
    if (kind === 'movies') return tagItems(catalog.movies, 'movies')
    if (kind === 'series') return tagItems(catalog.series, 'series')
    return tagItems(catalog.movies, 'movies').concat(tagItems(catalog.series, 'series'), tagItems(catalog.live, 'live'))
  }

  function loadRecent() {
    try { recent = JSON.parse(read('reprodutor.recent') || '[]') } catch (error) { recent = [] }
    if (!Array.isArray(recent)) recent = []
  }

  function saveRecent() {
    write('reprodutor.recent', JSON.stringify(recent))
  }

  function remember(card) {
    if (!card || !card.url || !card.kind) return
    var next = [{
      kind: card.kind,
      name: card.title,
      url: card.url,
      logo: card.logo || '',
      group: card.group || ''
    }]
    var i
    for (i = 0; i < recent.length; i++) {
      if (recent[i].url === card.url) continue
      next.push(recent[i])
      if (next.length >= 48) break
    }
    recent = next
    saveRecent()
  }

  function loadSaved() {
    var raw = read('reprodutor.m3u')
    var channels = ReprodutorM3u.parseM3U(raw)
    catalog = ReprodutorM3u.catalog(channels)
    if (!channels.length) {
      listMeta = null
      return
    }
    listMeta = {
      name: read('reprodutor.m3uName') || 'Lista',
      url: read('reprodutor.m3uUrl')
    }
  }

  function asCard(item, image, kind) {
    var section = kind || item.kind || ''
    return {
      title: item.name,
      meta: item.group || kindLabel(section),
      image: item.logo || image || '',
      logo: item.logo || '',
      url: item.url,
      kind: section,
      group: item.group || '',
      progress: 0
    }
  }

  function collectionItems(kind) {
    var source = itemsOf(kind)
    var q = String(query || '').trim().toLowerCase()
    if (q) {
      var found = []
      var n
      for (n = 0; n < source.length; n++) {
        if (String(source[n].name || '').toLowerCase().indexOf(q) >= 0) found.push(source[n])
      }
      source = found
    }
    var cards = []
    var i
    for (i = 0; i < source.length; i++) cards.push(asCard(source[i], '', source[i].kind))
    return cards
  }

  function recentCards(kind) {
    if (!listCount()) return []
    var known = {}
    var catalogItems = itemsOf(kind)
    var n
    for (n = 0; n < catalogItems.length; n++) known[catalogItems[n].url] = catalogItems[n]
    var cards = []
    var i
    for (i = 0; i < recent.length; i++) {
      var saved = recent[i]
      if (saved.kind !== kind || !known[saved.url]) continue
      var item = known[saved.url]
      cards.push(asCard({
        name: item.name || saved.name,
        logo: item.logo || saved.logo,
        url: saved.url,
        group: item.group || saved.group || ''
      }, '', kind))
      if (cards.length >= 12) break
    }
    return cards
  }

  function homeRails() {
    return [
      { title: 'Séries assistidas recentemente', cards: recentCards('series') },
      { title: 'Filmes assistidos recentemente', cards: recentCards('movies') },
      { title: 'Canais ao vivo assistidos recentemente', cards: recentCards('live') }
    ]
  }

  function railHas(index) {
    return !!(viewRails[index] && viewRails[index].cards.length)
  }

  function nearestRail(from, dir) {
    var i = from
    while (i >= 0 && i < viewRails.length) {
      if (railHas(i)) return i
      i += dir
    }
    return -1
  }

  function focusNow() {
    var nodes = document.querySelectorAll('.focused')
    var i
    for (i = 0; i < nodes.length; i++) nodes[i].classList.remove('focused')
    if (screen === 'player') return
    var target = null
    if (zone === 'side') target = document.querySelector('[data-side="' + sideIndex + '"]')
    else if (zone === 'cards') target = document.querySelector('[data-rail="' + railIndex + '"][data-card="' + cardIndex + '"]')
    else if (zone === 'form') target = document.querySelector('[data-form="' + formIndex + '"]')
    if (target) {
      target.classList.add('focused')
      if (target.focus && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) target.focus()
      if (target.scrollIntoView) target.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
  }

  function buildSide() {
    var side = el('aside', 'side')
    var brand = el('div', 'brand')
    brand.appendChild(svgWrap('<svg viewBox="0 0 24 24"><path fill="currentColor" d="M8 5v14l12-7z"/></svg>', 'brand-mark'))
    brand.appendChild(el('span', '', 'STREAM PLAY'))
    side.appendChild(brand)
    var i
    for (i = 0; i < nav.length; i++) {
      var button = el('button', 'nav-btn' + (nav[i].id === screen ? ' current' : ''))
      button.type = 'button'
      button.setAttribute('data-side', String(i))
      button.appendChild(icon(nav[i].icon))
      button.appendChild(el('span', '', nav[i].label))
      button.addEventListener('click', function (event) {
        sideIndex = Number(event.currentTarget.getAttribute('data-side'))
        zone = 'side'
        openNav()
      })
      side.appendChild(button)
    }
    var profile = el('div', 'profile')
    profile.appendChild(el('span', 'avatar', 'ML'))
    profile.appendChild(el('span', '', 'Mariana'))
    side.appendChild(profile)
    return side
  }

  function mount() {
    if (screen !== 'player') ReprodutorPlayer.stop()
    var root = app()
    root.textContent = ''
    var shell = el('div', 'shell')
    shell.appendChild(buildSide())
    var stage = el('div', 'stage')
    stage.id = 'stage'
    shell.appendChild(stage)
    root.appendChild(shell)
    return stage
  }

  function poster(card, index, rail) {
    var button = el('button', 'poster')
    button.type = 'button'
    button.setAttribute('data-card', String(index))
    button.setAttribute('data-rail', String(rail || 0))
    var frame = el('div', 'frame')
    if (card.image) {
      var img = document.createElement('img')
      img.alt = ''
      img.src = card.image
      img.onerror = function () {
        var mark = el('div', 'fallback', (card.title || '?').charAt(0))
        if (img.parentNode) img.parentNode.replaceChild(mark, img)
      }
      frame.appendChild(img)
    } else {
      frame.appendChild(el('div', 'fallback', (card.title || '?').charAt(0)))
    }
    if (card.progress) {
      var bar = el('div', 'bar')
      var span = document.createElement('span')
      span.style.width = Math.round(card.progress * 100) + '%'
      bar.appendChild(span)
      frame.appendChild(bar)
    }
    button.appendChild(frame)
    var cap = el('div', 'cap')
    cap.appendChild(el('div', 't', card.title))
    cap.appendChild(el('div', 'm', card.meta || ''))
    button.appendChild(cap)
    button.addEventListener('click', function () {
      cardIndex = index
      railIndex = Number(rail || 0)
      zone = 'cards'
      activate()
    })
    return button
  }

  function searching() { return !!String(query || '').trim() }

  function hasSearch() {
    return screen === 'home' || screen === 'live' || screen === 'movies' || screen === 'series'
  }

  function searchField() {
    var placeholders = {
      home: 'Buscar séries, filmes e canais',
      live: 'Buscar canal ao vivo',
      movies: 'Buscar filme',
      series: 'Buscar série'
    }
    var box = el('div', 'search-field')
    box.appendChild(icon('search'))
    var input = document.createElement('input')
    input.id = 'search-box'
    input.type = 'text'
    input.value = query
    input.placeholder = placeholders[screen] || 'Buscar'
    input.autocomplete = 'off'
    input.setAttribute('data-form', '0')
    input.addEventListener('focus', function () { zone = 'form'; formIndex = 0 })
    input.addEventListener('input', onSearchInput)
    box.appendChild(input)
    return box
  }

  function onSearchInput(event) {
    query = event.target.value
    var caret = event.target.selectionStart
    cardIndex = 0
    railIndex = 0
    zone = 'form'
    formIndex = 0
    showCurrent()
    var again = document.getElementById('search-box')
    if (!again) return
    again.focus()
    if (caret != null) {
      try { again.setSelectionRange(caret, caret) } catch (error) {}
    }
  }

  function showCurrent() {
    if (screen === 'home') renderMenu()
    else if (screen === 'live' || screen === 'movies' || screen === 'series') renderCollection(screen)
  }

  function renderMenu() {
    screen = 'home'
    var active = searching()
    viewRails = active ? [] : homeRails()
    viewCards = active ? collectionItems('all') : []
    var stage = mount()
    stage.className = 'stage stage-home'
    var head = el('section', 'home-head')
    head.appendChild(el('p', 'kicker', 'ASSISTIDOS RECENTEMENTE'))
    head.appendChild(el('h1', 'hero-title', 'Início'))
    head.appendChild(el('p', 'synopsis', 'Séries, filmes e canais ao vivo que você assistiu por último.'))
    head.appendChild(searchField())
    stage.appendChild(head)
    if (active) {
      var found = el('section', 'rail')
      found.appendChild(el('h2', '', 'Resultados'))
      if (!viewCards.length) found.appendChild(el('p', 'empty', 'Nenhum título com esse nome.'))
      var grid = el('div', 'grid')
      var r
      for (r = 0; r < viewCards.length; r++) grid.appendChild(poster(viewCards[r], r, 0))
      found.appendChild(grid)
      stage.appendChild(found)
      if (zone === 'cards' && !viewCards.length) zone = 'form'
      if (zone === 'cards' && cardIndex >= viewCards.length) cardIndex = Math.max(0, viewCards.length - 1)
      focusNow()
      return
    }
    var any = false
    var i
    for (i = 0; i < viewRails.length; i++) {
      var model = viewRails[i]
      var rail = el('section', 'rail')
      rail.appendChild(el('h2', '', model.title))
      if (!model.cards.length) {
        rail.appendChild(el('p', 'empty', 'Nada assistido ainda nesta estante.'))
      } else {
        any = true
        var row = el('div', 'cards')
        var n
        for (n = 0; n < model.cards.length; n++) row.appendChild(poster(model.cards[n], n, i))
        rail.appendChild(row)
      }
      stage.appendChild(rail)
    }
    if (!any) {
      stage.appendChild(el('p', 'hint home-hint', listCount()
        ? 'Abra Filmes, Séries ou Ao vivo e comece a reproduzir.'
        : 'Adicione sua lista em Minha lista para começar.'))
    }
    if (zone === 'cards' && !railHas(railIndex)) {
      var fallback = nearestRail(0, 1)
      if (fallback < 0) zone = 'side'
      else railIndex = fallback
    }
    if (zone === 'cards' && cardIndex >= cardCount()) cardIndex = Math.max(0, cardCount() - 1)
    focusNow()
  }

  function renderCollection(kind) {
    screen = kind
    viewCards = collectionItems(kind)
    var stage = mount()
    var rail = el('section', 'rail')
    var titles = { live: 'Ao vivo', movies: 'Filmes', series: 'Séries' }
    var empty = {
      live: 'Nenhum canal ao vivo nesta lista.',
      movies: 'Nenhum filme nesta lista.',
      series: 'Nenhuma série nesta lista.'
    }
    rail.appendChild(el('h1', 'hero-title', titles[kind] || 'Catálogo'))
    rail.appendChild(searchField())
    if (!viewCards.length) {
      rail.appendChild(el('p', 'synopsis', searching()
        ? 'Nenhum título com esse nome.'
        : (listCount() ? empty[kind] : 'Nada nesta estante. Abra Minha lista e adicione o M3U.')))
    }
    var row = el('div', 'grid')
    var i
    for (i = 0; i < viewCards.length; i++) row.appendChild(poster(viewCards[i], i, 0))
    rail.appendChild(row)
    stage.appendChild(rail)
    if (!viewCards.length && zone === 'cards') zone = 'form'
    focusNow()
  }

  function renderLista() {
    screen = 'lista'
    var max = listCount() ? 3 : 2
    if (formIndex > max) formIndex = max
    var stage = mount()
    var panel = el('section', 'panel')
    panel.appendChild(el('h1', '', 'Minha lista'))
    panel.appendChild(el('p', 'synopsis', 'Coloque o nome da playlist e busque o endereço M3U para adicionar.'))
    if (listMeta) panel.appendChild(el('p', 'hint', listMeta.name + ' · ' + listCount() + ' títulos'))
    else panel.appendChild(el('p', 'hint', 'Nenhuma lista nesta TV.'))

    var nameBox = el('label')
    nameBox.appendChild(el('span', '', 'Nome da playlist'))
    var name = document.createElement('input')
    name.id = 'list-name'
    name.type = 'text'
    name.value = draftName
    name.autocomplete = 'off'
    name.setAttribute('data-form', '0')
    nameBox.appendChild(name)
    panel.appendChild(nameBox)

    var urlBox = el('label')
    urlBox.appendChild(el('span', '', 'Buscar endereço M3U'))
    var url = document.createElement('input')
    url.id = 'list-url'
    url.type = 'text'
    url.value = draftUrl
    url.placeholder = 'http://'
    url.autocomplete = 'off'
    url.setAttribute('data-form', '1')
    urlBox.appendChild(url)
    panel.appendChild(urlBox)

    var actions = el('div', 'actions')
    var add = el('button', 'btn-play', 'Adicionar')
    add.type = 'button'
    add.setAttribute('data-form', '2')
    add.addEventListener('click', function () { formIndex = 2; zone = 'form'; addList() })
    actions.appendChild(add)
    if (listCount()) {
      var remove = el('button', 'btn-more', 'Remover')
      remove.type = 'button'
      remove.setAttribute('data-form', '3')
      remove.addEventListener('click', function () { formIndex = 3; zone = 'form'; removeList() })
      actions.appendChild(remove)
    }
    panel.appendChild(actions)
    if (message) panel.appendChild(el('p', 'msg' + (messageOk ? ' ok' : ' err'), message))
    stage.appendChild(panel)
    focusNow()
  }

  function renderSettings() {
    screen = 'settings'
    var stage = mount()
    var panel = el('section', 'panel')
    panel.appendChild(el('h1', '', 'Configurações'))
    panel.appendChild(el('p', 'disclaimer', DISCLAIMER))
    panel.appendChild(el('p', 'synopsis', 'O aplicativo só reproduz a lista M3U que você adiciona em Minha lista. Ele chega vazio, sem canal pronto.'))
    panel.appendChild(el('p', 'hint', 'Setas movem. OK confirma. Voltar retorna ao menu.'))
    stage.appendChild(panel)
    focusNow()
  }

  function rateLabel(value) {
    var text = String(value || 1)
    if (text.indexOf('.') >= 0) text = text.replace('.', ',')
    return text + 'x'
  }

  function clearCountdown() {
    if (countdownTimer) {
      clearInterval(countdownTimer)
      countdownTimer = null
    }
    countdownLeft = 0
    var node = document.getElementById('player-count')
    if (node) node.textContent = ''
  }

  function nextIndex() {
    return ReprodutorM3u.nextItem(queue, queueIndex)
  }

  function canControl() {
    if (!current || current.kind === 'live') return false
    return ReprodutorPlayer.duration() > 0
  }

  function canAdvance() {
    return canControl() && nextIndex() >= 0
  }

  function refreshControls() {
    var vod = canControl()
    var speedBtn = document.getElementById('player-speed')
    var skipBtn = document.getElementById('player-skip')
    var nextBtn = document.getElementById('player-next')
    if (speedBtn) {
      speedBtn.disabled = !vod
      speedBtn.textContent = rateLabel(ReprodutorPlayer.rate())
    }
    if (skipBtn) skipBtn.disabled = !vod
    if (nextBtn) nextBtn.disabled = !canAdvance()
  }

  function skipAhead() {
    if (!canControl()) return
    ReprodutorPlayer.seek(30)
  }

  function cycleSpeed() {
    if (!canControl()) return
    var next = ReprodutorPlayer.cycleRate()
    var speedBtn = document.getElementById('player-speed')
    if (next && speedBtn) speedBtn.textContent = rateLabel(next)
  }

  function showCountdown() {
    var node = document.getElementById('player-count')
    if (node) node.textContent = 'Próximo em ' + countdownLeft + '…'
  }

  function goNext() {
    var index = nextIndex()
    clearCountdown()
    if (index < 0) return
    openQueueItem(index)
  }

  function toggleCountdown() {
    if (countdownTimer) {
      clearCountdown()
      return
    }
    if (!canAdvance()) return
    countdownLeft = 5
    showCountdown()
    countdownTimer = setInterval(function () {
      countdownLeft -= 1
      if (countdownLeft <= 0) {
        goNext()
        return
      }
      showCountdown()
    }, 1000)
  }

  function coverNode(logo, title) {
    var cover = el('div', 'player-cover')
    if (logo) {
      var img = document.createElement('img')
      img.alt = ''
      img.src = logo
      img.onerror = function () {
        var mark = el('div', 'fallback', (title || '?').charAt(0))
        if (img.parentNode) img.parentNode.replaceChild(mark, img)
      }
      cover.appendChild(img)
    } else {
      cover.appendChild(el('div', 'fallback', (title || '?').charAt(0)))
    }
    return cover
  }

  function renderPlayer() {
    screen = 'player'
    clearCountdown()
    var root = app()
    root.textContent = ''
    var stage = el('div', '')
    stage.id = 'player'
    var title = current ? current.title || current.name : 'Reproduzindo'
    var top = el('div', 'overlay top player-top')
    top.appendChild(coverNode(current && current.logo, title))
    var titles = el('div', 'player-titles')
    titles.appendChild(el('h1', '', title))
    titles.appendChild(el('p', 'player-count', ''))
    var count = titles.lastChild
    count.id = 'player-count'
    top.appendChild(titles)
    var bottom = el('div', 'overlay bottom')
    var actions = el('div', 'player-actions')
    var speed = el('button', 'btn-more', '1x')
    speed.type = 'button'
    speed.id = 'player-speed'
    speed.disabled = true
    speed.addEventListener('click', function () { cycleSpeed() })
    var skip = el('button', 'btn-play', '+30 s')
    skip.type = 'button'
    skip.id = 'player-skip'
    skip.disabled = true
    skip.addEventListener('click', function () { skipAhead() })
    var next = el('button', 'btn-more', 'Próximo')
    next.type = 'button'
    next.id = 'player-next'
    next.disabled = true
    next.addEventListener('click', function () { toggleCountdown() })
    actions.appendChild(speed)
    actions.appendChild(skip)
    actions.appendChild(next)
    bottom.appendChild(actions)
    bottom.appendChild(el('p', 'hint', 'Direita adianta 30 s. Cima muda a velocidade. Baixo passa ao próximo em 5 s.'))
    bottom.appendChild(el('p', 'msg' + (messageOk ? ' ok' : ' err'), message))
    stage.appendChild(top)
    stage.appendChild(bottom)
    root.appendChild(stage)
    if (!current || !current.url) return
    ReprodutorPlayer.onEnded(function () {
      if (countdownTimer) return
      toggleCountdown()
    })
    ReprodutorPlayer.onReady(function () { refreshControls() })
    ReprodutorPlayer.play(current.url).then(function () {
      message = ''
      refreshControls()
    }).catch(function (error) {
      message = error.message || 'Não foi possível reproduzir este endereço.'
      messageOk = false
      var node = document.querySelector('#player .msg')
      if (node) {
        node.textContent = message
        node.className = 'msg err'
      }
      refreshControls()
    })
  }

  function showScreen(id) {
    if (id === 'home') renderMenu()
    else if (id === 'live') renderCollection('live')
    else if (id === 'movies') renderCollection('movies')
    else if (id === 'series') renderCollection('series')
    else if (id === 'lista') renderLista()
    else if (id === 'settings') renderSettings()
    else renderMenu()
  }

  function openNav() {
    var item = nav[sideIndex] || nav[0]
    message = ''
    query = ''
    cardIndex = 0
    railIndex = 0
    showScreen(item.id)
  }

  function queueFromScreen() {
    var source = []
    if (screen === 'home' && !searching() && viewRails[railIndex]) source = viewRails[railIndex].cards || []
    else source = viewCards || []
    var copy = []
    var i
    for (i = 0; i < source.length; i++) copy.push(source[i])
    return copy
  }

  function asCurrent(card) {
    return {
      title: card.title,
      name: card.title,
      url: card.url,
      logo: card.logo || card.image || '',
      group: card.group || '',
      kind: card.kind || ''
    }
  }

  function openQueueItem(index) {
    var card = queue[index]
    if (!card || !card.url) return
    queueIndex = index
    remember(card)
    current = asCurrent(card)
    message = ''
    renderPlayer()
  }

  function playCard(card) {
    if (!card || !card.url) {
      message = 'Adicione sua lista M3U para assistir.'
      messageOk = false
      sideIndex = navIndex('lista')
      formIndex = 0
      zone = 'form'
      renderLista()
      return
    }
    var list = queueFromScreen()
    var index = -1
    var i
    for (i = 0; i < list.length; i++) {
      if (list[i] === card) {
        index = i
        break
      }
    }
    if (index < 0) {
      for (i = 0; i < list.length; i++) {
        if (list[i].url === card.url) {
          index = i
          break
        }
      }
    }
    if (index < 0) {
      list = [card]
      index = 0
    }
    queue = list
    queueIndex = index
    remember(card)
    returnScreen = screen === 'player' ? returnScreen : screen
    current = asCurrent(card)
    message = ''
    renderPlayer()
  }

  function applyRaw(raw, name, url) {
    var channels = ReprodutorM3u.parseM3U(raw)
    if (!channels.length) {
      message = 'A lista não tem endereços http.'
      messageOk = false
      renderLista()
      return
    }
    if (!write('reprodutor.m3u', raw) || !write('reprodutor.m3uName', name) || !write('reprodutor.m3uUrl', url || '')) {
      message = 'Essa lista é grande demais para guardar na TV.'
      messageOk = false
      renderLista()
      return
    }
    loadSaved()
    draftName = ''
    draftUrl = ''
    message = 'Lista adicionada.'
    messageOk = true
    formIndex = 0
    renderLista()
  }

  function downloadList(url) {
    var origin = base()
    if (origin) return ReprodutorApi.importM3u(origin, url).then(function (body) { return body.raw || '' })
    return fetch(url).then(function (response) {
      if (!response.ok) throw new Error('Não consegui baixar a lista.')
      return response.text()
    })
  }

  function addList() {
    var nameNode = document.getElementById('list-name')
    var urlNode = document.getElementById('list-url')
    draftName = nameNode ? nameNode.value.trim() : draftName
    draftUrl = urlNode ? urlNode.value.trim() : draftUrl
    if (!draftName) {
      message = 'Informe o nome da playlist.'
      messageOk = false
      renderLista()
      return
    }
    if (!draftUrl) {
      message = 'Busque o endereço M3U da playlist.'
      messageOk = false
      renderLista()
      return
    }
    var url = draftUrl
    var playlistName = draftName
    message = 'Baixando lista…'
    messageOk = true
    renderLista()
    downloadList(url).then(function (raw) {
      applyRaw(raw, playlistName, url)
    }).catch(function (error) {
      message = error.message || 'Não consegui baixar a lista.'
      messageOk = false
      renderLista()
    })
  }

  function removeList() {
    write('reprodutor.m3u', '')
    write('reprodutor.m3uName', '')
    write('reprodutor.m3uUrl', '')
    loadSaved()
    recent = []
    saveRecent()
    draftName = ''
    draftUrl = ''
    message = 'Lista removida.'
    messageOk = true
    formIndex = 0
    renderLista()
  }

  function runSearch() {
    var node = document.getElementById('search-box')
    if (node) query = node.value
    cardIndex = 0
    railIndex = 0
    if (!searching()) {
      if (screen === 'home') {
        var start = nearestRail(0, 1)
        zone = start < 0 ? 'form' : 'cards'
        if (start >= 0) railIndex = start
      } else zone = 'cards'
    } else {
      var kind = screen === 'home' ? 'all' : screen
      zone = collectionItems(kind).length ? 'cards' : 'form'
    }
    showCurrent()
  }

  function selectedCard() {
    if (screen === 'home' && !searching() && viewRails[railIndex]) return viewRails[railIndex].cards[cardIndex]
    return viewCards[cardIndex]
  }

  function activate() {
    if (screen === 'player') {
      if (countdownTimer) {
        clearCountdown()
        return
      }
      ReprodutorPlayer.toggle()
      return
    }
    if (zone === 'side') { openNav(); return }
    if (zone === 'form' && hasSearch()) { runSearch(); return }
    if (zone === 'cards') { playCard(selectedCard()); return }
    if (screen === 'lista') {
      if (formIndex === 3) removeList()
      else addList()
    }
  }

  function cardCount() {
    if (screen === 'home' && !searching()) return railHas(railIndex) ? viewRails[railIndex].cards.length : 0
    return viewCards.length
  }

  function formMax() {
    if (screen === 'lista') return listCount() ? 3 : 2
    return 0
  }

  function move(dx, dy) {
    if (screen === 'player') return
    if (zone === 'side') {
      if (dx > 0) {
        if (hasSearch()) { zone = 'form'; formIndex = 0 }
        else if (screen === 'lista' || screen === 'settings') zone = 'form'
        else if (cardCount()) { zone = 'cards'; railIndex = 0 }
        focusNow()
        return
      }
      sideIndex += dy
      if (sideIndex < 0) sideIndex = 0
      if (sideIndex >= nav.length) sideIndex = nav.length - 1
      focusNow()
      return
    }
    if (zone === 'form') {
      if (dx < 0 && formIndex === 0) { zone = 'side'; focusNow(); return }
      if (hasSearch() && dy > 0) {
        if (screen === 'home' && !searching()) {
          var start = nearestRail(0, 1)
          if (start < 0) return
          zone = 'cards'
          railIndex = start
          cardIndex = 0
        } else if (viewCards.length) {
          zone = 'cards'
          railIndex = 0
          cardIndex = 0
        } else return
        focusNow()
        return
      }
      if (hasSearch()) return
      formIndex += dy
      if (formIndex < 0) formIndex = 0
      if (formIndex > formMax()) formIndex = formMax()
      focusNow()
      return
    }
    if (!cardCount()) { zone = 'side'; focusNow(); return }
    if (dx < 0 && cardIndex === 0) { zone = 'side'; focusNow(); return }
    if (dy && screen === 'home' && !searching()) {
      var next = nearestRail(railIndex + dy, dy)
      if (next < 0) {
        if (dy < 0) { zone = 'form'; formIndex = 0; focusNow() }
        return
      }
      railIndex = next
      if (cardIndex >= cardCount()) cardIndex = cardCount() - 1
      focusNow()
      return
    }
    if (dy && (screen !== 'home' || searching())) {
      if (dy < 0 && cardIndex < 4) { zone = 'form'; formIndex = 0; focusNow(); return }
      cardIndex += dy * 4
      if (cardIndex < 0) cardIndex = 0
      if (cardIndex >= cardCount()) cardIndex = cardCount() - 1
      focusNow()
      return
    }
    cardIndex += dx
    if (cardIndex < 0) cardIndex = 0
    if (cardIndex >= cardCount()) cardIndex = cardCount() - 1
    focusNow()
  }

  function isBack(event) {
    return event.keyCode === 27 || event.keyCode === 461 || event.keyCode === 10009 || event.key === 'Escape' || event.key === 'GoBack' || event.key === 'XF86Back'
  }

  function onKey(event) {
    var key = event.keyCode
    var typing = document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA')
    if (typing && key === 8) return
    if (isBack(event)) {
      event.preventDefault()
      if (screen === 'player') {
        if (countdownTimer) {
          clearCountdown()
          return
        }
        clearCountdown()
        ReprodutorPlayer.onEnded(null)
        ReprodutorPlayer.onReady(null)
        ReprodutorPlayer.stop()
        message = ''
        showScreen(returnScreen)
        return
      }
      if (screen !== 'home') {
        sideIndex = 0
        zone = 'side'
        query = ''
        message = ''
        renderMenu()
        return
      }
      if (searching()) {
        query = ''
        cardIndex = 0
        zone = 'form'
        renderMenu()
        return
      }
      if (zone !== 'side') { zone = 'side'; focusNow() }
      return
    }
    if (key === 38 || key === 40 || key === 37 || key === 39) {
      if (screen === 'player') {
        event.preventDefault()
        if (key === 39) skipAhead()
        if (key === 38) cycleSpeed()
        if (key === 40) toggleCountdown()
        return
      }
      var inSearch = typing && document.activeElement.id === 'search-box'
      if (inSearch && (key === 37 || key === 39)) return
      event.preventDefault()
      if (typing) document.activeElement.blur()
      if (key === 38) move(0, -1)
      if (key === 40) move(0, 1)
      if (key === 37) move(-1, 0)
      if (key === 39) move(1, 0)
      return
    }
    if (key === 13 || key === 23) {
      if (screen === 'lista' && typing && document.activeElement.tagName === 'INPUT') {
        event.preventDefault()
        formIndex = document.activeElement.id === 'list-name' ? 1 : 2
        zone = 'form'
        focusNow()
        return
      }
      if (typing && document.activeElement.id === 'search-box') {
        event.preventDefault()
        runSearch()
        return
      }
      event.preventDefault()
      activate()
    }
  }

  function boot() {
    if (window.tizen && tizen.tvinputdevice && tizen.tvinputdevice.registerKey) {
      ;['ChannelUp', 'ChannelDown', 'MediaPlay', 'MediaPause', 'MediaPlayPause', 'Exit'].forEach(function (name) {
        try { tizen.tvinputdevice.registerKey(name) } catch (error) {}
      })
    }
    document.addEventListener('keydown', onKey)
    if (location.protocol === 'http:' || location.protocol === 'https:') write('reprodutor.base', location.origin)
    loadSaved()
    loadRecent()
    renderMenu()
  }

  return { boot: boot }
})()

ReprodutorApp.boot()
