/* =========================================================
   체크랩 — 주식 재무지표(PER·PBR·ROE·부채비율) 자가진단기
   머니체크랩 주식 기초 1/4편(https://youtu.be/YhWInfg6xh0) 연동
   기준일 2026.12.19 · 공식 출처: 금융감독원 DART·OpenDART,
   한국거래소(KRX) KIND·정보데이터시스템, 한국은행 「2025년 연간 기업경영분석 결과」(2026.10.21 공표)
   ※ 투자 권유 아님 · 화면의 A·B·C·D사는 모두 가상 사례
   ========================================================= */
(function (global) {
  'use strict';

  function toNum(value) {
    var n = Number(value);
    return isFinite(n) ? n : 0;
  }

  // 한국은행 「2025년 연간 기업경영분석 결과」 부채비율(2025년, %)
  var INDUSTRIES = [
    { key: 'all', name: '전산업 평균', value: 116.2 },
    { key: 'manufacturing', name: '제조업', value: 74.4 },
    { key: 'nonmanufacturing', name: '비제조업', value: 155.9 },
    { key: 'auto', name: '자동차', value: 69.6 },
    { key: 'electronics', name: '전자·영상·통신장비', value: 50.0 },
    { key: 'chemicals', name: '화학물질·제품', value: 72.5 },
    { key: 'food', name: '식료품', value: 103.5 },
    { key: 'wholesale', name: '도매·소매', value: 114.1 },
    { key: 'construction', name: '건설업', value: 106.6 },
    { key: 'it', name: '정보통신', value: 86.6 },
    { key: 'service', name: '서비스업', value: 155.7 },
    { key: 'utilities', name: '전기가스업', value: 250.1 },
    { key: 'realestate', name: '부동산업', value: 261.0 },
    { key: 'shipbuilding', name: '조선·기타운수', value: 153.2 }
  ];

  // 영상에 등장한 가상 기업 예시 (모두 실제 종목과 무관)
  var PRESETS = {
    A: {
      label: '가상 A사',
      desc: '4개 지표 일반 범위 예시',
      input: { mode: 'financial', price: 50000, netIncome: 400, shares: 1000, equity: 3200, prevEquity: 0, debt: 2400 }
    },
    B: {
      label: '가상 B사',
      desc: '일회성 이익 170억 원이 포함된 예시',
      input: { mode: 'financial', price: 10000, netIncome: 200, shares: 1000, equity: 3000, prevEquity: 0, debt: 1800 }
    },
    C: {
      label: '가상 C사',
      desc: 'ROE 25% · 부채비율 400% 레버리지 예시',
      input: { mode: 'financial', price: 20000, netIncome: 150, shares: 1000, equity: 600, prevEquity: 0, debt: 2400 }
    },
    D: {
      label: '가상 D사(자본잠식)',
      desc: '자본총계 -500억 원 예시',
      input: { mode: 'financial', price: 10000, netIncome: -50, shares: 1000, equity: -500, prevEquity: 0, debt: 2000 }
    }
  };

  function industryOf(key) {
    for (var i = 0; i < INDUSTRIES.length; i++) {
      if (INDUSTRIES[i].key === key) return INDUSTRIES[i];
    }
    return INDUSTRIES[0];
  }

  function badge(level, label, note) {
    return { level: level, label: label, note: note };
  }

  /* calc-core:start */
  function calcStock(input) {
    input = input || {};
    var mode = input.mode === 'eps' ? 'eps' : 'financial';
    var price = Math.max(0, toNum(input.price));
    var netIncomeInput = toNum(input.netIncome);       // 억 원 (음수 가능)
    var shares = Math.max(0, toNum(input.shares));     // 만 주
    var equity = toNum(input.equity);                  // 억 원 (음수 = 자본잠식)
    var prevEquity = toNum(input.prevEquity);          // 억 원 (0 = 미입력)
    var debt = Math.max(0, toNum(input.debt));         // 억 원
    var industryAvg = toNum(input.industryAvg) > 0 ? toNum(input.industryAvg) : 116.2;

    var sharesOk = shares > 0;
    var eps = null;
    var bps = null;
    var netIncome = null;
    var marketCapEok = null;

    if (mode === 'financial') {
      if (sharesOk) {
        eps = netIncomeInput / shares * 10000;   // (억 원 ÷ 만 주) × 10,000 = 원
        bps = equity / shares * 10000;
        netIncome = netIncomeInput;
        marketCapEok = price * shares / 10000;   // 원 × 만 주 = 억 원
      }
    } else {
      eps = toNum(input.eps);
      bps = toNum(input.bps);
      if (sharesOk) marketCapEok = price * shares / 10000;
    }

    var empty = (price === 0 && netIncomeInput === 0 && shares === 0 && equity === 0 &&
      debt === 0 && toNum(input.eps) === 0 && toNum(input.bps) === 0);

    var insolvent = equity <= 0 && !empty;
    var usesAverage = prevEquity !== 0;
    var avgEquity = usesAverage ? (equity + prevEquity) / 2 : equity;

    var per = null;
    if (eps !== null && eps > 0 && price > 0) per = price / eps;

    var pbr = null;
    if (bps !== null && bps > 0 && price > 0) pbr = price / bps;

    var roe = null;
    if (!insolvent) {
      if (mode === 'financial') {
        if (sharesOk && avgEquity > 0) roe = netIncomeInput / avgEquity * 100;
      } else if (eps !== null && bps !== null && bps > 0 && avgEquity > 0) {
        // EPS·BPS는 같은 주식수 기준 → 순이익/평균자본 = (EPS/BPS) × (기말자본/평균자본)
        roe = (eps / bps) * (equity / avgEquity) * 100;
      }
    }

    var debtRatio = (!insolvent && equity > 0) ? debt / equity * 100 : null;
    var comparePct = debtRatio !== null ? debtRatio / industryAvg * 100 : null;

    /* ---------- 지표별 상태 ---------- */
    var perStatus;
    if (eps === null) perStatus = badge('na', '산출 불가', '발행주식수를 입력하면 EPS와 PER을 계산할 수 있어요.');
    else if (eps <= 0) perStatus = badge('bad', '적자 · 산출 불가', '당기순이익이 0 이하라 PER을 계산할 수 없어요. KRX도 음수 지표는 산출 불가로 표시해요.');
    else if (price <= 0) perStatus = badge('na', '주가 입력 필요', '주가를 입력하면 PER이 계산돼요.');
    else if (per < 5) perStatus = badge('warn', '매우 낮음', '5배 미만이에요. 일회성 이익이나 업종 특성 때문은 아닌지 확인하세요.');
    else if (per <= 15) perStatus = badge('ok', '일반 범위', '참고용 일반 범위(5~15배)예요. 업종·성장성과 함께 보세요.');
    else if (per <= 30) perStatus = badge('warn', '다소 높음', '성장 기대가 반영됐는지, 이익이 꾸준한지 확인하세요.');
    else perStatus = badge('warn', '매우 높음', '이익 성장이 기대만큼 뒷받침되는지 공시 원문으로 확인하세요.');

    var pbrStatus;
    if (insolvent) pbrStatus = badge('bad', '산출 불가', '자본총계가 0 이하(자본잠식)라 BPS·PBR을 계산할 수 없어요.');
    else if (bps === null) pbrStatus = badge('na', '산출 불가', '발행주식수를 입력하면 BPS와 PBR을 계산할 수 있어요.');
    else if (bps <= 0) pbrStatus = badge('bad', '산출 불가', 'BPS가 0 이하라 PBR을 계산할 수 없어요.');
    else if (price <= 0) pbrStatus = badge('na', '주가 입력 필요', '주가를 입력하면 PBR이 계산돼요.');
    else if (pbr < 1) pbrStatus = badge('warn', '1배 미만', '장부가 아래예요. ROE가 낮으면 싸다고 단정할 수 없어요.');
    else if (pbr <= 3) pbrStatus = badge('ok', '일반 범위', '참고용 일반 범위(1~3배)예요.');
    else pbrStatus = badge('warn', '높음', 'ROE·성장성 대비 높은 평가인지 확인하세요.');

    var roeStatus;
    if (insolvent) roeStatus = badge('bad', '산출 불가', '자본총계가 0 이하(자본잠식)라 ROE를 계산할 수 없어요.');
    else if (mode === 'financial' && !sharesOk) roeStatus = badge('na', '산출 불가', '발행주식수를 입력하면 계산할 수 있어요.');
    else if (mode === 'eps' && (eps === null || bps === null || bps <= 0)) roeStatus = badge('na', '산출 불가', 'EPS·BPS를 입력하면 계산할 수 있어요.');
    else if (roe === null) roeStatus = badge('na', '산출 불가', '자기자본·순이익을 입력하면 계산할 수 있어요.');
    else if (roe < 0) roeStatus = badge('bad', '적자', '당기순이익이 적자예요.');
    else if (roe < 5) roeStatus = badge('warn', '낮음', '자기자본을 효율적으로 쓰지 못하고 있을 수 있어요.');
    else if (roe < 15) roeStatus = badge('ok', '보통', '참고용 일반 범위(5~15%)예요.');
    else if (roe < 25) roeStatus = badge('ok', '높음', '부채비율이 높으면 레버리지 효과일 수 있어요.');
    else roeStatus = badge('warn', '매우 높음', '부채 레버리지·일회성 이익이 섞였는지 확인하세요.');

    var debtStatus;
    if (insolvent) debtStatus = badge('bad', '산출 불가', '자본총계가 0 이하(자본잠식)라 부채비율을 계산할 수 없어요.');
    else if (debtRatio === null) debtStatus = badge('na', '산출 불가', '자본총계를 입력하면 계산할 수 있어요.');
    else if (comparePct <= 60) debtStatus = badge('ok', '평균 이하', '선택 업종 평균 대비 ' + comparePct.toFixed(0) + '% 수준이에요.');
    else if (comparePct <= 120) debtStatus = badge('mid', '평균 수준', '선택 업종 평균 대비 ' + comparePct.toFixed(0) + '% 수준이에요.');
    else if (comparePct <= 200) debtStatus = badge('warn', '평균 초과', '선택 업종 평균 대비 ' + comparePct.toFixed(0) + '% 수준이에요.');
    else debtStatus = badge('bad', '높음', '선택 업종 평균 대비 ' + comparePct.toFixed(0) + '% 수준이에요.');

    /* ---------- 확인 신호 ---------- */
    var flags = [];
    if (!empty) {
      if (insolvent) {
        flags.push({
          tone: 'bad',
          title: '자본잠식 — PBR·ROE·부채비율 산출 불가',
          text: '자본총계가 0 이하예요. 이 상태에서는 지표만으로 저평가 여부를 판단하기 어려워요.'
        });
      }
      if (eps !== null && eps <= 0) {
        flags.push({
          tone: 'bad',
          title: '적자 — PER 산출 불가',
          text: '당기순이익이 0 이하이면 PER은 음수가 되므로 산출 불가로 봐요.'
        });
      } else if (per !== null && per <= 5) {
        flags.push({
          tone: 'warn',
          title: 'PER 5배 이하 — 일회성 이익 확인',
          text: '자산 처분이익 같은 비반복 이익이 순이익에 들어가면 PER이 낮아 보일 수 있어요. 영상의 가상 B사는 5.0배였지만 일회성 이익 170억 원을 빼면 33.3배였습니다.'
        });
      } else if (per !== null && per > 30) {
        flags.push({
          tone: 'warn',
          title: 'PER 30배 초과 — 높은 기대가 반영된 구간',
          text: '이익 성장이 기대만큼 뒷받침되는지 공시 원문으로 확인하세요.'
        });
      }

      if (pbr !== null && pbr < 1 && roe !== null && roe < 10) {
        flags.push({
          tone: 'warn',
          title: 'PBR 1배 미만 + 수익성 낮음',
          text: '장부가 아래에서 거래돼도 ROE가 낮으면 저평가라고 단정할 수 없어요. BPS는 장부가 기준이며 청산가치가 아니에요.'
        });
      } else if (pbr !== null && pbr < 1) {
        flags.push({
          tone: 'warn',
          title: 'PBR 1배 미만 — 청산가치는 아님',
          text: 'BPS는 장부가 기준(자본총계 ÷ 주식수)이에요. 자산을 실제로 판 값과 다를 수 있어요.'
        });
      }

      if (roe !== null && roe >= 15 && debtRatio !== null && debtRatio >= 200) {
        flags.push({
          tone: 'warn',
          title: '높은 ROE가 부채 레버리지 때문일 수 있어요',
          text: '부채비율 ' + debtRatio.toFixed(1) + '%는 선택 업종 평균(' + industryAvg + '%)의 ' + comparePct.toFixed(0) + '% 수준이에요. ROE = 순이익률 × 총자산회전율 × 재무레버리지로 나눠 확인하세요.'
        });
      } else if (roe !== null && roe >= 25) {
        flags.push({
          tone: 'warn',
          title: 'ROE 25% 이상 — 지속 가능성 확인',
          text: '일회성 이익이나 작은 자기자본 때문에 높아 보이는 것은 아닌지 공시 원문을 확인하세요.'
        });
      }

      if (pbr !== null && pbr > 3) {
        flags.push({
          tone: 'warn',
          title: 'PBR 3배 초과 — 높은 평가',
          text: 'ROE와 성장성이 높은 평가를 뒷받침하는지 함께 확인하세요.'
        });
      }

      if (debtRatio !== null && comparePct > 200) {
        flags.push({
          tone: 'bad',
          title: '부채비율 ' + debtRatio.toFixed(0) + '% — 업종 평균 크게 초과',
          text: '선택 업종 평균은 ' + industryAvg + '%예요. 업종 구조에 따라 다르지만 이자보상비율과 현금흐름도 함께 확인하세요.'
        });
      }
    }

    var summary;
    if (empty) {
      summary = {
        tone: 'empty',
        value: '값을 입력하세요',
        sub: '주가와 재무 입력값을 넣으면 4개 지표와 업종 평균 대비 진단이 바로 계산됩니다.'
      };
    } else if (flags.length === 0) {
      summary = {
        tone: 'ok',
        value: '주의 신호 없음',
        sub: '4개 지표가 모두 참고용 일반 범위예요. 그래도 공시 원문과 업종 특성을 함께 확인하세요.'
      };
    } else {
      var hasBad = false;
      var titles = [];
      for (var f = 0; f < flags.length; f++) {
        if (flags[f].tone === 'bad') hasBad = true;
        titles.push(flags[f].title);
      }
      summary = {
        tone: hasBad ? 'bad' : 'warn',
        value: '확인 신호 ' + flags.length + '개',
        sub: titles.join(' · ')
      };
    }

    return {
      mode: mode,
      price: price,
      netIncome: netIncome,
      shares: shares,
      equity: equity,
      prevEquity: prevEquity,
      avgEquity: avgEquity,
      usesAverage: usesAverage,
      debt: debt,
      eps: eps,
      bps: bps,
      marketCapEok: marketCapEok,
      per: per,
      pbr: pbr,
      roe: roe,
      debtRatio: debtRatio,
      industryAvg: industryAvg,
      comparePct: comparePct,
      insolvent: insolvent,
      empty: empty,
      perStatus: perStatus,
      pbrStatus: pbrStatus,
      roeStatus: roeStatus,
      debtStatus: debtStatus,
      flags: flags,
      summary: summary
    };
  }
  /* calc-core:end */

  global.CheckLabStock = {
    calcStock: calcStock,
    INDUSTRIES: INDUSTRIES,
    PRESETS: PRESETS,
    industryOf: industryOf
  };

  if (typeof document === 'undefined') return;

  /* =========================================================
     화면 연결
     ========================================================= */
  function $(id) { return document.getElementById(id); }
  function setText(id, text) { var el = $(id); if (el) el.textContent = text; }
  function setHTML(id, html) { var el = $(id); if (el) el.innerHTML = html; }

  var refs = {
    price: $('st-price'),
    netIncome: $('st-net-income'),
    shares: $('st-shares'),
    eps: $('st-eps'),
    bps: $('st-bps'),
    equity: $('st-equity'),
    prevEquity: $('st-prev-equity'),
    debt: $('st-debt'),
    industry: $('st-industry')
  };
  if (!refs.price || !refs.eps || !refs.industry) return;

  var state = {
    mode: 'financial',
    preset: 'A',
    industry: 'manufacturing',
    price: 50000,
    netIncome: 400,
    shares: 1000,
    eps: 4000,
    bps: 32000,
    equity: 3200,
    prevEquity: 0,
    debt: 2400
  };

  /* ---------- 숫자 입력 도우미 ---------- */
  function addCommas(intStr) {
    return String(intStr).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function displayNumber(n, allowNegative, maxDecimals) {
    if (n === null || n === undefined) return '';
    var v = Number(n);
    if (!isFinite(v) || v === 0) return '';
    var neg = v < 0;
    if (neg && !allowNegative) v = Math.abs(v);
    var decimals = maxDecimals || 0;
    var rounded = decimals > 0 ? Number(v.toFixed(decimals)) : Math.round(v);
    var parts = String(rounded).split('.');
    var out = addCommas(parts[0]) + (parts[1] ? '.' + parts[1] : '');
    return (neg ? '-' : '') + out;
  }

  function parseDisplayed(str) {
    var clean = String(str == null ? '' : str).replace(/,/g, '').replace(/[^\d.\-]/g, '');
    if (clean === '' || clean === '-' || clean === '.' || clean === '-.') return 0;
    var n = Number(clean);
    return isFinite(n) ? n : 0;
  }

  // 입력 중 서식 정리 — 반환값은 숫자
  function formatInput(el, allowNegative, maxIntDigits, maxDecimals) {
    var raw = el.value.replace(/,/g, '');
    var neg = false;
    if (allowNegative && raw.trim().charAt(0) === '-') neg = true;
    var s = raw.replace(/[^\d.]/g, '');
    var dot = s.indexOf('.');
    var intPart = dot === -1 ? s : s.slice(0, dot);
    var decPart = dot === -1 ? '' : s.slice(dot + 1).replace(/\./g, '').slice(0, maxDecimals);
    intPart = intPart.replace(/^0+(?=\d)/, '');
    if (maxIntDigits && intPart.length > maxIntDigits) intPart = intPart.slice(0, maxIntDigits);

    if (neg && !intPart && dot === -1) {
      el.value = '-';
      return 0;
    }

    var out = '';
    if (intPart) out += addCommas(intPart);
    if (dot !== -1) out += '.' + decPart;
    if (neg && (intPart || dot !== -1)) out = '-' + out;
    el.value = out;

    var numeric = (neg ? '-' : '') + (intPart || '0') + (dot !== -1 && decPart ? '.' + decPart : '');
    var n = parseFloat(numeric);
    return isFinite(n) ? n : 0;
  }

  function setPresetActive(key) {
    var chips = document.querySelectorAll('.js-st-preset');
    for (var i = 0; i < chips.length; i++) {
      chips[i].classList.toggle('is-active', chips[i].getAttribute('data-preset') === key);
    }
  }

  function setModeUI(mode) {
    state.mode = mode;
    var btns = document.querySelectorAll('[data-st-mode]');
    for (var i = 0; i < btns.length; i++) {
      var on = btns[i].getAttribute('data-st-mode') === mode;
      btns[i].classList.toggle('is-active', on);
      btns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    var fin = $('st-panel-financial');
    var eps = $('st-panel-eps');
    if (fin) fin.hidden = mode !== 'financial';
    if (eps) eps.hidden = mode !== 'eps';
  }

  function fillInputsFromState() {
    refs.price.value = displayNumber(state.price, false, 0);
    refs.netIncome.value = displayNumber(state.netIncome, true, 2);
    refs.shares.value = displayNumber(state.shares, false, 0);
    refs.eps.value = displayNumber(state.eps, true, 2);
    refs.bps.value = displayNumber(state.bps, true, 2);
    refs.equity.value = displayNumber(state.equity, true, 2);
    refs.prevEquity.value = displayNumber(state.prevEquity, true, 2);
    refs.debt.value = displayNumber(state.debt, false, 2);
    refs.industry.value = state.industry;
  }

  function loadPreset(key) {
    var preset = PRESETS[key];
    if (!preset) return;
    var p = preset.input;
    state.mode = 'financial';
    state.preset = key;
    state.industry = 'manufacturing';
    state.price = p.price;
    state.netIncome = p.netIncome;
    state.shares = p.shares;
    state.equity = p.equity;
    state.prevEquity = p.prevEquity;
    state.debt = p.debt;
    state.eps = p.shares > 0 ? p.netIncome / p.shares * 10000 : 0;
    state.bps = p.shares > 0 ? p.equity / p.shares * 10000 : 0;
    setModeUI('financial');
    setPresetActive(key);
    fillInputsFromState();
    render();
  }

  function markCustom() {
    if (state.preset !== null) {
      state.preset = null;
      setPresetActive(null);
    }
  }

  /* ---------- 렌더 ---------- */
  function metricValueText(value, digits, unit) {
    if (value === null || !isFinite(value)) return '산출 불가';
    return value.toFixed(digits) + '<small>' + unit + '</small>';
  }

  function render() {
    var industry = industryOf(state.industry);
    var r = calcStock({
      mode: state.mode,
      price: state.price,
      netIncome: state.netIncome,
      shares: state.shares,
      eps: state.eps,
      bps: state.bps,
      equity: state.equity,
      prevEquity: state.prevEquity,
      debt: state.debt,
      industryAvg: industry.value
    });

    var hero = $('st-hero');
    if (hero) {
      hero.className = 'result-hero' +
        (r.summary.tone === 'warn' ? ' result-hero--warn' :
          r.summary.tone === 'bad' ? ' result-hero--danger' :
            r.summary.tone === 'empty' ? ' result-hero--muted' : '');
    }
    setText('st-summary-value', r.summary.value);
    setText('st-summary-sub', r.summary.sub);

    var metrics = [
      { key: 'per', value: r.per, digits: 1, unit: '배', status: r.perStatus },
      { key: 'pbr', value: r.pbr, digits: 2, unit: '배', status: r.pbrStatus },
      { key: 'roe', value: r.roe, digits: 1, unit: '%', status: r.roeStatus },
      { key: 'debt', value: r.debtRatio, digits: 1, unit: '%', status: r.debtStatus }
    ];
    for (var i = 0; i < metrics.length; i++) {
      var m = metrics[i];
      var valEl = $('st-' + m.key + '-value');
      if (valEl) {
        if (m.value === null || !isFinite(m.value)) {
          valEl.textContent = '산출 불가';
          valEl.classList.add('is-na');
        } else {
          valEl.innerHTML = metricValueText(m.value, m.digits, m.unit);
          valEl.classList.remove('is-na');
        }
      }
      var badgeEl = $('st-' + m.key + '-badge');
      if (badgeEl) {
        badgeEl.className = 'badge badge--' + m.status.level;
        badgeEl.textContent = m.status.label;
      }
      setText('st-' + m.key + '-note', m.status.note);
    }

    // 업종 평균 비교 막대
    var debtRatio = r.debtRatio;
    var maxVal = Math.max(debtRatio || 0, industry.value);
    var myWidth = debtRatio === null ? 0 : Math.max(3, (debtRatio / maxVal) * 100);
    var avgWidth = Math.max(3, (industry.value / maxVal) * 100);
    var fill = $('st-bar-mine');
    if (fill) fill.style.width = myWidth + '%';
    var fillAvg = $('st-bar-avg');
    if (fillAvg) fillAvg.style.width = avgWidth + '%';
    setText('st-bar-mine-value', debtRatio === null ? '산출 불가' : debtRatio.toFixed(1) + '%');
    setText('st-bar-avg-value', industry.value.toFixed(1) + '%');
    setText('st-compare-title', industry.name + ' 평균 ' + industry.value.toFixed(1) + '%와 비교');
    setText('st-compare-sub', debtRatio === null
      ? '부채비율을 계산할 수 없어 업종 평균과 비교하지 못했어요.'
      : '선택 업종 평균(' + industry.value.toFixed(1) + '%) 대비 ' + r.comparePct.toFixed(0) + '% 수준이에요. 기준: 한국은행 「2025년 연간 기업경영분석 결과」(2026.10.21 공표).');

    // 확인 신호 목록
    var alertBox = $('st-flags');
    if (alertBox) {
      if (r.flags.length === 0) {
        alertBox.innerHTML = r.empty
          ? '<div class="alert alert--info"><span class="alert-icon" aria-hidden="true">i</span><div><span class="alert-title">입력값을 기다리고 있어요</span><span class="alert-desc">주가·재무 숫자를 입력하거나 위의 가상 A·B·C·D사 예시를 눌러 보세요.</span></div></div>'
          : '<div class="alert alert--good"><span class="alert-icon" aria-hidden="true">✓</span><div><span class="alert-title">확인 신호가 없어요</span><span class="alert-desc">4개 지표가 모두 참고용 일반 범위에 들어와요. 그래도 투자 판단 전에는 DART 공시 원문과 업종 특성을 꼭 확인하세요.</span></div></div>';
      } else {
        var html = '';
        for (var f = 0; f < r.flags.length; f++) {
          var fl = r.flags[f];
          var alertClass = fl.tone === 'bad' ? 'alert--danger' : (fl.tone === 'warn' ? 'alert--caution' : 'alert--info');
          var icon = fl.tone === 'bad' ? '!' : (fl.tone === 'warn' ? '!' : 'i');
          html += '<div class="alert ' + alertClass + '">' +
            '<span class="alert-icon" aria-hidden="true">' + icon + '</span>' +
            '<div><span class="alert-title">' + fl.title + '</span>' +
            '<span class="alert-desc">' + fl.text + '</span></div></div>';
        }
        alertBox.innerHTML = html;
      }
    }

    // 상세 산출 표
    var detail = $('st-detail-body');
    if (detail) {
      var rows = '';
      function row(label, value) {
        return '<tr><td>' + label + '</td><td>' + value + '</td></tr>';
      }
      if (state.mode === 'financial') {
        rows += row('발행주식수', displayNumber(r.shares, false, 0) + '만 주');
        rows += row('당기순이익', r.netIncome === null ? '—' : displayNumber(r.netIncome, true, 2) + '억 원');
      }
      rows += row('EPS (주당순이익)', r.eps === null ? '—' : displayNumber(r.eps, true, 2) + '원');
      rows += row('BPS (주당순자산)', r.bps === null ? '—' : displayNumber(r.bps, true, 2) + '원');
      if (r.marketCapEok !== null) rows += row('시가총액 (주가 × 주식수)', displayNumber(r.marketCapEok, false, 0) + '억 원');
      rows += row('자기자본 (기말)', displayNumber(r.equity, true, 2) + '억 원');
      if (r.usesAverage) rows += row('자기자본 (전기말)', displayNumber(r.prevEquity, true, 2) + '억 원');
      rows += row(r.usesAverage ? '평균 자기자본 (기말·전기말 평균)' : '평균 자기자본 (전기말 미입력 → 기말 기준)',
        displayNumber(r.avgEquity, true, 2) + '억 원');
      rows += row('부채총계', displayNumber(r.debt, false, 2) + '억 원');
      detail.innerHTML = rows;
    }

    // 가상 예시 안내
    setText('st-preset-note', state.preset && PRESETS[state.preset]
      ? '현재 값은 영상의 ' + PRESETS[state.preset].label + ' 예시입니다 — ' + PRESETS[state.preset].desc + ' (실제 종목과 무관)'
      : '직접 입력한 값으로 계산 중입니다. 모든 수치는 참고용 예시이며 실제 종목과 무관합니다.');
  }

  /* ---------- 이벤트 ---------- */
  var bindings = [
    { el: refs.price, key: 'price', neg: false, maxInt: 10, dec: 0 },
    { el: refs.netIncome, key: 'netIncome', neg: true, maxInt: 8, dec: 2 },
    { el: refs.shares, key: 'shares', neg: false, maxInt: 10, dec: 0 },
    { el: refs.eps, key: 'eps', neg: true, maxInt: 10, dec: 2 },
    { el: refs.bps, key: 'bps', neg: true, maxInt: 10, dec: 2 },
    { el: refs.equity, key: 'equity', neg: true, maxInt: 8, dec: 2 },
    { el: refs.prevEquity, key: 'prevEquity', neg: true, maxInt: 8, dec: 2 },
    { el: refs.debt, key: 'debt', neg: false, maxInt: 8, dec: 2 }
  ];
  for (var b = 0; b < bindings.length; b++) {
    (function (cfg) {
      if (!cfg.el) return;
      cfg.el.addEventListener('input', function () {
        state[cfg.key] = formatInput(cfg.el, cfg.neg, cfg.maxInt, cfg.dec);
        markCustom();
        render();
      });
      cfg.el.addEventListener('blur', function () {
        cfg.el.value = displayNumber(state[cfg.key], cfg.neg, cfg.dec);
      });
    })(bindings[b]);
  }

  var modeBtns = document.querySelectorAll('[data-st-mode]');
  for (var mb = 0; mb < modeBtns.length; mb++) {
    modeBtns[mb].addEventListener('click', function () {
      var mode = this.getAttribute('data-st-mode') === 'eps' ? 'eps' : 'financial';
      if (mode === state.mode) return;
      if (mode === 'eps') {
        // 재무 입력값에서 EPS·BPS 환산값을 채워 줌
        if (state.shares > 0) {
          state.eps = state.netIncome / state.shares * 10000;
          state.bps = state.equity / state.shares * 10000;
          refs.eps.value = displayNumber(state.eps, true, 2);
          refs.bps.value = displayNumber(state.bps, true, 2);
        }
      }
      setModeUI(mode);
      render();
    });
  }

  var presetBtns = document.querySelectorAll('.js-st-preset');
  for (var pb = 0; pb < presetBtns.length; pb++) {
    presetBtns[pb].addEventListener('click', function () {
      loadPreset(this.getAttribute('data-preset'));
    });
  }

  refs.industry.addEventListener('change', function () {
    state.industry = refs.industry.value;
    render();
  });

  /* ---------- 시작 ---------- */
  // 산업 선택 옵션 채우기
  var opts = '';
  for (var k = 0; k < INDUSTRIES.length; k++) {
    opts += '<option value="' + INDUSTRIES[k].key + '">' + INDUSTRIES[k].name + ' · ' + INDUSTRIES[k].value.toFixed(1) + '%</option>';
  }
  refs.industry.innerHTML = opts;

  loadPreset('A');
})(typeof window !== 'undefined' ? window : globalThis);
