/* =========================================================
   체크랩 — 국민연금 수령 시기 손익분기점 계산기
   머니체크랩 9편 「국민연금 수령 시기 — 조기 −6% vs 연기 +7.2%」 연동
   기준: 국민연금공단(nps.or.kr) 노령연금 지급개시연령·조기노령연금·연기연금 안내
         「2026년 국민연금 100문 100답」(2026.7) · 국민연금법 제61조·제62조·제63조·제66조
         보건복지부 「연금개혁법안 국회 본회의 통과」 보도자료(2025.3.20)
   ※ 참고용 단순 누적 비교 — 물가상승률·세금·건강보험료·기초연금·유족연금 미반영
   ========================================================= */
(function (global) {
  'use strict';

  function toNum(v) {
    var n = Number(v);
    return isFinite(n) ? n : 0;
  }

  function comma(n) {
    var v = Math.round(Number(n) * 100) / 100;
    if (!isFinite(v)) return '0';
    var parts = String(v).split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.join('.');
  }

  /* calc-core:start */
  var PN = {
    EARLY_RATE: 0.06,        // 조기 1년당 감액률 (월 0.5%)
    DEFER_RATE: 0.072,       // 연기 1년당 가산률 (월 0.6%)
    MAX_YEARS: 5,            // 최대 5년 (조기 −30% / 연기 +36%)
    MIN_BIRTH: 1953,
    MAX_BIRTH: 2000,
    MIN_AMOUNT: 10,          // 만 원
    MAX_AMOUNT: 1000,        // 만 원
    SLIDER_MIN: 10,
    SLIDER_MAX: 500,
    SLIDER_STEP: 5,
    AGES: [65, 70, 75, 80, 85, 90],
    DEFAULT: { birthYear: 1968, amount: 100, kind: 'early', years: 5 }
  };

  function clampInt(v, lo, hi, fallback) {
    if (v === '' || v === null || v === undefined) return fallback;
    var raw = Number(v);
    if (!isFinite(raw)) return fallback;
    var n = Math.round(raw);
    if (n < lo) return lo;
    if (n > hi) return hi;
    return n;
  }

  /* 출생연도별 노령연금 지급개시연령 (국민연금법 부칙, 1953년생부터 상향) */
  function normalAge(birthYear) {
    var y = Math.round(toNum(birthYear));
    if (y <= 1952) return 60;
    if (y <= 1956) return 61;
    if (y <= 1960) return 62;
    if (y <= 1964) return 63;
    if (y <= 1968) return 64;
    return 65;
  }

  /* kind: 'early'(조기) | 'normal'(정상) | 'defer'(연기), years: 1~5 */
  function makeScenario(kind, years, birthYear, amount) {
    if (kind !== 'early' && kind !== 'defer' && kind !== 'normal') kind = 'normal';
    var n = normalAge(birthYear);
    var y = kind === 'normal' ? 0 : clampInt(years, 0, PN.MAX_YEARS, 0);
    var factor = kind === 'early' ? (1 - PN.EARLY_RATE * y)
      : (kind === 'defer' ? (1 + PN.DEFER_RATE * y) : 1);
    var startAge = kind === 'early' ? (n - y) : (kind === 'defer' ? (n + y) : n);
    return {
      kind: kind,
      years: y,
      factor: factor,
      startAge: startAge,
      monthly: toNum(amount) * factor,
      normalAge: n
    };
  }

  /* 나이(년, 소수 가능)까지 누적 수령액 (만 원) — 1년 12개월 균등 수령 가정 */
  function cumulativeAt(sc, ageYears) {
    var d = toNum(ageYears) * 12 - sc.startAge * 12;
    return d > 0 ? d * sc.monthly : 0;
  }

  /* 태어난 뒤 t개월째까지 누적 수령액 (만 원) */
  function cumulativeAtMonths(sc, tMonths) {
    var d = toNum(tMonths) - sc.startAge * 12;
    return d > 0 ? d * sc.monthly : 0;
  }

  /* 일찍 시작해 월액이 적은 쪽(early)이 늦게 시작해 월액이 많은 쪽(late)에게
     누적 수령액에서 처음 따라잡히는 '월' (t개월, 정수, 올림).
     풀이: mA·(t − 12·SA) = mB·(t − 12·SB)
           → t = 12·(mB·SB − mA·SA) ÷ (mB − mA)  (이후 올림) */
  function breakEvenMonths(early, late) {
    if (!(late.startAge > early.startAge) || !(late.monthly > early.monthly)) return null;
    var mA = early.monthly, mB = late.monthly;
    var exact = 12 * (mB * late.startAge - mA * early.startAge) / (mB - mA);
    var t = Math.ceil(exact - 1e-9);
    if (t < late.startAge * 12) t = late.startAge * 12;
    return t;
  }

  /* 두 시나리오의 누적 곡선이 교차하는 첫 달. 어느 한쪽이 시작·금액 모두 우위면 null */
  function breakEvenBetween(a, b) {
    if (a.startAge === b.startAge) return null;
    if (a.startAge < b.startAge) {
      return b.monthly > a.monthly ? breakEvenMonths(a, b) : null;
    }
    return a.monthly > b.monthly ? breakEvenMonths(b, a) : null;
  }

  function ageFromMonths(tMonths) {
    var t = Math.max(0, Math.round(toNum(tMonths)));
    return { years: Math.floor(t / 12), months: t % 12 };
  }

  function fmtAgeFromMonths(tMonths) {
    if (tMonths === null || tMonths === undefined) return '—';
    var a = ageFromMonths(tMonths);
    return a.months === 0 ? (a.years + '세') : (a.years + '세 ' + a.months + '개월');
  }

  /* 배율 → 증감률 문자열 (예: 0.7 → '−30%', 1.072 → '+7.2%', 1 → '0%') */
  function fmtSignedPct(factor) {
    var pct = Math.round((toNum(factor) - 1) * 1000) / 10;
    if (pct === 0) return '0%';
    var abs = Math.abs(pct);
    var text = abs % 1 === 0 ? String(abs) : abs.toFixed(1);
    return (pct > 0 ? '+' : '−') + text + '%';
  }

  /* 배율 → 지급률 문자열 (예: 0.7 → '70%', 1.072 → '107.2%') */
  function fmtRate(factor) {
    var pct = Math.round(toNum(factor) * 1000) / 10;
    return (pct % 1 === 0 ? String(pct) : pct.toFixed(1)) + '%';
  }

  /* 만 원 → 표시용 (소수 1자리까지) */
  function fmtMan(n) {
    var v = Math.round(toNum(n) * 10) / 10;
    return v % 1 === 0 ? comma(v) : comma(v.toFixed(1));
  }

  /* 만 원 → '1억 4,000만 원' 꼴 */
  function fmtKorean(man) {
    var v = Math.round(toNum(man));
    if (v >= 10000) {
      var eok = Math.floor(v / 10000);
      var rest = v % 10000;
      return comma(eok) + '억' + (rest > 0 ? ' ' + comma(rest) + '만' : '') + ' 원';
    }
    return comma(v) + '만 원';
  }

  function calcPension(input) {
    input = input || {};
    var birthYear = clampInt(input.birthYear, PN.MIN_BIRTH, PN.MAX_BIRTH, PN.DEFAULT.birthYear);
    var amount = clampInt(input.amount, PN.MIN_AMOUNT, PN.MAX_AMOUNT, PN.DEFAULT.amount);
    var kind = (input.kind === 'early' || input.kind === 'defer' || input.kind === 'normal')
      ? input.kind : PN.DEFAULT.kind;
    var years = clampInt(input.years, 1, PN.MAX_YEARS, PN.DEFAULT.years);
    var N = normalAge(birthYear);

    var normal = makeScenario('normal', 0, birthYear, amount);
    var early5 = makeScenario('early', 5, birthYear, amount);
    var defer5 = makeScenario('defer', 5, birthYear, amount);
    var selected = makeScenario(kind, years, birthYear, amount);

    var tEN = breakEvenBetween(early5, normal);   // 5년 조기 vs 정상
    var tND = breakEvenBetween(normal, defer5);   // 정상 vs 5년 연기
    var tED = breakEvenBetween(early5, defer5);   // 5년 조기 vs 5년 연기
    var tSel = (kind === 'early' || kind === 'defer') ? breakEvenBetween(selected, normal) : null;

    function beInfo(early, late, t) {
      if (t === null) return null;
      return {
        months: t,
        ageYears: Math.floor(t / 12),
        ageMonths: t % 12,
        label: fmtAgeFromMonths(t),
        earlyCum: Math.round(cumulativeAtMonths(early, t)),
        lateCum: Math.round(cumulativeAtMonths(late, t)),
        amount: Math.round(cumulativeAtMonths(early, t))
      };
    }

    var intermediate = (kind === 'early' || kind === 'defer') && selected.years !== PN.MAX_YEARS;
    var columns = [];
    if (intermediate) {
      columns.push({
        key: 'selected',
        title: selected.years + '년 ' + (kind === 'early' ? '조기' : '연기') + ' (선택)',
        startAge: selected.startAge,
        factor: selected.factor,
        rate: fmtRate(selected.factor),
        selected: true
      });
    }
    columns.push({
      key: 'early', title: '5년 조기', startAge: early5.startAge, factor: early5.factor,
      rate: fmtRate(early5.factor), selected: kind === 'early' && selected.years === 5
    });
    columns.push({
      key: 'normal', title: '정상', startAge: normal.startAge, factor: normal.factor,
      rate: fmtRate(normal.factor), selected: kind === 'normal'
    });
    columns.push({
      key: 'defer', title: '5년 연기', startAge: defer5.startAge, factor: defer5.factor,
      rate: fmtRate(defer5.factor), selected: kind === 'defer' && selected.years === 5
    });

    var scenes = { selected: selected, early: early5, normal: normal, defer: defer5 };
    var table = [];
    for (var i = 0; i < PN.AGES.length; i++) {
      var age = PN.AGES[i];
      var row = { age: age, cells: [] };
      for (var j = 0; j < columns.length; j++) {
        var col = columns[j];
        row.cells.push({
          col: col.key,
          value: Math.round(cumulativeAt(scenes[col.key], age))
        });
      }
      table.push(row);
    }

    return {
      birthYear: birthYear,
      amount: amount,
      kind: kind,
      years: selected.years,
      normalAge: N,
      normalStartYear: birthYear + N,
      selected: selected,
      normal: normal,
      early5: early5,
      defer5: defer5,
      selectedFactorPct: (selected.factor - 1) * 100,
      intermediate: intermediate,
      columns: columns,
      table: table,
      breakEven: {
        earlyNormal: beInfo(early5, normal, tEN),
        normalDefer: beInfo(normal, defer5, tND),
        earlyDefer: beInfo(early5, defer5, tED),
        selected: beInfo(kind === 'defer' ? normal : selected,
          kind === 'defer' ? selected : normal, tSel)
      }
    };
  }
  /* calc-core:end */

  global.CheckLabPension = {
    calcPension: calcPension,
    normalAge: normalAge,
    makeScenario: makeScenario,
    cumulativeAt: cumulativeAt,
    cumulativeAtMonths: cumulativeAtMonths,
    breakEvenBetween: breakEvenBetween,
    breakEvenMonths: breakEvenMonths,
    ageFromMonths: ageFromMonths,
    fmtAgeFromMonths: fmtAgeFromMonths,
    fmtSignedPct: fmtSignedPct,
    fmtRate: fmtRate,
    fmtMan: fmtMan,
    fmtKorean: fmtKorean,
    PN: PN
  };

  if (typeof document === 'undefined') return;

  /* =========================================================
     화면 연결
     ========================================================= */
  function $(id) { return document.getElementById(id); }
  function setText(id, text) { var el = $(id); if (el) el.textContent = text; }
  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  var birthEl = $('pen-birth');
  var amountEl = $('pen-amount');
  var rangeEl = $('pen-range');
  if (!birthEl || !amountEl || !rangeEl) return;

  var DEFAULT = PN.DEFAULT;
  var state = {
    birthYear: DEFAULT.birthYear,
    amount: DEFAULT.amount,
    kind: DEFAULT.kind,
    years: DEFAULT.years
  };
  var lastResult = null;

  function digitsOnly(str, maxLen) {
    var v = String(str == null ? '' : str).replace(/[^\d]/g, '');
    if (maxLen && v.length > maxLen) v = v.slice(0, maxLen);
    return v;
  }

  function syncRangeFill() {
    if (!rangeEl) return;
    var min = Number(rangeEl.min), max = Number(rangeEl.max), val = Number(rangeEl.value);
    var pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
    rangeEl.style.setProperty('--fill', Math.max(0, Math.min(100, pct)) + '%');
  }

  function syncRangeToAmount() {
    if (!rangeEl) return;
    var v = Math.max(PN.SLIDER_MIN, Math.min(PN.SLIDER_MAX, state.amount));
    rangeEl.value = String(v);
    syncRangeFill();
  }

  function syncKindButtons() {
    var box = $('pen-kind');
    if (!box) return;
    var btns = box.querySelectorAll('[data-pen-kind]');
    for (var i = 0; i < btns.length; i++) {
      var on = btns[i].getAttribute('data-pen-kind') === state.kind;
      btns[i].classList.toggle('is-active', on);
      btns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  function syncYearsButtons() {
    var box = $('pen-years');
    if (!box) return;
    var btns = box.querySelectorAll('[data-pen-years]');
    for (var i = 0; i < btns.length; i++) {
      var on = Number(btns[i].getAttribute('data-pen-years')) === state.years;
      btns[i].classList.toggle('is-active', on);
      btns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    var wrap = $('pen-years-wrap');
    if (wrap) wrap.classList.toggle('hidden', state.kind === 'normal');
    var label = $('pen-years-label');
    var hint = $('pen-years-hint');
    if (state.kind === 'early') {
      if (label) label.textContent = '몇 년 앞당길까요?';
      if (hint) hint.innerHTML = '1년 앞당길 때마다 <b>−6%</b>(월 −0.5%) · 최대 5년 <b>−30%</b>. 2026년 A값(3,193,511원) 이하 소득이어야 신청할 수 있습니다.';
    } else {
      if (label) label.textContent = '몇 년 늦출까요?';
      if (hint) hint.innerHTML = '1년 늦출 때마다 <b>+7.2%</b>(월 +0.6%) · 최대 5년 <b>+36%</b>. 연기 기간에는 연금을 받지 않고, 전액 또는 50~90%만 일부 연기할 수 있습니다.';
    }
  }

  function render() {
    var r = calcPension(state);
    lastResult = r;
    var sel = r.selected;
    syncRangeToAmount();

    /* ---------- 히어로 ---------- */
    var kindWord = r.kind === 'early' ? (r.years + '년 조기 수령')
      : (r.kind === 'defer' ? (r.years + '년 연기 수령') : '정상 수령');
    setText('pen-hero-label', kindWord + ' · 월 예상 연금액' +
      (r.kind === 'normal' ? '' : ' (정상 대비 ' + fmtSignedPct(sel.factor) + ')'));
    var heroValue = $('pen-hero-value');
    if (heroValue) {
      heroValue.innerHTML = esc(fmtMan(sel.monthly)) + ' <em>만 원</em>';
    }
    var heroSub;
    if (r.kind === 'early') {
      heroSub = sel.startAge + '세부터 평생 · ' + r.birthYear + '년생 정상 ' + r.normalAge +
        '세(' + fmtMan(r.amount) + '만 원) 기준 · 연 −6% × ' + r.years + '년';
    } else if (r.kind === 'defer') {
      heroSub = sel.startAge + '세부터 평생 · ' + r.birthYear + '년생 정상 ' + r.normalAge +
        '세(' + fmtMan(r.amount) + '만 원) 기준 · 연 +7.2% × ' + r.years + '년';
    } else {
      heroSub = sel.startAge + '세부터 평생 · ' + r.birthYear + '년생 · 감액·증액 없음';
    }
    setText('pen-hero-sub', heroSub);

    /* ---------- 스탯 4개 ---------- */
    setText('pen-stat-normal', r.normalAge + '세');
    setText('pen-stat-normal-sub', r.birthYear + '년생 · ' + r.normalStartYear + '년');
    setText('pen-stat-start', sel.startAge + '세');
    setText('pen-stat-start-sub', r.kind === 'early' ? ('정상보다 ' + r.years + '년 빠름')
      : (r.kind === 'defer' ? ('정상보다 ' + r.years + '년 늦음') : '정상 수령과 동일'));
    setText('pen-stat-monthly', fmtMan(sel.monthly) + '만 원');
    setText('pen-stat-monthly-sub', r.kind === 'normal' ? '감액·증액 없음'
      : ('정상 대비 ' + fmtSignedPct(sel.factor) + ' · 연 ' + (r.kind === 'early' ? '−6%' : '+7.2%') + ' × ' + r.years + '년'));

    var beSel = r.breakEven.selected;
    var statBe = $('pen-stat-be');
    if (statBe) {
      statBe.textContent = beSel ? beSel.label : '—';
      statBe.className = 'stat-value' + (beSel ? ' is-accent' : '');
    }
    setText('pen-stat-be-sub', beSel
      ? (r.kind === 'early' ? '정상 수령과 누적 역전' : '연기 수령이 정상 누적 추월')
      : '조기·연기를 고르면 표시');

    /* ---------- 손익분기점 패널 ---------- */
    var be = r.breakEven;
    if (beSel) {
      setText('pen-be-who', r.years + '년 ' + (r.kind === 'early' ? '조기' : '연기') + ' 수령 vs 정상 수령');
      setText('pen-be-value', beSel.label);
      setText('pen-be-desc', r.kind === 'early'
        ? ('이 나이까지는 ' + r.years + '년 조기 수령 누적이 더 많고, 이후에는 정상 수령이 더 많아집니다. 역전 시점 누적 약 ' + fmtKorean(beSel.amount) + '.')
        : ('이 나이까지는 정상 수령 누적이 더 많고, 이후에는 ' + r.years + '년 연기 수령이 더 많아집니다. 역전 시점 누적 약 ' + fmtKorean(beSel.amount) + '.'));
    } else {
      setText('pen-be-who', '정상 수령 (비교 기준)');
      setText('pen-be-value', r.normalAge + '세 시작');
      setText('pen-be-desc', '정상 수령은 비교의 기준입니다. 아래 카드에서 5년 조기·5년 연기와 누적이 역전되는 나이를 확인하세요.');
    }

    setText('pen-be-early-value', be.earlyNormal ? be.earlyNormal.label : '—');
    setText('pen-be-early-sub', r.early5.startAge + '세 vs ' + r.normalAge + '세 시작 · 약 ' + fmtKorean(be.earlyNormal ? be.earlyNormal.amount : 0));
    setText('pen-be-defer-value', be.normalDefer ? be.normalDefer.label : '—');
    setText('pen-be-defer-sub', r.normalAge + '세 vs ' + r.defer5.startAge + '세 시작 · 약 ' + fmtKorean(be.normalDefer ? be.normalDefer.amount : 0));
    setText('pen-be-cross-value', be.earlyDefer ? be.earlyDefer.label : '—');
    setText('pen-be-cross-sub', r.early5.startAge + '세 vs ' + r.defer5.startAge + '세 시작 · 약 ' + fmtKorean(be.earlyDefer ? be.earlyDefer.amount : 0));

    var cardEarly = $('pen-be-card-early');
    var cardDefer = $('pen-be-card-defer');
    var cardCross = $('pen-be-card-cross');
    if (cardEarly) cardEarly.classList.toggle('is-active', r.kind === 'early' && r.years === 5);
    if (cardDefer) cardDefer.classList.toggle('is-active', r.kind === 'defer' && r.years === 5);
    if (cardCross) cardCross.classList.remove('is-active');

    /* ---------- 알림 카드 ---------- */
    var alerts = [];
    if (r.kind === 'early' && beSel) {
      alerts.push({
        tone: 'info',
        title: r.years + '년 조기 수령은 ' + beSel.label + '에 정상 수령과 누적이 같아집니다',
        text: sel.startAge + '세부터 월 ' + fmtMan(sel.monthly) + '만 원을 받아 ' + beSel.label +
          '까지 누적 약 ' + fmtKorean(beSel.amount) + '으로, ' + r.normalAge + '세부터 월 ' + fmtMan(r.amount) +
          '만 원을 받는 정상 수령과 같아집니다. 이 나이 이후까지 받는다면 정상 수령의 누적이 더 커집니다.'
      });
    } else if (r.kind === 'defer' && beSel) {
      alerts.push({
        tone: 'info',
        title: r.years + '년 연기 수령은 ' + beSel.label + '에 정상 수령 누적을 앞섭니다',
        text: sel.startAge + '세부터 월 ' + fmtMan(sel.monthly) + '만 원을 받아 ' + beSel.label +
          '까지의 누적이 ' + r.normalAge + '세부터 월 ' + fmtMan(r.amount) +
          '만 원을 받는 정상 수령과 같아지고, 이후 더 커집니다. 그 전까지는 정상 수령 누적이 더 많습니다.'
      });
    } else {
      alerts.push({
        tone: 'info',
        title: '정상 수령은 ' + r.normalAge + '세부터 월 ' + fmtMan(r.amount) + '만 원 — 누적 역전 나이',
        text: '5년 조기 수령(' + r.early5.startAge + '세~, 월 ' + fmtMan(r.early5.monthly) + '만 원)과는 ' +
          be.earlyNormal.label + ', 5년 연기 수령(' + r.defer5.startAge + '세~, 월 ' + fmtMan(r.defer5.monthly) +
          '만 원)과는 ' + be.normalDefer.label + '에 누적이 역전됩니다.'
      });
    }

    if (r.kind === 'early') {
      alerts.push({
        tone: 'caution',
        title: '조기 수령은 가입기간 10년 이상과 소득 요건을 확인하세요',
        text: '조기노령연금은 가입기간 10년 이상이고 소득이 있는 업무에 종사하지 않을 때 신청할 수 있습니다. 월평균소득이 A값(2026년 3,193,511원)을 넘으면 소득이 있는 업무 종사로 봅니다. 60세 미만에서 소득 있는 업무에 종사하면 그 기간은 지급이 정지됩니다.'
      });
    } else if (r.kind === 'defer') {
      alerts.push({
        tone: 'caution',
        title: '연기연금은 전액 또는 50~90%만 일부 연기할 수 있습니다',
        text: '연기 기간에는 연금을 받지 못합니다. 늘어난 가산분은 유족연금 산정에 반영되지 않고, 연금소득세·건강보험료·기초연금액에 영향을 줄 수 있습니다. 일부만 연기하면 나머지는 정상 수령하면서 연기한 부분에만 가산율이 붙습니다.'
      });
    } else {
      alerts.push({
        tone: 'caution',
        title: '정상 수령 중 소득이 많으면 일부 감액될 수 있습니다',
        text: '노령연금 수급 중 월평균소득이 A값+200만 원(2026년 5,193,511원) 이상이면 수급개시연령+5세까지 노령연금이 감액될 수 있습니다(2026.6.17 시행 개정). 감액은 노령연금액의 1/2을 넘지 않습니다.'
      });
    }

    alerts.push({
      tone: 'caution',
      title: '물가상승률·세금·건강보험료를 반영하지 않은 단순 비교입니다',
      text: '국민연금은 매년 물가상승률에 따라 조정되고, 연금소득세(연령별 3.3~5.5%)와 건강보험료, 기초연금 수급 여부에 따라 실제 수령액이 달라집니다. 이 계산은 정상 수령 기준 월 연금액을 고정한 명목 금액 비교입니다.'
    });

    var alertsEl = $('pen-alerts');
    if (alertsEl) {
      var html = '';
      for (var a = 0; a < alerts.length; a++) {
        var al = alerts[a];
        var cls = al.tone === 'danger' ? 'alert--danger' : al.tone === 'caution' ? 'alert--caution' : al.tone === 'good' ? 'alert--good' : 'alert--info';
        var icon = al.tone === 'danger' || al.tone === 'caution' ? '!' : (al.tone === 'good' ? '✓' : 'i');
        html += '<div class="alert ' + cls + '">' +
          '<span class="alert-icon" aria-hidden="true">' + icon + '</span>' +
          '<div><span class="alert-title">' + esc(al.title) + '</span>' +
          '<span class="alert-desc">' + esc(al.text) + '</span></div></div>';
      }
      alertsEl.innerHTML = html;
    }

    /* ---------- 표 ---------- */
    var thead = $('pen-table-head');
    var tbody = $('pen-table-body');
    if (thead && tbody) {
      var headHtml = '<tr><th scope="col">나이</th>';
      for (var c = 0; c < r.columns.length; c++) {
        var col = r.columns[c];
        headHtml += '<th scope="col" data-col="' + col.key + '"' + (col.selected ? ' class="pen-col-sel"' : '') + '>' +
          esc(col.title) + '<span class="pen-th-sub">' + col.startAge + '세~ · ' + esc(col.rate) + '</span></th>';
      }
      headHtml += '</tr>';
      thead.innerHTML = headHtml;

      var bodyHtml = '';
      for (var i = 0; i < r.table.length; i++) {
        var row = r.table[i];
        bodyHtml += '<tr data-age="' + row.age + '"><td>' + row.age + '세</td>';
        for (var j = 0; j < row.cells.length; j++) {
          var cell = row.cells[j];
          var matched = null;
          for (var k = 0; k < r.columns.length; k++) {
            if (r.columns[k].key === cell.col) { matched = r.columns[k]; break; }
          }
          var cellCls = [];
          if (matched && matched.selected) cellCls.push('pen-col-sel');
          if (cell.value === 0) cellCls.push('pen-zero');
          bodyHtml += '<td data-col="' + cell.col + '"' + (cellCls.length ? ' class="' + cellCls.join(' ') + '"' : '') + '>' +
            comma(cell.value) + '</td>';
        }
        bodyHtml += '</tr>';
      }
      tbody.innerHTML = bodyHtml;
    }
    setText('pen-table-caption', '나이별 누적 수령액 비교 · 단위: 만 원 · ' + r.birthYear + '년생 · 정상 월 ' + fmtMan(r.amount) + '만 원 기준');

    /* ---------- 그래프 ---------- */
    renderChart(r);

    /* ---------- 출생연도 안내 ---------- */
    setBirthHint('ok');
  }

  /* ---------- SVG 꺾은선 그래프 (외부 라이브러리 없음) ---------- */
  function niceStep(v) {
    if (!(v > 0)) return 1;
    var pow = Math.pow(10, Math.floor(Math.log(v) / Math.LN10));
    var f = v / pow;
    var nf = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
    return nf * pow;
  }

  function fmtTick(v) {
    if (v === 0) return '0';
    if (v >= 10000) {
      var eok = v / 10000;
      return (eok % 1 === 0 ? String(eok) : eok.toFixed(1)) + '억';
    }
    return comma(v);
  }

  function renderChart(r) {
    var host = $('pen-chart');
    if (!host) return;
    var W = Math.max(280, Math.floor(host.clientWidth || 320));
    var H = W < 520 ? 250 : 320;
    var padL = 42, padR = 12, padT = 18, padB = 30;
    var xMin = r.normalAge - 5;
    var xMax = 90;
    var plotW = W - padL - padR;
    var plotH = H - padT - padB;

    var series = [
      { key: 'early', name: '5년 조기', sc: r.early5, color: 'var(--pen-early)', dashed: false, active: r.kind === 'early' && r.years === 5 },
      { key: 'normal', name: '정상', sc: r.normal, color: 'var(--pen-normal)', dashed: false, active: r.kind === 'normal' },
      { key: 'defer', name: '5년 연기', sc: r.defer5, color: 'var(--pen-defer)', dashed: false, active: r.kind === 'defer' && r.years === 5 }
    ];
    if (r.intermediate) {
      series.push({
        key: 'selected',
        name: r.years + '년 ' + (r.kind === 'early' ? '조기' : '연기'),
        sc: r.selected,
        color: r.kind === 'early' ? 'var(--pen-early)' : 'var(--pen-defer)',
        dashed: true,
        active: true
      });
    }

    var maxVal = 0;
    for (var i = 0; i < series.length; i++) maxVal = Math.max(maxVal, cumulativeAt(series[i].sc, xMax));
    var step = niceStep(maxVal / 4);
    var yMax = Math.max(step, Math.ceil(maxVal / step - 1e-9) * step);

    function X(age) { return padL + (age - xMin) / (xMax - xMin) * plotW; }
    function Y(v) { return padT + (1 - v / yMax) * plotH; }

    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-hidden="true" focusable="false">';

    /* 가로 눈금선 + y 라벨 */
    for (var gv = 0; gv <= yMax + 1e-6; gv += step) {
      var gy = Y(gv);
      svg += '<line class="pen-gridline" x1="' + padL + '" y1="' + gy.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + gy.toFixed(1) + '"></line>';
      svg += '<text class="pen-tick" x="' + (padL - 7) + '" y="' + (gy + 3.5).toFixed(1) + '" text-anchor="end">' + esc(fmtTick(gv)) + '</text>';
    }

    /* x축 눈금 (5년 간격) */
    var firstTick = Math.ceil(xMin / 5) * 5;
    for (var age = firstTick; age <= xMax; age += 5) {
      var gx = X(age);
      svg += '<line class="pen-gridline pen-gridline--v" x1="' + gx.toFixed(1) + '" y1="' + padT + '" x2="' + gx.toFixed(1) + '" y2="' + (padT + plotH) + '"></line>';
      svg += '<text class="pen-tick" x="' + gx.toFixed(1) + '" y="' + (H - 9) + '" text-anchor="middle">' + age + '세</text>';
    }

    /* 축 */
    svg += '<line class="pen-axis" x1="' + padL + '" y1="' + padT + '" x2="' + padL + '" y2="' + (padT + plotH) + '"></line>';
    svg += '<line class="pen-axis" x1="' + padL + '" y1="' + (padT + plotH) + '" x2="' + (W - padR) + '" y2="' + (padT + plotH) + '"></line>';

    /* 선택 조건 vs 정상 손익분기점 세로 점선 */
    var beSel = r.breakEven.selected;
    if (beSel) {
      var bx = X(beSel.months / 12);
      svg += '<line class="pen-be-line" x1="' + bx.toFixed(1) + '" y1="' + padT + '" x2="' + bx.toFixed(1) + '" y2="' + (padT + plotH) + '"></line>';
      var anchor = bx > W * 0.62 ? 'end' : 'start';
      var tx = bx + (anchor === 'end' ? -5 : 5);
      svg += '<text class="pen-be-label" x="' + tx.toFixed(1) + '" y="' + (padT + 9) + '" text-anchor="' + anchor + '">역전 ' + esc(beSel.label) + '</text>';
    }

    /* 선 + 점 */
    for (var s = 0; s < series.length; s++) {
      var se = series[s];
      var start = se.sc.startAge;
      var pts = [[start, 0]];
      for (var a = 0; a < PN.AGES.length; a++) {
        if (PN.AGES[a] > start && PN.AGES[a] < xMax) pts.push([PN.AGES[a], cumulativeAt(se.sc, PN.AGES[a])]);
      }
      pts.push([xMax, cumulativeAt(se.sc, xMax)]);
      var d = '';
      for (var p = 0; p < pts.length; p++) {
        d += (p === 0 ? 'M' : 'L') + X(pts[p][0]).toFixed(1) + ' ' + Y(pts[p][1]).toFixed(1) + ' ';
      }
      var sw = se.active ? 3.4 : 2.2;
      var op = se.active ? 1 : 0.82;
      svg += '<path class="pen-line" d="' + d.trim() + '" fill="none" style="stroke:' + se.color + ';stroke-width:' + sw + ';opacity:' + op + '"' +
        (se.dashed ? ' stroke-dasharray="6 4"' : '') + ' stroke-linejoin="round" stroke-linecap="round"></path>';
      for (var q = 0; q < pts.length; q++) {
        var cx = X(pts[q][0]), cy = Y(pts[q][1]);
        svg += '<circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="' + (se.active ? 3 : 2.4) + '" style="fill:' + se.color + ';opacity:' + op + '"></circle>';
      }
    }

    svg += '</svg>';
    host.innerHTML = svg;

    /* 범례 */
    var legend = $('pen-chart-legend');
    if (legend) {
      var lh = '';
      for (var l = 0; l < series.length; l++) {
        var it = series[l];
        var lineStyle = it.dashed
          ? 'border-top:2.5px dashed ' + it.color + ';background:none'
          : 'background:' + it.color;
        lh += '<span' + (it.active ? ' class="is-active"' : '') + '><i class="pen-line-swatch" style="' + lineStyle + '"></i>' +
          esc(it.name) + ' ' + esc(fmtRate(it.sc.factor)) + '</span>';
      }
      legend.innerHTML = lh;
    }

    setText('pen-chart-note', '가로축 만 나이 · 세로축 누적 수령액(만 원, 1억 = 10,000만 원).' +
      (beSel ? ' 세로 점선은 현재 선택 조건과 정상 수령의 손익분기점(' + beSel.label + ')입니다.' : ''));

    var aria = '나이별 누적 수령액 꺾은선 그래프. ' + r.birthYear + '년생, 정상 월 ' + fmtMan(r.amount) + '만 원 기준. ' +
      '5년 조기 ' + r.early5.startAge + '세부터 월 ' + fmtMan(r.early5.monthly) + '만 원, 정상 ' + r.normalAge +
      '세부터 월 ' + fmtMan(r.normal.monthly) + '만 원, 5년 연기 ' + r.defer5.startAge + '세부터 월 ' + fmtMan(r.defer5.monthly) + '만 원.';
    host.setAttribute('role', 'img');
    host.setAttribute('aria-label', aria);
  }

  /* ---------- 입력 이벤트 ---------- */
  function setBirthHint(mode) {
    var el = $('pen-birth-hint');
    if (!el) return;
    if (mode === 'invalid') {
      el.innerHTML = '1953~2000년 사이의 4자리 출생연도를 입력해 주세요.';
    } else {
      var r = lastResult || calcPension(state);
      el.innerHTML = '<b>' + r.birthYear + '년생</b> → 정상 수령 <b>' + r.normalAge + '세</b> (' + r.normalStartYear + '년) · 조기 최대 ' + (r.normalAge - 5) + '세~ / 연기 최대 ' + (r.normalAge + 5) + '세~';
    }
  }

  birthEl.addEventListener('input', function () {
    birthEl.value = digitsOnly(birthEl.value, 4);
    var raw = birthEl.value;
    if (raw.length === 4) {
      var n = parseInt(raw, 10);
      if (n >= PN.MIN_BIRTH && n <= PN.MAX_BIRTH) {
        state.birthYear = n;
        render();
        return;
      }
    }
    setBirthHint('invalid');
  });
  birthEl.addEventListener('blur', function () {
    var n = parseInt(birthEl.value, 10);
    if (!isFinite(n) || birthEl.value === '') n = state.birthYear;
    if (n < PN.MIN_BIRTH) n = PN.MIN_BIRTH;
    if (n > PN.MAX_BIRTH) n = PN.MAX_BIRTH;
    state.birthYear = n;
    birthEl.value = String(n);
    render();
  });

  amountEl.addEventListener('input', function () {
    amountEl.value = digitsOnly(amountEl.value, 4);
    var raw = amountEl.value;
    if (raw === '') return;
    var n = parseInt(raw, 10);
    if (!isFinite(n)) return;
    if (n < PN.MIN_AMOUNT) return;
    if (n > PN.MAX_AMOUNT) { n = PN.MAX_AMOUNT; amountEl.value = String(n); }
    state.amount = n;
    render();
  });
  amountEl.addEventListener('blur', function () {
    var n = parseInt(amountEl.value, 10);
    if (!isFinite(n) || amountEl.value === '') n = state.amount;
    if (n < PN.MIN_AMOUNT) n = PN.MIN_AMOUNT;
    if (n > PN.MAX_AMOUNT) n = PN.MAX_AMOUNT;
    state.amount = n;
    amountEl.value = comma(n);
    render();
  });

  rangeEl.addEventListener('input', function () {
    state.amount = Number(rangeEl.value);
    amountEl.value = comma(state.amount);
    render();
  });

  var birthChips = document.querySelectorAll('[data-pen-birth]');
  for (var b = 0; b < birthChips.length; b++) {
    (function (btn) {
      btn.addEventListener('click', function () {
        state.birthYear = Number(btn.getAttribute('data-pen-birth'));
        birthEl.value = String(state.birthYear);
        render();
      });
    })(birthChips[b]);
  }

  var amountChips = document.querySelectorAll('[data-pen-amount]');
  for (var ac = 0; ac < amountChips.length; ac++) {
    (function (btn) {
      btn.addEventListener('click', function () {
        state.amount = Number(btn.getAttribute('data-pen-amount'));
        amountEl.value = comma(state.amount);
        render();
      });
    })(amountChips[ac]);
  }

  var kindBox = $('pen-kind');
  if (kindBox) {
    kindBox.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('[data-pen-kind]') : null;
      if (!btn) return;
      state.kind = btn.getAttribute('data-pen-kind');
      syncKindButtons();
      syncYearsButtons();
      render();
    });
  }

  var yearsBox = $('pen-years');
  if (yearsBox) {
    yearsBox.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('[data-pen-years]') : null;
      if (!btn) return;
      state.years = Number(btn.getAttribute('data-pen-years'));
      syncYearsButtons();
      render();
    });
  }

  var resetBtn = $('pen-reset');
  if (resetBtn) {
    resetBtn.addEventListener('click', function () {
      state.birthYear = DEFAULT.birthYear;
      state.amount = DEFAULT.amount;
      state.kind = DEFAULT.kind;
      state.years = DEFAULT.years;
      birthEl.value = String(state.birthYear);
      amountEl.value = String(state.amount);
      syncKindButtons();
      syncYearsButtons();
      render();
    });
  }

  var resizeTimer = null;
  window.addEventListener('resize', function () {
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      if (lastResult) renderChart(lastResult);
    }, 120);
  });

  /* ---------- 시작 ---------- */
  birthEl.value = String(state.birthYear);
  amountEl.value = String(state.amount);
  syncKindButtons();
  syncYearsButtons();
  syncRangeToAmount();
  render();
})(typeof window !== 'undefined' ? window : globalThis);
