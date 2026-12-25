(() => {
  // Budget uses the upper estimate, including annual costs only when enabled.
  let current = {price:0,displayMax:0};
  const digits = s => s.replace(/\D/g,'').slice(0,10);
  function budget(){
    const available = digits(el('limitCash').value);
    const reserve = Number(digits(el('reserveCash').value));
    const {price,displayMax}=current;
    const target=el('limitResult');
    if(!available){target.textContent='Из бюджета вычтем верхнюю границу сметы и запас. Остаток можно потратить на сам автомобиль.';return}
    const left=available-reserve-displayMax;
    const amount=document.createElement('strong');
    amount.textContent=left<0?'Не хватает '+formatRub(-left)+' ещё до покупки':'На сам автомобиль до '+formatRub(left);
    let note='Вычли '+formatRub(displayMax)+(includeOwnership?' за ремонт и год владения':' на ремонт')+' и запас '+formatRub(reserve)+'.';
    if(price && left>=0) note+=(price>left?' Для покупки нужна скидка '+formatRub(price-left)+'.':' После покупки останется '+formatRub(left-price)+' сверх запаса.');
    target.replaceChildren(amount,note);
  }
  document.addEventListener('budget-update', e=>{current=e.detail;budget()});
  for(const id of ['limitCash','reserveCash']) el(id).addEventListener('input',e=>{
    const v=digits(e.target.value);
    e.target.value=v?Number(v).toLocaleString('ru-RU'):'';
    budget();saveState();
  });
  const comments=el('userComment');
  const presets=[
    ['Лобовое стекло','Разбито лобовое стекло.'],['Бампер','Разбит передний бампер.'],
    ['Фара','Разбита передняя фара.'],['Подвеска','Стучит подвеска.'],
    ['Колодки','Тормозные колодки под замену.'],['Аккумулятор','Нет АКБ.'],
    ['Кондиционер','Не работает кондиционер.']
  ];
  function refreshChips(){
    [...el('presets').children].forEach((btn,i)=>{
      const line=presets[i][1];
      const added=comments.value.split('\n').includes(line);
      btn.setAttribute('aria-pressed',String(added));
      btn.disabled=!added && comments.value.length+line.length+1>comments.maxLength;
    });
  }
  for(const [name,line] of presets){
    const button=document.createElement('button');
    button.type='button';button.textContent=name;
    button.onclick=()=>{
      const rows=comments.value.split('\n');
      const i=rows.indexOf(line);
      if(i>=0)rows.splice(i,1);else rows.push(line);
      comments.value=rows.join('\n').trim();
      comments.dispatchEvent(new Event('input',{bubbles:true}));
    };
    el('presets').append(button);
  }
  comments.addEventListener('input',refreshChips);
  document.addEventListener('calculator-step',e=>{
    refreshChips();
    if(e.detail!==1)el('resumeRow').hidden=true;
  });
  refreshChips();
  if(selectedMake || stateItems.length || parseCarPrice() || el('listingText').value.trim() || comments.value.trim() || includeOwnership){
    el('resumeRow').hidden=false;
    el('resumeName').textContent=[selectedMake,selectedModel].filter(Boolean).join(' ') || 'Ваш черновик';
    el('resumeDetail').textContent='Сохранено в этом браузере. При необходимости добавьте фото заново.';
    if(stateItems.length) el('resumeCalc').textContent='Открыть смету';
    el('resumeCalc').onclick=()=>goToStep(stateItems.length?3:2);
  }

  const modal=el('toolWindow'), frame=el('toolFrame');
  function transfer(query){
    const inspect=query.has('inspection');
    const key=inspect?'av4_inspection':'av4_fuel';
    let value;
    try{value=sessionStorage.getItem(key)}catch{return}
    if(!value)return;
    if(inspect){
      const combined=comments.value.includes(value)?comments.value:[comments.value.trim(),value].filter(Boolean).join('\n');
      goToStep(2);
      if(combined.length>comments.maxLength){
        showStatus('detailsStatus','В комментарии нет места для осмотра. Сократите текст и повторите перенос.','warn');
        return;
      }
      comments.value=combined;
      comments.dispatchEvent(new Event('input',{bubbles:true}));
      comments.scrollIntoView({block:'center'});
    }else{
      let req;
      try{req=JSON.parse(value)}catch{return}
      if(!req || !['92','95','98','dt','ev'].includes(req.grade) || !(req.price>0 && req.price<=2000 && req.burn>0 && req.burn<=500))return;
      autoRate=false;
      el('grade').value=req.grade;
      el('specFuel').value=req.burn;
      el('fuelPrice').value=req.price;
      includeOwnership=true;
      saveState();
      if(currentStep===3)render();
      else goToStep(3);
      if(currentStep===3)el('ownershipControls').scrollIntoView({block:'center'});
    }
    sessionStorage.removeItem(key);
  }

  // Open the tools over an in-progress calculation to keep the images in memory.
  document.addEventListener('click',e=>{
    const a=e.target.closest('a[href="fuel.html"],a[href="inspection.html"]');
    if(!a || e.ctrlKey || e.metaKey || e.shiftKey || (!attachedPhotos.length && currentStep===1))return;
    e.preventDefault();
    saveState();
    frame.src=a.href;
    modal.showModal();
  });
  frame.addEventListener('load',()=>{
    if(!modal.open)return;
    try {
      const url=new URL(frame.contentWindow.location.href);
      if(url.origin!==location.origin || url.pathname!==new URL('./',location.href).pathname)return;
      modal.close();
      if(url.searchParams.has('inspection') || url.searchParams.has('trip'))transfer(url.searchParams);
    }catch{}
  });
  modal.addEventListener('close',()=>frame.removeAttribute('src'));
  const url=new URL(location.href);
  if(window.self===window.top && (url.searchParams.has('inspection')||url.searchParams.has('trip'))){
    transfer(url.searchParams);
    url.searchParams.delete('inspection');url.searchParams.delete('trip');
    history.replaceState(null,'',url);
  }
  render();
})();
