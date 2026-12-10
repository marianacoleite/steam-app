import os from 'node:os'

export function isLoopback(address) {
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1'
}

export function lanTvUrls(port) {
  const urls = []
  const nets = os.networkInterfaces()
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      const v4 = net.family === 'IPv4' || net.family === 4
      if (v4 && !net.internal) urls.push('http://' + net.address + ':' + port + '/tv/')
    }
  }
  return urls
}
