import assert from 'node:assert/strict'
import test from 'node:test'
import { groupChannels, parseM3U, sectionFor } from '../src/m3u.js'

const sample = `#EXTM3U
#EXTGRP:Filmes
#EXTINF:-1 tvg-name="Um" tvg-logo="http://img/a.png" group-title="Casa",Primeiro
http://exemplo.test/a.m3u8
#EXTINF:-1,Segundo
http://exemplo.test/b.ts
#EXTINF:-1 group-title='Esportes',Jogo
https://exemplo.test/c.mp4
ftp://exemplo.test/nao.mp4
`

test('separa grupos, logo e ignora o que não é http', () => {
  const groups = groupChannels(parseM3U(sample))
  assert.equal(groups.length, 3)
  assert.equal(groups[0].name, 'Casa')
  assert.equal(groups[0].channels[0].name, 'Um')
  assert.equal(groups[0].channels[0].logo, 'http://img/a.png')
  assert.equal(groups[1].name, 'Filmes')
  assert.equal(groups[1].channels[0].name, 'Segundo')
  assert.equal(groups[2].name, 'Esportes')
  assert.equal(groups[2].channels[0].url, 'https://exemplo.test/c.mp4')
  assert.equal(groups[0].channels[0].id.length, 12)
})

test('separa canais ao vivo, filmes e séries', () => {
  assert.equal(sectionFor('Canais'), 'live')
  assert.equal(sectionFor('Filmes'), 'movies')
  assert.equal(sectionFor('Séries'), 'series')
  assert.equal(sectionFor('Novela'), 'series')
})
