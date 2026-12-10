# Colocar nas lojas

O Reprodutor é software reprodutor de mídia. A ficha das duas lojas leva esta frase:

Software reprodutor de mídia. Não vendemos listas, canais nem conteúdo.

O app publicado não traz lista, canal nem pagamento por conteúdo. Cada TV informa o endereço do servidor de casa.

## Play Store (Android TV e Galaxy Store)

1. Abra a pasta `android` no Android Studio.
2. Gere o Android App Bundle (Build > Generate Signed App Bundle).
3. Crie a conta Google Play e envie o `.aab`.
4. Marque o app como Android TV. O manifesto já tem `LEANBACK_LAUNCHER` e o banner.
5. Envie o banner `docs/loja/banner.png` (320×180) e o ícone `docs/loja/icon.png`.
6. Publique [docs/privacidade.md](privacidade.md). O texto da ficha está em [docs/loja/ficha.md](loja/ficha.md).
7. Preencha a classificação etária. Descreva um reprodutor da lista do próprio usuário.

A mesma build pode ir para a Galaxy Store. A TV Samsung Tizen usa o outro pacote.

## Loja de TV da Samsung

1. Instale o Tizen Studio com a extensão TV.
2. Abra a pasta `tizen`.
3. Crie o certificado de autor e o de distribuidor na sua conta Samsung. Não coloque o certificado neste repositório.
4. Gere o `.wgt` e envie no Samsung Seller Office, perfil TV.
5. Use os mesmos ícones e a mesma frase da ficha.
6. Teste num televisor Samsung de 2018 ou mais novo, ou no emulador de TV.

O controle usa setas, OK e Voltar. A reprodução na TV Samsung usa o AVPlay; no navegador, o vídeo HTML.
