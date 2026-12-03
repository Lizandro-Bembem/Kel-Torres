// iPhone/iPad (principalmente com o app instalado) ignora o atributo "download" e abre o PDF sem saída.
// Lá, o botão abre o menu Compartilhar, que tem "Salvar em Arquivos". Nos demais aparelhos o download é o normal.
(function () {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!ios || !navigator.canShare) return;
  document.querySelectorAll('a[download]').forEach((a) => {
    let file = null;
    // Baixa antes do clique: o Safari só permite share() direto no toque, sem espera.
    fetch(a.href).then((r) => r.ok ? r.blob() : null).then((b) => {
      if (b) file = new File([b], a.href.split('/').pop(), { type: 'application/pdf' });
    }).catch(() => {});
    a.addEventListener('click', (e) => {
      e.preventDefault();
      if (file && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file] }).catch(() => {}); // cancelar o menu não é erro
      } else if (!location.pathname.endsWith('guia.html')) {
        location.href = 'guia.html'; // sem compartilhamento: ao menos abre o leitor, que tem "Voltar ao site"
      }
    });
  });
})();
