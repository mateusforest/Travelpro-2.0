(() => {
  'use strict';

  const DAY = 86400000;
  const escape = value => String(value ?? '').replace(/[&<>"']/g, character => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[character]));
  const normalize = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim();
  const list = value => Array.isArray(value) ? value : [];
  const href = (route, id) => '#' + route + (id == null ? '' : '/' + encodeURIComponent(String(id)));
  const closedTrip = trip => /^(concluid|cancelad|encerrad|finalizad|historico|perdid)/.test(normalize(trip.status));
  const confirmedTrip = trip => /^confirmad/.test(normalize(trip.status));
  const closedBudget = budget => /^(aprovad|cancelad|encerrad|concluid|recusad|perdid|convertid)/.test(normalize(budget.status));
  const completedEvent = event => event.completed === true || event.done === true || /^(concluid|cancelad|encerrad|realizad)/.test(normalize(event.status));

  function dateDay(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const [year, month, day] = value.split('-').map(Number);
    const time = Date.UTC(year, month - 1, day);
    const date = new Date(time);
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? time : null;
  }

  function localKey(date) {
    return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
  }

  function clockTime(value) {
    return typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : '';
  }

  function dateText(ctx, value) {
    if (dateDay(value) === null) return 'Data a confirmar';
    if (typeof ctx.dateLabel === 'function') return String(ctx.dateLabel(value));
    return new Date(value + 'T12:00:00').toLocaleDateString('pt-BR', {day:'2-digit', month:'short'});
  }

  function validity(ctx, value, now, today) {
    const day = dateDay(value);
    if (day !== null) return {known:true, expired:day < today, days:(day - today) / DAY, label:dateText(ctx, value), day};
    // Only timestamps with an explicit timezone can establish an exact expiry.
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(value) && dateDay(value.slice(0, 10)) !== null) {
      const stamp = Date.parse(value);
      if (Number.isFinite(stamp)) return {known:true, expired:stamp < now.getTime(), days:(stamp - now.getTime()) / DAY, label:new Date(stamp).toLocaleString('pt-BR', {day:'2-digit', month:'short', hour:'2-digit', minute:'2-digit'}), day:dateDay(localKey(new Date(stamp)))};
    }
    return {known:false, expired:false, days:null, label:value ? 'Validade a conferir' : 'Validade a confirmar', day:null};
  }

  function model(ctx = {}) {
    const state = ctx.state || {};
    const rawNow = typeof ctx.now === 'function' ? ctx.now() : ctx.now;
    const candidate = rawNow === undefined ? new Date() : new Date(rawNow);
    const now = Number.isNaN(candidate.getTime()) ? new Date() : candidate;
    const key = localKey(now), today = dateDay(key);
    const clients = list(state.clients), trips = list(state.trips), budgets = list(state.budgets);
    const active = trips.filter(trip => !closedTrip(trip));
    const activeIds = new Set(active.map(trip => trip.id));
    const tripById = new Map(trips.map(trip => [trip.id, trip]));
    const clientById = new Map(clients.map(client => [client.id, client]));
    const clientName = id => String(clientById.get(id)?.name || 'Cliente não identificado');
    const events = list(state.events).filter(event => !completedEvent(event));
    const eventAt = event => {
      if (dateDay(event.date) === null) return null;
      const time = clockTime(event.time);
      return time ? new Date(event.date + 'T' + time + ':00').getTime() : new Date(event.date + 'T23:59:59').getTime();
    };
    const futureEvents = events.filter(event => eventAt(event) !== null && eventAt(event) >= now.getTime()).sort((a, b) => eventAt(a) - eventAt(b));
    const nextEvent = id => futureEvents.find(event => event.trip === id);
    const previousEvents = events.filter(event => eventAt(event) !== null && eventAt(event) < now.getTime()).sort((a, b) => eventAt(b) - eventAt(a));
    const previousEvent = id => previousEvents.find(event => event.trip === id);
    const openBudgets = budgets.filter(budget => !closedBudget(budget));
    const departures = active.filter(trip => {
      const fulfillment = trip.sales?.fulfillment;
      const confirmed = confirmedTrip(trip) || /^emitid/.test(normalize(trip.status)) || fulfillment?.reservation === 'confirmed' || fulfillment?.emission === 'issued';
      return confirmed && !trip.datesPending && dateDay(trip.start) !== null && dateDay(trip.start) >= today;
    }).sort((a, b) => dateDay(a.start) - dateDay(b.start));
    const priorities = [], noDate = [];

    for (const event of events) {
      if (event.trip && tripById.has(event.trip) && !activeIds.has(event.trip)) continue;
      const day = dateDay(event.date);
      const trip = tripById.get(event.trip);
      const target = trip ? href('viagem', trip.id) : href('agenda');
      const base = {id:'event:' + event.id, kind:'event', title:String(event.title || 'Compromisso'), href:target, icon:'calendar'};
      if (day === null) {
        noDate.push({...base, detail:trip?.title || 'Agenda da agência', badge:event.date ? 'Data a conferir' : 'Sem data', tone:'neutral'});
      } else if (day <= today) {
        const time = clockTime(event.time);
        priorities.push({...base, detail:(day < today ? 'Conferir compromisso de ' : '') + dateText(ctx, event.date) + (time ? ' · ' + time : '') + (trip ? ' · ' + trip.title : ''), badge:day < today ? 'Data passada' : 'Hoje', tone:day < today ? 'warn' : 'neutral', rank:day < today ? 1 : 0, distance:Math.abs(day - today)});
      }
    }

    const followedTrips = new Set();
    for (const budget of openBudgets) {
      const value = validity(ctx, budget.validUntil || budget.valid, now, today);
      const base = {id:'budget:' + budget.id, kind:'budget', title:String(budget.name || 'Proposta'), href:href('orcamento', budget.id), icon:'doc'};
      const urgent = value.known && (value.expired || value.days <= 2);
      // After the proposal is sent, the next move is the agency's: adjust it when
      // the client asked for changes, or ask for an answer after two quiet days.
      if (!urgent && budget.trip && activeIds.has(budget.trip) && !events.some(event => event.trip === budget.trip && dateDay(event.date) !== null)) {
        const status = normalize(budget.status);
        const lastAt = event => list(budget.decisionHistory).filter(item => item?.event === event).map(item => Date.parse(item.at)).filter(Number.isFinite).pop();
        const since = at => Number.isFinite(at) ? Math.max(0, Math.floor((now.getTime() - at) / DAY)) : null;
        const days = n => n === 0 ? 'hoje' : n === 1 ? 'há 1 dia' : 'há ' + n + ' dias';
        if (/^ajuste/.test(status)) {
          const n = since(lastAt('adjustment'));
          priorities.push({...base, id:'followup:' + budget.id, kind:'followup', detail:clientName(budget.client) + ' · Cliente pediu ajuste' + (n === null ? '' : ' ' + days(n)), badge:'Ajuste pedido', tone:'warn', rank:0.5, distance:-(n || 0)});
          followedTrips.add(budget.trip);
        } else if (/^aguardando aprov/.test(status)) {
          const n = since(lastAt('sent') ?? Date.parse(budget.delivery?.at));
          if (n !== null && n >= 2) {
            priorities.push({...base, id:'followup:' + budget.id, kind:'followup', detail:clientName(budget.client) + ' · Enviada ' + days(n) + ', sem resposta registrada', badge:'Cobrar retorno', tone:'neutral', rank:1.5, distance:-n});
            followedTrips.add(budget.trip);
          }
        }
      }
      if (!value.known) {
        noDate.push({...base, detail:clientName(budget.client), badge:value.label, tone:'neutral'});
      } else if (value.expired || value.days <= 2) {
        priorities.push({...base, detail:clientName(budget.client) + ' · Validade registrada: ' + value.label, badge:value.expired ? 'Revalidar cotação' : value.days === 0 ? 'Validade hoje' : 'Validade próxima', tone:value.expired ? 'alert' : 'warn', rank:value.expired ? 0 : 1, distance:Math.abs(value.days * DAY)});
      }
    }

    for (const trip of active) {
      const fulfillment=trip.sales?.fulfillment;
      if(fulfillment?.deadline&&fulfillment.emission!=='issued'){
        const value=validity(ctx,fulfillment.deadline,now,today);
        if(value.known&&(value.expired||value.days<=2))priorities.push({id:'emission:'+trip.id,kind:'emission',title:'Prazo de emissão · '+String(trip.title||'Atendimento'),detail:'Prazo informado: '+value.label,badge:value.expired?'Conferir com a operadora':'Emissão pendente',tone:value.expired?'alert':'warn',href:href('viagem',trip.id),icon:'calendar',rank:-1,distance:Math.abs(value.days*DAY)});
      }
      // A dated, uncompleted event is already actionable, including a past event
      // shown above for review. Do not ask for another contact at the same time.
      const hasRecordedStep = events.some(event => event.trip === trip.id && dateDay(event.date) !== null);
      if (!hasRecordedStep && trip.atenda) priorities.push({id:'atenda:' + trip.id, kind:'atenda', title:String(trip.title || 'Atendimento'), detail:clientName(trip.client) + ' · Pedido recebido pelo Atenda', badge:'Novo do Atenda', tone:'warn', href:href('viagem', trip.id), icon:'users', rank:0.5, distance:0});
      else if (!hasRecordedStep && !followedTrips.has(trip.id)) priorities.push({id:'contact:' + trip.id, kind:'contact', title:String(trip.title || 'Atendimento'), detail:clientName(trip.client), badge:'Definir próximo contato', tone:'neutral', href:href('viagem', trip.id), icon:'users', rank:2, distance:0});
    }
    // A WhatsApp conversation whose last message came from the customer is waiting
    // for the agency. Asking for a person outranks everything else.
    for (const thread of list(state.whatsapp?.threads)) {
      const last = list(thread?.messages).at(-1);
      if (!thread?.id || thread.mode === 'closed' || last?.role !== 'customer') continue;
      const human = thread.mode === 'human';
      const at = Number(thread.lastInbound);
      const minutes = Number.isFinite(at) && at > 0 ? Math.max(0, Math.round((now.getTime() - at) / 60000)) : null;
      const ago = minutes === null ? '' : minutes < 1 ? 'agora' : minutes < 60 ? 'há ' + minutes + ' min' : minutes < 1440 ? 'há ' + Math.round(minutes / 60) + ' h' : 'há ' + Math.round(minutes / 1440) + ' d';
      const text = String(last.text || '').replace(/\s+/g, ' ').trim();
      const quote = text && '“' + (text.length > 80 ? text.slice(0, 79) + '…' : text) + '”';
      priorities.push({id:'whatsapp:' + thread.id, kind:'whatsapp', title:String(thread.name || thread.phone || 'Contato do WhatsApp'), detail:[ago, quote].filter(Boolean).join(' · ') || 'Mensagem recebida', badge:human ? 'Pediu atendente' : 'Aguardando resposta', tone:human ? 'alert' : 'warn', href:href('whatsapp', thread.id), icon:'mail', rank:human ? -0.5 : 0.5, distance:minutes === null ? 0 : -minutes});
    }
    priorities.sort((a, b) => a.rank - b.rank || a.distance - b.distance || a.title.localeCompare(b.title, 'pt-BR'));
    return {now:key, clients, trips, active, openBudgets, departures, allPriorities:priorities, priorities:priorities.slice(0, 6), priorityCount:priorities.length, noDate, noDateCount:noDate.length, clientName, nextEvent, previousEvent};
  }

  const svg = (ctx, name) => typeof ctx.icon === 'function' ? ctx.icon(name) : '';
  const button = (ctx, action, text) => `<button class="ops-button" type="button" data-action="${escape(action)}">${svg(ctx, 'plus')}${escape(text)}</button>`;
  const badge = (text, tone = 'neutral') => `<span class="ops-badge ops-badge-${tone}">${escape(text)}</span>`;
  const heading = (ctx, title, description, action, label) => `<header class="ops-header"><div><span class="ops-eyebrow">SUA AGÊNCIA</span><h1>${escape(title)}</h1><p>${escape(description)}</p></div>${button(ctx, action, label)}</header>`;
  const empty = (title, description, action = '') => `<div class="ops-empty"><strong>${escape(title)}</strong><p>${escape(description)}</p>${action}</div>`;

  function priorityRow(ctx, row) {
    return `<a class="ops-row" href="${escape(row.href)}"><span class="ops-row-icon" aria-hidden="true">${svg(ctx, row.icon)}</span><span class="ops-row-copy"><strong>${escape(row.title)}</strong><span>${escape(row.detail)}</span></span>${badge(row.badge, row.tone)}</a>`;
  }

  function departureRow(view, trip) {
    const date = new Date(trip.start + 'T12:00:00');
    const title = trip.title || trip.destination || 'Viagem';
    const detail = [view.clientName(trip.client), trip.destination !== title && trip.destination].filter(Boolean).join(' · ');
    return `<a class="desk-departure" href="${escape(href('viagem', trip.id))}">
      <time datetime="${escape(trip.start)}" aria-label="${escape(date.toLocaleDateString('pt-BR', {dateStyle:'long'}))}">
        <strong>${date.getDate()}</strong><span>${escape(date.toLocaleDateString('pt-BR', {month:'short'}).replace('.', ''))}</span>
      </time><span class="ops-row-copy"><strong>${escape(title)}</strong><span>${escape(detail)}</span></span>
    </a>`;
  }

  function today(ctx, salesActions = '') {
    const view = model(ctx);
    const date = new Date(view.now + 'T12:00:00').toLocaleDateString('pt-BR', {weekday:'long', day:'numeric', month:'long', year:'numeric'});
    const attention = view.priorities.length
      ? `<div class="ops-list">${view.priorities.map(row => priorityRow(ctx, row)).join('')}</div>`
      : empty('Nenhuma prioridade por agora.', view.active.length ? 'Os próximos compromissos estão na sua agenda.' : 'Abra seu primeiro atendimento para acompanhar o pedido de um cliente.');
    const remaining = view.priorityCount > view.priorities.length
      ? `<button type="button" class="desk-more" data-action="notifications">Ver todas as ${view.priorityCount} prioridades ${svg(ctx, 'arrow')}</button>` : '';
    const undated = view.noDate.length
      ? `<details class="desk-undated"><summary>Datas a confirmar <span>${view.noDateCount}</span></summary><div class="ops-list">${view.noDate.map(row => priorityRow(ctx, row)).join('')}</div></details>` : '';
    const departures = view.departures.length
      ? view.departures.slice(0, 4).map(trip => departureRow(view, trip)).join('')
      : empty('Nenhum embarque informado.', 'A próxima viagem confirmada com data de saída aparece aqui.');
    return `<section class="ops-page today-desk">
      <header class="today-cover">
        <div class="today-cover-copy">
          <time datetime="${escape(view.now)}">${escape(date)}</time>
          <h1>Central da agência</h1>
          ${button(ctx, 'new-attendance', 'Novo atendimento')}
        </div>
        <section class="today-brief" aria-label="Próxima prioridade">
          <h2><span class="today-dot" aria-hidden="true"></span>${view.priorities.length ? 'Dot sugere começar por' : 'Dot conferiu a agenda'}</h2>
          ${view.priorities.length ? `<a href="${escape(view.priorities[0].href)}"><strong>${escape(view.priorities[0].title)}</strong><span>${escape(view.priorities[0].badge)} ${svg(ctx, 'arrow')}</span></a>` : '<a href="#agenda"><strong>Tudo em dia</strong><span>Consultar agenda →</span></a>'}
        </section>
      </header>
      <nav class="today-summary" aria-label="Resumo da operação">
        <a href="#atendimentos"><strong>${view.active.length}</strong><span>Atendimentos ativos</span>${svg(ctx, 'arrow')}</a>
        <a href="#orcamentos"><strong>${view.openBudgets.length}</strong><span>Propostas em aberto</span>${svg(ctx, 'arrow')}</a>
        <a href="#viagens"><strong>${view.departures.length}</strong><span>Próximos embarques</span>${svg(ctx, 'arrow')}</a>
      </nav>
      <div class="desk-grid">
        <section class="desk-panel desk-priorities" aria-labelledby="today-priorities">
          <div class="desk-panel-heading"><h2 id="today-priorities">Prioridades</h2><a href="#agenda">Ver agenda ${svg(ctx, 'arrow')}</a></div>
          ${attention}${remaining}${undated}
        </section>
        <div class="desk-side">${salesActions}
          <section class="desk-panel desk-departures" aria-labelledby="today-departures">
            <div class="desk-panel-heading"><h2 id="today-departures">Próximos embarques</h2><a href="#viagens">Ver viagens ${svg(ctx, 'arrow')}</a></div>${departures}
          </section>
        </div>
      </div>
    </section>`;
  }

  function inboxResults(ctx, query = '', filter = 'all') {
    const view = model(ctx), term = normalize(query), options=ctx.options||{};
    const activeOptions = [
      options.from && 'A partir de ' + dateText(ctx, options.from),
      options.to && 'Até ' + dateText(ctx, options.to),
      options.sort === 'oldest' && 'Mais antigos primeiro'
    ].filter(Boolean);
    const selection = activeOptions.length ? `<p class="queue-selection" aria-label="Filtros aplicados">${escape(activeOptions.join(' · '))}</p>` : '';
    if(options.from&&options.to&&options.from>options.to)return selection+empty('Confira o período.', 'A data final deve ser igual ou posterior à inicial.');
    const rows = view.trips.filter(trip => {
      if((options.from||options.to)&&(!trip.start||(options.from&&(trip.end||trip.start)<options.from)||(options.to&&trip.start>options.to)))return false;
      if (filter === 'commercial' && (closedTrip(trip) || confirmedTrip(trip))) return false;
      if (filter === 'confirmed' && !confirmedTrip(trip)) return false;
      if (filter === 'atenda' && !trip.atenda) return false;
      return normalize([trip.title, trip.destination, view.clientName(trip.client)].join(' ')).includes(term);
    });
    rows.sort((a,b)=>{const at=Date.parse(a.createdAt)||0,bt=Date.parse(b.createdAt)||0;const order=bt-at||view.trips.indexOf(b)-view.trips.indexOf(a);return options.sort==='oldest'?-order:order;});
    if (!rows.length) return selection + (view.trips.length ? empty('Nenhum atendimento encontrado.', 'Tente outro nome, destino ou filtro.') : empty('Nenhum atendimento cadastrado.', 'Abra um atendimento ou organize o pedido a partir de uma conversa.'));
    return selection + `<div class="queue-columns" aria-hidden="true"><span>Atendimento</span><span>Etapa</span><span>Próximo passo</span></div><div class="queue-rows">${rows.map(trip => {
      const upcoming = view.nextEvent(trip.id);
      const event = upcoming || (!closedTrip(trip) ? view.previousEvent(trip.id) : undefined);
      const task = event?.title || (closedTrip(trip) ? 'Atendimento encerrado' : 'Definir próximo contato');
      const time = event ? clockTime(event.time) : '';
      const when = event ? (upcoming ? '' : 'Conferir registro · ') + dateText(ctx, event.date) + (time ? ' · ' + time : '') : '';
      const title = trip.title || 'Atendimento';
      const context = [view.clientName(trip.client), trip.destination || 'Destino a confirmar'];
      if (!trip.datesPending && dateDay(trip.start) !== null) context.push(dateText(ctx, trip.start));
      return `<a class="queue-row" href="${escape(href('viagem', trip.id))}">
        <span class="ops-row-copy"><strong>${escape(title)}${trip.atenda ? ' <span class="ops-source">Atenda</span>' : ''}</strong><span>${escape(context.join(' · '))}</span></span>
        ${badge(trip.status || 'Etapa a definir')}
        <span class="queue-next"><strong>${escape(task)}</strong>${when ? `<span>${escape(when)}</span>` : ''}</span>
        <span class="queue-arrow" aria-hidden="true">${svg(ctx, 'arrow')}</span>
      </a>`;
    }).join('')}</div><p class="queue-count">${rows.length} ${rows.length === 1 ? 'atendimento' : 'atendimentos'}</p>`;
  }

  function inbox(ctx) {
    const filter = ctx.filter || 'all';
    const stages = [['all','Todos'],['commercial','Em negociação'],['confirmed','Confirmados']];
    if (list(ctx.state?.trips).some(trip => trip.atenda)) stages.push(['atenda','Do Atenda']);
    return `<section class="ops-page queue-page">
      <header class="desk-header"><h1>Atendimentos</h1><div class="queue-actions">
        <button type="button" class="queue-intake" data-action="assistant-intake" title="Organizar uma conversa ou print">${svg(ctx, 'clip')}Organizar pedido</button>
        ${button(ctx, 'new-attendance', 'Novo atendimento')}
      </div></header>
      <div class="queue-surface">
        <div class="queue-tools"><label class="ops-search">${svg(ctx, 'search')}<input id="operations-search" type="search" value="${escape(ctx.query || '')}" placeholder="Buscar cliente ou destino" aria-label="Buscar atendimento por cliente ou destino" autocomplete="off"></label>
          <div class="ops-filters" role="group" aria-label="Filtrar por etapa">${stages.map(([id, label]) => `<button type="button" class="ops-filter" data-action="operations-filter" data-id="${id}" aria-pressed="${id === filter}">${label}</button>`).join('')}</div>
        </div>
        <details class="queue-options"><summary>Período e ordem</summary><div class="queue-option-fields">
          <label>Viagens a partir de<input type="date" data-operations-option="from" value="${escape(ctx.options?.from || '')}"></label>
          <label>Até<input type="date" data-operations-option="to" value="${escape(ctx.options?.to || '')}"></label>
          <label>Ordem de cadastro<select data-operations-option="sort"><option value="newest">Mais recentes primeiro</option><option value="oldest" ${ctx.options?.sort === 'oldest' ? 'selected' : ''}>Mais antigos primeiro</option></select></label>
        </div></details>
        <div id="operations-results" aria-live="polite">${inboxResults(ctx, ctx.query, filter)}</div>
      </div>
    </section>`;
  }

  function clientResults(ctx, query = '') {
    const view = model(ctx), term = normalize(query);
    const filter=ctx.clientFilter||'active';
    const rows = view.clients.filter(client => (filter==='deleted'?!!client.deletedAt:!client.deletedAt&&(filter==='all'||(client.status||'Ativo')===({active:'Ativo',inactive:'Inativo',prospect:'Prospect'}[filter])))).filter(client=>normalize([client.name, client.email, client.phone].join(' ')).includes(term)).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
    if (!rows.length) return empty(view.clients.length ? 'Nenhum cliente encontrado.' : 'Nenhum cliente cadastrado.', view.clients.length ? 'Tente outro nome ou contato.' : 'O primeiro cliente também pode ser criado junto com um atendimento.');
    return `<div class="ops-client-grid">${rows.map(client => {
      const count = view.trips.filter(trip => trip.client === client.id || list(trip.participants).includes(client.id)).length;
      const initials = String(client.name || '?').trim().split(/\s+/).filter(Boolean).slice(0, 2).map(part => Array.from(part)[0]).join('');
      return `<article class="ops-client-card managed-client"><a class="client-profile-link" href="${escape(href('cliente', client.id))}"><span class="ops-avatar" aria-hidden="true">${escape(initials)}</span><div class="ops-client-copy"><h2>${escape(client.name || 'Cliente sem nome')}</h2><p>${escape(client.phone || client.email || 'Contato não informado')}</p><small>${count} ${count === 1 ? 'atendimento vinculado' : 'atendimentos vinculados'}</small></div></a><div class="client-management"><span class="status gray">${escape(client.deletedAt?'Excluído':client.status||'Ativo')}</span>${client.deletedAt?`<button class="text-button" data-action="restore-client" data-id="${escape(client.id)}">Restaurar</button>`:`<button class="text-button" data-action="edit-client" data-id="${escape(client.id)}">Editar / status</button><button class="text-button" data-action="delete-client" data-id="${escape(client.id)}">Excluir</button>`}</div></article>`;
    }).join('')}</div>`;
  }

  function clients(ctx) {
    const active=list(ctx.state.clients).filter(c=>!c.deletedAt);
    return `<section class="ops-page clients-page">${heading(ctx, 'Clientes', 'Contatos, viagens e histórico de relacionamento da agência.', 'new-client', 'Novo cliente')}<button type="button" class="outline-button report-launch" data-action="report-clients">Gerar relatório</button><p class="muted-small">${active.length} clientes · ${active.filter(c=>c.relationship==='Fidelizado').length} fidelizados · ${active.filter(c=>!c.phone&&!c.email).length} sem contato cadastrado</p><div class="ops-toolbar"><label class="ops-search">${svg(ctx, 'search')}<input id="operations-client-search" type="search" value="${escape(ctx.clientQuery||'')}" placeholder="Buscar nome, telefone ou e-mail" aria-label="Buscar cliente por nome ou contato" autocomplete="off"></label><label class="client-status-filter"><span>Situação</span><select id="operations-client-filter">${[['active','Ativos'],['prospect','Prospects'],['inactive','Inativos'],['all','Todos os clientes'],['deleted','Excluídos']].map(([v,l])=>`<option value="${v}" ${v===(ctx.clientFilter||'active')?'selected':''}>${l}</option>`).join('')}</select></label></div><div id="operations-client-results" aria-live="polite">${clientResults(ctx,ctx.clientQuery||'')}</div></section>`;
  }

  function calendarItems(ctx,day) {
    const s=ctx.state;
    const items=list(s.events).filter(e=>e.date===day).map(e=>({...e,kind:'event',label:e.type||'Compromisso'}));
    for(const c of list(s.clients)){
      if(c.deletedAt||!/^\d{4}-\d{2}-\d{2}$/.test(c.birthDate||'')||dateDay(c.birthDate)===null||c.birthDate>day)continue;
      const md=c.birthDate.slice(5),year=Number(day.slice(0,4)),leap=year%4===0&&(year%100!==0||year%400===0);
      if(day.slice(5)!==(md==='02-29'&&!leap?'02-28':md))continue;
      items.push({id:'birthday-'+c.id,client:c.id,title:c.name,time:'',kind:'birthday',label:'Aniversário',details:md==='02-29'&&!leap?'Nascido em 29/02 · lembrado em 28/02':'Dia de celebrar'});
    }
    for(const t of list(s.trips)) {
      if(t.datesPending||dateDay(t.start)===null||dateDay(t.end)===null||/cancelad|perdid|recusad/i.test(t.status||'')||day<t.start||day>t.end)continue;
      const confirmed=/confirmad|emitid|andamento|em viagem|viajando|finalizad|concluid/i.test(t.status||'');
      const label=confirmed?(day===t.start?'Embarque':day===t.end?'Retorno':'Em viagem'):'Viagem prevista';
      if(items.some(e=>e.trip===t.id&&normalize(e.type)===normalize(label)))continue;
      items.push({id:t.id,trip:t.id,title:t.title,time:'',kind:'trip',label,details:t.destination});
    }
    return items.sort((a,b)=>(a.time||'99:99').localeCompare(b.time||'99:99')||a.title.localeCompare(b.title,'pt-BR'));
  }
  window.TravelOperations = Object.freeze({today, inbox, inboxResults, clients, clientResults, calendarItems, model});
})();
