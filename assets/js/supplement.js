/* =========================================================
   체크랩 — 영양제 1일 상한선·궁합 체크기
   건강체크랩 1편(https://youtu.be/zIOs19P70mA) · 3편(https://youtu.be/IuDkJjJ7L5g) 연동
   기준: 보건복지부·한국영양학회 「2025 한국인 영양소 섭취기준」 성인(19세 이상)
   ※ 일반 건강 정보 · 특정 제품·브랜드 추천 아님 · 복용 전 약사·의사와 상의
   ========================================================= */
(function (global) {
  'use strict';

  function toNum(value) {
    var n = Number(value);
    return isFinite(n) ? n : 0;
  }

  function comma(n) {
    var v = Math.round(Number(n) * 100) / 100;
    var parts = String(v).split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.join('.');
  }

  var SUPPLEMENTS = [
    { id: 'vitC', name: '비타민C', unit: 'mg', ul: 2000, ulText: '2,000 mg', basis: '성인 · 식품+보충제 합계', placeholder: '예: 1,000' },
    { id: 'vitD', name: '비타민D', unit: 'µg', ul: 100, ulText: '100 µg (4,000 IU)', basis: '성인 · 식품+보충제 합계', placeholder: '예: 25', iu: 40 },
    { id: 'mag', name: '마그네슘', unit: 'mg', ul: 350, ulText: '350 mg', basis: '보충제·의약품만 (식품 제외)', placeholder: '예: 300' },
    { id: 'zinc', name: '아연', unit: 'mg', ul: 35, ulText: '35 mg', basis: '식품 외 급원 기준', placeholder: '예: 30' },
    { id: 'iron', name: '철분', unit: 'mg', ul: 45, ulText: '45 mg', basis: '모든 급원 합계', placeholder: '예: 30' },
    { id: 'calcium', name: '칼슘', unit: 'mg', ul: 2500, ulText: '2,500 mg', basis: '성인 · 식품+보충제 합계', placeholder: '예: 500' },
    { id: 'omega3', name: '오메가3', unit: 'mg', ul: null, ulText: '상한 없음 · EPA+DHA 0.5~2 g', basis: 'EPA+DHA 합', placeholder: '예: 1,000', ref: 2000 },
    { id: 'probiotic', name: '유산균', unit: '억 CFU', ul: null, ulText: '상한 없음 · 1억 CFU 이상', basis: '생균수', placeholder: '예: 10', ref: 1 }
  ];

  var SUPP_MAP = {};
  for (var s = 0; s < SUPPLEMENTS.length; s++) SUPP_MAP[SUPPLEMENTS[s].id] = SUPPLEMENTS[s];

  function has(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  /* calc-core:start */
  function calcSupplements(input) {
    input = input || {};
    var doses = input.doses || {};
    var habits = input.habits || {};

    var selected = {};
    var items = [];
    var overAlerts = [];
    var cautionAlerts = [];
    var goodAlerts = [];
    var infoAlerts = [];

    for (var i = 0; i < SUPPLEMENTS.length; i++) {
      var meta = SUPPLEMENTS[i];
      if (!has(doses, meta.id)) continue;
      var dose = Math.max(0, toNum(doses[meta.id]));
      selected[meta.id] = dose;

      var item = {
        id: meta.id,
        name: meta.name,
        unit: meta.unit,
        dose: dose,
        ul: meta.ul,
        ulText: meta.ulText,
        status: 'ok',
        label: '',
        pct: 0,
        iu: null
      };

      if (meta.ul) {
        item.pct = dose / meta.ul * 100;
        if (dose <= 0) {
          item.status = 'empty';
          item.label = '용량 입력 필요';
        } else if (dose > meta.ul) {
          item.status = 'over';
          item.label = '상한 초과 +' + comma(dose - meta.ul) + meta.unit;
        } else if (dose >= meta.ul * 0.8) {
          item.status = 'near';
          item.label = '상한의 ' + Math.round(item.pct) + '%';
        } else {
          item.status = 'ok';
          item.label = '상한의 ' + Math.round(item.pct) + '%';
        }
      } else if (meta.id === 'omega3') {
        item.pct = dose / 2000 * 100;
        if (dose > 5000) { item.status = 'over'; item.label = '5,000 mg 초과'; }
        else if (dose > 2000) { item.status = 'near'; item.label = '식약처 인정량 초과'; }
        else if (dose >= 500) { item.status = 'ok'; item.label = 'EPA+DHA 0.5~2 g 범위'; }
        else if (dose > 0) { item.status = 'ok'; item.label = '권장 하한(0.5 g) 미만'; }
        else { item.status = 'empty'; item.label = '용량 입력 필요'; }
      } else if (meta.id === 'probiotic') {
        item.pct = dose >= 1 ? 100 : dose * 100;
        if (dose >= 1) { item.status = 'ok'; item.label = '1억 CFU 이상'; }
        else if (dose > 0) { item.status = 'near'; item.label = '1억 CFU 미만'; }
        else { item.status = 'empty'; item.label = '용량 입력 필요'; }
      }

      if (meta.id === 'vitD' && dose > 0) item.iu = Math.round(dose * 40);

      // 상한 초과 경고
      if (item.status === 'over') {
        if (meta.id === 'vitC') {
          overAlerts.push({
            tone: 'danger',
            title: '비타민C 상한 초과 — ' + comma(dose) + 'mg',
            text: '성인 상한 2,000mg을 ' + comma(dose - 2000) + 'mg 초과해요. 고용량에서 설사·복통·구역이 흔하고, 1,000mg 이상에서는 흡수율이 50% 아래로 떨어져요.'
          });
        } else if (meta.id === 'vitD') {
          overAlerts.push({
            tone: 'danger',
            title: '비타민D 상한 초과 — ' + comma(dose) + 'µg (' + comma(Math.round(dose * 40)) + ' IU)',
            text: '성인 상한 100µg(4,000 IU)을 ' + comma(dose - 100) + 'µg 초과해요. 장기 과다 섭취 시 고칼슘혈증·신장 부담 우려가 있어요.'
          });
        } else if (meta.id === 'mag') {
          overAlerts.push({
            tone: 'danger',
            title: '마그네슘 상한 초과 — ' + comma(dose) + 'mg',
            text: '보충제·의약품 기준 성인 상한 350mg을 ' + comma(dose - 350) + 'mg 초과해요. 설사·복부 경련이 흔하고, 신장 질환이 있다면 특히 주의하세요.'
          });
        } else if (meta.id === 'zinc') {
          overAlerts.push({
            tone: 'danger',
            title: '아연 상한 초과 — ' + comma(dose) + 'mg',
            text: '성인 상한 35mg을 ' + comma(dose - 35) + 'mg 초과해요. 장기 과다 복용 시 구리 결핍·면역력 저하 우려가 있어요. 고함량은 기간을 정해 드세요.'
          });
        } else if (meta.id === 'iron') {
          overAlerts.push({
            tone: 'danger',
            title: '철분 상한 초과 — ' + comma(dose) + 'mg',
            text: '성인 상한 45mg을 ' + comma(dose - 45) + 'mg 초과해요. 과다 시 위장 장애가 흔하고 다른 미네랄 흡수를 방해할 수 있어요.'
          });
        } else if (meta.id === 'calcium') {
          overAlerts.push({
            tone: 'danger',
            title: '칼슘 상한 초과 — ' + comma(dose) + 'mg',
            text: '성인 상한 2,500mg(식품+보충제 합계)을 ' + comma(dose - 2500) + 'mg 초과해요. 변비 등 위장 증상과 신장결석 위험을 확인하세요.'
          });
        } else if (meta.id === 'omega3') {
          overAlerts.push({
            tone: 'danger',
            title: '오메가3 5,000mg 초과',
            text: '미국 FDA 안내 상한(하루 5g)을 넘어요. 항응고제·항혈소판제를 복용 중이면 출혈 위험이 커질 수 있어 반드시 전문가와 상의하세요.'
          });
        }
      } else if (meta.id === 'omega3' && dose > 2000) {
        cautionAlerts.push({
          tone: 'caution',
          title: '오메가3 2,000mg 초과 — 식약처 인정량 초과',
          text: '식약처 인정 1일 EPA+DHA 0.5~2g을 넘어요. 고용량은 출혈 위험 관련 전문가 상담이 필요해요.'
        });
      }

      items.push(item);
    }

    var sel = function (id) { return has(selected, id); };
    var doseOf = function (id) { return sel(id) ? selected[id] : 0; };

    /* ---------- 피해야 할 조합 ---------- */
    if (sel('iron') && sel('calcium')) {
      cautionAlerts.push({
        tone: 'caution',
        title: '철분 + 칼슘 — 흡수 방해',
        text: '칼슘이 철분 흡수를 줄일 수 있어요. 약국에서는 2시간 이상 간격을 안내해요. 철분을 아침에 드신다면 칼슘·유제품은 점심·저녁으로 옮기세요.'
      });
    }
    if (sel('iron') && habits.caffeine) {
      cautionAlerts.push({
        tone: 'caution',
        title: '철분 + 커피·녹차·홍차',
        text: '탄닌과 카페인이 철분 흡수를 방해해요. 식약처도 철분제를 카페인이 든 음료와 함께 먹지 않도록 권고해요. 철분제는 물과 함께, 커피는 2시간 뒤에 드세요.'
      });
    }
    if (sel('iron') && habits.dairy) {
      cautionAlerts.push({
        tone: 'caution',
        title: '철분 + 우유·유제품',
        text: '우유·요구르트·치즈도 철분 흡수를 줄여요. 대한약사회 복약지도에도 유제품은 복용 전후를 피하라고 안내돼 있어요.'
      });
    }
    if (sel('iron') && sel('zinc') && doseOf('zinc') >= 30) {
      cautionAlerts.push({
        tone: 'caution',
        title: '고함량 아연 + 철분 — 흡수 경쟁',
        text: '아연 30mg 이상(상한 35mg의 86% 이상)과 철분을 함께 오래 먹으면 흡수가 줄 수 있어요. 시간을 나누고, 고함량 아연은 기간을 정해 드세요.'
      });
    } else if (sel('iron') && sel('zinc') && doseOf('zinc') > 0) {
      infoAlerts.push({
        tone: 'info',
        title: '아연 + 철분 — 같은 흡수 통로',
        text: '아연과 철분은 장에서 같은 운반 통로를 써요. 고함량 아연 제품이라면 철분제와 시간을 나누세요.'
      });
    }

    /* ---------- 꿀조합 ---------- */
    if (sel('iron') && doseOf('vitC') > 0) {
      goodAlerts.push({
        tone: 'good',
        title: '철분 + 비타민C — 흡수 도움',
        text: '비타민C는 철분 흡수를 돕습니다. 약사 복약지도에는 비타민C 200mg 이상과 함께 복용하면 철분 흡수가 늘어난다고 안내돼 있어요.'
      });
    }
    if (sel('calcium') && sel('vitD')) {
      goodAlerts.push({
        tone: 'good',
        title: '칼슘 + 비타민D — 흡수 촉진',
        text: '비타민D는 장에서 칼슘 흡수를 촉진해요. 질병관리청도 칼슘은 비타민D와 함께 섭취하면 효과적이라고 안내해요.'
      });
    }
    if (sel('vitD') && sel('omega3')) {
      goodAlerts.push({
        tone: 'good',
        title: '비타민D + 오메가3 — 지용성 궁합',
        text: '둘 다 지용성이라 지방이 있는 식사와 함께 드시면 흡수에 유리해요.'
      });
    }

    /* ---------- 복용 팁 ---------- */
    if (sel('omega3')) {
      infoAlerts.push({
        tone: 'info',
        title: '오메가3는 식후에',
        text: '공복에 드시면 비린내가 올라오거나 속이 불편할 수 있어요. 아침 식사 후가 편해요.'
      });
    }
    if (sel('probiotic')) {
      infoAlerts.push({
        tone: 'info',
        title: '유산균은 시각보다 꾸준함',
        text: '공식 자료에는 ‘무조건 공복’이라는 안내가 없어요. 제품에 적힌 방법대로 매일 같은 시간에 드세요. 항생제와 함께 먹으면 효과가 줄 수 있어요.'
      });
    }
    if (sel('mag') && doseOf('mag') > 0) {
      infoAlerts.push({
        tone: 'info',
        title: '마그네슘은 점심·저녁 식후에',
        text: '위장 부담을 줄이려면 식후가 편해요. 속이 불편하거나 설사가 생기면 식후로 옮기고 양을 줄이세요. 신장 질환이 있다면 전문가와 상의하세요.'
      });
    }
    if (sel('iron')) {
      infoAlerts.push({
        tone: 'info',
        title: '철분제 복용 팁',
        text: '철분제는 비타민C와 함께, 커피·칼슘·유제품과는 2시간 이상 간격을 두세요. 아침 커피와 함께 드셨다면 그 한 알은 상당 부분 지나갔다고 보셔야 해요.'
      });
    }
    if (sel('vitD') && !sel('calcium')) {
      infoAlerts.push({
        tone: 'info',
        title: '비타민D는 식사와 함께',
        text: '지용성이라 지방이 조금 있는 식사 후에 드시면 흡수에 유리해요.'
      });
    }

    var alerts = overAlerts.concat(cautionAlerts, goodAlerts, infoAlerts);

    /* ---------- 요약 ---------- */
    var selectedCount = items.length;
    var overCount = overAlerts.length;
    var cautionCount = cautionAlerts.length;
    var goodCount = goodAlerts.length;

    var summary;
    if (selectedCount === 0) {
      summary = {
        tone: 'empty',
        value: '영양제를 선택하세요',
        sub: '섭취 중인 영양제와 1일 용량을 입력하면 상한 초과와 피해야 할 조합, 꿀조합을 판정합니다.'
      };
    } else if (overCount > 0) {
      summary = {
        tone: 'danger',
        value: '상한 초과 ' + overCount + '개',
        sub: '상한 초과 ' + overCount + ' · 주의 조합 ' + cautionCount + ' · 꿀조합 ' + goodCount
      };
    } else if (cautionCount > 0) {
      summary = {
        tone: 'warn',
        value: '주의 조합 ' + cautionCount + '개',
        sub: '상한 초과 0 · 주의 조합 ' + cautionCount + ' · 꿀조합 ' + goodCount
      };
    } else {
      summary = {
        tone: 'ok',
        value: goodCount > 0 ? '꿀조합 ' + goodCount + '개' : '상한·조합 이상 없음',
        sub: '상한 초과 0 · 주의 조합 0 · 꿀조합 ' + goodCount
      };
    }

    /* ---------- 추천 시간표 ---------- */
    var schedule = [];
    if (sel('vitD') || sel('omega3') || sel('probiotic')) {
      var morning = [];
      if (sel('vitD')) morning.push('비타민D');
      if (sel('omega3')) morning.push('오메가3');
      if (sel('probiotic')) morning.push('유산균(아침 선택 시)');
      schedule.push({ time: '아침 식후', items: morning.join(' · '), note: '지방이 조금 있는 식사와 함께' });
    }
    if (sel('iron')) {
      schedule.push({
        time: '철분 (별도 시간)',
        items: '철분' + (doseOf('vitC') > 0 ? ' + 비타민C' : ''),
        note: '아침 공복 또는 오메가3와 떨어진 시간 · 커피·칼슘·유제품과 2시간 이상 간격'
      });
    }
    if (sel('mag') || sel('calcium') || sel('zinc')) {
      var midday = [];
      if (sel('mag')) midday.push('마그네슘');
      if (sel('calcium')) midday.push('칼슘' + (sel('vitD') ? ' (비타민D와 함께)' : ''));
      if (sel('zinc')) midday.push('아연' + (sel('iron') ? ' (철분과 시간 분리)' : ''));
      schedule.push({ time: '점심·저녁 식후', items: midday.join(' · '), note: '위장이 편한 시간에 · 칼슘은 철분과 2시간 이상 간격' });
    }
    if (sel('probiotic')) {
      schedule.push({ time: '매일 같은 시간', items: '유산균', note: '공복 여부보다 꾸준함이 중요' });
    }

    return {
      items: items,
      alerts: alerts,
      summary: summary,
      schedule: schedule,
      counts: {
        selected: selectedCount,
        over: overCount,
        caution: cautionCount,
        good: goodCount,
        info: infoAlerts.length
      },
      selected: selected
    };
  }
  /* calc-core:end */

  global.CheckLabSupplement = {
    calcSupplements: calcSupplements,
    SUPPLEMENTS: SUPPLEMENTS
  };

  if (typeof document === 'undefined') return;

  /* =========================================================
     화면 연결
     ========================================================= */
  function $(id) { return document.getElementById(id); }
  function setText(id, text) { var el = $(id); if (el) el.textContent = text; }
  function setHTML(id, html) { var el = $(id); if (el) el.innerHTML = html; }

  var listEl = $('sp-list');
  if (!listEl) return;

  var state = {
    doses: {},   // id가 있으면 선택된 것 (값은 0 이상 숫자)
    habits: { caffeine: false, dairy: false }
  };

  function fmtDose(n) {
    var v = Math.round(Number(n) * 100) / 100;
    if (!isFinite(v)) return '0';
    return v.toLocaleString('ko-KR');
  }

  function sanitizeDoseText(str) {
    var s = String(str == null ? '' : str).replace(/[^\d.]/g, '');
    var dot = s.indexOf('.');
    if (dot !== -1) s = s.slice(0, dot + 1) + s.slice(dot + 1).replace(/\./g, '').slice(0, 2);
    var head = s.split('.')[0];
    if (head.length > 6) s = head.slice(0, 6) + (s.indexOf('.') !== -1 ? s.slice(s.indexOf('.')) : '');
    return s;
  }

  function readDose(el) {
    var raw = sanitizeDoseText(el.value);
    var n = parseFloat(raw);
    return isFinite(n) ? Math.max(0, n) : 0;
  }

  function buildRows() {
    var html = '';
    for (var i = 0; i < SUPPLEMENTS.length; i++) {
      var m = SUPPLEMENTS[i];
      html += '<div class="supp-row" data-supp-row="' + m.id + '">' +
        '<label class="supp-check">' +
          '<input type="checkbox" data-supp-check="' + m.id + '" aria-label="' + m.name + ' 선택">' +
        '</label>' +
        '<div class="supp-main">' +
          '<div class="supp-name">' + m.name +
            '<span class="supp-ul">상한 ' + m.ulText + ' · ' + m.basis + '</span>' +
          '</div>' +
          '<div class="supp-input-wrap is-disabled" data-supp-wrap="' + m.id + '">' +
            '<input class="supp-input" type="text" inputmode="decimal" autocomplete="off" data-supp-dose="' + m.id + '" placeholder="' + m.placeholder + '" aria-label="' + m.name + ' 1일 용량 (' + m.unit + ')" disabled>' +
            '<span class="supp-unit">' + m.unit + '</span>' +
          '</div>' +
          '<div class="supp-meter">' +
            '<div class="supp-bar"><div class="supp-bar-fill" data-supp-bar="' + m.id + '"></div></div>' +
            '<span class="supp-status" data-supp-status="' + m.id + '">선택 안 함</span>' +
          '</div>' +
        '</div>' +
      '</div>';
    }
    listEl.innerHTML = html;
  }

  function syncInputs() {
    for (var i = 0; i < SUPPLEMENTS.length; i++) {
      var id = SUPPLEMENTS[i].id;
      var on = has(state.doses, id);
      var cb = listEl.querySelector('[data-supp-check="' + id + '"]');
      var input = listEl.querySelector('[data-supp-dose="' + id + '"]');
      var wrap = listEl.querySelector('[data-supp-wrap="' + id + '"]');
      if (cb) cb.checked = on;
      if (input) {
        input.disabled = !on;
        if (on) input.value = state.doses[id] > 0 ? fmtDose(state.doses[id]) : '';
        else input.value = '';
      }
      if (wrap) wrap.classList.toggle('is-disabled', !on);
    }
    var caffeine = $('sp-habit-caffeine');
    var dairy = $('sp-habit-dairy');
    if (caffeine) caffeine.checked = !!state.habits.caffeine;
    if (dairy) dairy.checked = !!state.habits.dairy;
  }

  function render() {
    var r = calcSupplements({ doses: state.doses, habits: state.habits });

    var hero = $('sp-hero');
    if (hero) {
      hero.className = 'result-hero' +
        (r.summary.tone === 'warn' ? ' result-hero--warn' :
          r.summary.tone === 'danger' ? ' result-hero--danger' :
            r.summary.tone === 'empty' ? ' result-hero--muted' : '');
    }
    setText('sp-summary-value', r.summary.value);
    setText('sp-summary-sub', r.summary.sub);

    setText('sp-count-selected', String(r.counts.selected));
    setText('sp-count-over', String(r.counts.over));
    setText('sp-count-caution', String(r.counts.caution));
    setText('sp-count-good', String(r.counts.good));

    // 행 상태 업데이트
    var byId = {};
    for (var i = 0; i < r.items.length; i++) byId[r.items[i].id] = r.items[i];

    for (var j = 0; j < SUPPLEMENTS.length; j++) {
      var id = SUPPLEMENTS[j].id;
      var row = listEl.querySelector('[data-supp-row="' + id + '"]');
      var bar = listEl.querySelector('[data-supp-bar="' + id + '"]');
      var status = listEl.querySelector('[data-supp-status="' + id + '"]');
      var item = byId[id];
      if (!row) continue;
      var on = has(state.doses, id);
      row.classList.toggle('is-on', on);
      row.classList.toggle('is-over', !!item && item.status === 'over');

      if (!item) {
        if (bar) { bar.style.width = '0%'; bar.className = 'supp-bar-fill'; }
        if (status) { status.textContent = '선택 안 함'; status.className = 'supp-status'; }
        continue;
      }

      var pct = Math.max(0, Math.min(100, item.pct || 0));
      if (bar) {
        bar.style.width = (item.status === 'empty' ? 0 : Math.max(3, pct)) + '%';
        bar.className = 'supp-bar-fill' + (item.status === 'over' ? ' is-over' : (item.status === 'near' ? ' is-near' : ''));
      }
      if (status) {
        var label = item.label;
        if (item.id === 'vitD' && item.iu) label += ' · ' + fmtDose(item.iu) + ' IU';
        status.textContent = label;
        status.className = 'supp-status' + (item.status === 'over' ? ' is-over' : (item.status === 'near' ? ' is-near' : (item.status === 'ok' ? ' is-ok' : '')));
      }
    }

    // 알림 카드
    var alertsEl = $('sp-alerts');
    if (alertsEl) {
      if (r.alerts.length === 0) {
        alertsEl.innerHTML = r.counts.selected === 0
          ? '<div class="alert alert--info"><span class="alert-icon" aria-hidden="true">i</span><div><span class="alert-title">섭취 중인 영양제를 선택해 주세요</span><span class="alert-desc">성인(19세 이상) 기준 상한섭취량과 조합을 자동으로 확인해 드립니다.</span></div></div>'
          : '<div class="alert alert--good"><span class="alert-icon" aria-hidden="true">✓</span><div><span class="alert-title">확인된 주의 조합이 없어요</span><span class="alert-desc">개인의 건강 상태와 복용 중인 약에 따라 달라질 수 있으니 제품 표시사항과 약사·의사의 안내를 함께 확인하세요.</span></div></div>';
      } else {
        var html = '';
        for (var a = 0; a < r.alerts.length; a++) {
          var al = r.alerts[a];
          var cls = al.tone === 'danger' ? 'alert--danger' :
            al.tone === 'caution' ? 'alert--caution' :
              al.tone === 'good' ? 'alert--good' : 'alert--info';
          var icon = al.tone === 'danger' || al.tone === 'caution' ? '!' : (al.tone === 'good' ? '✓' : 'i');
          html += '<div class="alert ' + cls + '">' +
            '<span class="alert-icon" aria-hidden="true">' + icon + '</span>' +
            '<div><span class="alert-title">' + al.title + '</span>' +
            '<span class="alert-desc">' + al.text + '</span></div></div>';
        }
        alertsEl.innerHTML = html;
      }
    }

    // 시간표
    var scheduleEl = $('sp-schedule');
    if (scheduleEl) {
      if (r.schedule.length === 0) {
        scheduleEl.innerHTML = '<p class="small text-muted mb-0">영양제를 선택하면 하루 배치 예시가 표시됩니다.</p>';
      } else {
        var sHtml = '';
        for (var k = 0; k < r.schedule.length; k++) {
          var sc = r.schedule[k];
          sHtml += '<div class="schedule-slot">' +
            '<span class="schedule-time">' + sc.time + '</span>' +
            '<span class="schedule-items"><b>' + sc.items + '</b><br>' + sc.note + '</span>' +
          '</div>';
        }
        scheduleEl.innerHTML = sHtml;
      }
    }
  }

  /* ---------- 이벤트 ---------- */
  listEl.addEventListener('change', function (e) {
    var cb = e.target;
    if (!cb || !cb.getAttribute) return;
    var id = cb.getAttribute('data-supp-check');
    if (!id) return;
    if (cb.checked) {
      if (!has(state.doses, id)) state.doses[id] = 0;
    } else {
      delete state.doses[id];
    }
    var input = listEl.querySelector('[data-supp-dose="' + id + '"]');
    var wrap = listEl.querySelector('[data-supp-wrap="' + id + '"]');
    if (input) {
      input.disabled = !cb.checked;
      if (cb.checked) input.focus();
    }
    if (wrap) wrap.classList.toggle('is-disabled', !cb.checked);
    render();
  });

  listEl.addEventListener('input', function (e) {
    var input = e.target;
    if (!input || !input.getAttribute) return;
    var id = input.getAttribute('data-supp-dose');
    if (!id || !has(state.doses, id)) return;
    input.value = sanitizeDoseText(input.value);
    state.doses[id] = readDose(input);
    render();
  });

  listEl.addEventListener('blur', function (e) {
    var input = e.target;
    if (!input || !input.getAttribute) return;
    var id = input.getAttribute('data-supp-dose');
    if (!id || !has(state.doses, id)) return;
    input.value = state.doses[id] > 0 ? fmtDose(state.doses[id]) : '';
  }, true);

  var caffeineEl = $('sp-habit-caffeine');
  if (caffeineEl) {
    caffeineEl.addEventListener('change', function () {
      state.habits.caffeine = !!caffeineEl.checked;
      render();
    });
  }
  var dairyEl = $('sp-habit-dairy');
  if (dairyEl) {
    dairyEl.addEventListener('change', function () {
      state.habits.dairy = !!dairyEl.checked;
      render();
    });
  }

  var exampleBtn = $('sp-example');
  if (exampleBtn) {
    exampleBtn.addEventListener('click', function () {
      state.doses = { vitC: 1000, vitD: 25, mag: 300, zinc: 30, iron: 30, calcium: 500, omega3: 1000, probiotic: 10 };
      state.habits = { caffeine: true, dairy: false };
      syncInputs();
      render();
    });
  }

  var resetBtn = $('sp-reset');
  if (resetBtn) {
    resetBtn.addEventListener('click', function () {
      state.doses = {};
      state.habits = { caffeine: false, dairy: false };
      syncInputs();
      render();
    });
  }

  /* ---------- 시작 ---------- */
  buildRows();
  syncInputs();
  render();
})(typeof window !== 'undefined' ? window : globalThis);
