(() => {
  'use strict';
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const when = iso => iso ? new Intl.DateTimeFormat('pt-BR', {dateStyle:'short', timeStyle:'short'}).format(new Date(iso)) : '';

  function mount(root, {api, origin = location.origin} = {}) {
    if (!root || !api) return;
    let status = null, freshKey = '', busy = false, message = '';
    const endpoint = origin + '/api/atenda/v1/attendances';

    function draw() {
      if (!status) { root.innerHTML = '<p class="conn-detail" role="status">Consultando a integração…</p>'; return; }
      if (status.forbidden) { root.innerHTML = '<p class="conn-detail">Somente o responsável pela agência pode gerar a chave do Atenda.</p>'; return; }
      const info = status.active
        ? `<p class="conn-detail">Chave ativa <code>${escape(status.keyPreview)}</code> · criada em ${escape(when(status.createdAt))}${status.lastUsedAt ? ' · último uso em ' + escape(when(status.lastUsedAt)) : ' · ainda não usada'}</p>`
        : '<p class="conn-detail">Nenhuma chave ativa. Gere uma chave e cole no Atenda para que as conversas virem atendimentos aqui.</p>';
      const reveal = freshKey ? `<div class="atenda-key-reveal" role="alert">
          <label for="atenda-key-value"><strong>Copie a chave agora.</strong> Por segurança, ela não aparece de novo.</label>
          <div class="atenda-key-row"><input id="atenda-key-value" readonly value="${escape(freshKey)}"><button type="button" class="conn-button" data-atenda="copy">Copiar</button></div>
        </div>` : '';
      const actions = status.active
        ? `<button type="button" class="conn-button" data-atenda="create" ${busy ? 'disabled' : ''}>Gerar nova chave</button><button type="button" class="conn-button" data-atenda="revoke" ${busy ? 'disabled' : ''}>Revogar</button>`
        : `<button type="button" class="conn-button" data-atenda="create" ${busy ? 'disabled' : ''}>Gerar chave</button>`;
      root.innerHTML = `${info}${reveal}<div class="conn-channel-actions">${actions}</div>
        <details class="atenda-how"><summary>Como o Atenda usa a chave</summary>
          <p>O Atenda envia a conversa pronta para cotar para o endereço abaixo, com o cabeçalho <code>Authorization: Bearer &lt;chave&gt;</code>. O TravelPro cria o cliente, se ainda não existir, e abre um atendimento com o pedido.</p>
          <p><code>POST ${escape(endpoint)}</code></p>
          <p>Para testar a chave: <code>GET ${escape(origin)}/api/atenda/v1/ping</code></p>
        </details>
        ${message ? `<p class="conn-detail" role="status">${escape(message)}</p>` : ''}`;
    }

    async function load() {
      try { status = await api.request('/atenda/key'); }
      catch (error) { status = error.status === 403 ? {forbidden:true} : {active:false}; message = error.status === 403 ? '' : error.message; }
      draw();
    }

    root.addEventListener('click', async event => {
      const action = event.target.closest('[data-atenda]')?.dataset.atenda;
      if (!action || busy) return;
      if (action === 'copy') {
        const input = root.querySelector('#atenda-key-value');
        try { await navigator.clipboard.writeText(input.value); message = 'Chave copiada.'; } catch { input.select(); message = 'Selecione e copie a chave.'; }
        draw(); return;
      }
      if (action === 'create' && status.active && !confirm('Gerar uma nova chave desativa a atual. O Atenda precisará da nova chave para continuar enviando atendimentos. Continuar?')) return;
      if (action === 'revoke' && !confirm('Revogar a chave interrompe o envio de atendimentos pelo Atenda até uma nova chave ser gerada. Continuar?')) return;
      busy = true; message = ''; draw();
      try {
        if (action === 'create') { const result = await api.request('/atenda/key', {method:'POST', body:{}}); freshKey = result.key; status = result; }
        if (action === 'revoke') { status = await api.request('/atenda/key', {method:'DELETE', body:{}}); freshKey = ''; message = 'Chave revogada.'; }
      } catch (error) { message = error.message; }
      busy = false; draw();
    });

    draw(); load();
  }

  window.TravelAtenda = Object.freeze({mount});
})();
