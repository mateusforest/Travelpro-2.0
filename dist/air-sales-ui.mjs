const airports=[
  ['GRU','São Paulo · Guarulhos'],['CGH','São Paulo · Congonhas'],['VCP','Campinas · Viracopos'],
  ['GIG','Rio de Janeiro · Galeão'],['SDU','Rio de Janeiro · Santos Dumont'],['BSB','Brasília'],
  ['REC','Recife'],['CNF','Belo Horizonte · Confins'],['SSA','Salvador'],['FOR','Fortaleza'],
  ['POA','Porto Alegre'],['CWB','Curitiba'],['FLN','Florianópolis'],['MAO','Manaus'],['BEL','Belém'],
  ['LIS','Lisboa'],['OPO','Porto'],['MIA','Miami'],['EZE','Buenos Aires · Ezeiza'],['SCL','Santiago']
];
const airportOptions=airports.map(([code,label])=>'<option value="'+code+'" label="'+label+'"></option>').join('');
const fold=text=>String(text||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
function knownAirport(value){
  if(/^[A-Z]{3}$/i.test(value||''))return value.toUpperCase();
  const term=fold(value);
  if(!term)return '';
  const matches=airports.filter(([,label])=>label.split(' · ').some(part=>fold(part)===term));
  return matches.length===1?matches[0][0]:'';
}
const providerTerms='<p>Aplicam-se as regras da tarifa e as condições de transporte das companhias. Os dados dos passageiros são enviados à Duffel e à companhia para processar a reserva.</p>';
const formatDay = value => value ? value.slice(0,10).split('-').reverse().join('/') : '';
const timeAtAirport = value => value ? formatDay(value) + ' · ' + value.slice(11,16) : 'A confirmar';
const fare = offer => new Intl.NumberFormat('pt-BR',{style:'currency',currency:offer.currency,currencyDisplay:'code'}).format(offer.amount);

export async function mount(root,{api,esc:e,trips,client,tripId='',onOrder}) {
  const doc=root.ownerDocument, fields=form=>new doc.defaultView.FormData(form);
  let trip=trips.find(t=>t.id===tripId), status={}, search={}, offers=[], offer, passengers=[], busy=false, purchaseUncertain=false;
  const labels={test:'Ambiente de teste',live:'Produção',unavailable:'Serviço indisponível'};
  const steps=['Buscar voos','Passageiros','Revisar e emitir'];
  const action=(key,label,primary=false)=>`<button class="${primary?'primary':'outline'}-button" type="button" data-air="${key}">${label}</button>`;
  const submit=label=>`<button class="primary-button" type="submit">${e(label)}</button>`;
  const post=(path,body)=>api.request('/air/'+path,{method:'POST',body:{trip:trip.id,...body},...(path==='orders'?{signal:AbortSignal.timeout(175000)}:{})});
  function draw(content,step=-1) {
    if(!root.isConnected)return;
    const badge=status.localDemo?'Demonstração local · tarifas fictícias':labels[status.mode]||'';
    const tags=`<div class="air-context">${trip?'<span>'+e(trip.title)+'</span>':''}${badge?'<b class="air-mode">'+badge+'</b>':''}</div>`;
    const progress=step<0?'':`<ol class="air-steps" aria-label="Etapas da venda aérea">${steps.map((label,i)=>`<li ${i===step?'aria-current="step"':''}>${label}</li>`).join('')}</ol>`;
    root.innerHTML=tags+progress+content+'<div class="air-feedback" aria-live="polite" role="status" tabindex="-1"></div>';
    const title=root.querySelector('h3');if(title){title.tabIndex=-1;title.focus({preventScroll:true});title.scrollIntoView?.({block:'nearest'});}
  }
  function message(text,focus=false){
    const target=root.querySelector('.air-feedback');
    if(target){target.textContent=text;if(focus)target.focus();}
  }
  async function run(label,fn) {
    if(busy)return;
    busy=true;root.setAttribute('aria-busy','true');
    const controls=[...root.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled)')];
    for(const c of controls)c.disabled=true;
    message(label);
    try{await fn();}
    catch(error){message(error.message||'Não foi possível concluir esta etapa.',true);}
    finally{busy=false;root.removeAttribute('aria-busy');for(const c of controls)c.disabled=false;}
  }
  function field(label,name,value='',type='text',attrs=''){
    return `<label class="form-field"><span>${label}</span><input name="${name}" type="${type}" value="${e(value)}" aria-describedby="air-error-${name}" ${attrs}><small class="air-field-error" id="air-error-${name}"></small></label>`;
  }
  function select(label,name,options,value){
    return `<label class="form-field"><span>${label}</span><select name="${name}" required aria-describedby="air-error-${name}"><option value="">Selecione</option>${options.map(([v,l])=>`<option value="${v}" ${v===value?'selected':''}>${l}</option>`).join('')}</select><small class="air-field-error" id="air-error-${name}"></small></label>`;
  }
  function route(slices=[]){
    return slices.map((slice,i)=>`<section class="air-slice"><div class="air-route"><small>${i?'Volta':'Ida'}</small><strong>${e(slice.origin)} <span aria-hidden="true">→</span><span class="air-sr">para</span> ${e(slice.destination)}</strong></div><ul>${(slice.segments||[]).map(s=>`<li><b>${e(s.carrier)} · ${e(s.flightNumber)}</b><span>${e(s.origin)} · ${e(timeAtAirport(s.departingAt))}</span><span>${e(s.destination)} · ${e(timeAtAirport(s.arrivingAt))}</span></li>`).join('')}</ul></section>`).join('');
  }
  function fareRules(value,expanded=false){
    function condition(rule){
      if(rule?.allowed===false)return 'Não permitido';
      if(rule?.allowed!==true)return 'Condição não informada';
      if(rule.amount==null||!rule.currency)return 'Permitido · multa não informada';
      return Number(rule.amount)===0?'Permitido · sem multa':'Permitido · multa de '+fare(rule);
    }
    const rows=(value.slices||[]).map(slice=>{
      const segments=(slice.segments||[]).map(segment=>{
        const items=(segment.baggage||[]).map(b=>`<li>Passageiro ${e(b.passenger)} · ${b.type==='checked'?'despachada':'de mão'} · ${e(b.quantity)} volume(s)</li>`).join('');
        let terms='';
        try{const url=new URL(segment.termsUrl);if(url.protocol==='https:')terms=`<a href="${e(url.href)}" target="_blank" rel="noopener noreferrer">Condições de ${e(segment.carrier)}</a>`;}catch{}
        return `<div><b>${e(segment.flightNumber)} · ${e(segment.origin)} → ${e(segment.destination)}</b>${items?'<ul>'+items+'</ul>':'<p>Franquia de bagagem não informada.</p>'}${terms}</div>`;
      }).join('');
      return `<div><p>Alterar ${e(slice.origin)} → ${e(slice.destination)} · ${e(condition(slice.change))}</p>${segments}</div>`;
    }).join('');
    return `<details class="air-rules" ${expanded?'open':''}><summary>Bagagem, alterações e reembolso</summary><div><p>Antes da partida</p><dl><dt>Alteração da viagem</dt><dd>${e(condition(value.conditions?.change))}</dd><dt>Reembolso</dt><dd>${e(condition(value.conditions?.refund))}</dd></dl>${rows}</div></details>`;
  }
  function receipt(order,allowSearch=false){
    onOrder?.(trip.id,order,status.localDemo);
    const descriptions={
      issued:['Bilhetes emitidos','A companhia forneceu os números dos bilhetes abaixo.'],
      booked:['Reserva confirmada','Consulte o localizador e os documentos que a companhia disponibilizou para este pedido.'],
      pending:['Emissão em processamento','Consulte o andamento deste pedido antes de iniciar outra emissão.'],
      unknown:['Confirmação pendente','O fornecedor ainda precisa confirmar o resultado. Consulte o andamento deste mesmo pedido.'],
      rejected:['Pedido recusado','Consulte novas ofertas para tentar outra tarifa.']
    };
    const [title,detail]=descriptions[order.status]||descriptions.unknown;
    const environment=status.localDemo?'Demonstração local · tarifas fictícias':labels[order.mode];
    const details=[['Ambiente',environment],['Localizador',order.reference],['Pedido no fornecedor',order.providerOrderId],['Valor total',order.currency&&order.amount?fare(order):'']];
    const section=`<h3>${e(title)}</h3><p>${e(detail)}</p><dl class="air-receipt">${details.filter(([,v])=>v).map(([label,v])=>`<div><dt>${label}</dt><dd>${e(v)}</dd></div>`).join('')}</dl>`;
    const tickets=order.tickets?.length?`<h4>Bilhetes eletrônicos</h4><ul class="air-tickets">${order.tickets.map(v=>'<li>'+e(v)+'</li>').join('')}</ul>`:'';
    const note=(status.localDemo?'':providerTerms)+(order.mode==='test'?'<p>Comprovante de teste, sem validade para embarque.</p>':'')+(order.message?'<p>'+e(order.message)+'</p>':'');
    const names=order.passengers?.length?'<h4>Passageiros</h4><ul class="air-names">'+order.passengers.map(p=>'<li><b>'+e(p.name)+'</b>'+ (p.tickets?.length?'<span>Bilhete · '+p.tickets.map(e).join(', ')+'</span>':'')+'</li>').join('')+'</ul>':'';
    const summary=section+note+names+tickets+route(order.slices)+(['booked','issued'].includes(order.status)?fareRules(order):'');
    draw(summary+`<div class="air-actions">${action('status','Atualizar situação',true)}${['issued','booked'].includes(order.status)?action('download','Baixar comprovante'):''}${allowSearch?action('search-form','Buscar outra tarifa'):''}</div>`);
    root.querySelector('[data-air="download"]')?.addEventListener('click',()=>{
      const markup='<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Comprovante da venda aérea · TravelPro</title><style>body{max-width:48rem;margin:3rem auto;padding:0 1.5rem;font:16px/1.5 system-ui;color:#203c30}h1,h3,h4{margin-bottom:.4em}dl div,li{padding:8px 0}dt,small{color:#516258}dd{margin:0;font-weight:bold}li span,.air-route strong{display:block}.air-sr{display:none}section{border-top:1px solid #d4ded6;margin:1.5em 0;padding-top:1rem}@media print{body{margin:0;padding:0}section,li{break-inside:avoid}}</style><main><small>TravelPro</small><h1>Comprovante da venda aérea</h1><p>'+e(trip.title)+'</p>'+summary+'<p>Resumo do pedido registrado pelo TravelPro. Para embarcar, consulte as orientações da companhia aérea.</p></main></html>';
      const w=doc.defaultView,url=w.URL.createObjectURL(new w.Blob([markup],{type:'text/html;charset=utf-8'})),link=doc.createElement('a');
      link.href=url;link.download='TravelPro-comprovante-aereo.html';link.click();w.setTimeout(()=>w.URL.revokeObjectURL(url),1000);
    });
  }
  function unavailable(){
    draw('<h3>Pesquisa aérea indisponível</h3><p>A conexão da plataforma com o fornecedor está indisponível para esta agência.</p>'+action('status','Verificar disponibilidade'));
  }
  function chooser(){
    const selectTrip=trips.length?`<form data-air-form="trip"><label class="form-field"><span>Atendimento</span><select required name="trip"><option value="">Selecione um atendimento</option>${trips.map(t=>`<option value="${e(t.id)}">${e(t.title)} · ${e(client(t.client).name)}</option>`).join('')}</select></label><div class="air-actions">${submit(status.canSearch?'Continuar':'Consultar pedido aéreo')}</div></form>`:'';
    const create=status.canSearch?'<button type="button" class="text-button" data-action="air-new-attendance">Abrir novo atendimento</button>':'';
    draw(`<h3>${status.canSearch?'Para quem é a passagem?':'Pesquisa aérea indisponível'}</h3><p>${status.canSearch?'O atendimento reúne a pesquisa, o pedido e os bilhetes do cliente.':'A conexão da plataforma está indisponível para novas pesquisas.'}</p>${selectTrip}${create}${!status.canSearch?action('status','Verificar disponibilidade'):''}`);
  }
  async function loadStatus(){
    const result=await api.request('/air/status'+(trip?'?trip='+encodeURIComponent(trip.id):''));
    if(!root.isConnected)return;
    status=result;
    if(!trip)return chooser();
    if(status.order){
      purchaseUncertain=false;
      return receipt(status.order,status.canSearch&&(status.order.status==='rejected'||status.order.mode!==status.mode));
    }
    if(purchaseUncertain){
      draw('<h3>Confirmando o resultado</h3><p>O pedido ainda não apareceu no histórico. Atualize a situação antes de uma nova tentativa.</p>'+action('status','Consultar situação',true));
      return;
    }
    if(!status.canSearch)return unavailable();
    searchForm();
  }
  const isoToday=()=>{
    const now=new Date();
    return [now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
  };
  function searchForm(){
    const source=trip.sales?.request||trip;
    const iata=knownAirport;
    if(!search.origin&&!search.destination)search={origin:iata(source.origin),destination:iata(source.destination),start:source.start>=isoToday()?source.start:'',end:source.end>=isoToday()?source.end:'',travelers:Math.min(9,Math.max(1,Number(source.travelers)||1))};
    const airport='required list="air-airports" pattern="[A-Za-z]{3}" autocapitalize="characters" title="Selecione um aeroporto ou informe o código de três letras."';
    draw(`<h3>Buscar voos</h3><p>Classe econômica para adultos a partir de 18 anos. Busque o aeroporto pelo nome ou informe o código de três letras.</p><form data-air-form="search"><datalist id="air-airports">${airportOptions}</datalist><div class="air-grid">${field('Aeroporto de origem','origin',search.origin,'text',airport+' placeholder="GRU"') }${field('Aeroporto de destino','destination',search.destination,'text',airport+' placeholder="LIS"')}${field('Ida','start',search.start,'date','required min="'+isoToday()+'"')}${field('Volta (opcional)','end',search.end,'date','min="'+(search.start||isoToday())+'"')}${field('Adultos','travelers',search.travelers,'number','required min="1" max="9" step="1"')}</div><div class="air-actions">${submit('Buscar tarifas')}</div></form>`,0);
  }
  function matchesMode(result){if(result.mode===status.mode)return true;draw('<h3>O ambiente da venda mudou</h3><p>Confira a disponibilidade da agência e faça uma nova pesquisa.</p>'+action('status','Verificar ambiente',true));return false;}
  function results(){
    const heading=offers.length?'Escolha o voo':'Nenhuma oferta encontrada';
    const hint=offers.length?'Valores totais para os passageiros da busca. Horários locais de cada aeroporto.':'Altere as datas ou os aeroportos e consulte novamente.';
    const cards=offers.map((item,index)=>`<article class="air-offer">
      ${route(item.slices)}${fareRules(item)}
      <footer><div><small>Total da viagem</small><strong>${e(fare(item))}</strong></div>
        <button class="outline-button" type="button" data-air="offer" data-index="${index}">Revisar tarifa</button>
      </footer></article>`);
    draw(`<h3>${heading}</h3><p>${hint}</p><div class="air-offers">${cards.join('')}</div>${action('search-form','Alterar busca')}`,0);
  }
  function passengerForm(){
    const cutoff=new Date(search.start+'T12:00:00Z');
    cutoff.setUTCFullYear(cutoff.getUTCFullYear()-18);
    const maxBorn=cutoff.toISOString().slice(0,10);
    const lastArrival=offer.slices.at(-1).segments.at(-1).arrivingAt.slice(0,10);
    const contact=client(trip.client);
    const cards=Array.from({length:offer.passengerCount},(_,i)=>{
      const p=passengers[i]||{},prefix='p'+i+'-';
      const inputs=[
        field('Nome(s) no documento',prefix+'givenName',p.givenName,'text','required maxlength="100"'),
        field('Sobrenome no documento',prefix+'familyName',p.familyName,'text','required maxlength="100"'),
        field('Nascimento',prefix+'bornOn',p.bornOn,'date','required max="'+maxBorn+'"'),
        select('Tratamento',prefix+'title',[['mr','Sr.'],['ms','Sra. (Ms.)'],['mrs','Sra. (Mrs.)'],['miss','Srta.']],p.title),
        select('Sexo no documento',prefix+'gender',[['f','Feminino'],['m','Masculino']],p.gender),
        field('E-mail para contato',prefix+'email',p.email??(i===0?contact.email:''),'email','required maxlength="254"'),
        field('Telefone com DDI',prefix+'phone',p.phone??(i===0?contact.phone:''),'tel','required placeholder="+5511999999999" title="Use +, o código do país e o número." pattern="[+][1-9][0-9]{6,14}"')
      ];
      if(offer.requiresPassport)inputs.push(
        field('Número do passaporte',prefix+'number',p.passport?.number,'text','required pattern="[A-Za-z0-9]{3,25}" maxlength="25" title="Use de 3 a 25 letras ou números."'),
        field('País emissor (2 letras)',prefix+'country',p.passport?.country,'text','required pattern="[A-Za-z]{2}" maxlength="2" placeholder="BR"'),
        field('Validade do passaporte',prefix+'expiresOn',p.passport?.expiresOn,'date','required min="'+lastArrival+'"')
      );
      return `<fieldset class="air-person"><legend>Passageiro ${i+1}</legend><div class="air-grid">${inputs.join('')}</div></fieldset>`;
    });
    draw(`<h3>Dados dos passageiros</h3><p>Preencha os nomes como aparecem no documento utilizado no embarque.</p>
      <p class="air-total">Tarifa revalidada <strong>${e(fare(offer))}</strong></p>
      <form data-air-form="passengers">${cards.join('')}<div class="air-actions">
        ${action('results','Voltar às ofertas')}${submit('Revisar emissão')}
      </div></form>`,1);
  }
  function review(){
    const total=fare(offer),isTest=status.mode==='test';
    const consent=isTest?'Conferi os passageiros e autorizo a emissão de teste.':'Conferi os passageiros e autorizo a compra desta passagem pelo valor total indicado.';
    const payment=isTest?'O fornecedor simulará a compra, sem débito ou bilhete válido para embarque.':'Ao confirmar, a plataforma paga a passagem ao fornecedor com o saldo da operação. A cobrança ao cliente é feita separadamente.';
    const button=status.localDemo?'Simular emissão':isTest?'Confirmar emissão de teste':'Comprar e emitir por '+total;
    const names=passengers.map(p=>`<li><strong>${e(p.givenName)} ${e(p.familyName)}</strong><span>Nascimento · ${e(formatDay(p.bornOn))}</span></li>`);
    draw(`<h3>Revisar e emitir</h3>${route(offer.slices)}${fareRules(offer)}
      <h4>Passageiros</h4><ul class="air-names">${names.join('')}</ul>
      <div class="air-total"><span>Total da emissão</span><strong>${e(total)}</strong></div>
      <p>${payment}</p>${status.localDemo?'':providerTerms}
      <form data-air-form="issue"><label class="air-consent">
        <input type="checkbox" name="confirmed" required><span>${consent}</span></label>
        <div class="air-actions">${action('passengers','Editar passageiros')}${submit(button)}</div>
      </form>`,2);
  }
  async function issue(){
    if(purchaseUncertain)return;
    purchaseUncertain=true;
    try{
      const result=await post('orders',{mode:status.mode,offerId:offer.id,amount:offer.amount,currency:offer.currency,confirmed:true,passengers});
      if(!result.order)throw Error('O fornecedor ainda não confirmou o resultado.');
      purchaseUncertain=false;passengers=[];receipt(result.order,result.order.status==='rejected'&&status.canSearch);
    }catch(error){
      if(error.status===400||error.status===403||error.status===409||error.status===422)purchaseUncertain=false;
      draw('<h3>Conferir situação da emissão</h3><p>'+e(error.message)+'</p>'+action('status','Consultar situação do pedido',true));
      // Reading the existing order is safe after a timeout. Never repeat its creation here.
      try{
        const result=await api.request('/air/status?trip='+encodeURIComponent(trip.id));
        if(result.order){status=result;passengers=[];purchaseUncertain=false;receipt(result.order,result.canSearch&&result.order.status==='rejected');}
        else if(error.status===422&&result.canIssue&&result.mode===status.mode){passengerForm();message(error.message,true);}
        else if(error.status===409&&result.canSearch&&result.mode===status.mode){results();message(error.message,true);}
      }catch{}
    }
  }
  root.addEventListener('change',event=>{
    const field=event.target;
    if(field.form?.dataset.airForm==='search' && ['origin','destination'].includes(field.name)){
      const code=knownAirport(field.value);
      if(code)field.value=code;
    }
  });
  root.addEventListener('input',event=>{
    const form=event.target.form;if(!form)return;
    event.target.setCustomValidity?.('');event.target.removeAttribute('aria-invalid');
    const hint=doc.getElementById('air-error-'+event.target.name);if(hint)hint.textContent='';
    if(form.dataset.airForm==='search'){
      form.elements.destination.setCustomValidity('');
      if(event.target.name==='start')form.elements.end.min=event.target.value||isoToday();
    }
  });
  root.addEventListener('invalid',event=>{
    const control=event.target;
    control.setAttribute('aria-invalid','true');
    const hint=doc.getElementById('air-error-'+control.name);if(hint)hint.textContent=control.validationMessage;
    message('Confira os campos indicados antes de continuar.');
  },true);
  root.addEventListener('click',event=>{
    const b=event.target.closest('[data-air]');if(!b||busy)return;
    switch(b.dataset.air){
      case 'status':run('Consultando situação…',loadStatus);break;
      case 'search-form':searchForm();break;
      case 'results':results();break;
      case 'passengers':passengerForm();break;
      case 'offer':{
        const chosen=offers[Number(b.dataset.index)];if(!chosen)return;
        run('Revalidando preço e disponibilidade…',async()=>{
          const result=await post('reprice',{offerId:chosen.id});
          if(!matchesMode(result))return;
          offer=result.offer;passengers=[];
          if(!status.canIssue){
            draw('<h3>Tarifa revalidada</h3>'+route(offer.slices)+'<p class="air-total">Valor total <strong>'+e(fare(offer))+'</strong></p><p>A emissão está indisponível para este acesso. Consulte o responsável pela agência.</p>'+action('results','Voltar às ofertas'),0);
            return;
          }
          passengerForm();
          if(fare(chosen)!==fare(offer))message('O preço foi atualizado de '+fare(chosen)+' para '+fare(offer)+'.',true);
        });
        break;
      }
    }
  });
  root.addEventListener('submit',event=>{
    const form=event.target;if(!form.dataset.airForm)return;
    event.preventDefault();
    if(busy||!form.reportValidity())return;
    const data=fields(form);
    if(form.dataset.airForm==='trip'){
      trip=trips.find(t=>t.id===data.get('trip'));if(trip)run('Consultando atendimento…',loadStatus);return;
    }
    if(form.dataset.airForm==='search'){
      search=Object.fromEntries(data);
      search.origin=search.origin.trim().toUpperCase();search.destination=search.destination.trim().toUpperCase();search.travelers=Number(search.travelers);
      if(search.origin===search.destination){form.elements.destination.setCustomValidity('Escolha um aeroporto diferente da origem.');form.elements.destination.reportValidity();return;}
      run('Buscando voos disponíveis…',async()=>{
        const result=await post('search',search);if(!matchesMode(result))return;
        offers=result.offers||[];results();
      });
    }else if(form.dataset.airForm==='passengers'){
      passengers=Array.from({length:offer.passengerCount},(_,i)=>{
        const get=name=>String(data.get('p'+i+'-'+name)||'').trim();
        const p=Object.fromEntries(['givenName','familyName','bornOn','title','gender','email','phone'].map(name=>[name,get(name)]));
        if(offer.requiresPassport)p.passport={number:get('number'),country:get('country').toUpperCase(),expiresOn:get('expiresOn')};
        return p;
      });
      review();
    }else if(form.dataset.airForm==='issue'&&data.has('confirmed')){
      run('Solicitando emissão. Aguarde a confirmação do fornecedor…',issue);
    }
  });
  draw('<p>Consultando o serviço aéreo…</p>'+action('status','Verificar disponibilidade'));
  await run('Consultando disponibilidade…',loadStatus);
}
