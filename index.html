<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="Distribua os alunos de uma planilha Excel entre as salas de aplicação e imprima as listas de presença.">
  <title>Prova em Ordem</title>
  <link rel="icon" href="data:,">
  <link rel="stylesheet" href="style.css">
  <script src="excel.js" defer></script>
  <script src="seating.js" defer></script>
  <script src="vendor/pdfmake.min.js" defer></script>
  <script src="vendor/vfs_fonts.js" defer></script>
  <script src="report.js" defer></script>
  <script src="app.js" defer></script>
</head>
<body>
  <header class="top"><div class="shell top-inner"><a class="brand" href="./"><span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i><i></i></span>Prova em Ordem</a><span class="local">Dados neste navegador</span></div></header>
  <main class="shell">
    <section class="intro">
      <div><h1>Organize todas as<br><em>salas de prova.</em></h1><p>Escolha as salas e as turmas. Um único sorteio distribui os alunos e gera as listas de presença.</p></div>
      <div class="intro-capacity"><strong>7 salas</strong><span>35 lugares por sala</span></div>
    </section>

    <section class="panel import-panel" aria-labelledby="import-title">
      <div><h2 id="import-title">Planilha de alunos</h2><p id="file-summary">Importe um Excel .xlsx com uma aba por turma e uma coluna Nome.</p><p id="skipped" class="muted" hidden></p></div>
      <div class="actions">
        <button type="button" id="choose-file" class="button secondary">Importar Excel</button>
        <button type="button" id="demo" class="link-button">Testar com dados fictícios</button>
        <input type="file" id="file" accept=".xlsx" hidden>
      </div>
    </section>

    <div class="setup">
      <fieldset class="panel choices">
        <legend>Salas de aplicação</legend>
        <div class="chooser-head"><p>Cada sala tem 35 lugares.</p><div class="links"><button type="button" class="link-button" id="all-rooms">Todas</button><button type="button" class="link-button" id="none-rooms">Limpar seleção</button></div></div>
        <div id="room-options" class="options room-options"></div>
      </fieldset>
      <fieldset class="panel choices">
        <legend>Turmas que farão a prova</legend>
        <div class="chooser-head"><p>Selecione as abas da planilha.</p><div class="links"><button type="button" class="link-button" id="all-classes">Todas</button><button type="button" class="link-button" id="none-classes">Limpar seleção</button></div></div>
        <p id="classes-empty" class="empty">Importe a planilha para escolher as turmas.</p>
        <div id="class-options" class="options class-options"></div>
      </fieldset>
    </div>

    <section class="action-bar" aria-label="Capacidade e sorteio">
      <div aria-live="polite" aria-atomic="true"><strong id="capacity-summary"></strong><p id="capacity-detail"></p></div>
      <button type="button" id="draw" class="button primary">Sortear e montar salas</button>
    </section>
    <section class="panel import-panel" aria-label="Salvar e restaurar">
      <div class="actions">
        <button type="button" id="save-all" class="button primary">Salvar tudo</button>
        <button type="button" id="save-backup" class="button secondary">Salvar backup</button>
        <button type="button" id="restore-backup" class="button secondary">Restaurar backup</button>
        <input type="file" id="backup-file" accept=".json,application/json" hidden>
      </div>
    </section>
    <p id="notice" role="status" hidden></p>

    <section class="panel results" id="results" hidden aria-labelledby="results-title">
      <div class="results-head">
        <div><h2 id="results-title" tabindex="-1">Listas de presença</h2><p id="results-summary"></p></div>
        <button type="button" id="print-all" class="button primary">Imprimir todas</button>
      </div>
      <div class="attendance-fields">
        <label class="attendance-field" for="assessment-name">
          Nome da avaliação
          <input id="assessment-name" type="text" maxlength="100" placeholder="Ex.: Avaliação de Matemática">
        </label>
        <label class="attendance-field" for="assessment-date">
          Data da avaliação
          <input id="assessment-date" type="date">
        </label>
      </div>
      <p id="previous-result" class="empty" hidden>As escolhas atuais são diferentes do sorteio salvo abaixo.</p>
      <div id="room-results"></div>
    </section>
    <section class="panel results" id="maps" hidden aria-labelledby="maps-title">
      <div class="results-head">
        <div><h2 id="maps-title">Mapas de sala</h2><p>Alunos da mesma série ficam separados nas carteiras imediatamente vizinhas, na horizontal e na vertical.</p></div>
        <button type="button" id="print-all-maps" class="button secondary">Imprimir todos os mapas</button>
      </div>
      <div class="map-controls">
        <label>Sala<select id="map-room"></select></label>
        <label>Colunas desta sala<select id="map-columns"><option value="4">4</option><option value="5">5</option><option value="6">6</option></select></label>
        <button type="button" id="print-map" class="button primary">Imprimir este mapa</button>
      </div>
      <p id="map-notice" class="empty" role="status" hidden></p>
      <div id="map-preview"></div>
    </section>
  </main>
  <div id="printout" aria-hidden="true"></div>
</body>
</html>
