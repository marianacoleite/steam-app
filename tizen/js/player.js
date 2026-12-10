var ReprodutorPlayer = (function () {
  var video = null
  var usingAv = false
  var active = false
  var avRate = 1
  var endedHandler = null
  var readyHandler = null
  var htmlRates = [1, 1.25, 1.5, 2]
  var avRates = [1, 2, 4]

  function rootEl() {
    return document.getElementById('player')
  }

  function ensureVideo() {
    var root = rootEl()
    if (!root) return null
    if (!video) {
      video = document.createElement('video')
      video.setAttribute('playsinline', 'playsinline')
    }
    if (video.parentNode !== root) root.insertBefore(video, root.firstChild)
    return video
  }

  function stopAv() {
    if (!window.webapis || !webapis.avplay) return
    try { webapis.avplay.stop() } catch (error) {}
    try { webapis.avplay.close() } catch (error) {}
    usingAv = false
    avRate = 1
  }

  function stopHtml() {
    if (!video) return
    video.onerror = null
    video.onended = null
    video.onloadedmetadata = null
    video.ondurationchange = null
    video.pause()
    video.removeAttribute('src')
    try { video.load() } catch (error) {}
  }

  function stop() {
    active = false
    stopAv()
    stopHtml()
  }

  function fireReady() {
    if (readyHandler) readyHandler()
  }

  function fireEnded() {
    if (!active) return
    active = false
    if (endedHandler) endedHandler()
  }

  function playHtml(url) {
    var node = ensureVideo()
    node.style.display = 'block'
    stopAv()
    return new Promise(function (resolve, reject) {
      node.onerror = function () { reject(new Error('Não foi possível reproduzir este endereço.')) }
      node.onended = function () { fireEnded() }
      node.onloadedmetadata = function () { fireReady() }
      node.ondurationchange = function () { fireReady() }
      node.playbackRate = 1
      node.src = url
      var started = node.play()
      if (started && started.then) {
        started.then(function () {
          active = true
          fireReady()
          resolve()
        }, reject)
      } else {
        active = true
        fireReady()
        resolve()
      }
    })
  }

  function playAv(url) {
    var node = ensureVideo()
    node.style.display = 'none'
    stopHtml()
    avRate = 1
    webapis.avplay.open(url)
    webapis.avplay.setDisplayRect(0, 0, window.innerWidth, window.innerHeight)
    usingAv = true
    return new Promise(function (resolve, reject) {
      webapis.avplay.setListener({
        onbufferingcomplete: function () {
          fireReady()
          resolve()
        },
        onstreamcompleted: function () { fireEnded() },
        onerror: function () { reject(new Error('Não foi possível reproduzir este endereço.')) }
      })
      webapis.avplay.prepareAsync(function () {
        webapis.avplay.play()
        active = true
        fireReady()
        resolve()
      }, function () {
        reject(new Error('Não foi possível reproduzir este endereço.'))
      })
    })
  }

  function duration() {
    if (usingAv && window.webapis && webapis.avplay) {
      try {
        var ms = webapis.avplay.getDuration()
        if (!ms || ms < 0 || !isFinite(ms)) return 0
        return ms / 1000
      } catch (error) {
        return 0
      }
    }
    if (!video) return 0
    var value = video.duration
    if (!value || value < 0 || !isFinite(value)) return 0
    return value
  }

  function rates() {
    return usingAv ? avRates : htmlRates
  }

  function rate() {
    if (usingAv) return avRate
    if (video && video.playbackRate) return video.playbackRate
    return 1
  }

  function seek(seconds) {
    var total = duration()
    if (!total) return false
    if (usingAv && window.webapis && webapis.avplay) {
      var current = 0
      try { current = webapis.avplay.getCurrentTime() || 0 } catch (error) { current = 0 }
      var target = current + seconds * 1000
      var max = total * 1000 - 500
      if (target > max) target = max
      if (target < 0) target = 0
      try {
        webapis.avplay.seekTo(target, function () {}, function () {})
        return true
      } catch (error) {
        try {
          webapis.avplay.seekTo(target)
          return true
        } catch (again) {
          return false
        }
      }
    }
    if (!video) return false
    var next = video.currentTime + seconds
    var limit = total - 0.5
    if (next > limit) next = limit
    if (next < 0) next = 0
    video.currentTime = next
    return true
  }

  function setRate(value) {
    if (!duration()) return false
    if (usingAv && window.webapis && webapis.avplay) {
      try {
        webapis.avplay.setSpeed(value)
        avRate = value
        return true
      } catch (error) {
        return false
      }
    }
    if (!video) return false
    video.playbackRate = value
    return true
  }

  function cycleRate() {
    if (!duration()) return 0
    var list = rates()
    var current = rate()
    var index = 0
    var i
    for (i = 0; i < list.length; i++) {
      if (Math.abs(list[i] - current) < 0.01) {
        index = i
        break
      }
    }
    var next = list[(index + 1) % list.length]
    if (!setRate(next)) return 0
    return next
  }

  return {
    stop: stop,
    duration: duration,
    rate: rate,
    seek: seek,
    cycleRate: cycleRate,
    onEnded: function (handler) { endedHandler = handler },
    onReady: function (handler) { readyHandler = handler },
    toggle: function () {
      if (usingAv && window.webapis && webapis.avplay) {
        try {
          if (webapis.avplay.getState && webapis.avplay.getState() === 'PLAYING') webapis.avplay.pause()
          else webapis.avplay.play()
        } catch (error) {}
        return
      }
      if (!video) return
      if (video.paused) video.play()
      else video.pause()
    },
    play: function (url) {
      stop()
      if (window.webapis && webapis.avplay) {
        try {
          return playAv(url).catch(function () {
            stopAv()
            return playHtml(url)
          })
        } catch (error) {
          stopAv()
        }
      }
      return playHtml(url)
    }
  }
})()
