(()=>{
  const frame=document.querySelector('iframe'),box=document.querySelector('.motion-window'),pause=document.querySelector('#motion-pause'),label=document.querySelector('#motion-label');
  const media=matchMedia('(prefers-reduced-motion: reduce)');
  let timeline,paused=media.matches,visible=true;
  function fit(){frame.style.transform=`scale(${box.clientWidth/800})`;}
  new ResizeObserver(fit).observe(box);fit();
  function updatePlayback(){if(!timeline)return;if(paused||!visible||document.hidden)timeline.pause();else timeline.play();pause.setAttribute('aria-pressed',String(paused));pause.setAttribute('aria-label',paused?'Reproduzir demonstração':'Pausar demonstração');pause.textContent=paused?'Reproduzir ▷':'Pausar Ⅱ';}
  function connect(){timeline=frame.contentWindow?.__timelines?.['travelpro-demo'];if(!timeline)return;timeline.eventCallback('onComplete',()=>{timeline.pause(0);updatePlayback();});timeline.eventCallback('onUpdate',()=>{const t=timeline.time();label.textContent=t<3?'01 — O pedido':t<6?'02 — A proposta':'03 — A viagem organizada';});if(media.matches)timeline.seek(8);updatePlayback();}
  frame.addEventListener('load',connect);connect();pause.addEventListener('click',()=>{paused=!paused;updatePlayback();});
  media.addEventListener('change',()=>{paused=media.matches;if(paused&&timeline)timeline.seek(8);updatePlayback();});
  new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;updatePlayback();},{threshold:.15}).observe(box);
  document.addEventListener('visibilitychange',updatePlayback);
  const stages=[
    {kicker:'O COMEÇO DA VIAGEM',title:'Ana & Lucas.\nUm destino em comum.',description:'Cinco dias nos Lençóis Maranhenses. Um casal que quer natureza, tranquilidade e passeios nas lagoas.',details:['2 viajantes','5 dias','Natureza']},
    {kicker:'UMA PROPOSTA COM A SUA MARCA',title:'Tudo pronto\npara apresentar.',description:'Hospedagem, passeios e condições reunidos em uma proposta que você prepara e revisa para o casal.',details:['Hospedagem','Passeios','Condições']},
    {kicker:'CADA ETAPA NO SEU LUGAR',title:'A viagem ganha\nforma e sequência.',description:'Roteiro dia a dia, documentos e próximos passos vinculados à viagem. A agência acompanha tudo com contexto.',details:['Roteiro de 5 dias','Documentos','Agenda']}
  ];
  const tabs=[...document.querySelectorAll('[data-step]')];
  function select(index){const s=stages[index];tabs.forEach((tab,i)=>{tab.setAttribute('aria-selected',String(i===index));tab.tabIndex=i===index?0:-1;});document.querySelector('#step-panel').setAttribute('aria-labelledby',`step-${index}`);document.querySelector('#example-kicker').textContent=s.kicker;const title=document.querySelector('#example-title');title.textContent=s.title;title.style.whiteSpace='pre-line';document.querySelector('#example-description').textContent=s.description;document.querySelector('#example-detail').replaceChildren(...s.details.map(text=>{const span=document.createElement('span');span.textContent=text;return span;}));}
  tabs.forEach((tab,index)=>{tab.addEventListener('click',()=>select(index));tab.addEventListener('keydown',e=>{let next;if(e.key==='ArrowRight'||e.key==='ArrowDown')next=(index+1)%3;else if(e.key==='ArrowLeft'||e.key==='ArrowUp')next=(index+2)%3;else if(e.key==='Home')next=0;else if(e.key==='End')next=2;else return;e.preventDefault();select(next);tabs[next].focus();});});
})();
