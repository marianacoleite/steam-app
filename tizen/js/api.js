var ReprodutorApi = (function () {
  function trimBase(base) {
    var value = String(base || '').replace(/\s+/g, '')
    while (value.length && value.charAt(value.length - 1) === '/') value = value.slice(0, -1)
    if (value && value.indexOf('http://') !== 0 && value.indexOf('https://') !== 0) value = 'http://' + value
    return value
  }

  function request(base, path, options) {
    return fetch(trimBase(base) + path, options).then(function (response) {
      return response.json().catch(function () { return {} }).then(function (body) {
        if (!response.ok) {
          var error = new Error(body.error || 'Não consegui falar com o servidor.')
          error.status = response.status
          throw error
        }
        return body
      })
    })
  }

  return {
    trimBase: trimBase,
    health: function (base) { return request(base, '/api/health') },
    login: function (base, username, password) {
      return request(base, '/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username, password: password })
      })
    },
    playlist: function (base, token) {
      return request(base, '/api/playlist', { headers: { Authorization: 'Bearer ' + token } })
    },
    importM3u: function (base, url) {
      return request(base, '/api/m3u', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: url })
      })
    }
  }
})()
