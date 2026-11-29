(() => {
 'use strict';
 const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let stop=()=>{};
 async function open({api,showDialog}){
  stop();showDialog('Conectar WhatsApp','<section id="wa-connect-panel" class="wa-connect-panel" aria-live="polite"><p>Consultando a conexão…</p></section>','NÚMERO DA AGÊNCIA');
  const root=document.querySelector('#wa-connect-panel'),dialog=root.closest('dialog');let timer,busy=false,cancelled=false,consent=false,disconnectReview=false,current={};
  stop=()=>{cancelled=true;clearTimeout(timer);};dialog.addEventListener('close',stop,{once:true});
  const active=()=>!cancelled&&root.isConnected&&dialog.open;
  function paint(error=''){
   if(!active())return;
   const labels={unavailable:'Aguardando ativação do servidor',disconnected:'Número desconectado',connecting:'Preparando conexão',qr:'Leia o QR Code no celular',connected:'WhatsApp conectado',reconnecting:'Reconectando',error:'Conexão interrompida',number_in_use:'Número já vinculado a outra agência'};
   const qr=typeof current.qr==='string'&&/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(current.qr)?current.qr:'';
   root.innerHTML=`<p class="wa-connection-status"><strong>${escape(labels[current.status]||'Confira a conexão')}</strong>${current.phone?'<span>+'+escape(current.phone)+'</span>':''}</p>
   ${error?'<p role="alert" class="wa-connection-error">'+escape(error)+'</p>':''}
   ${current.available===false?'<p>O conector TravelPro está preparado. Falta ativar o servidor que mantém o WhatsApp conectado. Nenhuma mensagem será enviada enquanto ele estiver indisponível.</p>':`<p>Use WhatsApp pessoal ou Business. No celular, abra <strong>Aparelhos conectados → Conectar um aparelho</strong>.</p>
   ${qr?'<img class="wa-pairing-qr" src="'+qr+'" width="280" height="280" alt="QR Code para vincular o WhatsApp da agência"><p>O QR Code é temporário e será atualizado automaticamente.</p>':''}
   ${current.status==='connected'?'<p>As novas mensagens individuais entram em Conversas. Cada conversa começa com a equipe; ative o agente quando desejar sugestões. O COS continua como assistente interno.</p>':['qr','connecting','reconnecting'].includes(current.status)?'<p>Esta conexão foi solicitada pelo responsável. Ao vincular o número, suas novas mensagens individuais poderão chegar ao painel. Grupos e histórico antigo não são importados.</p>':'<label class="wa-connect-consent"><input type="checkbox" data-wa-consent '+(consent?'checked':'')+'> Autorizo conectar este número e trazer suas novas mensagens individuais para a agência. Entendo que mensagens pessoais também podem chegar ao painel.</label><p class="form-hint">Conexão não oficial por dispositivo vinculado, sujeita a desconexões e restrições do WhatsApp. Grupos e histórico antigo não são importados.</p>'}
   ${current.queued?'<p>Há '+escape(current.queued)+' mensagem(ns) aguardando sincronização.</p>':''}
   <div class="dialog-actions">${disconnectReview?'<p>Desconectar interrompe o recebimento e o envio deste número. O histórico no TravelPro será mantido.</p><button type="button" class="outline-button" data-wa-command="cancel">Voltar</button><button type="button" class="primary-button" data-wa-command="disconnect">Confirmar desconexão</button>':`<button type="button" class="outline-button" data-wa-command="status">Atualizar</button>${!['connected','qr','connecting','reconnecting'].includes(current.status)?'<button type="button" class="primary-button" data-wa-command="connect" '+(!consent?'disabled':'')+'>Gerar QR Code</button>':''}${current.status&&current.status!=='disconnected'?'<button type="button" class="outline-button" data-wa-command="review">Desconectar este número</button>':''}`}</div>`}`;
   if(busy)root.querySelectorAll('button').forEach(b=>b.disabled=true);
  }
  async function run(command='status'){
   if(busy||!active())return;busy=true;clearTimeout(timer);paint();
   try{const result=await api.request(command==='status'?'/whatsapp/connection':'/whatsapp/'+command,command==='status'?{headers:{'x-travelpro-background':'1'}}:{method:'POST',body:command==='connect'?{consent}: {}});current={...result,available:result.available??current.available};disconnectReview=false;}
   catch(error){if(active()){busy=false;paint(error.message);}return;}
   finally{busy=false;}
   paint();if(active()&&['connecting','qr','reconnecting'].includes(current.status))timer=setTimeout(()=>run(),5000);
  }
  root.addEventListener('change',e=>{if(e.target.matches('[data-wa-consent]')){consent=e.target.checked;paint();}});
  root.addEventListener('click',e=>{const command=e.target.closest('[data-wa-command]')?.dataset.waCommand;if(!command||busy)return;if(command==='review'||command==='cancel'){disconnectReview=command==='review';paint();return;}if(command==='connect'&&!consent)return;void run(command);});
  await run();
 }
 window.TravelWhatsApp=Object.freeze({open});
})();
