# Acesso fora de casa

Em casa, a TV abre o endereço que o admin mostra, por exemplo `http://192.168.0.10:8787/tv/`.

Na viagem, e na TV do primo em outro estado, o computador continua sendo o servidor. O vídeo sai do endereço que está na lista direto para a TV. O computador só entrega a lista para quem tem login.

1. Instale a Tailscale no computador de casa e entre na sua conta.
2. No terminal desse computador, rode `tailscale funnel 8787`.
3. A Tailscale mostra um endereço `https://...`. Esse é o endereço do servidor.
4. Na TV, no app ou no navegador, use esse endereço https, o usuário e a senha.
5. Para o primo, crie um usuário de assistir no admin. Quando quiser cortar o acesso, apague esse usuário.

Não é preciso abrir porta no roteador. Um endereço da lista que só existe na rede de casa toca na sua TV e não chega na TV do primo, porque a TV fala direto com esse endereço.
