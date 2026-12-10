# Reprodutor

Software reprodutor de mídia. Não vendemos listas, canais nem conteúdo.

O computador de casa guarda a sua lista M3U. A TV só reproduz essa lista depois do login. O aplicativo chega vazio: sem canal pronto e sem venda de lista.

## Abrir na TV

1. No computador, copie `.env.example` para `.env` e troque `ADMIN_PASSWORD`.
2. Rode `npm start`.
3. No computador, abra `http://127.0.0.1:8787/admin`, entre com o admin e envie o arquivo `.m3u` ou cole o link da lista.
4. A própria tela do admin mostra o endereço da TV, no formato `http://192.168.x.x:8787/tv/`.
5. Na Smart TV, abra esse endereço no navegador. Dá para usar o controle: setas, OK e Voltar.
6. Crie um usuário para outra pessoa, por exemplo o primo, na mesma tela de admin. Ele instala o app ou abre o endereço e entra com o usuário dele.

A tela em `tizen/` é o app da loja de TV da Samsung e também o que o navegador da TV abre. O app em `android/` é o da Play Store e da Galaxy Store, com ExoPlayer, para Android TV.

## Lojas

O passo a passo de publicação está em [docs/lojas.md](docs/lojas.md). O acesso na viagem e em outro estado está em [docs/acesso.md](docs/acesso.md).

Este computador gera o servidor e a tela agora. O pacote da Play Store pede Android Studio. O pacote da Samsung pede Tizen Studio. Os dois projetos já estão nas pastas `android/` e `tizen/`.
