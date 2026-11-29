(()=>{
  'use strict';
  const tabs=[...document.querySelectorAll('[data-tab]')];
  function selectTab(name,focus=false){
    for(const tab of tabs){const active=tab.dataset.tab===name;tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;document.getElementById(tab.getAttribute('aria-controls')).hidden=!active;if(active&&focus)tab.focus();}
  }
  tabs.forEach((tab,index)=>{
    tab.addEventListener('click',()=>selectTab(tab.dataset.tab));
    tab.addEventListener('keydown',event=>{let next;if(['ArrowRight','ArrowDown'].includes(event.key))next=(index+1)%tabs.length;else if(['ArrowLeft','ArrowUp'].includes(event.key))next=(index+tabs.length-1)%tabs.length;else if(event.key==='Home')next=0;else if(event.key==='End')next=tabs.length-1;else return;event.preventDefault();selectTab(tabs[next].dataset.tab,true);});
  });
  document.querySelectorAll('[data-next]').forEach(button=>button.addEventListener('click',()=>selectTab(button.dataset.next,true)));
  const scenarios=[...document.querySelectorAll('[data-validity]')];
  scenarios.forEach(button=>button.addEventListener('click',()=>{
    const expired=button.dataset.validity==='expired';scenarios.forEach(option=>option.setAttribute('aria-pressed',String(option===button)));
    document.querySelector('.follow-card').classList.toggle('expired',expired);
    document.getElementById('follow-status').textContent=expired?'Revalidar':'Retomar hoje';
    document.getElementById('follow-label').textContent=expired?'ANTES DE CONTINUAR':'PRÓXIMO CONTATO · 14H';
    document.getElementById('follow-message').textContent=expired?'A validade terminou. Confira novamente a tarifa e a disponibilidade na Europlus antes de apresentar uma nova versão.':'“Ana, ficou alguma dúvida sobre a viagem? Posso te ajudar a escolher os próximos passos.”';
    document.getElementById('follow-note').textContent=expired?'A proposta anterior permanece no histórico.':'Sugestão para a agente revisar antes de enviar.';
    document.getElementById('deadline-text').textContent=expired?'O prazo não é renovado automaticamente. A nova condição precisa vir da operadora.':'Cotação válida até 14 out., às 16h. Confirme tarifa e disponibilidade antes de reservar.';
  }));
  document.querySelectorAll('[data-dialog]').forEach(button=>button.addEventListener('click',()=>document.getElementById(button.dataset.dialog).showModal()));
  document.querySelectorAll('[data-close]').forEach(button=>button.addEventListener('click',()=>button.closest('dialog').close()));
  document.querySelectorAll('dialog').forEach(dialog=>dialog.addEventListener('click',event=>{if(event.target===dialog){const bounds=dialog.getBoundingClientRect();if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)dialog.close();}}));
})();
