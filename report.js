# Prova em Ordem

Aplicação estática para importar turmas do Excel, sortear alunos entre salas de prova e gerar listas de presença e mapas de sala. O botão **Salvar tudo** reúne o sorteio, as listas e os mapas em um PDF. Os botões **Salvar backup** e **Restaurar backup** trabalham com arquivos JSON.

Quando a aba **Itinerários** é selecionada, a coluna **Itinerário** da planilha aparece nas listas de presença e sob o nome de cada aluno nos mapas. O recurso também se aplica ao PDF. Se a planilha já estava importada em uma versão anterior, importe-a novamente antes de sortear.

## Publicação no GitHub Pages

1. Extraia o ZIP e coloque todos os arquivos e a pasta `vendor/` na raiz do repositório. Mantenha o arquivo oculto `.nojekyll`.
2. Faça commit na branch `main` ou na branch que você deseja publicar.
3. Em **Settings → Pages → Build and deployment**, selecione **Deploy from a branch**.
4. Escolha a branch e a pasta **/ (root)** e clique em **Save**. Quando a publicação terminar, abra o endereço indicado na aba **Pages**.

O site funciona sem instalação de dependências e sem etapa de build. Para testar localmente, sirva a pasta com `python -m http.server 8000` e acesse `http://localhost:8000`.

Os dados da avaliação ficam no navegador por endereço do site. Para levar um sorteio do site atual para a cópia do GitHub Pages, use **Salvar backup** no endereço antigo e **Restaurar backup** no novo.

As licenças das bibliotecas e fontes distribuídas com o site estão na pasta `vendor/`.
