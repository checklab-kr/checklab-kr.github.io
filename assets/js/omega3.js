/* =========================================================
   체크랩 — 오메가3 EPA+DHA 합산 체크기
   건강체크랩 5편(https://youtu.be/kA8J6QHKpZ4) 연동
   기준: 식약처 「건강기능식품의 기준 및 규격」 고시 제2026-43호(2026.6.11 시행)
         보건복지부·한국영양학회 「2025 한국인 영양소 섭취기준」 성인(19세 이상)
         NIH ODS Omega-3 Fatty Acids Fact Sheet(2025.8.22) · GOED 자율 기준
   ※ 일반 건강 정보 계산 도구 · 의학적 진단·치료를 대신하지 않음 · 특정 제품·브랜드 추천 아님
   ========================================================= */
(function (global) {
  'use strict';

  function toNum(value) {
    var n = Number(value);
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
  var O3 = {
    DAILY_MIN: 500,     // 식약처 인정 하루 섭취량 하한 (EPA+DHA 합, mg) — 혈중 중성지질·혈행 개선
    DAILY_MAX: 2000,    // 식약처 인정 하루 섭취량 상한 (mg)
    FDA_MAX: 5000,      // FDA 안내: 보충제 EPA+DHA 하루 5g까지 안전
    KDRI: 250,          // 2025 한국인 영양소 섭취기준 성인 EPA+DHA 충분섭취량 (mg/일)
    TOTOX_MAX: 26,      // GOED 자율 기준 TOTOX 26 이하 (PV 5 이하, p-AV 20 이하)
    SCALE_MAX: 2500,    // 위치 막대 눈금 상한 (mg)
    FORMS: ['unknown', 'rtg', 'tg', 'ee']
  };

  function calcOmega3(input) {
    input = input || {};
    var total = Math.max(0, toNum(input.total));   // 1회분 표시 총 함량 (mg)
    var epa = Math.max(0, toNum(input.epa));       // 1회분 EPA (mg)
    var dha = Math.max(0, toNum(input.dha));       // 1회분 DHA (mg)
    var timesRaw = toNum(input.times);
    var times = timesRaw > 0 ? Math.min(20, Math.max(1, Math.round(timesRaw))) : 1;
    var form = O3.FORMS.indexOf(input.form) >= 0 ? input.form : 'unknown';

    var totoxText = (input.totox === null || input.totox === undefined) ? '' : String(input.totox).trim();
    var hasTotox = totoxText !== '' && isFinite(Number(totoxText));
    var totox = hasTotox ? Math.max(0, Number(totoxText)) : null;

    var perServing = epa + dha;
    var daily = perServing * times;
    var purity = (total > 0 && perServing > 0) ? (perServing / total) * 100 : null;
    var other = total > 0 ? Math.max(0, total - perServing) : 0;
    var overLabel = total > 0 && perServing > total + 0.0001;

    /* ---------- 식약처 인정 하루 기준 위치 ---------- */
    var status = 'empty';
    var statusLabel = '대기';
    var tone = 'empty';
    if (perServing > 0) {
      if (daily < O3.DAILY_MIN) { status = 'under'; statusLabel = '부족'; tone = 'warn'; }
      else if (daily <= O3.DAILY_MAX) { status = 'ok'; statusLabel = '적정 범위'; tone = 'ok'; }
      else { status = 'over'; statusLabel = '초과 주의'; tone = 'danger'; }
    }

    /* ---------- 안내 카드 ---------- */
    var alerts = [];

    if (perServing <= 0) {
      alerts.push({
        tone: 'info',
        title: total > 0 ? '라벨의 EPA·DHA 함량을 입력하세요' : '라벨의 EPA·DHA 함량을 입력하세요',
        text: '포장 앞면의 “오메가3 ' + (total > 0 ? comma(total) + 'mg' : '1,000mg') + '”만으로는 실제 핵심 성분을 알 수 없습니다. 기능정보 또는 영양정보에서 ‘EPA 및 DHA의 합’을 찾아 각각 입력하세요.'
      });
    } else if (status === 'under') {
      alerts.push({
        tone: 'caution',
        title: '식약처 인정 하한(500mg)보다 적어요 — 부족',
        text: '하루 EPA+DHA 합이 ' + comma(daily) + 'mg으로, 혈중 중성지질·혈행 개선 인정 기준 0.5~2g의 하한보다 ' + comma(O3.DAILY_MIN - daily) + 'mg 적습니다. 2025 한국인 영양소 섭취기준의 성인 충분섭취량은 250mg/일입니다.' +
          (daily < O3.KDRI ? ' 지금 계산한 하루 양은 충분섭취량 250mg보다도 적습니다.' : '') +
          ' 생선 등 식품으로 섭취한 양은 이 계산에 포함되지 않습니다.'
      });
    } else if (status === 'ok') {
      alerts.push({
        tone: 'good',
        title: '식약처 인정 하루 범위(0.5~2g) 안이에요 — 적정 범위',
        text: '하루 EPA+DHA 합 ' + comma(daily) + 'mg은 혈중 중성지질·혈행 개선 인정 범위 0.5~2g에 들어 있습니다. 기억력 개선은 0.9~2g, 건조한 눈 개선은 0.6~2.24g으로 기능성별 기준이 따로 있습니다. 이 범위는 기능성을 인정한 양이지 안전 상한은 아닙니다.'
      });
    } else {
      alerts.push({
        tone: 'danger',
        title: '식약처 인정 하루 범위(2,000mg)를 넘어요 — 초과 주의',
        text: '하루 EPA+DHA 합 ' + comma(daily) + 'mg으로 인정 범위 0.5~2g을 ' + comma(daily - O3.DAILY_MAX) + 'mg 넘습니다. 항응고제·항혈소판제·혈압강하제를 드시고 있다면 출혈 위험이 커질 수 있어 반드시 의사·약사와 상의하세요. 식약처 주의사항은 피부 이상반응 등 이상사례가 생기면 섭취를 중단하라고 안내합니다.'
      });
      if (daily > O3.FDA_MAX) {
        alerts.push({
          tone: 'danger',
          title: '미국 FDA 안내 상한(하루 5g)도 넘어요',
          text: 'FDA는 보충제 EPA+DHA를 하루 5g까지 안전으로 안내합니다. 처방용 오메가3 의약품 4g/일에서 심방세동 위험이 가장 크게 보고됐습니다(EMA 2023). 이 용량은 전문가 없이 계속 드시지 마세요.'
        });
      }
    }

    /* ---------- 순도·총 함량 ---------- */
    if (overLabel) {
      alerts.push({
        tone: 'danger',
        title: 'EPA+DHA 합이 표시 총 함량보다 커요',
        text: 'EPA ' + comma(epa) + 'mg + DHA ' + comma(dha) + 'mg = ' + comma(perServing) + 'mg으로, 표시 총 함량 ' + comma(total) + 'mg보다 큽니다. 라벨의 총 함량과 EPA·DHA가 같은 기준(1회분)으로 적혀 있는지 다시 확인하세요.'
      });
    } else if (total > 0 && perServing > 0) {
      alerts.push({
        tone: 'info',
        title: '표시 총 함량 ' + comma(total) + 'mg 중 EPA+DHA는 ' + comma(perServing) + 'mg (' + fmtPct(purity) + ')',
        text: '포장 앞면의 “오메가3 ' + comma(total) + 'mg”은 EPA·DHA만이 아니라 기타 지방산을 포함한 총량일 수 있습니다. 식약처 지표성분은 ‘EPA 및 DHA의 합’이니, 기능정보에 적힌 그 값으로 하루 섭취량을 계산하세요.'
      });
    }

    /* ---------- 가공 형태 참고 팁 ---------- */
    if (form === 'rtg') {
      alerts.push({
        tone: 'info',
        title: 'rTG(재에스테르화 TG) — 흡수 연구에서 유리한 형태',
        text: '농축 지방산을 TG 구조로 다시 결합한 형태입니다. Dyerberg 2010(성인 72명·하루 약 3.3g·2주)에서 흡수는 자연 어유 TG 100 기준 rTG 124%·EE 73%였고, Neubronner 2010(성인 150명·6개월)의 오메가3 지수 상승은 rTG 197%·EE 171%로 상대적으로 약 15% 높았습니다. 두 배 차이는 아니며, 식후 지방과 함께 먹으면 차이가 줄어듭니다.'
      });
    } else if (form === 'tg') {
      alerts.push({
        tone: 'info',
        title: 'TG(자연 어유 형태)',
        text: '어유 속 원래 트리글리세리드 구조입니다. Dyerberg 2010에서 흡수 기준 100%였고, Lawson & Hughes 1988에서 고지방 식사(44g)와 함께 먹으면 EPA 흡수가 69%→90%로 늘었습니다.'
      });
    } else if (form === 'ee') {
      alerts.push({
        tone: 'caution',
        title: 'EE(에틸에스테르) — 지방 있는 식사와 함께',
        text: '에탄올과 결합한 농축 에스테르 형태입니다. Lawson & Hughes 1988에서 저지방 식사(8g)일 때 EPA 흡수 약 20%, 고지방 식사(44g)와 함께일 때 약 3배 늘어 약 60%였습니다. EE는 꼭 지방이 있는 식사와 함께 드세요.'
      });
    } else {
      alerts.push({
        tone: 'info',
        title: '가공 형태(rTG·TG·EE)는 라벨에서 확인하세요',
        text: '형태를 몰라도 함량·순도 계산은 그대로 유효합니다. 제품 표시사항의 원료명이나 제조사 안내에서 형태를 확인할 수 있습니다. 어느 형태든 지방이 있는 식사와 함께 드릴 때 흡수가 좋습니다.'
      });
    }

    /* ---------- TOTOX (선택) ---------- */
    if (hasTotox) {
      if (totox <= O3.TOTOX_MAX) {
        alerts.push({
          tone: 'good',
          title: 'TOTOX ' + comma(totox) + ' — GOED 자율 기준(26 이하) 이내',
          text: 'TOTOX = 2×과산화물가(PV) + 아니시딘가(p-AV)입니다. 국제 오메가3 협회(GOED)의 자율 기준은 PV 5 이하·p-AV 20 이하·TOTOX 26 이하입니다. 정부 규제 한도가 아니며 시험 성적 기준이므로, 소비기한과 보관방법을 함께 확인하세요.'
        });
      } else {
        alerts.push({
          tone: 'caution',
          title: 'TOTOX ' + comma(totox) + ' — GOED 자율 기준(26 이하) 초과',
          text: 'GOED 자율 기준 TOTOX 26을 ' + comma(totox - O3.TOTOX_MAX) + ' 초과합니다. 정부 규제 한도는 아니지만 산패가 진행된 제품일 수 있어 소비기한·보관방법과 제품 상태를 확인하세요. 냄새·맛이 크게 변했다면 섭취를 점검하세요.'
        });
      }
    }

    /* ---------- 요약 ---------- */
    var summary;
    if (perServing <= 0) {
      if (total > 0) {
        summary = {
          tone: 'empty',
          value: 'EPA·DHA를 입력하세요',
          sub: '총 함량만으로는 실제 EPA+DHA 합을 알 수 없습니다. 라벨의 ‘EPA 및 DHA의 합’을 확인하세요.'
        };
      } else {
        summary = {
          tone: 'empty',
          value: '함량을 입력하세요',
          sub: '라벨의 1회분 표시 총 함량과 EPA·DHA 함량을 넣으면 실제 핵심 성분 합과 순도를 계산합니다.'
        };
      }
    } else {
      var subParts = [];
      if (times > 1) subParts.push('1회분 ' + comma(perServing) + 'mg × 하루 ' + times + '회');
      else subParts.push('1회분 ' + comma(perServing) + 'mg');
      subParts.push('식약처 기준 ' + statusLabel + ' (0.5~2 g)');
      if (purity !== null) subParts.push('순도 ' + fmtPct(purity));
      summary = {
        tone: tone,
        value: comma(daily) + ' mg · ' + comma(Math.round(daily) / 1000) + ' g',
        sub: subParts.join(' · ')
      };
    }

    return {
      total: total,
      epa: epa,
      dha: dha,
      times: times,
      form: form,
      totox: totox,
      hasTotox: hasTotox,
      perServing: perServing,
      daily: daily,
      purity: purity,
      other: other,
      overLabel: overLabel,
      status: status,
      statusLabel: statusLabel,
      tone: tone,
      scalePos: Math.max(0, Math.min(100, (daily / O3.SCALE_MAX) * 100)),
      alerts: alerts,
      summary: summary
    };
  }

  function fmtPct(v) {
    if (v === null || v === undefined || !isFinite(v)) return '—';
    var r = Math.round(v * 10) / 10;
    return comma(r) + '%';
  }
  /* calc-core:end */

  global.CheckLabOmega3 = {
    calcOmega3: calcOmega3,
    O3: O3,
    fmtPct: fmtPct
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

  var totalEl = $('o3-total');
  var epaEl = $('o3-epa');
  var dhaEl = $('o3-dha');
  var timesEl = $('o3-times');
  var totoxEl = $('o3-totox');
  var formEl = $('o3-form');
  if (!totalEl) return;

  var state = {
    total: '',
    epa: '',
    dha: '',
    times: '1',
    totox: '',
    form: 'unknown'
  };

  function sanitizeNum(str) {
    var s = String(str == null ? '' : str).replace(/[^\d.]/g, '');
    var dot = s.indexOf('.');
    if (dot !== -1) s = s.slice(0, dot + 1) + s.slice(dot + 1).replace(/\./g, '').slice(0, 2);
    var head = s.split('.')[0];
    if (head.length > 6) s = head.slice(0, 6) + (s.indexOf('.') !== -1 ? s.slice(s.indexOf('.')) : '');
    return s;
  }

  function readStateFromInputs() {
    state.total = sanitizeNum(totalEl.value);
    state.epa = sanitizeNum(epaEl.value);
    state.dha = sanitizeNum(dhaEl.value);
    var t = sanitizeNum(timesEl.value);
    if (t === '') t = '';
    state.times = t;
    state.totox = sanitizeNum(totoxEl.value);
  }

  function syncFormButtons() {
    if (!formEl) return;
    var btns = formEl.querySelectorAll('[data-o3-form]');
    for (var i = 0; i < btns.length; i++) {
      var on = btns[i].getAttribute('data-o3-form') === state.form;
      btns[i].classList.toggle('is-active', on);
      btns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  function setWidth(id, pct) {
    var el = $(id);
    if (!el) return;
    var p = Math.max(0, Math.min(100, isFinite(pct) ? pct : 0));
    el.style.width = (p > 0 ? Math.max(3, p) : 0) + '%';
  }

  function render() {
    var r = calcOmega3({
      total: state.total,
      epa: state.epa,
      dha: state.dha,
      times: state.times,
      totox: state.totox,
      form: state.form
    });

    /* 결과 히어로 */
    var hero = $('o3-hero');
    if (hero) {
      hero.className = 'result-hero' +
        (r.summary.tone === 'warn' ? ' result-hero--warn' : '') +
        (r.summary.tone === 'danger' ? ' result-hero--danger' : '') +
        (r.summary.tone === 'empty' ? ' result-hero--muted' : '');
    }
    var heroValue = $('o3-hero-value');
    if (heroValue) {
      if (r.summary.tone === 'empty') {
        heroValue.textContent = r.summary.value;
      } else {
        heroValue.innerHTML = esc(comma(r.daily)) + ' <em>mg</em> · ' + esc(comma(Math.round(r.daily) / 1000)) + ' <em>g</em>';
      }
    }
    setText('o3-hero-sub', r.summary.sub);

    /* 스탯 */
    setText('o3-stat-total', r.total > 0 ? comma(r.total) + ' mg' : '—');
    setText('o3-stat-sum', r.perServing > 0 ? comma(r.perServing) + ' mg' : '—');
    setText('o3-stat-ratio', r.perServing > 0 ? 'EPA ' + comma(r.epa) + ' · DHA ' + comma(r.dha) + ' mg' : 'EPA · DHA');
    setText('o3-stat-purity', r.purity !== null ? fmtPct(r.purity) : '—');
    setText('o3-stat-purity-sub', r.purity !== null ? 'EPA+DHA ÷ 표시 총 함량' : '표시 총 함량을 입력하세요');
    var statusEl = $('o3-stat-status');
    if (statusEl) {
      statusEl.textContent = r.status === 'empty' ? '—' : r.statusLabel;
      statusEl.className = 'stat-value' +
        (r.status === 'under' ? ' is-warn' : '') +
        (r.status === 'ok' ? ' is-ok' : '') +
        (r.status === 'over' ? ' is-danger' : '');
    }
    setText('o3-stat-status-sub', r.perServing > 0 ? '하루 ' + comma(r.daily) + ' mg · 0.5~2 g' : '하루 EPA+DHA 0.5~2 g');

    /* 총 함량 대비 막대 */
    var compare = $('o3-compare');
    if (compare) compare.classList.toggle('hidden', !(r.total > 0));
    if (r.total > 0) {
      setWidth('o3-bar-total', 100);
      setText('o3-bar-total-value', comma(r.total) + ' mg');
      var sumPct = r.purity === null ? 0 : Math.min(100, r.purity);
      setWidth('o3-bar-sum', sumPct);
      setText('o3-bar-sum-value', comma(r.perServing) + ' mg' + (r.purity !== null ? ' · ' + fmtPct(r.purity) : ''));
      setWidth('o3-bar-epa', (r.epa / r.total) * 100);
      setText('o3-bar-epa-value', comma(r.epa) + ' mg');
      setWidth('o3-bar-dha', (r.dha / r.total) * 100);
      setText('o3-bar-dha-value', comma(r.dha) + ' mg');
      setWidth('o3-bar-other', (r.other / r.total) * 100);
      setText('o3-bar-other-value', comma(r.other) + ' mg');
    }

    /* 식약처 기준 위치 막대 */
    var marker = $('o3-marker');
    if (marker) {
      if (r.perServing > 0) {
        marker.classList.remove('is-hidden');
        marker.style.left = r.scalePos + '%';
      } else {
        marker.classList.add('is-hidden');
      }
    }
    var scaleResult = $('o3-scale-result');
    if (scaleResult) {
      if (r.perServing <= 0) {
        scaleResult.innerHTML = '값을 입력하면 하루 EPA+DHA 합이 식약처 인정 범위(0.5~2 g) 어디에 있는지 표시됩니다.';
      } else {
        var posText = r.daily > O3.SCALE_MAX ? '막대는 ' + comma(O3.SCALE_MAX) + ' mg에서 고정' : '하루 ' + comma(r.daily) + ' mg';
        scaleResult.innerHTML = '<b>' + esc(r.statusLabel) + '</b> · ' + esc(posText) +
          (r.daily > O3.SCALE_MAX ? ' · FDA 안내 상한 5 g' + (r.daily > O3.FDA_MAX ? ' 초과' : ' 이내') : '');
      }
    }

    /* 안내 카드 */
    var alertsEl = $('o3-alerts');
    if (alertsEl) {
      var html = '';
      for (var i = 0; i < r.alerts.length; i++) {
        var al = r.alerts[i];
        var cls = al.tone === 'danger' ? 'alert--danger' :
          al.tone === 'caution' ? 'alert--caution' :
            al.tone === 'good' ? 'alert--good' : 'alert--info';
        var icon = al.tone === 'danger' || al.tone === 'caution' ? '!' : (al.tone === 'good' ? '✓' : 'i');
        html += '<div class="alert ' + cls + '">' +
          '<span class="alert-icon" aria-hidden="true">' + icon + '</span>' +
          '<div><span class="alert-title">' + esc(al.title) + '</span>' +
          '<span class="alert-desc">' + esc(al.text) + '</span></div></div>';
      }
      alertsEl.innerHTML = html;
    }
  }

  /* ---------- 이벤트 ---------- */
  function bindNum(el, key) {
    if (!el) return;
    el.addEventListener('input', function () {
      el.value = sanitizeNum(el.value);
      state[key] = el.value;
      render();
    });
    el.addEventListener('blur', function () {
      if (key === 'times') {
        var n = parseInt(el.value, 10);
        if (!isFinite(n) || n < 1) n = 1;
        if (n > 20) n = 20;
        el.value = String(n);
        state.times = el.value;
        render();
      } else if (el.value !== '') {
        var raw = parseFloat(el.value);
        if (isFinite(raw)) {
          el.value = comma(raw);
          state[key] = el.value.replace(/,/g, '');
        }
      }
    });
  }

  bindNum(totalEl, 'total');
  bindNum(epaEl, 'epa');
  bindNum(dhaEl, 'dha');
  bindNum(timesEl, 'times');
  bindNum(totoxEl, 'totox');

  if (formEl) {
    formEl.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('[data-o3-form]') : null;
      if (!btn) return;
      state.form = btn.getAttribute('data-o3-form');
      syncFormButtons();
      render();
    });
  }

  var exampleBtn = $('o3-example');
  if (exampleBtn) {
    exampleBtn.addEventListener('click', function () {
      totalEl.value = '1,000';
      epaEl.value = '360';
      dhaEl.value = '240';
      timesEl.value = '1';
      totoxEl.value = '';
      state.total = '1000';
      state.epa = '360';
      state.dha = '240';
      state.times = '1';
      state.totox = '';
      state.form = 'unknown';
      syncFormButtons();
      render();
    });
  }

  var resetBtn = $('o3-reset');
  if (resetBtn) {
    resetBtn.addEventListener('click', function () {
      totalEl.value = '';
      epaEl.value = '';
      dhaEl.value = '';
      timesEl.value = '1';
      totoxEl.value = '';
      state.total = '';
      state.epa = '';
      state.dha = '';
      state.times = '1';
      state.totox = '';
      state.form = 'unknown';
      syncFormButtons();
      render();
    });
  }

  /* ---------- 시작 ---------- */
  readStateFromInputs();
  syncFormButtons();
  render();
})(typeof window !== 'undefined' ? window : globalThis);
