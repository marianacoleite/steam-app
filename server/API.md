# API

O servidor só entrega a lista para quem entrou. Ele não vende canal nem conteúdo. Os apps da Samsung e da Android TV usam os mesmos endereços.

## Público

- `GET /api/health` → `{ "ok": true, "name": "Reprodutor" }`
- `POST /api/login` com `{ "username", "password" }` → `{ "token", "username", "role" }`
- `GET /api/playlist` com `Authorization: Bearer TOKEN`

A resposta traz:

- `groups`: grupos do `group-title`, cada um com `name` e `channels` (`id`, `name`, `logo`, `url`)
- `live`, `movies` e `series`: os mesmos itens separados pelo nome do grupo
- `lists`: nome da lista guardada no servidor, quando existir
- `updatedAt`

## Admin

Só responde neste computador, com token de admin.

- `GET /api/admin/status`
- `POST /api/admin/playlist` com JSON `{ "url" }` ou com o texto do arquivo M3U
- `POST /api/admin/playlist/refresh`
- `POST /api/admin/users` com `{ "username", "password", "role" }` (`viewer` ou `admin`)
- `DELETE /api/admin/users/:username`

Se `PLAYLIST_URL` estiver no `.env` e ainda não houver lista salva, o servidor baixa essa lista ao iniciar e passa a atualizá-la.

A TV usa `GET /tv/`. O admin usa `GET /admin`.
