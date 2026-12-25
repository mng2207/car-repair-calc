(() => {
  const $ = id => document.getElementById(id);
  const db = window.FUEL_DATA || { regions:{} };
  const names = Object.keys(db.regions).sort((a,b)=>a.localeCompare(b,'ru'));
  const all = [...new Set([...names,...(window.REGIONS_DB?.locations || []).map(Ownership.resolveTaxRegion).filter(Boolean)])].sort((a,b)=>a.localeCompare(b,'ru'));
  const money = n => n.toLocaleString('ru-RU',{maximumFractionDigits:2}) + ' ₽';
  const num = n => n.toLocaleString('ru-RU',{maximumFractionDigits:2});
  const date = db.date?.split('-').reverse().join('.');
  const grade = $('type'), region = $('region'), rate = $('rate'), burn = $('burn');
  const ev = () => grade.value === 'ev';
  let draft = {};
  try {draft = JSON.parse(localStorage.getItem('avtosmeta_v4_draft')) || {}} catch {}
  for(const name of all) region.add(new Option(name,name));
  if(!all.length) region.add(new Option('Своя цена',''));
  const area = Ownership.resolveTaxRegion(draft.region);
  region.value = all.includes(area) ? area : (names.includes('Москва')?'Москва':all[0] || '');
  if(draft.grade) grade.value=draft.grade;
  if(+draft.specFuel>0) burn.value=draft.specFuel;
  if(draft.make && draft.model) $('vehicle').value=draft.make + ' ' + draft.model;
  function average(){return db.regions[region.value]?.[grade.value]}
  function total(){
    const fields = ['rate','distance','burn','extra','passengers'];
    const bad=fields.find(id=>!$(id).validity.valid);
    $('use').disabled=!!bad;
    $('parts').hidden=!!bad;
    $('amount').classList.toggle('invalid',!!bad);
    if(bad){
      $('amount').textContent='Проверьте поле «'+$(bad).labels[0].textContent+'»';
      $('jumpTrip').textContent='Заполните поля';
      return;
    }
    const distance = $('distance').valueAsNumber * ($('returnTrip').checked ? 2 : 1);
    const volume=distance*burn.valueAsNumber/100;
    const cost=volume*rate.valueAsNumber;
    const value=cost+Number($('extra').value);
    $('amount').textContent=money(value);
    $('jumpTrip').textContent='Итого  '+money(value)+'   ·   Подробнее';
    $('totalKm').textContent=num(distance)+' км';
    $('totalLitres').textContent=num(volume)+(ev()?' кВт⋅ч':' л');
    $('each').textContent=money(value/$('passengers').valueAsNumber);
    $('eachKm').textContent=money(value/distance);
    $('cost').textContent=money(cost);
  }
  function note(){
    const price=average();
    $('revert').hidden=!price||Number(rate.value)===price;
    $('origin').textContent=price?'Средняя цена по данным ППР на '+date+' · '+money(price)+'/л.':ev()?'Укажите тариф вашей станции зарядки.':'Нет данных по этому топливу. Укажите цену на АЗС.';
  }
  function update(){
    rate.value=average() || '';
    $('burnLabel').textContent=ev()?'Расход, кВт⋅ч/100 км':'Расход, л/100 км';
    $('rateLabel').textContent=ev()?'Тариф, ₽/кВт⋅ч':'Цена, ₽/л';
    $('volumeLabel').textContent=ev()?'Энергия':'Объём топлива';
    $('energyLabel').textContent=ev()?'На зарядку':'На топливо';
    $('station').href='https://yandex.ru/maps/?text='+encodeURIComponent((ev()?'Зарядные станции ':'АЗС ')+region.value);
    $('station').textContent=ev()?'Найти зарядку на карте':'Найти АЗС на карте';
    note();total();rows();
  }
  const specs=window.CAR_SPECS_DB || {};
  const models=Object.keys(specs).filter(k=>k.split('|').length===2 && specs[k].fuel>0);
  const labels=new Map(models.map(k=>[k.replace('|',' '),k]));
  for(const name of labels.keys()) $('models').append(new Option(name,name));
  $('vehicle').addEventListener('input',()=>{
    const spec=specs[labels.get($('vehicle').value)];
    $('specNote').textContent=spec?'Из справочника · '+num(spec.fuel)+' на 100 км. Сверьте расход и тип топлива с вашей комплектацией.':'Выберите модель из списка или введите расход вручную.';
    if(spec) {burn.value=spec.fuel;total()}
  });
  let expanded=false;
  function rows(){
    const q=$('filter').value.trim().toLowerCase().replace(/ё/g,'е');
    const exact=q.length>=3 ? Ownership.resolveTaxRegion(q):'';
    const filtered=names.filter(name=>name.toLowerCase().replace(/ё/g,'е').includes(q)||name===exact);
    if(filtered.includes(region.value)) filtered.unshift(...filtered.splice(filtered.indexOf(region.value),1));
    $('prices').replaceChildren();
    for(const name of filtered.slice(0,expanded?undefined:7)){
      const tr=document.createElement('tr');
      tr.classList.toggle('active',name===region.value);
      const th=document.createElement('th');th.scope='row';
      const button=document.createElement('button');button.textContent=name;
      button.onclick=()=>{region.value=name;update();region.focus();region.scrollIntoView({block:'center'})};
      th.append(button);tr.append(th);
      for(const type of ['92','95','dt']) tr.insertCell().textContent=db.regions[name][type]?.toLocaleString('ru-RU',{minimumFractionDigits:2}) || 'н/д';
      $('prices').append(tr);
    }
    $('count').textContent=filtered.length?'Найдено регионов: '+filtered.length+'. Нажмите на название, чтобы выбрать регион.':'Нет совпадений. Попробуйте название области или введите свою цену выше.';
    $('expand').hidden=filtered.length<=7;
    $('expand').textContent=expanded?'Свернуть':'Все регионы ('+filtered.length+')';
  }
  $('filter').oninput=()=>{expanded=false;rows()};
  $('expand').onclick=()=>{expanded=!expanded;rows();if(!expanded)$('filter').scrollIntoView()};
  if(db.url){
    const link=document.createElement('a');link.textContent='ППР';link.href=db.url;link.rel='noopener noreferrer';link.target='_blank';
    $('stamp').append('Средние цены в рублях за литр по данным ',link,' на '+date+'. Это сохранённый срез. На конкретной АЗС цена может отличаться.');
  }else $('stamp').textContent='Справочник временно недоступен. Укажите цену вручную.';
  region.onchange=grade.onchange=$('revert').onclick=update;
  $('tripForm').oninput=()=>{note();total()};
  $('jumpTrip').onclick=()=>{if(!$('tripForm').reportValidity())return;$('amount').scrollIntoView({block:'center'})};
  new IntersectionObserver(([entry])=>{ $('jumpTrip').hidden=entry.boundingClientRect.top<innerHeight; }).observe($('amount'));
  $('use').onclick=()=>{
    if(!$('tripForm').reportValidity())return;
    try{
      sessionStorage.setItem('av4_fuel',JSON.stringify({price:rate.valueAsNumber,grade:grade.value,burn:burn.valueAsNumber,region:region.value}));
      location.assign('./?trip=1');
    }catch{$('error').textContent='Хранилище недоступно. Перенесите цену и расход в смету вручную.'}
  };
  update();
})();
