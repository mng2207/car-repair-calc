const photoService = document.querySelector('meta[name="photo-service"]').content;

const SPECS_DB = window.CAR_SPECS_DB && typeof window.CAR_SPECS_DB === 'object'
  ? window.CAR_SPECS_DB
  : {};
const REGIONS_DATA = window.REGIONS_DB && typeof window.REGIONS_DB === 'object'
  ? window.REGIONS_DB
  : {};
const RUSSIA_LOCATIONS = Array.isArray(REGIONS_DATA.locations) ? REGIONS_DATA.locations : [];
const AVITO_REGION_SLUGS = REGIONS_DATA.avitoSlugs && typeof REGIONS_DATA.avitoSlugs === 'object'
  ? REGIONS_DATA.avitoSlugs
  : {};

function buildCatalog(specsDb, existingCatalog) {
  const merged = {};
  if (existingCatalog && typeof existingCatalog === 'object') {
    for (const [make, models] of Object.entries(existingCatalog)) {
      if (!models || typeof models !== 'object') continue;
      merged[make] = {};
      for (const [model, gens] of Object.entries(models)) {
        merged[make][model] = Array.isArray(gens) ? [...gens] : [];
      }
    }
  }
  if (specsDb && typeof specsDb === 'object') {
    for (const [key, val] of Object.entries(specsDb)) {
      if (key.includes('|')) {
        const parts = key.split('|').map((s) => s.trim()).filter(Boolean);
        if (parts.length >= 2) {
          const [make, model, gen] = parts;
          if (!merged[make]) merged[make] = {};
          if (!merged[make][model]) merged[make][model] = [];
          if (gen && !merged[make][model].includes(gen)) {
            merged[make][model].push(gen);
          }
        }
      } else if (val && typeof val === 'object' && !Array.isArray(val) && !('fuel' in val) && !('hp' in val)) {
        if (!merged[key]) merged[key] = {};
        for (const [model, gens] of Object.entries(val)) {
          if (!merged[key][model]) merged[key][model] = [];
          if (Array.isArray(gens)) {
            for (const g of gens) {
              if (g && !merged[key][model].includes(g)) {
                merged[key][model].push(g);
              }
            }
          }
        }
      }
    }
  }
  return merged;
}

const CATALOG = buildCatalog(SPECS_DB, window.CAR_CATALOG);

const WELD_OVERLAPPING_IDS = new Set([
  'sills_arches_rust',
  'bottom_floor_rust',
  'frame_weld',
  'floor_frame_weld',
  'body_weld',
  'sills_weld',
  'arches_weld',
  'local_paint_rust'
]);

function isOverlappingWeldItem(item) {
  if (!item || item.id === 'manual_weld_job') return false;
  if (WELD_OVERLAPPING_IDS.has(item.id)) return true;
  if (item.type === 'service') {
    const hay = `${item.title || ''} ${item.querySuffix || ''} ${item.id || ''}`.toLowerCase();
    if (/(?:свар|варит|днищ|лонжерон|рам[аеыу]|порог|арок|арк[аеиу]|гнил|корроз)/i.test(hay)) {
      return true;
    }
  }
  return false;
}

const PAINT_PRICING = {
  local: {
    budget: { min: 8000, max: 18000, label: 'бюджетный уровень' },
    medium: { min: 16000, max: 35000, label: 'средний уровень' },
    expensive: { min: 30000, max: 65000, label: 'дорогой сервис / детейлинг' }
  },
  full: {
    budget: { min: 55000, max: 95000, label: 'бюджетный уровень' },
    medium: { min: 100000, max: 170000, label: 'средний уровень' },
    expensive: { min: 180000, max: 320000, label: 'дорогой сервис / полный разбор' }
  }
};

const WELD_PRICING = {
  budget: { min: 12000, max: 28000, label: 'бюджетный уровень' },
  medium: { min: 28000, max: 65000, label: 'средний уровень' },
  expensive: { min: 65000, max: 140000, label: 'дорогой сервис / сложная сварка' }
};

let selectedMake = '';
let selectedModel = '';
let selectedRegion = '';
let activeDropdownType = null;
let activeHighlightIndex = -1;
let stateItems = [];
let attachedPhotos = [];
let photoAnalysis = null;
let photoTask = null;
let lastCalculation = '';
let currentStep = 1;
let preparingPhotos = false;

let paintEnabled = false;
let paintScope = 'local';
let paintTier = 'medium';
let detectedPaintHint = null;

let weldEnabled = false;
let weldTier = 'medium';
let detectedWeldHint = null;

let includeOwnership = false;

const el = (id) => document.getElementById(id);

const MAKE_ALIASES = {
  'ваз': 'Lada (ВАЗ)',
  'lada': 'Lada (ВАЗ)',
  'лада': 'Lada (ВАЗ)',
  'уаз': 'УАЗ',
  'uaz': 'УАЗ',
  'газ': 'ГАЗ',
  'gaz': 'ГАЗ',
  'москвич': 'Москвич',
  'мерседес': 'Mercedes-Benz',
  'mercedes': 'Mercedes-Benz',
  'бмв': 'BMW',
  'фольксваген': 'Volkswagen',
  'vw': 'Volkswagen',
  'тойота': 'Toyota',
  'киа': 'Kia',
  'хендай': 'Hyundai',
  'хёндай': 'Hyundai',
  'хундай': 'Hyundai',
  'ниссан': 'Nissan',
  'форд': 'Ford',
  'рено': 'Renault',
  'шкода': 'Skoda',
  'ауди': 'Audi',
  'мазда': 'Mazda',
  'митсубиси': 'Mitsubishi',
  'мицубиси': 'Mitsubishi',
  'субару': 'Subaru',
  'хонда': 'Honda',
  'шевроле': 'Chevrolet',
  'опель': 'Opel',
  'пежо': 'Peugeot',
  'ситроен': 'Citroen',
  'вольво': 'Volvo',
  'лексус': 'Lexus',
  'джили': 'Geely',
  'хавал': 'Haval',
  'чери': 'Chery',
  'чанган': 'Changan',
  'танк': 'Tank',
  'лисян': 'LiXiang'
};

function setPhotoStatus(text, type) {
  showStatus('photoStatusBox', text, type);
}

function showStatus(id, text, type = 'loading') {
  const box = el(id);
  if (!text) {
    box.className = 'photo-status';
    box.textContent = '';
    return;
  }
  box.className = `photo-status visible ${type}`;
  box.textContent = text;
}

function renderPhotoWindow() {
  const count = attachedPhotos.length;
  el('photoCountBadge').textContent = `${count} / 6`;

  const emptyEl = el('photoEmptyState');
  const gridEl = el('photoGrid');
  el('photoActions').hidden = !count;
  el('photoPrivacy').hidden = Boolean(photoAnalysis);
  if (photoService === 'openrouter') {
    el('photoPrivacy').textContent = 'При переходе дальше фото отправятся в OpenRouter для анализа.';
  }
  el('photoNextNote').textContent = count ? '' : 'Можно продолжить без фотографий';
  el('photoNextNote').hidden = Boolean(count);
  el('nextBtn').textContent = count && !photoAnalysis ? 'Разобрать фото и далее' : 'Далее';
  emptyEl.classList.toggle('hidden', count > 0);
  gridEl.classList.toggle('visible', count > 0);
  gridEl.replaceChildren();

  attachedPhotos.forEach((photo, idx) => {
    const card = document.createElement('div');
    card.className = 'photo-card';

    const img = document.createElement('img');
    img.src = photo.dataUrl;
    img.alt = `Фото ${idx + 1}`;

    const badge = document.createElement('span');
    badge.className = 'photo-index';
    badge.textContent = `#${idx + 1}`;

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'photo-del-btn';
    delBtn.title = 'Удалить это фото';
    delBtn.setAttribute('aria-label', `Удалить фото ${idx + 1}`);
    delBtn.textContent = '×';
    delBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      removePhotoById(photo.id);
    });

    card.appendChild(img);
    card.appendChild(badge);
    card.appendChild(delBtn);
    gridEl.appendChild(card);
  });

  if (count < 6) {
    const addTile = document.createElement('button');
    addTile.type = 'button';
    addTile.className = 'photo-add-tile';
    addTile.innerHTML = '<span style="font-size:1.3rem;line-height:1;">+</span><span>Добавить ещё</span>';
    addTile.addEventListener('click', () => el('photoFilesInput').click());
    gridEl.appendChild(addTile);
  }
}

function resetPhotoAnalysis() {
  cancelVision?.();
  showStatus('estimatePhotoError', '');
  photoTask = null;
  photoAnalysis = null;
  setPhotoStatus('');
  showStatus('detailsStatus', '');
  renderPhotoWindow();
}

function removePhotoById(id) {
  attachedPhotos = attachedPhotos.filter((p) => p.id !== id);
  resetPhotoAnalysis();
}

function clearAllPhotos() {
  attachedPhotos = [];
  resetPhotoAnalysis();
}

function preparePhotoItem(file) {
  return new Promise((resolve) => {
    function loadImage(source) {
      const img = new Image();
      img.onload = () => {
        const origW = img.width || 0;
        const origH = img.height || 0;
        const maxSide = 960;
        let w = origW;
        let h = origH;
        if (w > maxSide || h > maxSide) {
          if (w >= h) {
            h = Math.round((h * maxSide) / w);
            w = maxSide;
          } else {
            w = Math.round((w * maxSide) / h);
            h = maxSide;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, w);
        canvas.height = Math.max(1, h);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        const sig = `${origW}x${origH}_${dataUrl.slice(120, 220)}_${dataUrl.slice(-100)}`;
        resolve({
          id: `ph_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          dataUrl,
          width: origW,
          height: origH,
          sig
        });
      };
      img.onerror = () => resolve(null);
      img.src = source;
    }
    const reader = new FileReader();
    reader.onload = () => loadImage(reader.result);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

async function addPhotoFiles(fileList) {
  if (preparingPhotos) return;
  const files = Array.from(fileList || []).filter((f) => f && f.type && f.type.startsWith('image/'));
  if (files.length === 0) return;

  if (attachedPhotos.length >= 6) {
    setPhotoStatus('Уже добавлено максимум 6 фотографий. Удали лишние кнопкой «×» на карточке.', 'warn');
    return;
  }

  preparingPhotos = true;
  updateNavigation();
  setPhotoStatus('Подготавливаем фото…');
  let addedCount = 0;
  let duplicateCount = 0;

  for (const f of files) {
    if (attachedPhotos.length >= 6) break;
    const item = await preparePhotoItem(f);
    if (!item) continue;
    if (attachedPhotos.some((existing) => existing.sig === item.sig)) {
      duplicateCount++;
      continue;
    }
    attachedPhotos.push(item);
    addedCount++;
  }

  preparingPhotos = false;
  updateNavigation();
  if (addedCount > 0) resetPhotoAnalysis();
  if (duplicateCount) setPhotoStatus(`Пропущено повторяющихся фото: ${duplicateCount}.`, 'warn');
  else if (!addedCount) setPhotoStatus('Не удалось прочитать файл. Попробуй другое фото.', 'err');
}

function fetchWithTimeout(url, options = {}, timeoutMs = 20000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, { ...options, signal: controller.signal })
    .finally(() => clearTimeout(timer));
}

function matchCatalogMakeAndModel(rawMake, rawModel, rawGen) {
  const makes = getAllMakes();
  let matchedMake = '';

  if (rawMake) {
    const low = rawMake.trim().toLowerCase();
    if (MAKE_ALIASES[low] && CATALOG[MAKE_ALIASES[low]]) {
      matchedMake = MAKE_ALIASES[low];
    } else {
      matchedMake =
        makes.find((m) => m.toLowerCase() === low) ||
        makes.find((m) => m.toLowerCase().includes(low) || low.includes(m.toLowerCase().split(' ')[0])) ||
        '';
    }
  }

  if (!matchedMake) return { make: '', model: '', gen: '' };

  const models = getModelsForMake(matchedMake);
  let matchedModel = '';
  if (rawModel) {
    const lowModel = rawModel.trim().toLowerCase();
    matchedModel =
      models.find((m) => m.toLowerCase() === lowModel) ||
      models.find((m) => m.toLowerCase().includes(lowModel) || lowModel.includes(m.toLowerCase().split('/')[0].trim())) ||
      '';
  }

  let matchedGen = '';
  if (matchedModel && rawGen) {
    const gens = CATALOG[matchedMake][matchedModel] || [];
    const lowGen = rawGen.trim().toLowerCase();
    matchedGen = gens.find((g) => g.toLowerCase() === lowGen || g.toLowerCase().includes(lowGen)) || '';
  }

  return { make: matchedMake, model: matchedModel, gen: matchedGen };
}

async function requestVisionEndpoint(photos) {
  if (photoService !== 'openrouter') return null;
  const resp = await fetchWithTimeout('./api/photos', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ photos: photos.map(photo => photo.dataUrl) })
  }, 20000);

  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status}`);
  }

  const data = await resp.json();
  const rawContent = data.content || '';
  if (!rawContent.trim()) throw new Error('Пустой ответ модели');

  const jsonMatch = rawContent.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    const parsed = JSON.parse(jsonMatch[0]);
    const commentText = String(parsed.visualComment || '');
    const inferredWeld = Boolean(parsed.suggestWeld) || RepairEstimate.PHOTO_SEVERE_RUST_PATTERN.test(commentText);
    const inferredFullPaint = parsed.paintScope === 'full' || /(?:полмашины|пол\s+авто|нескольк\w+\s+элемент|всю\s+красить|облив|полн\w+\s+окрас|порог\w*.*двер\w*.*багажник)/i.test(commentText);
    const inferredPaint = Boolean(parsed.suggestPaint) || inferredFullPaint || /(?:покрас|перекрас|окрас|вмятин|царапин|облез|ржав|корроз)/i.test(commentText);

    return {
      make: String(parsed.make || ''),
      model: String(parsed.model || ''),
      generation: String(parsed.generation || ''),
      visualComment: commentText,
      city: String(parsed.city || ''),
      price: parsed.price,
      year: parsed.year,
      description: String(parsed.description || '').slice(0, 10000),
      suggestPaint: inferredPaint,
      paintScope: inferredFullPaint ? 'full' : 'local',
      paintReason: String(parsed.paintReason || ''),
      suggestWeld: inferredWeld,
      weldReason: String(parsed.weldReason || '')
    };
  }

  const cleanText = rawContent.replace(/```[a-z]*|```/gi, '').trim();
  const isFull = /(?:полмашины|пол\s+авто|полн\w+\s+окрас|облив|всю\s+красить|нескольк\w+\s+элемент)/i.test(cleanText);
  return {
    make: '',
    model: '',
    generation: '',
    visualComment: cleanText,
    suggestPaint: /(?:покрас|перекрас|окрас|разнотон|облез|вмятин|ржав)/i.test(cleanText),
    paintScope: isFull ? 'full' : 'local',
    paintReason: '',
    suggestWeld: RepairEstimate.PHOTO_SEVERE_RUST_PATTERN.test(cleanText),
    weldReason: ''
  };
}

let visionWorker;
let cancelVision;
async function recognizeDamage(photos) {
  const blobs = await Promise.all(photos.map(photo => fetch(photo.dataUrl).then(r => r.blob())));
  if (!photos.every((photo, i) => attachedPhotos[i] === photo)) throw Error('Фото изменились');
  const worker = visionWorker ||= new Worker('./vision-worker.js');
  return new Promise((resolve, reject) => {
    let timer;
    const finish = result => {
      clearTimeout(timer);
      worker.onmessage = worker.onerror = cancelVision = null;
      if (result) resolve(result);
      else {
        worker.terminate();
        visionWorker = null;
        reject(Error('Анализ фото прерван'));
      }
    };
    cancelVision = () => finish(null);
    timer = setTimeout(cancelVision, 90000);
    worker.onerror = cancelVision;
    worker.onmessage = ({ data }) => {
      if (data.progress) {
        clearTimeout(timer);
        timer = setTimeout(cancelVision, 45000);
        showStatus('detailsStatus', 'Проверяем фото ' + data.progress + ' из ' + photos.length + '…');
      } else finish(data.failed ? null : data);
    };
    worker.postMessage(blobs);
  });
}

function startPhotoAnalysis() {
  if (!attachedPhotos.length || photoAnalysis || photoTask) return;
  const photos = attachedPhotos.slice();
  const task = requestVisionEndpoint(photos)
    .catch(() => null)
    .then(result => result || recognizeDamage(photos))
    .then(result => {
      if (photoTask !== task) return;
      photoAnalysis = result;
      showStatus('estimatePhotoError', '');
      if (!result.ids) fillListingFields(result);
      const message = result.ids ? '' : 'Фото учтены. Проверь данные автомобиля.';
      showStatus('detailsStatus', message, 'ok');
      setPhotoStatus(message, 'ok');
      renderPhotoWindow();
    })
    .catch(() => {
      if (photoTask !== task) return;
      const message = 'Анализ фото недоступен. В расчёте учтён только текст.';
      showStatus('detailsStatus', message, 'err');
      setPhotoStatus(message, 'err');
      showStatus('estimatePhotoError', message, 'err');
    })
    .finally(() => {
      if (photoTask === task) {
        photoTask = null;
        updateNavigation();
      }
    });
  photoTask = task;
  showStatus('detailsStatus', 'Идёт анализ фото. Пока можно заполнить данные авто.', 'loading');
}

function getAvitoRegionSlug(regionStr) {
  const norm = (regionStr || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!norm) return '';
  return AVITO_REGION_SLUGS[norm] || '';
}

function autoResizeTextarea(textarea, minH, maxH) {
  if (!textarea) return;
  textarea.style.height = 'auto';
  const nextH = Math.min(maxH, Math.max(minH, textarea.scrollHeight + 2));
  textarea.style.height = nextH + 'px';
}

function refreshAllTextareas() {
  autoResizeTextarea(el('listingText'), 120, 460);
  autoResizeTextarea(el('userComment'), 86, 320);
}

function parseCarPrice() {
  const digits = (el('carPrice').value || '').replace(/\D/g, '');
  return digits ? Number(digits) : 0;
}

function formatPriceInput() {
  const val = parseCarPrice();
  el('carPrice').value = val > 0 ? val.toLocaleString('ru-RU') : '';
}

function syncSpecsFromDb(make, model, gen) {
  if (!make || !model) return;
  const genKey = gen ? `${make}|${model}|${gen}` : '';
  const modelKey = `${make}|${model}`;
  let spec = (genKey && SPECS_DB[genKey]) || SPECS_DB[modelKey];
  if (!spec) {
    const prefix = `${make}|${model}|`;
    const fallbackKey = Object.keys(SPECS_DB).find((k) => k.startsWith(prefix));
    if (fallbackKey) spec = SPECS_DB[fallbackKey];
  }
  if (!spec) return;

  if (typeof spec.fuel === 'number') {
    el('specFuel').value = spec.fuel;
  }
  if (typeof spec.hp === 'number') {
    el('specHp').value = spec.hp;
  }
}

function calculateAnnualOwnership() {
  const insuranceYear = Math.max(0, parseFloat(el('insuranceYear').value) || 0);
  const mileage = Math.max(0, parseFloat(el('annualMileage').value) || 0);
  const fuelPrice = Math.max(0, parseFloat(el('fuelPrice').value) || 0);
  const fuelPer100 = Math.max(0, parseFloat(el('specFuel').value) || 0);
  const hp = Math.max(0, parseFloat(el('specHp').value) || 0);

  return Ownership.calculate({ insuranceYear, mileage, fuelPrice, fuelPer100, hp, region: selectedRegion });
}

function refreshOwnershipUI() {
  el('includeOwnershipToggle').checked = includeOwnership;
  const own = calculateAnnualOwnership();
  el('ownershipEstimateNote').textContent =
    `В год: ${formatRub(own.annualTotal)} (топливо ~${formatRub(own.annualFuel)} + страховка ${formatRub(own.insuranceYear)} + налог ${formatRub(own.annualTax)} · ${own.taxNote}, ${own.taxRate} ₽/л.с.)`;
}

function formatCarForMarketLink(make, model, gen) {
  const cleanMake = (make || '').replace(/\([^)]*\)/g, '').split('/')[0].trim();
  const cleanModel = (model || '').replace(/\([^)]*\)/g, '').split('/')[0].trim();

  let cleanGen = '';
  if (gen) {
    const rawGen = gen.replace(/\([^)]*\)/g, '').split('/')[0].trim();
    const meaningfulGen = rawGen
      .replace(/\b(?:поколение|рестайлинг|рест|дорест)\b/gi, '')
      .replace(/\b(?:I|II|III|IV|V|VI|VII|VIII|IX|X)\b/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    const modelLower = cleanModel.toLowerCase();
    const genLower = meaningfulGen.toLowerCase();
    if (meaningfulGen && genLower !== modelLower && !modelLower.includes(genLower)) {
      cleanGen = meaningfulGen;
    }
  }

  const parts = [];
  if (cleanMake) parts.push(cleanMake);
  if (cleanModel && cleanModel.toLowerCase() !== cleanMake.toLowerCase()) parts.push(cleanModel);
  if (cleanGen) parts.push(cleanGen);

  return parts.join(' ').trim();
}

function updateMarketPriceLink() {
  const link = el('marketPriceLink');
  const query = formatCarForMarketLink(selectedMake, selectedModel, el('carGen').value);
  const region = (selectedRegion || '').trim();
  const slug = getAvitoRegionSlug(region);
  const targetRegionSlug = slug || 'all';
  const qPart = query ? `?q=${encodeURIComponent(query)}` : '';

  link.href = `https://www.avito.ru/${targetRegionSlug}/avtomobili${qPart}`;

  if (query && region) {
    link.textContent = `Цены на ${query} (${region})`;
  } else if (query) {
    link.textContent = `Цены на ${query}`;
  } else if (region) {
    link.textContent = `Авто на Авито (${region})`;
  } else {
    link.textContent = 'Цены на Авито';
  }
}

function updateSpeedometer(totalMin, totalMax, ownershipExtra = 0) {
  const carPrice = parseCarPrice();
  const needle = el('gaugeNeedle');
  const verdictEl = el('meterVerdict');
  const subEl = el('meterSub');
  const badgeEl = el('meterRatioBadge');

  if (!carPrice || (totalMax === 0 && !ownershipExtra)) {
    needle.setAttribute('transform', 'translate(120, 118) rotate(-90)');
    verdictEl.className = 'meter-verdict idle';
    verdictEl.textContent = !carPrice ? 'Укажи цену на шаге «Данные авто»' : 'Пока нет оценки затрат';
    subEl.textContent = 'Здесь появится доля расходов от цены автомобиля.';
    badgeEl.textContent = '—';
    return;
  }

  const avgRepair = (totalMin + totalMax) / 2;
  const avgComparable = avgRepair + (includeOwnership ? ownershipExtra : 0);
  const ratioPct = (avgComparable / carPrice) * 100;
  const clampedPct = Math.min(70, Math.max(0, ratioPct));
  const angle = -90 + (clampedPct / 70) * 180;

  needle.setAttribute('transform', `translate(120, 118) rotate(${angle.toFixed(1)})`);
  badgeEl.textContent = `${Math.round(ratioPct)}% от цены авто`;

  if (ratioPct <= 10) {
    verdictEl.className = 'meter-verdict green';
    verdictEl.textContent = 'Стоит рассмотреть';
  } else if (ratioPct <= 35) {
    verdictEl.className = 'meter-verdict yellow';
    verdictEl.textContent = 'Так себе вариант';
  } else {
    verdictEl.className = 'meter-verdict red';
    verdictEl.textContent = 'Это того не стоит';
  }

  if (includeOwnership && ownershipExtra > 0) {
    subEl.textContent = `Вложения + год владения (~${formatRub(avgComparable)}) при цене авто ${formatRub(carPrice)}`;
  } else {
    subEl.textContent = `Средние вложения: ${formatRub(avgRepair)} при цене авто ${formatRub(carPrice)}`;
  }
}

function buildManualPaintItem() {
  const seg = RepairEstimate.detectSegmentMultiplier(selectedMake, selectedModel);
  const base = (PAINT_PRICING[paintScope] && PAINT_PRICING[paintScope][paintTier]) || PAINT_PRICING.local.medium;
  const step = paintScope === 'full' ? 5000 : 1000;

  const minVal = Math.max(2000, Math.round((base.min * seg.mult) / step) * step);
  const maxVal = Math.max(minVal + step, Math.round((base.max * seg.mult) / step) * step);

  const scopeTitle = paintScope === 'full'
    ? 'Общая покраска кузова автомобиля'
    : 'Локальная покраска элементов кузова';
  const querySuffix = paintScope === 'full'
    ? 'полная покраска автомобиля'
    : 'локальная покраска кузова';

  return {
    id: 'manual_paint_job',
    title: scopeTitle,
    min: minVal,
    max: maxVal,
    type: 'service',
    querySuffix,
    reason: `Выбрано вручную: ${paintScope === 'full' ? 'общая покраска' : 'локальная покраска'}, ${base.label} (${seg.label}).`
  };
}

function buildManualWeldItem() {
  const seg = RepairEstimate.detectSegmentMultiplier(selectedMake, selectedModel);
  const base = WELD_PRICING[weldTier] || WELD_PRICING.medium;
  const step = 2000;

  const minVal = Math.max(3000, Math.round((base.min * seg.mult) / step) * step);
  const maxVal = Math.max(minVal + step, Math.round((base.max * seg.mult) / step) * step);

  return {
    id: 'manual_weld_job',
    title: 'Сварочные работы по кузову',
    min: minVal,
    max: maxVal,
    type: 'service',
    querySuffix: 'сварочные работы кузов ремонт',
    reason: `Выбрано вручную: сварочные работы, ${base.label} (${seg.label}).`
  };
}

// Сохраняем исходные позиции, пока их заменяет общая оценка сварки.
let coveredByWelding = [];

function syncManualWorksInItems() {
  if (weldEnabled) {
    coveredByWelding.push(...stateItems.filter(isOverlappingWeldItem));
    stateItems = stateItems.filter(item => !isOverlappingWeldItem(item));
  } else {
    stateItems.push(...coveredByWelding);
    coveredByWelding = [];
  }
  for (const [enabled, item] of [[paintEnabled, buildManualPaintItem()], [weldEnabled, buildManualWeldItem()]]) {
    const index = stateItems.findIndex(current => current.id === item.id);
    if (!enabled) {
      if (index !== -1) stateItems.splice(index, 1);
    } else if (index === -1) {
      stateItems.unshift(item);
    } else if (stateItems[index].reason !== item.reason) {
      stateItems[index] = item;
    }
  }
}

function refreshPaintUI() {
  el('paintToggle').checked = paintEnabled;
  el('paintControls').classList.toggle('open', paintEnabled);

  el('paintScopeGroup').querySelectorAll('.seg-btn').forEach((btn) => {
    btn.setAttribute('aria-pressed', btn.classList.toggle('active', btn.dataset.scope === paintScope));
  });
  el('paintTierGroup').querySelectorAll('.seg-btn').forEach((btn) => {
    btn.setAttribute('aria-pressed', btn.classList.toggle('active', btn.dataset.tier === paintTier));
  });

  if (paintEnabled) {
    const preview = buildManualPaintItem();
    el('paintEstimateNote').textContent = `Ориентир по покраске: ${formatRub(preview.min)} – ${formatRub(preview.max)}`;
  } else {
    el('paintEstimateNote').textContent = '';
  }

  const alertBox = el('paintAlertBox');
  if (!paintEnabled && detectedPaintHint) {
    const scopeLabel = detectedPaintHint.scope === 'full' ? 'общая покраска' : 'локальная покраска';
    el('paintAlertText').textContent = `Возможны дефекты ЛКП. Рекомендуется ${scopeLabel}.`;
    el('paintAlertEnableBtn').textContent = `Включить (${scopeLabel})`;
    alertBox.classList.add('visible');
  } else {
    alertBox.classList.remove('visible');
  }
}

function refreshWeldUI() {
  el('weldToggle').checked = weldEnabled;
  el('weldControls').classList.toggle('open', weldEnabled);

  el('weldTierGroup').querySelectorAll('.seg-btn').forEach((btn) => {
    btn.setAttribute('aria-pressed', btn.classList.toggle('active', btn.dataset.tier === weldTier));
  });

  if (weldEnabled) {
    const preview = buildManualWeldItem();
    el('weldEstimateNote').textContent = `Ориентир по сварке: ${formatRub(preview.min)} – ${formatRub(preview.max)}`;
  } else {
    el('weldEstimateNote').textContent = '';
  }

  const alertBox = el('weldAlertBox');
  if (!weldEnabled && detectedWeldHint) {
    el('weldAlertText').textContent = 'Возможна коррозия кузова. Проверь, нужна ли сварка.';
    el('weldAlertEnableBtn').textContent = 'Включить сварку';
    alertBox.classList.add('visible');
  } else {
    alertBox.classList.remove('visible');
  }
}

function getAllMakes() {
  return Object.keys(CATALOG).sort((a, b) => a.localeCompare(b, 'ru'));
}

function getModelsForMake(make) {
  if (!make || !CATALOG[make]) return [];
  return Object.keys(CATALOG[make]).sort((a, b) => a.localeCompare(b, 'ru'));
}

function filterOptions(list, query) {
  const q = (query || '').trim().toLowerCase();
  if (!q) return list;
  const starts = list.filter((item) => item.toLowerCase().startsWith(q));
  const contains = list.filter((item) => !item.toLowerCase().startsWith(q) && item.toLowerCase().includes(q));
  return [...starts, ...contains];
}

function updateClearButtons() {
  el('clearMakeBtn').classList.toggle('visible', Boolean(el('carMake').value));
  el('clearModelBtn').classList.toggle('visible', Boolean(el('carModel').value) && !el('carModel').disabled);
  el('clearRegionBtn').classList.toggle('visible', Boolean(el('carRegion').value));
}

function closeDropdowns() {
  el('carMakeList').classList.remove('open');
  el('carModelList').classList.remove('open');
  el('carRegionList').classList.remove('open');
  activeDropdownType = null;
  activeHighlightIndex = -1;
}

function renderDropdown(type, filterText) {
  let listEl;
  let source;
  if (type === 'make') {
    listEl = el('carMakeList');
    source = getAllMakes();
  } else if (type === 'model') {
    listEl = el('carModelList');
    source = getModelsForMake(selectedMake);
  } else {
    listEl = el('carRegionList');
    source = RUSSIA_LOCATIONS;
  }

  const matches = filterOptions(source, filterText);

  listEl.innerHTML = '';
  activeDropdownType = type;
  activeHighlightIndex = -1;

  if (matches.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'combo-empty';
    empty.textContent = type === 'region'
      ? 'Нет в списке — можно оставить свой вариант'
      : 'Ничего не найдено';
    listEl.appendChild(empty);
  } else {
    matches.forEach((item, idx) => {
      const div = document.createElement('div');
      div.className = 'combo-item';
      div.textContent = item;
      div.dataset.value = item;
      div.dataset.index = String(idx);
      div.addEventListener('mousedown', (e) => {
        e.preventDefault();
        if (type === 'make') {
          applyMakeSelection(item);
        } else if (type === 'model') {
          applyModelSelection(item);
        } else {
          applyRegionSelection(item);
        }
      });
      listEl.appendChild(div);
    });
  }

  if (type !== 'make') el('carMakeList').classList.remove('open');
  if (type !== 'model') el('carModelList').classList.remove('open');
  if (type !== 'region') el('carRegionList').classList.remove('open');
  listEl.classList.add('open');
}

function highlightDropdownItem(listEl, newIndex) {
  const items = Array.from(listEl.querySelectorAll('.combo-item'));
  if (items.length === 0) return;
  items.forEach((elItem) => elItem.classList.remove('active'));
  activeHighlightIndex = (newIndex + items.length) % items.length;
  const target = items[activeHighlightIndex];
  target.classList.add('active');
  target.scrollIntoView({ block: 'nearest' });
}

function applyRegionSelection(regionVal) {
  selectedRegion = (regionVal || '').trim();
  el('carRegion').value = selectedRegion;
  closeDropdowns();
  updateClearButtons();
  updateMarketPriceLink();
  refreshOwnershipUI();
  saveState();
  render();
}

function applyMakeSelection(make, presetModel = '', presetGen = '', skipSpecs = false) {
  selectedMake = make && CATALOG[make] ? make : '';
  el('carMake').value = selectedMake;
  closeDropdowns();

  const modelInput = el('carModel');
  const genSelect = el('carGen');

  if (!selectedMake) {
    selectedModel = '';
    modelInput.value = '';
    modelInput.disabled = true;
    genSelect.innerHTML = '<option value=""></option>';
    genSelect.disabled = true;
  } else {
    modelInput.disabled = false;
    if (presetModel && CATALOG[selectedMake][presetModel]) {
      applyModelSelection(presetModel, presetGen, true, skipSpecs);
    } else {
      selectedModel = '';
      modelInput.value = '';
      genSelect.innerHTML = '<option value=""></option>';
      genSelect.disabled = true;
    }
  }

  updateClearButtons();
  updateMarketPriceLink();
  if (paintEnabled || weldEnabled) {
    syncManualWorksInItems();
    refreshPaintUI();
    refreshWeldUI();
  }
  refreshOwnershipUI();
  saveState();
  render();
}

function applyModelSelection(model, presetGen = '', skipSaveRender = false, skipSpecs = false) {
  const models = CATALOG[selectedMake] || {};
  selectedModel = model && models[model] ? model : '';
  el('carModel').value = selectedModel;
  closeDropdowns();

  const genSelect = el('carGen');
  const gens = selectedModel ? models[selectedModel] : [];

  if (!gens || gens.length === 0) {
    genSelect.innerHTML = '<option value=""></option>';
    genSelect.disabled = true;
  } else {
    genSelect.disabled = false;
    genSelect.innerHTML = '<option value=""></option>' +
      gens.map((g) => `<option value="${g}">${g}</option>`).join('');
    if (presetGen && gens.includes(presetGen)) {
      genSelect.value = presetGen;
    }
  }

  if (!skipSpecs && selectedMake && selectedModel) {
    syncSpecsFromDb(selectedMake, selectedModel, genSelect.value);
  }

  updateClearButtons();
  updateMarketPriceLink();
  if (paintEnabled || weldEnabled) {
    syncManualWorksInItems();
    refreshPaintUI();
    refreshWeldUI();
  }
  refreshOwnershipUI();
  if (!skipSaveRender) {
    saveState();
    render();
  }
}

function formatRub(num) {
  return Math.round(num).toLocaleString('ru-RU') + ' ₽';
}

function formatCarForQuery(make, model, gen) {
  const cleanMake = (make || '').replace(/\([^)]*\)/g, '').split('/')[0].trim();
  const cleanModel = (model || '').replace(/\([^)]*\)/g, '').split('/')[0].trim();

  let cleanGen = '';
  if (gen) {
    const rawGen = gen.replace(/\([^)]*\)/g, '').split('/')[0].trim();
    const meaningfulGen = rawGen
      .replace(/\b(?:поколение|рестайлинг|рест|дорест)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim();

    const modelLower = cleanModel.toLowerCase();
    const genLower = meaningfulGen.toLowerCase();
    if (meaningfulGen && genLower !== modelLower && !modelLower.includes(genLower)) {
      cleanGen = meaningfulGen;
    }
  }

  const parts = [];
  if (cleanMake) parts.push(cleanMake);
  if (cleanModel && cleanModel.toLowerCase() !== cleanMake.toLowerCase()) parts.push(cleanModel);
  if (cleanGen) parts.push(cleanGen);

  return parts.join(' ').trim();
}

function buildSearchLinks(make, model, gen, suffix, type = 'part', region = selectedRegion) {
  const carPrefix = formatCarForQuery(make, model, gen);
  const cleanSuffix = (suffix || '').replace(/\s+/g, ' ').trim();
  const cleanRegion = (region || '').replace(/\s+/g, ' ').trim();
  const baseQuery = [carPrefix, cleanSuffix].filter(Boolean).join(' ').trim();
  const queryWithRegion = [baseQuery, cleanRegion].filter(Boolean).join(' ').trim();

  const avitoSlug = getAvitoRegionSlug(cleanRegion);
  const qBase = encodeURIComponent(baseQuery);
  const qReg = encodeURIComponent(queryWithRegion);

  if (type === 'service') {
    const avitoServiceUrl = avitoSlug
      ? `https://www.avito.ru/${avitoSlug}/predlozheniya_uslug?q=${qBase}`
      : `https://www.avito.ru/all/predlozheniya_uslug?q=${qReg}`;

    return [
      { label: 'Яндекс Услуги', url: `https://uslugi.yandex.ru/search?text=${qReg}` },
      { label: 'Авито Услуги', url: avitoServiceUrl },
      { label: 'Яндекс Карты', url: `https://yandex.ru/maps/?text=${qReg}` }
    ];
  }

  const avitoPartUrl = avitoSlug
    ? `https://www.avito.ru/${avitoSlug}?q=${qBase}`
    : `https://www.avito.ru/all?q=${qReg}`;

  return [
    { label: 'Авито', url: avitoPartUrl },
    { label: 'Дром База', url: `https://baza.drom.ru/?query=${qReg}` },
    { label: 'Яндекс Маркет', url: `https://market.yandex.ru/search?text=${qBase}` }
  ];
}

function render() {
  const make = selectedMake;
  const model = selectedModel;
  const gen = el('carGen').value;
  const region = selectedRegion;

  refreshOwnershipUI();
  const own = calculateAnnualOwnership();
  const ownershipAdd = includeOwnership ? Math.round(own.annualTotal) : 0;

  const repairMin = stateItems.reduce((acc, item) => acc + Number(item.min || 0), 0);
  const repairMax = stateItems.reduce((acc, item) => acc + Number(item.max || 0), 0);

  const displayMin = repairMin + ownershipAdd;
  const displayMax = repairMax + ownershipAdd;

  el('totalRangeLabel').textContent = includeOwnership
    ? 'Вложения + годовое владение'
    : 'Примерная вилка затрат на доведение до ума';
  el('totalRange').textContent = `${formatRub(displayMin)} – ${formatRub(displayMax)}`;

  const subLineEl = el('ownershipSummaryLine');
  if (includeOwnership) {
    subLineEl.style.display = 'block';
    subLineEl.textContent = `В т.ч. вложения: ${formatRub(repairMin)} – ${formatRub(repairMax)} · Год владения: ${formatRub(ownershipAdd)} (налог ${formatRub(own.annualTax)})`;
  } else {
    subLineEl.style.display = 'none';
    subLineEl.textContent = '';
  }

  const carLabel = [make, model, gen].filter(Boolean).join(' ') || 'не указано';
  const regionLabel = region ? ` · Регион: ${region}` : '';
  el('carSummaryText').textContent = `Авто: ${carLabel}${regionLabel} · Позиций в расчёте: ${stateItems.length}`;

  updateSpeedometer(repairMin, repairMax, ownershipAdd);

  const listEl = el('itemsList');
  const glassItems = stateItems.filter(i => ['windshield','rear_trunk_glass','side_glass','generic_glass'].includes(i.id));
  el('glassReview').hidden = !(glassItems.length === 1 && !glassItems[0].title.includes('×') &&
    /стекла|стекол/.test(RepairEstimate.sanitizeHomoglyphs(el('listingText').value).toLowerCase().replace(/ё/g,'е')));
  listEl.innerHTML = '';

  if (stateItems.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'note';
    empty.textContent = detectedPaintHint && !paintEnabled
      ? 'Покраска пока не включена в сумму. Проверь подсказку у переключателя покраски.'
      : 'Пока нет позиций. Добавь их вручную или уточни описание на шаге «Данные авто».';
    listEl.appendChild(empty);
    return;
  }

  stateItems.forEach((item, index) => {
    const card = document.createElement('div');
    card.className = 'item-card';

    const freshLinks = buildSearchLinks(make, model, gen, item.querySuffix || item.title, item.type, region);
    const linksHtml = freshLinks
      .map((l) => `<a href="${l.url}" target="_blank" rel="noopener noreferrer">${l.label}</a>`)
      .join('');

    card.innerHTML = `
      <div class="item-top">
        <div class="item-title"></div>
        <div class="item-price">${formatRub(item.min)} – ${formatRub(item.max)}</div>
      </div>
      <div class="item-reason"></div>
      <div class="edit-row" id="editRow_${index}">
        <input type="number" min="0" step="500" id="editMin_${index}" aria-label="Минимальная стоимость в рублях" value="${item.min}" placeholder="Мин, ₽" />
        <input type="number" min="0" step="500" id="editMax_${index}" aria-label="Максимальная стоимость в рублях" value="${item.max}" placeholder="Макс, ₽" />
        <button class="btn-small" type="button" data-save="${index}">ОК</button>
      </div>
      <div class="links">
        ${linksHtml}
        <button class="btn-small" type="button" data-toggle-edit="${index}">Изменить сумму</button>
        <button class="btn-small btn-danger" type="button" data-del="${index}">Удалить</button>
      </div>
    `;
    card.querySelector('.item-title').textContent = item.title;
    card.querySelector('.item-reason').textContent = item.reason;
    listEl.appendChild(card);
  });

  listEl.querySelectorAll('[data-toggle-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = btn.getAttribute('data-toggle-edit');
      el(`editRow_${idx}`).classList.toggle('active');
    });
  });

  listEl.querySelectorAll('[data-save]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-save'));
      const newMin = Math.max(0, Number(el(`editMin_${idx}`).value) || 0);
      const newMax = Math.max(newMin, Number(el(`editMax_${idx}`).value) || newMin);
      stateItems[idx].min = newMin;
      stateItems[idx].max = newMax;
      stateItems[idx].edited = true;
      saveState();
      render();
    });
  });

  listEl.querySelectorAll('[data-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-del'));
      const removed = stateItems[idx];
      stateItems.splice(idx, 1);
      if (removed && removed.id === 'manual_paint_job') {
        paintEnabled = false;
        refreshPaintUI();
      }
      if (removed && removed.id === 'manual_weld_job') {
        weldEnabled = false;
        syncManualWorksInItems();
        refreshWeldUI();
      }
      saveState();
      render();
    });
  });
}

let restoring = false;
function saveState() {
  if (restoring || el('listingText').defaultValue) return;
  try {
    localStorage.setItem('car_calc_state_v29', JSON.stringify({
      lastCalculation,
      coveredByWelding,
      make: selectedMake,
      model: selectedModel,
      gen: el('carGen').value,
      region: selectedRegion,
      carPrice: parseCarPrice(),
      listingText: el('listingText').value,
      userComment: el('userComment').value,
      paintEnabled,
      paintScope,
      paintTier,
      detectedPaintHint,
      weldEnabled,
      weldTier,
      detectedWeldHint,
      includeOwnership,
      insuranceYear: el('insuranceYear').value,
      annualMileage: el('annualMileage').value,
      fuelPrice: el('fuelPrice').value,
      specFuel: el('specFuel').value,
      specHp: el('specHp').value,
      items: stateItems
    }));
  } catch (_) {}
}

function loadState() {
  restoring = true;
  try {
    const raw =
      localStorage.getItem('car_calc_state_v29') ||
      localStorage.getItem('car_calc_state_v28') ||
      localStorage.getItem('car_calc_state_v27') ||
      localStorage.getItem('car_calc_state_v26') ||
      localStorage.getItem('car_calc_state_v25') ||
      localStorage.getItem('car_calc_state_v24') ||
      localStorage.getItem('car_calc_state_v23') ||
      localStorage.getItem('car_calc_state_v22') ||
      localStorage.getItem('car_calc_state_v21');
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (saved.insuranceYear !== undefined) el('insuranceYear').value = saved.insuranceYear;
    if (saved.annualMileage !== undefined) el('annualMileage').value = saved.annualMileage;
    if (saved.fuelPrice !== undefined) el('fuelPrice').value = saved.fuelPrice;
    if (saved.specFuel !== undefined) el('specFuel').value = saved.specFuel;
    if (saved.specHp !== undefined) el('specHp').value = saved.specHp;
    if (typeof saved.includeOwnership === 'boolean') includeOwnership = saved.includeOwnership;

    if (saved.make && CATALOG[saved.make]) {
      const skipSpecs = saved.specFuel !== undefined || saved.specHp !== undefined;
      applyMakeSelection(saved.make, saved.model || '', saved.gen || '', skipSpecs);
    }
    if (saved.region) {
      selectedRegion = String(saved.region).trim();
      el('carRegion').value = selectedRegion;
    }
    if (saved.carPrice) {
      el('carPrice').value = Number(saved.carPrice).toLocaleString('ru-RU');
    }
    if (saved.listingText !== undefined) el('listingText').value = saved.listingText;
    if (saved.userComment !== undefined) el('userComment').value = saved.userComment;
    lastCalculation = saved.lastCalculation || '';
    if (Array.isArray(saved.coveredByWelding)) coveredByWelding = saved.coveredByWelding;
    if (typeof saved.paintEnabled === 'boolean') paintEnabled = saved.paintEnabled;
    if (saved.paintScope === 'local' || saved.paintScope === 'full') paintScope = saved.paintScope;
    if (['budget', 'medium', 'expensive'].includes(saved.paintTier)) paintTier = saved.paintTier;
    if (saved.detectedPaintHint) detectedPaintHint = saved.detectedPaintHint;
    if (typeof saved.weldEnabled === 'boolean') weldEnabled = saved.weldEnabled;
    if (['budget', 'medium', 'expensive'].includes(saved.weldTier)) weldTier = saved.weldTier;
    if (saved.detectedWeldHint) detectedWeldHint = saved.detectedWeldHint;
    if (Array.isArray(saved.items)) stateItems = saved.items;
  } catch (_) {
    // Расчёт доступен и без локального хранилища.
  } finally {
    restoring = false;
  }
}

function handleCalculate() {
  const listing = el('listingText').value.trim();
  const comment = el('userComment').value.trim();
  const gen = el('carGen').value;
  const inputs = JSON.stringify(['damage-v5', Boolean(photoAnalysis), selectedMake, selectedModel, gen, listing, comment, attachedPhotos.map(p => p.id)]);
  if (inputs !== lastCalculation) {
    const result = RepairEstimate.runPrioritizedRules(photoAnalysis, comment, listing, selectedMake, selectedModel, gen);
    detectedPaintHint = result.paintHint;
    detectedWeldHint = result.weldHint;
    const previous = [...stateItems, ...coveredByWelding];
    const edits = new Map(previous.filter(item => item.edited).map(item => [item.id, item]));
    const manual = stateItems.filter(item => item.id.startsWith('custom_') || item.id.startsWith('manual_'));
    for (const item of result.items) {
      const edit = edits.get(item.id);
      if (edit && edit.reason === item.reason) {
        item.min = edit.min;
        item.max = edit.max;
        item.edited = true;
      }
    }
    stateItems = [...result.items, ...manual];
    coveredByWelding = [];
    lastCalculation = inputs;
  }
  syncManualWorksInItems();
  refreshPaintUI();
  refreshWeldUI();
  render();
}

const steps = [el('photosStep'), el('detailsStep'), el('estimateStep')];
const stepButtons = document.querySelectorAll('[data-step]');
let waitingForEstimate = false;

function updateNavigation() {
  for (const button of stepButtons) {
    const destination = Number(button.dataset.step);
    button.disabled = preparingPhotos || (waitingForEstimate && destination === 3);
    if (button.hasAttribute('aria-controls')) {
      if (destination === currentStep) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
      button.classList.toggle('complete', destination < currentStep);
    }
  }
  el('calcBtn').textContent = waitingForEstimate ? 'Анализ фото…' : 'Рассчитать вложения';
  el('photoDropzone').inert = preparingPhotos;
  el('clearAllPhotosBtn').disabled = preparingPhotos;
}

function showStep(number) {
  closeDropdowns();
  currentStep = number;
  steps.forEach((section, index) => section.hidden = index !== number - 1);
  if (number === 2) refreshAllTextareas();
  updateNavigation();
  saveState();
  steps[number - 1].focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

async function goToStep(number) {
  if (number === currentStep || preparingPhotos) return;
  if (number === 1) {
    waitingForEstimate = false;
    showStep(1);
    return;
  }
  if (currentStep === 1) startPhotoAnalysis();
  if (number === 2 || photoTask) showStep(2);
  if (number !== 3) return;
  if (photoTask) {
    waitingForEstimate = true;
    updateNavigation();
    const pending = photoTask;
    await pending;
    if (!waitingForEstimate || currentStep !== 2 || photoTask) return;
    waitingForEstimate = false;
  }
  handleCalculate();
  showStep(3);
}

stepButtons.forEach(button => {
  button.addEventListener('click', () => goToStep(Number(button.dataset.step)));
});

function fillListingFields(fields) {
  const match = matchCatalogMakeAndModel(
    String(fields.make || selectedMake), String(fields.model || ''), String(fields.generation || '')
  );
  const compatible = !selectedMake || selectedMake === match.make;
  if (match.make && compatible && (!selectedModel || selectedModel === match.model)) {
    const generation = match.gen || ListingImport.generation(
      match.make, match.model, Number(fields.year), fields.description
    );
    if (!el('carGen').value && (!selectedModel || generation)) {
      applyMakeSelection(match.make, match.model, generation);
    }
  }
  if (fields.city && !el('carRegion').value.trim()) applyRegionSelection(String(fields.city).slice(0, 100));
  const price = String(fields.price || '').replace(/[^0-9]/g, '');
  if (!parseCarPrice() && /^\d{4,9}$/.test(price)) {
    el('carPrice').value = price;
    formatPriceInput();
  }
  if (fields.description && !el('listingText').value.trim()) {
    el('listingText').value = String(fields.description).slice(0, 10000);
    refreshAllTextareas();
  }
  if (compatible && Number(fields.hp) > 0 && Number(fields.hp) < 3000) {
    el('specHp').value = Number(fields.hp);
    refreshOwnershipUI();
  }
  saveState();
}

el('listingText').addEventListener('paste', event => {
  const text = event.clipboardData?.getData('text/plain') || '';
  const fields = ListingImport.fromText(text);
  if (fields.make || fields.price) fillListingFields(fields);
});

el('photoEmptyState').addEventListener('click', () => el('photoFilesInput').click());
el('clearAllPhotosBtn').addEventListener('click', clearAllPhotos);

el('photoFilesInput').addEventListener('change', (e) => {
  addPhotoFiles(e.target.files);
  e.target.value = '';
});

const dropzone = el('photoDropzone');
dropzone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropzone.classList.add('dragover');
});
dropzone.addEventListener('dragleave', () => {
  dropzone.classList.remove('dragover');
});
dropzone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropzone.classList.remove('dragover');
  if (e.dataTransfer?.files?.length) {
    addPhotoFiles(e.dataTransfer.files);
  }
});

document.addEventListener('paste', (e) => {
  if (currentStep !== 1 || preparingPhotos) return;
  const items = e.clipboardData?.items;
  if (!items) return;
  const imageFiles = [];
  for (const item of items) {
    if (item.type && item.type.startsWith('image/')) {
      const f = item.getAsFile();
      if (f) imageFiles.push(f);
    }
  }
  if (imageFiles.length > 0) {
    e.preventDefault();
    addPhotoFiles(imageFiles);
  }
});

el('includeOwnershipToggle').addEventListener('change', (e) => {
  includeOwnership = Boolean(e.target.checked);
  refreshOwnershipUI();
  saveState();
  render();
});

['insuranceYear', 'annualMileage', 'fuelPrice', 'specFuel', 'specHp'].forEach((id) => {
  el(id).addEventListener('input', () => {
    refreshOwnershipUI();
    saveState();
    render();
  });
});

el('paintToggle').addEventListener('change', (e) => {
  paintEnabled = Boolean(e.target.checked);
  syncManualWorksInItems();
  refreshPaintUI();
  saveState();
  render();
});

el('paintScopeGroup').addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn) return;
  paintScope = btn.dataset.scope;
  syncManualWorksInItems();
  refreshPaintUI();
  saveState();
  render();
});

el('paintTierGroup').addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn) return;
  paintTier = btn.dataset.tier;
  syncManualWorksInItems();
  refreshPaintUI();
  saveState();
  render();
});

el('paintAlertEnableBtn').addEventListener('click', () => {
  if (detectedPaintHint && (detectedPaintHint.scope === 'local' || detectedPaintHint.scope === 'full')) {
    paintScope = detectedPaintHint.scope;
  }
  paintEnabled = true;
  syncManualWorksInItems();
  refreshPaintUI();
  saveState();
  render();
});

el('weldToggle').addEventListener('change', (e) => {
  weldEnabled = Boolean(e.target.checked);
  syncManualWorksInItems();
  refreshWeldUI();
  saveState();
  render();
});

el('weldTierGroup').addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn) return;
  weldTier = btn.dataset.tier;
  syncManualWorksInItems();
  refreshWeldUI();
  saveState();
  render();
});

el('weldAlertEnableBtn').addEventListener('click', () => {
  weldEnabled = true;
  syncManualWorksInItems();
  refreshWeldUI();
  saveState();
  render();
});

el('carMake').addEventListener('focus', () => {
  const filterStr = el('carMake').value === selectedMake ? '' : el('carMake').value;
  renderDropdown('make', filterStr);
});

el('carMake').addEventListener('click', () => {
  if (activeDropdownType !== 'make') {
    const filterStr = el('carMake').value === selectedMake ? '' : el('carMake').value;
    renderDropdown('make', filterStr);
  }
});

el('carMake').addEventListener('input', () => {
  const val = el('carMake').value;
  updateClearButtons();
  renderDropdown('make', val);

  const exact = getAllMakes().find((m) => m.toLowerCase() === val.trim().toLowerCase());
  if (exact && exact !== selectedMake) {
    applyMakeSelection(exact);
    renderDropdown('make', val);
  }
});

el('carMake').addEventListener('keydown', (e) => {
  const listEl = el('carMakeList');
  if (!listEl.classList.contains('open')) return;
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    highlightDropdownItem(listEl, activeHighlightIndex + 1);
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    highlightDropdownItem(listEl, activeHighlightIndex - 1);
  } else if (e.key === 'Enter') {
    e.preventDefault();
    const items = listEl.querySelectorAll('.combo-item');
    const chosen = activeHighlightIndex >= 0 ? items[activeHighlightIndex] : items[0];
    if (chosen) applyMakeSelection(chosen.dataset.value);
  } else if (e.key === 'Escape') {
    closeDropdowns();
  }
});

el('carMake').addEventListener('blur', () => {
  setTimeout(() => {
    if (!el('carMake').value.trim()) {
      if (selectedMake) applyMakeSelection('');
    } else if (el('carMake').value !== selectedMake) {
      el('carMake').value = selectedMake;
      updateClearButtons();
    }
    closeDropdowns();
  }, 120);
});

el('clearMakeBtn').addEventListener('click', () => {
  applyMakeSelection('');
  el('carMake').focus();
});

el('carModel').addEventListener('focus', () => {
  if (el('carModel').disabled) return;
  const filterStr = el('carModel').value === selectedModel ? '' : el('carModel').value;
  renderDropdown('model', filterStr);
});

el('carModel').addEventListener('click', () => {
  if (el('carModel').disabled) return;
  if (activeDropdownType !== 'model') {
    const filterStr = el('carModel').value === selectedModel ? '' : el('carModel').value;
    renderDropdown('model', filterStr);
  }
});

el('carModel').addEventListener('input', () => {
  if (el('carModel').disabled) return;
  const val = el('carModel').value;
  updateClearButtons();
  renderDropdown('model', val);

  const exact = getModelsForMake(selectedMake).find((m) => m.toLowerCase() === val.trim().toLowerCase());
  if (exact && exact !== selectedModel) {
    applyModelSelection(exact);
    renderDropdown('model', val);
  }
});

el('carModel').addEventListener('keydown', (e) => {
  const listEl = el('carModelList');
  if (!listEl.classList.contains('open')) return;
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    highlightDropdownItem(listEl, activeHighlightIndex + 1);
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    highlightDropdownItem(listEl, activeHighlightIndex - 1);
  } else if (e.key === 'Enter') {
    e.preventDefault();
    const items = listEl.querySelectorAll('.combo-item');
    const chosen = activeHighlightIndex >= 0 ? items[activeHighlightIndex] : items[0];
    if (chosen) applyModelSelection(chosen.dataset.value);
  } else if (e.key === 'Escape') {
    closeDropdowns();
  }
});

el('carModel').addEventListener('blur', () => {
  setTimeout(() => {
    if (!el('carModel').value.trim()) {
      if (selectedModel) applyModelSelection('');
    } else if (el('carModel').value !== selectedModel) {
      el('carModel').value = selectedModel;
      updateClearButtons();
    }
    closeDropdowns();
  }, 120);
});

el('clearModelBtn').addEventListener('click', () => {
  applyModelSelection('');
  el('carModel').focus();
});

el('carRegion').addEventListener('focus', () => {
  const filterStr = el('carRegion').value === selectedRegion ? '' : el('carRegion').value;
  renderDropdown('region', filterStr);
});

el('carRegion').addEventListener('click', () => {
  if (activeDropdownType !== 'region') {
    const filterStr = el('carRegion').value === selectedRegion ? '' : el('carRegion').value;
    renderDropdown('region', filterStr);
  }
});

el('carRegion').addEventListener('input', () => {
  const val = el('carRegion').value;
  selectedRegion = val.trim();
  updateClearButtons();
  updateMarketPriceLink();
  renderDropdown('region', val);
  saveState();
  render();
});

el('carRegion').addEventListener('keydown', (e) => {
  const listEl = el('carRegionList');
  if (!listEl.classList.contains('open')) return;
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    highlightDropdownItem(listEl, activeHighlightIndex + 1);
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    highlightDropdownItem(listEl, activeHighlightIndex - 1);
  } else if (e.key === 'Enter') {
    e.preventDefault();
    const items = listEl.querySelectorAll('.combo-item');
    if (activeHighlightIndex >= 0 && items[activeHighlightIndex]) {
      applyRegionSelection(items[activeHighlightIndex].dataset.value);
    } else {
      applyRegionSelection(el('carRegion').value);
    }
  } else if (e.key === 'Escape') {
    closeDropdowns();
  }
});

el('carRegion').addEventListener('blur', () => {
  setTimeout(() => {
    selectedRegion = el('carRegion').value.trim();
    el('carRegion').value = selectedRegion;
    updateClearButtons();
    updateMarketPriceLink();
    saveState();
    render();
    closeDropdowns();
  }, 120);
});

el('clearRegionBtn').addEventListener('click', () => {
  applyRegionSelection('');
  el('carRegion').focus();
});

document.addEventListener('click', (e) => {
  if (!e.target.closest('.combo-wrap')) {
    closeDropdowns();
  }
});

el('carGen').addEventListener('change', () => {
  if (selectedMake && selectedModel) {
    syncSpecsFromDb(selectedMake, selectedModel, el('carGen').value);
  }
  updateMarketPriceLink();
  if (paintEnabled || weldEnabled) {
    syncManualWorksInItems();
    refreshPaintUI();
    refreshWeldUI();
  }
  refreshOwnershipUI();
  saveState();
  render();
});

el('carPrice').addEventListener('input', () => {
  formatPriceInput();
  saveState();
  const own = calculateAnnualOwnership();
  const ownershipAdd = includeOwnership ? Math.round(own.annualTotal) : 0;
  const totalMin = stateItems.reduce((acc, item) => acc + Number(item.min || 0), 0);
  const totalMax = stateItems.reduce((acc, item) => acc + Number(item.max || 0), 0);
  updateSpeedometer(totalMin, totalMax, ownershipAdd);
});

for (const field of [el('listingText'), el('userComment')]) {
  field.addEventListener('input', () => {
    refreshAllTextareas();
    saveState();
  });
}

function clearCalculation() {
  applyMakeSelection('', '', '', true);
  clearAllPhotos();
  el('carPrice').value = '';
  el('listingText').value = '';
  el('userComment').value = '';
  el('carRegion').value = '';
  selectedRegion = '';
  el('customTitle').value = '';
  el('customMin').value = '';
  el('customMax').value = '';
  lastCalculation = '';
  coveredByWelding = [];
  paintEnabled = false;
  paintScope = 'local';
  paintTier = 'medium';
  detectedPaintHint = null;
  weldEnabled = false;
  weldTier = 'medium';
  detectedWeldHint = null;
  includeOwnership = false;
  el('insuranceYear').value = '15000';
  el('annualMileage').value = '15000';
  el('fuelPrice').value = '60';
  el('specFuel').value = '8.0';
  el('specHp').value = '120';
  stateItems = [];
  updateClearButtons();
  updateMarketPriceLink();
  refreshPaintUI();
  refreshWeldUI();
  refreshOwnershipUI();
  render();
  showStep(1);
}

el('clearBtn').addEventListener('click', clearCalculation);

el('addCustomBtn').addEventListener('click', () => {
  const title = el('customTitle').value.trim();
  const minVal = Number(el('customMin').value);
  const maxVal = Number(el('customMax').value);
  if (!title) return;

  const safeMin = Math.max(0, isNaN(minVal) ? 3000 : minVal);
  const safeMax = Math.max(safeMin, isNaN(maxVal) ? safeMin + 5000 : maxVal);

  stateItems.push({
    id: `custom_${Date.now()}`,
    title,
    min: safeMin,
    max: safeMax,
    type: 'part',
    querySuffix: title,
    reason: 'Добавлено вручную.'
  });

  el('customTitle').value = '';
  el('customMin').value = '';
  el('customMax').value = '';
  saveState();
  render();
});

// Автоматически активируем боковые колонки, если в них добавлен рекламный код
function syncAdRails() {
  const leftHasContent = el('ad-left-rail').children.length > 0;
  const rightHasContent = el('ad-right-rail').children.length > 0;
  el('pageLayout').classList.toggle('no-ads', !leftHasContent && !rightHasContent);
}

syncAdRails();
updateNavigation();
renderPhotoWindow();
if (!el('listingText').defaultValue) loadState();
syncManualWorksInItems();
refreshPaintUI();
refreshWeldUI();
refreshOwnershipUI();
updateClearButtons();
updateMarketPriceLink();
refreshAllTextareas();
render();
