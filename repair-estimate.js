const RepairEstimate = (() => {
  const CATEGORIES = Array.isArray(window.PARTS_DB) ? window.PARTS_DB : [];
  const DICTS = window.PARSER_DICTS && typeof window.PARSER_DICTS === 'object'
    ? window.PARSER_DICTS
    : {};
  const HOMOGLYPH_MAP = DICTS.homoglyphs && typeof DICTS.homoglyphs === 'object' ? DICTS.homoglyphs : {};
  const EXACT_SUFFIXES = Array.isArray(DICTS.suffixes) ? DICTS.suffixes : [];
  const DAMAGE_FORMS = (DICTS.damageAdjectives || []).flatMap(base => {
    const full = base.endsWith('н') ? base + 'н' : base;
    return [base, base + 'а', base + 'о', base + 'ы',
      ...['ый', 'ая', 'ое', 'ые', 'ого', 'ой', 'ых', 'ую', 'ым', 'ыми'].map(end => full + end)];
  });
  const DEFECT_WORDS = [...(DICTS.defectWords || []), ...DAMAGE_FORMS];
  const LOCATION_PREPOSITIONS = new Set(Array.isArray(DICTS.locationPrepositions) ? DICTS.locationPrepositions : []);
  const FIXED_WORDS = Array.isArray(DICTS.fixedWords) ? DICTS.fixedWords : [];
  const NEED_WORDS = Array.isArray(DICTS.needWords) ? DICTS.needWords : [];
  const BOUGHT_WORDS = Array.isArray(DICTS.boughtWords) ? DICTS.boughtWords : [];
  const DIRECT_DAMAGE_WORDS = Array.isArray(DICTS.directDamageWords)
    ? DICTS.directDamageWords
    : ['треснул', 'треснула', 'трещина', 'разбит', 'разбита', 'расколот', 'скол'];
  const BAD_WHEN_NEGATED_WORDS = Array.isArray(DICTS.badWhenNegatedWords)
    ? DICTS.badWhenNegatedWords
    : ['работает', 'работают'];
  const WELD_KEYWORDS = Array.isArray(DICTS.weldKeywords)
    ? DICTS.weldKeywords
    : ['сварка', 'варить', 'подварить', 'переварить', 'гниет', 'сгнил', 'гниль', 'дыра', 'дыры'];

  const toRegExpList = (arr) => (Array.isArray(arr) ? arr : []).map((p) => (p instanceof RegExp ? p : new RegExp(p, 'i')));
  const BOUGHT_PHRASES = toRegExpList(DICTS.boughtPhrases);
  const HEALTHY_PHRASE_PATTERNS = toRegExpList(DICTS.healthyPhrases);
  const PAIR_PATTERNS = toRegExpList(DICTS.pairPatterns);
  const WELD_NEGATED_PATTERNS = toRegExpList(DICTS.weldNegatedPatterns);

  const PHOTO_SEVERE_RUST_PATTERN = /(?:сильн\w*\s+корроз|сквозн\w*\s+корроз|ржав\w*\s+(?:порог|арк|днищ|низ\w*\s+двер)|(?:порог|арк|днищ|низ\w*\s+двер)\w*\s+(?:в\s+)?(?:ржав|корроз|гнил)|вздут\w*\s+краск|очаг\w*\s+корроз|требу\w*\s+свар|нужн\w*\s+свар|перевар|гнил)/i;

  const ALL_OTHER_WORDS = CATEGORIES.flatMap((c) => c.words || []);

  const latinLookalikes = new Set(['с', 'нет', 'не', 'акб', 'кузов', 'авто', 'мотор', 'стекло', 'стекла']);
  function sanitizeHomoglyphs(text) {
    return text.replace(/[а-яёa-z0-9]+/gi, (word) => {
      const lower = word.toLowerCase();
      if (/[а-яё]/i.test(lower) && !/^\d+(?:км|лс|руб|тыс|г)$/.test(lower)) {
        return lower.replace(/[aeopcxymkhbt034]/g, (ch) => HOMOGLYPH_MAP[ch] || ch);
      }
      // Продавцы иногда набирают слово целиком латинскими двойниками (HET, AKБ, HE).
      const ru = lower.replace(/[aeopcxymkhbt034]/g, ch => HOMOGLYPH_MAP[ch] || ch);
      if (latinLookalikes.has(ru)) return ru;
      if (lower === 'akb') return 'акб';
      if (lower === 'net') return 'нет';
      return lower;
    });
  }

  function exactStemRu(rawWord) {
    let w = rawWord.toLowerCase().replace(/ё/g, 'е').replace(/[ъь]+$/g, '');
    if (w.length <= 3) return w;
    for (const suf of EXACT_SUFFIXES) {
      if (w.endsWith(suf) && w.length - suf.length >= 3) {
        w = w.slice(0, -suf.length);
        break;
      }
    }
    return w;
  }

  // Сравниваем с общим словарём один раз на слово, до разбора по категориям.
  // Это не позволяет принять точное «крыша» за похожее «крыла».
  const wordSets = new WeakMap();
  function matchWholeWords(token, words) {
    let forms = wordSets.get(words);
    if (!forms) {
      forms = new Set(words.map(exactStemRu));
      wordSets.set(words, forms);
    }
    return forms.has(token.stem);
  }

  function spellingKey(word) {
    return word.replace(/о/g, 'а').replace(/з/g, 'с');
  }

  function deletionKeys(word) {
    const keys = [word];
    for (let i = 0; i < word.length; i++) keys.push(word.slice(0, i) + word.slice(i + 1));
    return keys;
  }

  // Сохраняем окончания в устойчивых выражениях, например «под перетяжку».
  const symptomPatterns = Object.values(DICTS.symptoms || {});
  const symptomWords = new Set(symptomPatterns.flatMap(re => re.source.match(/[а-я]{4,}/g) || []));
  const vocabulary = new Set([...ALL_OTHER_WORDS, ...DEFECT_WORDS, ...WELD_KEYWORDS,
    ...BAD_WHEN_NEGATED_WORDS, ...FIXED_WORDS, ...NEED_WORDS, ...BOUGHT_WORDS,
    ...CATEGORIES.flatMap(cat => (cat.phrases || []).flatMap(phrase => phrase.split(' ')))
  ].map(word => word.replace(/ё/g, 'е')));
  const spellingIndex = new Map();
  const typoIndex = new Map();
  function indexWord(index, key, word) {
    if (!index.has(key)) index.set(key, new Set());
    index.get(key).add(word);
  }
  function ensureSpellingIndex() {
    if (spellingIndex.size) return;
    for (const word of vocabulary) {
      if (!/^[а-я]{4,24}$/.test(word)) continue;
      indexWord(spellingIndex, spellingKey(word), word);
      if (word.length >= 5) {
        for (const key of deletionKeys(word)) indexWord(typoIndex, key, word);
      }
    }
  }

  function oneMistake(a, b) {
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    if (a.length !== b.length) {
      return a.slice(i + Number(a.length > b.length)) === b.slice(i + Number(b.length > a.length));
    }
    if (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2)) return true;
    return a.length >= 6 && a.slice(i + 1) === b.slice(i + 1);
  }

  function correctWord(word) {
    if (vocabulary.has(word) || symptomWords.has(word) || !/^[а-я]{4,24}$/.test(word)) return word;
    ensureSpellingIndex();
    const similar = spellingIndex.get(spellingKey(word));
    if (similar?.size === 1) return similar.values().next().value;
    if (word.length < 5) return word;
    const matches = new Map();
    for (const key of deletionKeys(word)) {
      for (const candidate of typoIndex.get(key) || []) {
        if (oneMistake(word, candidate)) matches.set(exactStemRu(candidate), candidate);
      }
    }
    return matches.size === 1 ? matches.values().next().value : word;
  }

  function detectSegmentMultiplier(make, model) {
    const full = `${make} ${model}`.toLowerCase();
    const budget = ['lada', 'ваз', 'уаз', 'газ', 'москвич', 'daewoo', 'chevrolet niva', 'logan', 'sandero', 'solaris', 'rio'];
    const premium = ['porsche', 'bmw', 'mercedes-benz', 'audi', 'lexus', 'land rover', 'volvo', 'lixiang', 'zeekr', 'tank', 'land cruiser', 'touareg'];

    if (budget.some((b) => full.includes(b))) return { mult: 0.78, label: 'бюджетный сегмент' };
    if (premium.some((p) => full.includes(p))) return { mult: 1.5, label: 'премиум-сегмент' };
    return { mult: 1.0, label: 'средний сегмент' };
  }

  // Сохраняем общий признак у списка деталей в обе стороны от запятой.
  const damageFormSet = new Set(DAMAGE_FORMS);
  const pluralDamage = new Set((DICTS.damageAdjectives || []).map(base => base + 'ы'));
  function groupPartLists(text) {
    if (!text.includes(',')) return [text];
    const groups = [];
    for (const fragment of text.split(',')) {
      const tokens = tokenizeClause(fragment);
      const partList = tokens.some(t => matchWholeWords(t, ALL_OTHER_WORDS)) && tokens.every(t =>
        t.raw === 'и' || /^(?:лев|прав|задн|передн)[а-я]+$/.test(t.raw) ||
        (matchWholeWords(t, ALL_OTHER_WORDS) && !matchWholeWords(t, DEFECT_WORDS))
      );
      const starts = pluralDamage.has(tokens[0]?.raw);
      const ends = pluralDamage.has(tokens.at(-1)?.raw);
      const prev = groups.at(-1);
      if (prev && ((partList && (prev.partList || prev.starts)) || (prev.partList && ends))) {
        prev.text += ',' + fragment;
        prev.partList &&= partList;
      } else {
        groups.push({ text: fragment, starts, partList });
      }
    }
    return groups.map(group => group.text);
  }

  function splitSubClauses(rawSegment) {
    return rawSegment
      .split(/[.!?;\n]+|\s+но\s+|\s+а\s+(?=[а-яё])/i)
      .flatMap(groupPartLists)
      .map((s) => s.replace(/_DOT_/g, '.').trim())
      .filter((s) => s.length > 2);
  }

  function parseClausesWithContext(text) {
    const protectedText = text.replace(/\b(незн|тыс|руб|г|км|т\.д|т\.п|др|пр|см|ул|д|кв)\./gi, '$1_DOT_');

    const parenBlocks = [];
    const withPlaceholders = protectedText.replace(/\(([^()]+)\)/g, (_, inner) => {
      const idx = parenBlocks.length;
      parenBlocks.push(inner);
      return ` __PAREN_${idx}__ `;
    });

    const outerChunks = splitSubClauses(withPlaceholders);
    const result = [];
    let nextId = 0;

    for (const chunk of outerChunks) {
      const parts = chunk.split(/(__PAREN_\d+__)/g);
      let currentHostId = null;

      for (const part of parts) {
        const trimmed = part.trim();
        if (!trimmed) continue;

        const parenMatch = trimmed.match(/^__PAREN_(\d+)__$/);
        if (parenMatch) {
          const pIdx = Number(parenMatch[1]);
          const innerSubs = splitSubClauses(parenBlocks[pIdx] || '');
          for (const sub of innerSubs) {
            result.push({
              id: nextId++,
              text: sub,
              hostId: currentHostId,
              parenGroup: pIdx
            });
          }
          currentHostId = null;
        } else {
          const subParts = splitSubClauses(trimmed);
          for (const sub of subParts) {
            const id = nextId++;
            result.push({
              id,
              text: sub,
              hostId: null,
              parenGroup: null
            });
            currentHostId = id;
          }
        }
      }
    }

    return result;
  }

  function tokenizeClause(clause) {
    const clean = sanitizeHomoglyphs(clause).toLowerCase().replace(/ё/g, 'е')
      .replace(/(^| )(рас|раз|по|вы|про|от|под)[ -]+([а-я]{3,})(?= |$)/g, (original, space, prefix, root) => {
        const joined = prefix + root;
        return damageFormSet.has(joined) ? space + joined : original;
      });
    const words = clean.match(/[а-яa-z0-9]+(?:-[а-яa-z0-9]+)*/g) || [];
    return words.map(word => {
      const raw = correctWord(word);
      return { raw, stem: exactStemRu(raw) };
    });
  }

  function splitConditions(clause) {
    const segments = clause.text.split(/\s+(?:и|зато|однако|при этом)\s+/i);
    const groups = [];
    for (const text of segments) {
      const tokens = tokenizeClause(text);
      const hasPart = tokens.some(token => matchWholeWords(token, ALL_OTHER_WORDS));
      const phrase = tokens.map(t => t.raw).join(' ');
      const glass = tokens.some(t => ['стекл', 'стекол', 'лобов'].includes(t.stem));
      const hasCondition = symptomPatterns.some(re => re.test(phrase)) || tokens.some(token =>
        (glass && token.stem === 'цел') ||
        matchWholeWords(token, DEFECT_WORDS) || matchWholeWords(token, FIXED_WORDS) ||
        /^(?:цел(?:ый|ое|ая|ые)?|исправ[а-я]*|норме|порядке|идеале|родн[а-я]+|новый|новые|новая|новое|работает|нет|без|не)$/.test(token.raw)
      );
      const last = groups.at(-1);
      // Общее отрицание в перечислениях «без вмятин и царапин», «гнили и ржавчины нет».
      // «Нет сколов и трещин на стекле», но «без трещин и разбито заднее стекло».
      const sharedNegation = last && (
        (glass && /^(?:сколов|трещин|царапин|повреждений)$/.test(tokens[0]?.raw) &&
          last.tokens.some(t => ['без', 'нет', 'нету'].includes(t.raw))) ||
        (!glass && last.tokens.some(t => t.raw === 'без') && matchWholeWords(tokens[0] || {}, DEFECT_WORDS)) ||
        (tokens.at(-1)?.raw === 'нет' && matchWholeWords(last.tokens.at(-1) || {}, DEFECT_WORDS))
      );
      if (last && (sharedNegation || !(last.hasPart && hasPart && last.hasCondition && hasCondition))) {
        last.text += ' и ' + text;
        last.tokens.push({ raw: 'и', stem: 'и' }, ...tokens);
        last.hasPart ||= hasPart;
        last.hasCondition ||= hasCondition;
      } else {
        groups.push({ ...clause, text, tokens, hasPart, hasCondition });
      }
    }
    return groups.map(group => {
      const normalized = group.tokens.map(token => token.raw).join(' ');
      const repaired = !group.tokens.some(t => matchWholeWords(t, NEED_WORDS)) && (
        group.tokens.some(t => t.raw !== 'восстановление' && matchWholeWords(t, FIXED_WORDS)) ||
        HEALTHY_PHRASE_PATTERNS.some(re => re.test(normalized)) ||
        WELD_NEGATED_PATTERNS.some(re => re.test(normalized))
      );
      return { ...group, normalized, phraseText: normalizeGlassPhrases(normalized), repaired };
    });
  }

  function isDefectNegated(tokens, defectIdx) {
    if (tokens.some((token, i) => i < defectIdx && token.raw === 'без')) return true;
    for (let j = Math.max(0, defectIdx - 2); j < defectIdx; j++) {
      if (['не', 'ни'].includes(tokens[j].raw)) return true;
    }
    // «Нет бампера», деталь отсутствует. «Нет повреждений бампера», дефект отрицают.
    return tokens.some((token, i) => i !== defectIdx && ['нет', 'нету'].includes(token.raw));
  }

  function hasPhraseMatch(clauseLower, phrases) {
    if (!phrases || phrases.length === 0) return false;
    const normalizedClause = clauseLower.replace(/ё/g, 'е').replace(/\s+/g, ' ');
    return phrases.some((ph) => {
      const cleanPh = ph.toLowerCase().replace(/ё/g, 'е');
      const escaped = cleanPh.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`(?:^|[^а-яa-z0-9])${escaped}(?:$|[^а-яa-z0-9])`, 'i');
      return re.test(normalizedClause);
    });
  }

  function detectWeldHint(tokenizedClauses, isVisualOrUser = false) {
    for (const item of tokenizedClauses) {
      const lower = item.normalized;
      if (item.repaired || WELD_NEGATED_PATTERNS.some((re) => re.test(lower))) {
        continue;
      }
      const hitIdx = item.tokens.findIndex((t) => matchWholeWords(t, WELD_KEYWORDS));
      if (hitIdx !== -1 && !isDefectNegated(item.tokens, hitIdx)) {
        let displayPhrase = item.text;
        if (item.hostId !== null) {
          const hostItem = tokenizedClauses.find((c) => c.id === item.hostId);
          if (hostItem) displayPhrase = `${hostItem.text} (${item.text})`;
        }
        return { phrase: displayPhrase };
      }
      if (isVisualOrUser && hitIdx === -1 && !/(?:^| )(?:не|без|нет) /.test(lower) && PHOTO_SEVERE_RUST_PATTERN.test(lower)) {
        return { phrase: item.text };
      }
    }
    return null;
  }

  // Сводим падежи к фразам справочника, включая исключения для двери и багажника.
  // Исходные слова остаются для отрицаний, количества и текста в смете.
  function normalizeGlassPhrases(text) {
    if (!text.includes('стек')) return text;
    return text
      .replace(/(^| )стекл(?:о|а|е|у|ом) (?:передн|задн|лев|прав)[а-я]* двери(?= |$)/g, '$1стекло двери')
      .replace(/(^| )стекл(?:а|е|у|ом) (?=(?:багажника|хлопушки|пятой двери|двери)(?: |$))/g, '$1стекло ')
      .replace(/(^| )(?:передн|задн)[а-я]* стекло двери(?= |$)/g, '$1стекло двери')
      .replace(/(^| )(?:лобов|ветров|передн)[а-я]* стекл(?:о|а|е|у|ом)(?= |$)/g, '$1лобовое стекло')
      .replace(/(^| )задн[а-я]* стекл(?:о|а|е|у|ом)(?= |$)/g, '$1заднее стекло')
      .replace(/(^| )(?:боков|дверн)[а-я]* (?:стекл(?:о|а|е|у|ом|ах|ам|ами)|стекол)(?= |$)/g, '$1боковое стекло');
  }

  const glassKinds = {
    rear_trunk_glass: /задн[а-я]* стек|стек[а-я]* багажника/,
    side_glass: /(?:боков|дверн)[а-я]* (?:стек|окон|окн)/,
    windshield: /лобов[а-я]*/
  };

  function analyzeClauseForCategory(item, cat) {
    const { normalized: clauseLower, phraseText, tokens } = item;
    if (glassKinds[cat.id] || cat.id === 'generic_glass') {
      if (/(?:^| )стекл[а-я]* (?:(?:передн|задн|боков)[а-я]* )?(?:фар[а-я]*|зеркал[а-я]*)(?: |$)/.test(clauseLower)) return null;
      if (/(?:^| )на (?:[а-я]+ ){0,2}стекл(?:е|ах)(?: |$)/.test(clauseLower) &&
          /(?:^| )(?:нет|нету|отсутствует|отсутствуют)(?: |$)/.test(clauseLower)) return null;
      if (/(?:обогрев|подогрев|стеклоподъемник|доводчик|дворник|омыватель)/.test(clauseLower) &&
          !tokens.some(t => matchWholeWords(t, DIRECT_DAMAGE_WORDS))) return null;
      // Отсутствовать может сам дефект, а не стекло.
      if (/(?:^| )(?:отсутств[а-я]*|не (?:обнаруж[а-я]*|выяв[а-я]*|найден[а-я]*|видно))(?: |$)/.test(clauseLower) &&
          /(?:^| )(?:трещин|скол|царапин|повреждени|дефект)[а-я]*(?: |$)/.test(clauseLower)) return null;
    }
    if (glassKinds[cat.id] && !item.repaired) {
      const original = sanitizeHomoglyphs(item.text).toLowerCase().replace(/ё/g, 'е');
      const temporaryCover = /(?:вместо|проем|заклеен|затянут|замотан|закрыт)/.test(original) &&
        /пленк|скотч|полиэтилен/.test(original) &&
        !/(?:тониров|брониров|защитн|антиграв|не (?:закле|затянут|замотан|закрыт)|без пленки)/.test(original);
      if (glassKinds[cat.id].test(original) && temporaryCover) return { matched: true };
    }
    const symptom = DICTS.symptoms?.[cat.id]?.exec(clauseLower) ||
      (glassKinds[cat.id] && DICTS.symptoms?.generic_glass?.exec(clauseLower));
    if (cat.id === 'battery' && /(?:^| )(?:без (?:акб|аккум(?:улятор)?а)|со своим (?:акб|аккум(?:улятор)?ом)|акб отсутствует)(?: |$)/.test(clauseLower)
        && !item.repaired && !/не (?:нужно|надо|приезжа)/.test(clauseLower)) return { matched: true };
    if (item.repaired || (cat.damageOnly && !symptom)) return null;
    if (cat.id === 'local_paint_rust' && /(?:стекл|лобов|лобаш|фар[а-я]*|зеркал)/.test(clauseLower)
        && !/(?:кузов|лкп|краск|капот|крыл|бампер)/.test(clauseLower)) return null;
    if (cat.excludePhrases && hasPhraseMatch(phraseText, cat.excludePhrases)) {
      return null;
    }

    if (cat.excludeWords && tokens.some((t) => matchWholeWords(t, cat.excludeWords))) {
      const hasDirectDamage = tokens.some((t) => matchWholeWords(t, DIRECT_DAMAGE_WORDS));
      if (!hasDirectDamage) return null;
    }

    const phraseMatched = hasPhraseMatch(phraseText, cat.phrases) ||
      (cat.id === 'side_glass' && /(?:боков|дверн)[а-я]* (?:окн[а-я]*|окон)(?: |$)/.test(clauseLower) &&
        /(?:^| )(?:нет|нету|отсутствует|отсутствуют)(?: |$)/.test(clauseLower));
    let partIndex = -1;

    if (!phraseMatched && cat.words && cat.words.length > 0) {
      for (let i = 0; i < tokens.length; i++) {
        if (matchWholeWords(tokens[i], cat.words)) {
          const prevWord = i > 0 ? tokens[i - 1].raw : '';
          if (LOCATION_PREPOSITIONS.has(prevWord)) {
            const hasAnotherPartInClause = tokens.some((otherT, otherIdx) =>
              otherIdx !== i &&
              !matchWholeWords(otherT, cat.words) &&
              !matchWholeWords(otherT, DEFECT_WORDS) &&
              matchWholeWords(otherT, ALL_OTHER_WORDS)
            );
            if (hasAnotherPartInClause) {
              continue;
            }
          }
          partIndex = i;
          break;
        }
      }
    }

    const standalone = cat.id === 'engine_diagnostics' && /(?:не заводит|не запускается|не схватывает|плавают обороты|пропала тяга)/.test(clauseLower);
    if (!phraseMatched && partIndex === -1 && !standalone) return null;

    // Не добавляем общую работу поверх явно названного узла в той же фразе.
    if (cat.id === 'body_repair' && partIndex >= 0 && /^(?:машин[а-я]*|автомобил[а-я]*|авто)$/.test(tokens[partIndex].raw)
        && tokens.some(t => matchWholeWords(t, ALL_OTHER_WORDS) && !matchWholeWords(t, cat.words))) return null;
    if (cat.id === 'body_repair' && /(?:^| )(?:двер[а-я]*|крыл[а-я]*|бампер[а-я]*|капот[а-я]*|багажник[а-я]*)(?: |$)/.test(clauseLower)) return null;
    if (cat.id === 'engine_overhaul' && (DICTS.symptoms.engine_diagnostics.test(clauseLower) ||
        DICTS.symptoms.oil_consumption_seals.test(clauseLower)) && !/(?:заклини|стуч|капитал|замен|компресс|вкладыш)/.test(clauseLower)) return null;
    if (cat.id === 'engine_diagnostics' && /(?:^| )(?:стартер|акб|бензонасос|аккумулятор)(?: |$)/.test(clauseLower)) return null;

    let hasActiveDefect = false;
    if (symptom) {
      const start = symptom.index + symptom[0].length - symptom[0].trimStart().length;
      const symptomIndex = clauseLower.slice(0, start).split(' ').length - 1;
      hasActiveDefect = !isDefectNegated(tokens, symptomIndex);
    }
    if (cat.damageOnly && !hasActiveDefect) return null;
    if (/(?:^| )(?:под замену|на замену|к замене|на выброс|в утиль|под ремонт|в хлам|в хламе|на свалку|через раз|просит ремонта)(?: |$)/.test(clauseLower)
        && !/(?:^| )(?:не|без) /.test(clauseLower)) hasActiveDefect = true;

    if (!hasActiveDefect) {
      const lighting = ['headlights', 'taillights', 'bulbs_light', 'fog_lights', 'turn_signals'].includes(cat.id);
      hasActiveDefect = tokens.some((token, i) => {
        if (token.raw === 'не' && tokens[i + 1] && matchWholeWords(tokens[i + 1], BAD_WHEN_NEGATED_WORDS)) {
          return true;
        }
        if (lighting && ['горят', 'горит'].includes(token.raw)) return false;
        return matchWholeWords(token, DEFECT_WORDS) && !isDefectNegated(tokens, i);
      });
    }

    if (!hasActiveDefect) {
      const netIdx = tokens.findIndex((t) => t.raw === 'нет' || t.raw === 'нету');
      const hasAnyDefectWord = tokens.some((t) => matchWholeWords(t, DEFECT_WORDS));
      if (netIdx !== -1 && !hasAnyDefectWord) {
        if (phraseMatched || (partIndex !== -1 && Math.abs(netIdx - partIndex) <= 3)) {
          hasActiveDefect = true;
        }
      }
    }

    if (hasActiveDefect) {
      return { matched: true, querySuffix: cat.querySuffix };
    }

    return null;
  }

  function isPartAlreadyBought(matchedClauseItem, allTokenizedClauses) {
    const relatedItems = [matchedClauseItem];
    if (matchedClauseItem.parenGroup !== null) {
      for (const other of allTokenizedClauses) {
        if (other.id !== matchedClauseItem.id && other.parenGroup === matchedClauseItem.parenGroup) {
          relatedItems.push(other);
        }
      }
    }

    for (const item of relatedItems) {
      if (item.tokens.some((t) => matchWholeWords(t, BOUGHT_WORDS))) {
        return true;
      }
      if (BOUGHT_PHRASES.some((re) => re.test(item.text))) {
        return true;
      }
    }
    return false;
  }

  const numberWords = { два: 2, две: 2, три: 3, четыре: 4, пять: 5, шесть: 6 };
  function detectCount(clauseText, cat) {
    if (!cat.canDouble) return 1;
    if (cat.id === 'side_glass' || cat.id === 'generic_glass') {
      const text = sanitizeHomoglyphs(clauseText).toLowerCase().replace(/ё/g, 'е');
      const count = text.match(/(?:^|\s)(два|две|три|четыре|пять|шесть|[1-8])\s+((?:боков|дверн)[а-я]*\s+)?(?:стекл|стекол|окн|окон)/);
      if (count && Boolean(count[2]) === (cat.id === 'side_glass')) return numberWords[count[1]] || Number(count[1]);
    }
    if (PAIR_PATTERNS.some((re) => re.test(clauseText))) {
      return 2;
    }
    return 1;
  }

  // A published "from" rate is a labor component, not a quote for a completed repair.
  // Compare equivalent Moscow jobs across models. Other cities are shown for reference only.
  const rateBook = window.WORK_RATES || { sources:{}, rates:{} };
  const vehicles = new Map(Object.entries(rateBook.sources)
    .filter(([key]) => key !== 'best')
    .map(([key,[name]]) => [name.toLowerCase(),key]));

  function estimateCost(cat, make, model, seg, quantity, laborOnly) {
    const samples = rateBook.rates[cat.id] || {};
    const vehicle = vehicles.get((make + ' ' + model).trim().toLowerCase());
    const source = samples[vehicle] ? vehicle : null;
    const rates = Object.entries(samples).filter(([id]) => id !== 'best').map(([,row]) => row[1]).sort((a,b) => a-b);
    const mid = Math.floor(rates.length / 2);
    const median = rates.length ? (rates[mid] + rates[Math.floor((rates.length-1)/2)]) / 2 : 0;
    const units = cat.id === 'shocks_springs' ? 2 : 1;
    const labor = (source ? samples[source][1] : median) * units;
    const diff = source && rates.length >= 3 ? labor - median * units : 0;
    const step = cat.min >= 50000 ? 5000 : cat.min < 3000 || laborOnly ? 100 : 500;
    const roundPrice = value => Math.max(step, Math.round(value/step) * step);
    let low = cat.min * seg.mult + diff;
    let high = cat.max * seg.mult + diff;
    if (laborOnly) {
      // Allow for small consumables above the advertised installation minimum.
      low = labor || low * 0.5;
      high = labor ? labor * 1.3 : high * 0.5;
    }
    const min = roundPrice(low);
    const max = Math.max(min + step, roundPrice(high));
    return { min:min * quantity, max:max * quantity, rateSource:source };
  }

  function analyzeSingleSource(text, make, model, gen, sourceType = 'listing', detectedIds = []) {
    if (!text?.trim() && !detectedIds.length) {
      return { items: [], paintHint: null, weldHint: null };
    }

    const seg = detectSegmentMultiplier(make, model);
    const structuredClauses = parseClausesWithContext(text || '');
    const tokenizedClauses = structuredClauses.flatMap(splitConditions);
    // В объявлениях уточнение о выполненном ремонте часто стоит после запятой.
    for (let i = 1; i < tokenizedClauses.length; i++) {
      const next = tokenizedClauses[i];
      if (!next.hasPart && next.tokens.some(t => matchWholeWords(t, FIXED_WORDS)) && next.repaired) {
        tokenizedClauses[i - 1].repaired = true;
      }
    }
    const rawFound = [];
    const sourceLabel = sourceType === 'photo'
      ? 'Найдено по фото'
      : (sourceType === 'user' ? 'По вашему комментарию' : 'Найдено по фразе');

    for (const cat of CATEGORIES) {
      // У локальной модели уже есть ID из каталога, повторный разбор текста не нужен.
      let matchedItem = detectedIds.includes(cat.id) ? { text: '', hostId: null } : null;
      let finalQuerySuffix = cat.querySuffix;

      for (const item of tokenizedClauses) {
        const res = analyzeClauseForCategory(item, cat);
        if (res && res.matched) {
          matchedItem = item;
          finalQuerySuffix = res.querySuffix || cat.querySuffix;
          break;
        }
      }

      if (matchedItem) {
        let rateSource = null;
        let minCalc;
        let maxCalc;
        const alreadyBought = sourceType === 'listing' && cat.type === 'part' && isPartAlreadyBought(matchedItem, tokenizedClauses);
        const pairCount = detectCount(matchedItem.text, cat);

        let displayPhrase = matchedItem.text;
        if (matchedItem.hostId !== null) {
          const hostItem = tokenizedClauses.find((c) => c.id === matchedItem.hostId);
          if (hostItem) {
            displayPhrase = `${hostItem.text} (${matchedItem.text})`;
          }
        }

        let reasonText = `${cat.reason} ${sourceLabel}: «${displayPhrase}» (${seg.label}).`;

        if (cat.priceNearPattern) {
          const priceMatch = text.match(cat.priceNearPattern);
          if (priceMatch) {
            minCalc = Number(priceMatch[1]) * 1000;
            maxCalc = Number(priceMatch[2]) * 1000;
            reasonText = `В тексте указана ориентировочная стоимость ${priceMatch[1]}–${priceMatch[2]} тыс. ₽ («${displayPhrase}»).`;
          }
        }

        if (minCalc === undefined) {
          ({min:minCalc, max:maxCalc, rateSource} = estimateCost(cat, make, model, seg, pairCount, alreadyBought));
        }

        if (pairCount > 1) {
          reasonText += ` В смете ${pairCount} шт.`;
        }

        if (alreadyBought) {
          reasonText += ' Запчасть куплена продавцом. Учтена только стоимость установки.';
        }

        if (sourceType === 'photo') reasonText = `По фото · ${seg.label}.`;
        rawFound.push({
          id: cat.id,
          scope: cat.scope,
          quantity: pairCount,
          rateSource,
          laborOnly: alreadyBought,
          title: cat.title + (pairCount > 1 ? ` × ${pairCount}` : ''),
          isPaint: Boolean(cat.isPaint),
          paintScope: cat.paintScope || 'local',
          displayPhrase: sourceType === 'photo' ? '' : displayPhrase,
          min: minCalc,
          max: maxCalc,
          type: cat.type,
          overrides: cat.overrides || [],
          querySuffix: finalQuerySuffix,
          reason: reasonText,
          sourceType
        });
      }
    }

    const paintMatches = rawFound.filter((item) => item.isPaint);
    let paintHint = null;
    if (paintMatches.length > 0) {
      const fullMatch = paintMatches.find((m) => m.paintScope === 'full');
      const chosen = fullMatch || paintMatches[0];
      paintHint = {
        scope: chosen.paintScope,
        phrase: chosen.displayPhrase
      };
    }

    const weldHint = detectWeldHint(tokenizedClauses, sourceType !== 'listing');
    const regularItems = rawFound.filter((item) => !item.isPaint);
    return { items: regularItems, paintHint, weldHint };
  }

  function runPrioritizedRules(photoAnalysis, userText, listingText, make, model, gen) {
    const photoText = photoAnalysis?.visualComment || '';
    const photoRes = analyzeSingleSource(photoText, make, model, gen, 'photo', photoAnalysis?.ids);
    const userRes = analyzeSingleSource(userText, make, model, gen, 'user');
    const listingRes = analyzeSingleSource(listingText, make, model, gen, 'listing');

    const mergedItems = [];
    const seenIds = new Set();

    for (const batch of [photoRes.items, userRes.items, listingRes.items]) {
      for (const item of batch) {
        if (!seenIds.has(item.id)) {
          seenIds.add(item.id);
          mergedItems.push(item);
        }
      }
    }

    const overriddenIds = new Set();
    for (const item of mergedItems) {
      if (item.id === 'full_repaint') {
        ['hood', 'fender', 'door_body', 'trunk_lid', 'local_paint_rust'].forEach((id) => overriddenIds.add(id));
      }
      if (['windshield', 'rear_trunk_glass', 'side_glass'].includes(item.id)) {
        overriddenIds.add('generic_glass');
      }
      if (item.id === 'brake_discs_drums') {
        overriddenIds.add('wheels_disks');
      }
      for (const targetId of item.overrides) {
        overriddenIds.add(targetId);
      }
    }

    if (seenIds.has('headlights') || seenIds.has('taillights')) overriddenIds.add('lamp_repair');
    if (seenIds.has('tires')) overriddenIds.add('flat_tire');
    if (['bumper','fender','hood','door_body','trunk_lid'].some(id => seenIds.has(id))) {
      overriddenIds.add('exterior_crack');
      if (photoAnalysis?.ids?.length && !userRes.items.some(item => item.id === 'body_repair')) {
        overriddenIds.add('body_repair');
      }
    }
    const filtered = mergedItems.filter((item) => !overriddenIds.has(item.id));

    const paintHint =
      (photoAnalysis?.suggestPaint ? { scope: photoAnalysis.paintScope } : null) ||
      photoRes.paintHint ||
      userRes.paintHint ||
      listingRes.paintHint ||
      null;

    const weldHint =
      photoAnalysis?.suggestWeld ||
      photoRes.weldHint ||
      userRes.weldHint ||
      listingRes.weldHint ||
      null;

    return { items: filtered, paintHint, weldHint };
  }

  return { estimateCost, runPrioritizedRules, detectSegmentMultiplier, sanitizeHomoglyphs, PHOTO_SEVERE_RUST_PATTERN };
})();
