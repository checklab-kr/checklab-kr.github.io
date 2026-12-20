/* =========================================================
   체크랩 — 적금·파킹통장 세후 실수령 계산기
   머니체크랩 1편(https://youtu.be/VWSyGxejrlQ) 연동
   · 적금: 월 납입액 · 기간 · 연이율 · 단리/월 복리
   · 파킹통장: 예치금 · 구간별 한도 금리 · 기간
   · 세금: 일반과세 15.4% (소득세 14% + 지방소득세 1.4%) / 비과세 0%
   ========================================================= */
(function (global) {
  'use strict';

  function toNum(value) {
    var n = Number(value);
    return isFinite(n) ? n : 0;
  }

  function clamp(n, lo, hi) {
    return Math.min(hi, Math.max(lo, n));
  }

  function roundWon(n) {
    if (!isFinite(n)) return 0;
    return Math.round(n);
  }

  function comma(n) {
    var v = Math.round(toNum(n));
    var text = '';
    try { text = v.toLocaleString('ko-KR'); } catch (e) { text = ''; }
    if (!text || (Math.abs(v) >= 1000 && text.indexOf(',') === -1)) {
      text = String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    }
    return text;
  }

  function fixed(n, digits) {
    if (!isFinite(n)) return '0';
    return Number(n).toFixed(digits === undefined ? 2 : digits);
  }

  function formatRate(n) {
    var v = Math.round(toNum(n) * 100) / 100;
    return String(v);
  }

  /* calc-core:start */
  // 적금 계산 (단리: 납입금별 월할 단순이자, 월 복리: 매월 이자 재투자 · 첫 달 납입 기준)
  function calcInstallment(input) {
    input = input || {};
    var monthly = Math.max(0, roundWon(toNum(input.monthly)));
    var months = Math.round(clamp(toNum(input.months), 1, 120));
    var ratePct = clamp(toNum(input.ratePct), 0, 100);
    var taxRate = clamp(toNum(input.taxRate), 0, 1);
    var compound = !!input.compound;

    var principal = monthly * months;
    var monthlyRate = ratePct / 100 / 12;
    var rawInterest;

    if (compound) {
      if (monthly === 0 || monthlyRate === 0) rawInterest = 0;
      else {
        // 매월 초 납입 가정: P × (1+r) × ((1+r)^n − 1) / r − 원금
        rawInterest = monthly * (1 + monthlyRate) * (Math.pow(1 + monthlyRate, months) - 1) / monthlyRate - principal;
      }
    } else {
      // 매월 초 납입 가정: P × (연이율/12) × n(n+1)/2
      rawInterest = monthly * monthlyRate * months * (months + 1) / 2;
    }

    var preTaxInterest = Math.max(0, roundWon(rawInterest));
    var tax = Math.max(0, roundWon(preTaxInterest * taxRate));
    var afterTaxInterest = preTaxInterest - tax;
    var afterTaxTotal = principal + afterTaxInterest;
    var preTaxEffective = principal > 0 ? (preTaxInterest / principal) * (12 / months) * 100 : 0;
    var afterTaxEffective = principal > 0 ? (afterTaxInterest / principal) * (12 / months) * 100 : 0;

    return {
      monthly: monthly,
      months: months,
      ratePct: ratePct,
      taxRate: taxRate,
      compound: compound,
      principal: principal,
      preTaxInterest: preTaxInterest,
      tax: tax,
      afterTaxInterest: afterTaxInterest,
      afterTaxTotal: afterTaxTotal,
      preTaxEffective: preTaxEffective,
      afterTaxEffective: afterTaxEffective,
      avgMonths: (months + 1) / 2
    };
  }

  // 구간 정규화 — 마지막 구간은 한도 없는 '초과분'
  function normalizeTiers(tiers) {
    var out = [];
    if (!tiers || !tiers.length) return [{ limit: null, ratePct: 0 }];
    for (var i = 0; i < tiers.length; i++) {
      var t = tiers[i] || {};
      var isLast = i === tiers.length - 1;
      out.push({
        limit: isLast ? null : Math.max(0, roundWon(toNum(t.limit))),
        ratePct: clamp(toNum(t.ratePct), 0, 100)
      });
    }
    return out;
  }

  // 파킹통장 계산 — 한도 구간별 금리 차등 적용 후 단순 월할
  function calcParking(input) {
    input = input || {};
    var deposit = Math.max(0, roundWon(toNum(input.deposit)));
    var months = Math.round(clamp(toNum(input.months), 1, 120));
    var taxRate = clamp(toNum(input.taxRate), 0, 1);
    var tiers = normalizeTiers(input.tiers);

    var breakdown = [];
    var prevLimit = 0;
    var totalRaw = 0;
    var topRate = 0;

    for (var i = 0; i < tiers.length; i++) {
      var tier = tiers[i];
      var amount;
      if (tier.limit === null) {
        amount = Math.max(0, deposit - prevLimit);
      } else {
        var upper = Math.min(deposit, tier.limit);
        amount = Math.max(0, upper - prevLimit);
        prevLimit = Math.max(prevLimit, tier.limit);
      }
      if (tier.ratePct > topRate) topRate = tier.ratePct;
      var interest = amount * (tier.ratePct / 100) * (months / 12);
      totalRaw += interest;
      breakdown.push({
        limit: tier.limit,
        ratePct: tier.ratePct,
        amount: amount,
        interest: Math.max(0, roundWon(interest))
      });
    }

    var preTaxInterest = Math.max(0, roundWon(totalRaw));
    var tax = Math.max(0, roundWon(preTaxInterest * taxRate));
    var afterTaxInterest = preTaxInterest - tax;
    var afterTaxTotal = deposit + afterTaxInterest;
    var preTaxEffective = deposit > 0 ? (preTaxInterest / deposit) * (12 / months) * 100 : 0;
    var afterTaxEffective = deposit > 0 ? (afterTaxInterest / deposit) * (12 / months) * 100 : 0;

    return {
      deposit: deposit,
      months: months,
      taxRate: taxRate,
      tiers: tiers,
      breakdown: breakdown,
      topRate: topRate,
      preTaxInterest: preTaxInterest,
      tax: tax,
      afterTaxInterest: afterTaxInterest,
      afterTaxTotal: afterTaxTotal,
      preTaxEffective: preTaxEffective,
      afterTaxEffective: afterTaxEffective,
      monthlyAfterTax: afterTaxInterest / months
    };
  }
  /* calc-core:end */

  global.CheckLabSavings = {
    calcInstallment: calcInstallment,
    calcParking: calcParking,
    normalizeTiers: normalizeTiers,
    comma: comma,
    fixed: fixed,
    formatRate: formatRate
  };

  if (typeof document === 'undefined') return;

  /* =========================================================
     화면 연결
     ========================================================= */
  function $(id) { return document.getElementById(id); }
  function setText(id, text) { var el = $(id); if (el) el.textContent = text; }

  var refs = {
    monthly: $('sv-monthly'),
    months: $('sv-months'),
    rate: $('sv-rate'),
    deposit: $('pk-deposit'),
    pkMonths: $('pk-months'),
    tiers: $('pk-tiers')
  };
  if (!refs.monthly || !refs.deposit || !refs.tiers) return;

  var state = {
    tab: 'installment',
    inst: { monthly: 300000, months: 12, ratePct: 6, compound: false, taxRate: 0.154 },
    park: {
      deposit: 10000000,
      months: 12,
      taxRate: 0.154,
      tiers: [{ limit: 300000, ratePct: 8 }, { limit: null, ratePct: 2.6 }]
    }
  };

  /* ---------- 입력 도우미 ---------- */
  function digitsOf(str, maxDigits) {
    var d = String(str == null ? '' : str).replace(/[^\d]/g, '');
    if (maxDigits && d.length > maxDigits) d = d.slice(0, maxDigits);
    return d;
  }

  function readDigits(el, maxDigits) {
    var d = digitsOf(el.value, maxDigits);
    return d ? parseInt(d, 10) : 0;
  }

  function writeComma(el, n) {
    el.value = n > 0 ? comma(n) : (String(el.value).replace(/[^\d]/g, '') === '0' ? '0' : '');
  }

  function sanitizeRateText(str) {
    var s = String(str == null ? '' : str).replace(/[^\d.]/g, '');
    var dot = s.indexOf('.');
    if (dot !== -1) {
      s = s.slice(0, dot + 1) + s.slice(dot + 1).replace(/\./g, '');
      s = s.slice(0, dot + 1) + s.slice(dot + 1, dot + 3);
    }
    var head = s.split('.')[0];
    if (head.length > 3) s = head.slice(0, 3) + (s.indexOf('.') !== -1 ? s.slice(s.indexOf('.')) : '');
    return s;
  }

  function readRate(el) {
    var raw = sanitizeRateText(el.value);
    var n = parseFloat(raw);
    return isFinite(n) ? clamp(n, 0, 100) : 0;
  }

  function setPressed(selector, attr, activeValue) {
    var nodes = document.querySelectorAll(selector);
    for (var i = 0; i < nodes.length; i++) {
      var on = nodes[i].getAttribute(attr) === String(activeValue);
      nodes[i].classList.toggle('is-active', on);
      if (nodes[i].hasAttribute('aria-pressed')) nodes[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  function setChipsActive(selector, value) {
    var nodes = document.querySelectorAll(selector);
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].classList.toggle('is-active', nodes[i].getAttribute('data-value') === String(value));
    }
  }

  /* ---------- 탭 ---------- */
  function showTab(name, updateUrl) {
    state.tab = name === 'parking' ? 'parking' : 'installment';
    var tabs = document.querySelectorAll('[data-sv-tab]');
    for (var i = 0; i < tabs.length; i++) {
      var on = tabs[i].getAttribute('data-sv-tab') === state.tab;
      tabs[i].classList.toggle('is-active', on);
      tabs[i].setAttribute('aria-selected', on ? 'true' : 'false');
      tabs[i].setAttribute('tabindex', on ? '0' : '-1');
    }
    var panels = ['installment', 'parking'];
    for (var j = 0; j < panels.length; j++) {
      var panel = $('panel-' + panels[j]);
      if (panel) panel.hidden = panels[j] !== state.tab;
    }
    if (updateUrl && global.history && global.history.replaceState) {
      try {
        global.history.replaceState(null, '', state.tab === 'parking' ? '#parking' : '#installment');
      } catch (e) { /* file:// 등에서 실패해도 무시 */ }
    }
  }

  var tabButtons = document.querySelectorAll('[data-sv-tab]');
  for (var t = 0; t < tabButtons.length; t++) {
    tabButtons[t].addEventListener('click', function () {
      showTab(this.getAttribute('data-sv-tab'), true);
    });
    tabButtons[t].addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      var next = state.tab === 'installment' ? 'parking' : 'installment';
      showTab(next, true);
      var target = document.querySelector('[data-sv-tab="' + next + '"]');
      if (target) target.focus();
    });
  }

  /* ---------- 적금 ---------- */
  function renderInstallment() {
    var r = calcInstallment(state.inst);
    var zero = r.principal <= 0;

    var hero = $('sv-inst-hero');
    if (hero) {
      hero.classList.toggle('result-hero--muted', zero);
    }

    setText('sv-inst-total', comma(r.afterTaxTotal));
    if (zero) {
      setText('sv-inst-sub', '월 납입액을 입력하면 세후 실수령액이 바로 계산됩니다.');
    } else {
      setText('sv-inst-sub',
        '원금 ' + comma(r.principal) + '원 + 세후 이자 ' + comma(r.afterTaxInterest) + '원 · ' +
        r.months + '개월 · ' + (r.taxRate > 0 ? '일반과세 15.4%' : '비과세 0%'));
    }

    setText('sv-inst-principal', comma(r.principal) + '원');
    setText('sv-inst-principal-sub', '월 ' + comma(r.monthly) + '원 × ' + r.months + '개월');

    setText('sv-inst-pretax', comma(r.preTaxInterest) + '원');
    setText('sv-inst-pretax-sub', (r.compound ? '월 복리' : '단리') + ' · 표시 연이율 ' + formatRate(r.ratePct) + '%');

    setText('sv-inst-tax', comma(r.tax) + '원');
    setText('sv-inst-tax-sub', r.taxRate > 0 ? '일반과세 15.4% (소득세 14% + 지방세 1.4%)' : '비과세 선택 — 세금 0원');

    setText('sv-inst-after', comma(r.afterTaxInterest) + '원');
    setText('sv-inst-after-sub', zero ? '—' : '원금의 ' + fixed((r.afterTaxInterest / r.principal) * 100, 2) + '%');

    setText('sv-inst-eff', fixed(r.afterTaxEffective, 2) + '%');
    setText('sv-inst-eff-sub', '세전 실질 ' + fixed(r.preTaxEffective, 2) + '%');

    setText('sv-inst-avg', (Math.round(r.avgMonths * 10) / 10).toFixed(1) + '개월');
    setText('sv-inst-avg-sub', '첫 달 ' + r.months + '개월 ~ 마지막 달 1개월 이자');

    var note = $('sv-inst-note');
    if (note) {
      if (zero) {
        note.textContent = '월 납입액과 기간을 입력하면 표시 연이율과 세금을 반영한 실제 수령액을 계산해 드립니다.';
      } else if (r.taxRate === 0) {
        note.textContent = '비과세(0%) 기준 세후 이자 ' + comma(r.afterTaxInterest) + '원입니다. 비과세종합저축 등 세금이 부과되지 않는 상품에만 선택하세요.';
      } else if (r.compound) {
        note.textContent = '월 복리 기준 세전 이자 ' + comma(r.preTaxInterest) + '원, 세후 이자 ' + comma(r.afterTaxInterest) +
          '원입니다. 표시 연이율 ' + formatRate(r.ratePct) + '%의 세후 실질 연이율은 ' + fixed(r.afterTaxEffective, 2) + '%입니다.';
      } else {
        note.textContent = '적금은 매달 나눠 넣어 평균 예치기간이 ' + (Math.round(r.avgMonths * 10) / 10).toFixed(1) +
          '개월이라, 표시 연이율 ' + formatRate(r.ratePct) + '%의 세전 실질 체감은 ' + fixed(r.preTaxEffective, 2) +
          '%입니다. 이자소득세 15.4%를 떼면 세후 실질 연이율은 ' + fixed(r.afterTaxEffective, 2) + '%가 됩니다.';
      }
    }
  }

  refs.monthly.addEventListener('input', function () {
    var v = readDigits(refs.monthly, 10);
    state.inst.monthly = v;
    writeComma(refs.monthly, v);
    setChipsActive('.js-sv-monthly', v);
    renderInstallment();
  });
  refs.monthly.addEventListener('blur', function () {
    writeComma(refs.monthly, state.inst.monthly);
  });

  refs.months.addEventListener('input', function () {
    var raw = digitsOf(refs.months.value, 3);
    refs.months.value = raw;
    var v = raw ? parseInt(raw, 10) : 0;
    state.inst.months = v;
    setChipsActive('.js-sv-months', v);
    renderInstallment();
  });
  refs.months.addEventListener('blur', function () {
    var v = Math.round(clamp(state.inst.months || 12, 1, 120));
    state.inst.months = v;
    refs.months.value = String(v);
    setChipsActive('.js-sv-months', v);
    renderInstallment();
  });

  refs.rate.addEventListener('input', function () {
    refs.rate.value = sanitizeRateText(refs.rate.value);
    state.inst.ratePct = readRate(refs.rate);
    setChipsActive('.js-sv-rate', state.inst.ratePct);
    renderInstallment();
  });
  refs.rate.addEventListener('blur', function () {
    var el = refs.rate;
    el.value = formatRate(readRate(el));
    state.inst.ratePct = readRate(el);
    setChipsActive('.js-sv-rate', state.inst.ratePct);
    renderInstallment();
  });

  var monthlyChips = document.querySelectorAll('.js-sv-monthly');
  for (var m = 0; m < monthlyChips.length; m++) {
    monthlyChips[m].addEventListener('click', function () {
      var v = parseInt(this.getAttribute('data-value'), 10) || 0;
      state.inst.monthly = v;
      refs.monthly.value = comma(v);
      setChipsActive('.js-sv-monthly', v);
      renderInstallment();
    });
  }
  var monthsChips = document.querySelectorAll('.js-sv-months');
  for (var mc = 0; mc < monthsChips.length; mc++) {
    monthsChips[mc].addEventListener('click', function () {
      var v = parseInt(this.getAttribute('data-value'), 10) || 12;
      state.inst.months = v;
      refs.months.value = String(v);
      setChipsActive('.js-sv-months', v);
      renderInstallment();
    });
  }
  var rateChips = document.querySelectorAll('.js-sv-rate');
  for (var rc = 0; rc < rateChips.length; rc++) {
    rateChips[rc].addEventListener('click', function () {
      var v = parseFloat(this.getAttribute('data-value')) || 0;
      state.inst.ratePct = v;
      refs.rate.value = formatRate(v);
      setChipsActive('.js-sv-rate', v);
      renderInstallment();
    });
  }

  var interestBtns = document.querySelectorAll('[data-sv-interest]');
  for (var ib = 0; ib < interestBtns.length; ib++) {
    interestBtns[ib].addEventListener('click', function () {
      state.inst.compound = this.getAttribute('data-sv-interest') === 'compound';
      setPressed('[data-sv-interest]', 'data-sv-interest', state.inst.compound ? 'compound' : 'simple');
      renderInstallment();
    });
  }
  var instTaxBtns = document.querySelectorAll('[data-sv-itax]');
  for (var it = 0; it < instTaxBtns.length; it++) {
    instTaxBtns[it].addEventListener('click', function () {
      state.inst.taxRate = parseFloat(this.getAttribute('data-sv-itax')) || 0;
      setPressed('[data-sv-itax]', 'data-sv-itax', state.inst.taxRate);
      renderInstallment();
    });
  }

  /* ---------- 파킹통장 ---------- */
  function renderTiers() {
    var tiers = state.park.tiers;
    var limitedCount = tiers.length - 1;
    var html = '';

    for (var i = 0; i < limitedCount; i++) {
      var t = tiers[i];
      html += '<div class="tier-row" data-tier-row="' + i + '">' +
        '<div class="tier-field">' +
          '<label for="pk-limit-' + i + '">' + (i + 1) + '구간 한도</label>' +
          '<div class="input-wrap"><input id="pk-limit-' + i + '" class="input input--sm" type="text" inputmode="numeric" autocomplete="off" data-tier-limit="' + i + '" value="' + comma(t.limit) + '" aria-label="' + (i + 1) + '구간 한도 금액"><span class="unit">원</span></div>' +
        '</div>' +
        '<div class="tier-field">' +
          '<label for="pk-rate-' + i + '">연이율</label>' +
          '<div class="input-wrap"><input id="pk-rate-' + i + '" class="input input--sm" type="text" inputmode="decimal" autocomplete="off" data-tier-rate="' + i + '" value="' + formatRate(t.ratePct) + '" aria-label="' + (i + 1) + '구간 연이율"><span class="unit">%</span></div>' +
        '</div>' +
        (limitedCount > 1
          ? '<button type="button" class="tier-remove" data-tier-remove="' + i + '" aria-label="' + (i + 1) + '구간 삭제">×</button>'
          : '<span aria-hidden="true"></span>') +
      '</div>';
    }

    var lastIdx = tiers.length - 1;
    var last = tiers[lastIdx];
    html += '<div class="tier-row tier-row--last">' +
      '<div class="tier-field">' +
        '<span class="tier-label">한도 초과분</span>' +
        '<div class="input-wrap is-disabled"><input class="input input--sm" type="text" value="한도 없음" readonly tabindex="-1" aria-label="한도 초과분 구간"></div>' +
      '</div>' +
      '<div class="tier-field">' +
        '<label for="pk-rate-last">연이율 (초과분)</label>' +
        '<div class="input-wrap"><input id="pk-rate-last" class="input input--sm" type="text" inputmode="decimal" autocomplete="off" data-tier-rate="' + lastIdx + '" value="' + formatRate(last.ratePct) + '" aria-label="한도 초과분 연이율"><span class="unit">%</span></div>' +
      '</div>' +
    '</div>';

    refs.tiers.innerHTML = html;

    var addBtn = $('pk-add-tier');
    if (addBtn) {
      addBtn.disabled = limitedCount >= 4;
      addBtn.classList.toggle('hidden', limitedCount >= 4);
    }
  }

  refs.tiers.addEventListener('input', function (e) {
    var el = e.target;
    if (!el || !el.getAttribute) return;
    var limitIdx = el.getAttribute('data-tier-limit');
    var rateIdx = el.getAttribute('data-tier-rate');
    if (limitIdx !== null) {
      var li = parseInt(limitIdx, 10);
      var amount = readDigits(el, 12);
      writeComma(el, amount);
      if (state.park.tiers[li]) state.park.tiers[li].limit = amount;
      renderParking();
    } else if (rateIdx !== null) {
      var ri = parseInt(rateIdx, 10);
      el.value = sanitizeRateText(el.value);
      var rate = readRate(el);
      if (state.park.tiers[ri]) state.park.tiers[ri].ratePct = rate;
      renderParking();
    }
  });

  refs.tiers.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('[data-tier-remove]') : null;
    if (!btn) return;
    var idx = parseInt(btn.getAttribute('data-tier-remove'), 10);
    if (isNaN(idx)) return;
    if (state.park.tiers.length <= 2) return;
    state.park.tiers.splice(idx, 1);
    renderTiers();
    renderParking();
  });

  var addTierBtn = $('pk-add-tier');
  if (addTierBtn) {
    addTierBtn.addEventListener('click', function () {
      var tiers = state.park.tiers;
      if (tiers.length >= 5) return;
      var lastRate = tiers[tiers.length - 1].ratePct;
      var prevLimited = tiers.length >= 2 ? Math.max(0, tiers[tiers.length - 2].limit || 0) : 0;
      tiers.splice(tiers.length - 1, 0, { limit: prevLimited + 1000000, ratePct: lastRate });
      renderTiers();
      renderParking();
    });
  }

  var pkReset = $('pk-reset');
  if (pkReset) {
    pkReset.addEventListener('click', function () {
      state.park.deposit = 10000000;
      state.park.months = 12;
      state.park.tiers = [{ limit: 300000, ratePct: 8 }, { limit: null, ratePct: 2.6 }];
      refs.deposit.value = comma(state.park.deposit);
      refs.pkMonths.value = String(state.park.months);
      setChipsActive('.js-pk-deposit', state.park.deposit);
      setChipsActive('.js-pk-months', state.park.months);
      renderTiers();
      renderParking();
    });
  }

  function renderParking() {
    var r = calcParking(state.park);
    var zero = r.deposit <= 0;

    var hero = $('pk-hero');
    if (hero) hero.classList.toggle('result-hero--muted', zero);

    setText('pk-total', comma(r.afterTaxTotal));
    if (zero) {
      setText('pk-sub', '예치금을 입력하면 구간별 금리와 세금을 반영해 계산합니다.');
    } else {
      setText('pk-sub',
        '예치금 ' + comma(r.deposit) + '원 + 세후 이자 ' + comma(r.afterTaxInterest) + '원 · 세후 월 약 ' +
        comma(r.monthlyAfterTax) + '원 · ' + r.months + '개월');
    }

    setText('pk-principal', comma(r.deposit) + '원');
    setText('pk-principal-sub', r.months + '개월 예치');

    setText('pk-pretax', comma(r.preTaxInterest) + '원');
    setText('pk-pretax-sub', '구간별 금리 합산 · ' + Math.max(1, r.tiers.length) + '구간');

    setText('pk-tax', comma(r.tax) + '원');
    setText('pk-tax-sub', r.taxRate > 0 ? '일반과세 15.4% (소득세 14% + 지방세 1.4%)' : '비과세 선택 — 세금 0원');

    setText('pk-after', comma(r.afterTaxInterest) + '원');
    setText('pk-after-sub', '세후 월 약 ' + comma(r.monthlyAfterTax) + '원');

    setText('pk-eff-pre', fixed(r.preTaxEffective, 2) + '%');
    setText('pk-eff-pre-sub', '최고금리 ' + formatRate(r.topRate) + '% → 전체 기준');

    setText('pk-eff-after', fixed(r.afterTaxEffective, 2) + '%');
    setText('pk-eff-after-sub', '세금 반영 실질 연이율');

    var note = $('pk-note');
    if (note) {
      if (zero) {
        note.textContent = '예치금을 입력하면 구간별 한도 금리와 세금을 반영한 실효 연이율을 계산해 드립니다.';
      } else {
        var topIsLast = r.tiers.length > 0 && r.tiers[r.tiers.length - 1].ratePct === r.topRate;
        var topSentence;
        if (topIsLast) {
          topSentence = '가장 높은 연이율 ' + formatRate(r.topRate) + '%가 한도 초과분 구간에 적용됩니다.';
        } else {
          var topLimit = 0;
          for (var k = 0; k < r.tiers.length; k++) {
            if (r.tiers[k].ratePct === r.topRate && r.tiers[k].limit !== null) { topLimit = r.tiers[k].limit; break; }
          }
          topSentence = '가장 높은 연이율 ' + formatRate(r.topRate) + '%는 한도 ' + comma(topLimit) + '원까지의 구간에만 적용됩니다.';
        }
        note.textContent = topSentence + ' 예치금 ' + comma(r.deposit) + '원 전체 기준 실효 연이율은 세전 ' +
          fixed(r.preTaxEffective, 2) + '%, 세후 ' + fixed(r.afterTaxEffective, 2) + '%입니다.';
      }
    }

    var body = $('pk-breakdown');
    if (body) {
      if (zero) {
        body.innerHTML = '<tr><td colspan="4" class="text-left">예치금을 입력하면 구간별 이자가 표시됩니다.</td></tr>';
      } else {
        var rows = '';
        for (var b = 0; b < r.breakdown.length; b++) {
          var item = r.breakdown[b];
          if (item.amount <= 0) continue;
          var label = item.limit === null ? '한도 초과분' : comma(item.limit) + '원까지';
          rows += '<tr>' +
            '<td>' + label + '</td>' +
            '<td>' + comma(item.amount) + '원</td>' +
            '<td>' + formatRate(item.ratePct) + '%</td>' +
            '<td>' + comma(item.interest) + '원</td>' +
          '</tr>';
        }
        rows += '<tr class="is-strong">' +
          '<td>합계</td><td>' + comma(r.deposit) + '원</td><td>실효 ' + fixed(r.preTaxEffective, 2) + '%</td><td>' + comma(r.preTaxInterest) + '원</td>' +
        '</tr>';
        body.innerHTML = rows;
      }
    }
  }

  refs.deposit.addEventListener('input', function () {
    var v = readDigits(refs.deposit, 12);
    state.park.deposit = v;
    writeComma(refs.deposit, v);
    setChipsActive('.js-pk-deposit', v);
    renderParking();
  });
  refs.deposit.addEventListener('blur', function () {
    writeComma(refs.deposit, state.park.deposit);
  });

  refs.pkMonths.addEventListener('input', function () {
    var raw = digitsOf(refs.pkMonths.value, 3);
    refs.pkMonths.value = raw;
    state.park.months = raw ? parseInt(raw, 10) : 0;
    setChipsActive('.js-pk-months', state.park.months);
    renderParking();
  });
  refs.pkMonths.addEventListener('blur', function () {
    var v = Math.round(clamp(state.park.months || 12, 1, 120));
    state.park.months = v;
    refs.pkMonths.value = String(v);
    setChipsActive('.js-pk-months', v);
    renderParking();
  });

  var depositChips = document.querySelectorAll('.js-pk-deposit');
  for (var dc = 0; dc < depositChips.length; dc++) {
    depositChips[dc].addEventListener('click', function () {
      var v = parseInt(this.getAttribute('data-value'), 10) || 0;
      state.park.deposit = v;
      refs.deposit.value = comma(v);
      setChipsActive('.js-pk-deposit', v);
      renderParking();
    });
  }
  var pkMonthsChips = document.querySelectorAll('.js-pk-months');
  for (var pc = 0; pc < pkMonthsChips.length; pc++) {
    pkMonthsChips[pc].addEventListener('click', function () {
      var v = parseInt(this.getAttribute('data-value'), 10) || 12;
      state.park.months = v;
      refs.pkMonths.value = String(v);
      setChipsActive('.js-pk-months', v);
      renderParking();
    });
  }
  var pkTaxBtns = document.querySelectorAll('[data-pk-tax]');
  for (var pt = 0; pt < pkTaxBtns.length; pt++) {
    pkTaxBtns[pt].addEventListener('click', function () {
      state.park.taxRate = parseFloat(this.getAttribute('data-pk-tax')) || 0;
      setPressed('[data-pk-tax]', 'data-pk-tax', state.park.taxRate);
      renderParking();
    });
  }

  /* ---------- 시작 ---------- */
  refs.monthly.value = comma(state.inst.monthly);
  refs.months.value = String(state.inst.months);
  refs.rate.value = formatRate(state.inst.ratePct);
  refs.deposit.value = comma(state.park.deposit);
  refs.pkMonths.value = String(state.park.months);

  setChipsActive('.js-sv-monthly', state.inst.monthly);
  setChipsActive('.js-sv-months', state.inst.months);
  setChipsActive('.js-sv-rate', state.inst.ratePct);
  setChipsActive('.js-pk-deposit', state.park.deposit);
  setChipsActive('.js-pk-months', state.park.months);
  setPressed('[data-sv-interest]', 'data-sv-interest', 'simple');
  setPressed('[data-sv-itax]', 'data-sv-itax', state.inst.taxRate);
  setPressed('[data-pk-tax]', 'data-pk-tax', state.park.taxRate);

  renderTiers();
  renderInstallment();
  renderParking();

  var initialTab = 'installment';
  if (global.location) {
    if (global.location.hash === '#parking') initialTab = 'parking';
    if (global.location.search && global.location.search.indexOf('tab=parking') !== -1) initialTab = 'parking';
    if (global.location.hash === '#installment') initialTab = 'installment';
  }
  showTab(initialTab, false);
})(typeof window !== 'undefined' ? window : globalThis);
