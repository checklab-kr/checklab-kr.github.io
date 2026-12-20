/* =========================================================
   체크랩 — 2027 연말정산(2026년 귀속) 공제·환급금 체크기
   머니체크랩 2편(https://youtu.be/MkaGO71Gj_U) 연동
   기존 검증된 계산 로직(downloads/tistory-yearend-tax-calculator.html)을 이식
   기준: 2026년 귀속 연말정산(2027년 1~2월 정산)
   근거: 소득세법 제47조·제55조·제59조, 조세특례제한법 제126조의2·제95조의2
   ========================================================= */
(function (global) {
  'use strict';

  /* calc-core:start */
  var CT_EARNED_CAP = 20000000;            // 근로소득공제 한도
  var CT_PENSION_MONTH_CAP = 6590000;      // 국민연금 기준소득월액 상한(2026.7~2027.6)
  var CT_HEALTH_MONTH_CAP = 127725731;     // 건강보험 보수월액 상한(2026)
  var CT_PENSION_RATE = 0.0475;            // 국민연금 근로자 부담률
  var CT_PENSION_SAVE_LIMIT = 9000000;     // 연금저축+IRP 세액공제 한도
  var CT_RENT_LIMIT = 10000000;            // 월세 세액공제 한도
  var CT_STANDARD_CREDIT = 130000;         // 표준세액공제
  var CT_BASIC_PER_HEAD = 1500000;         // 기본공제 1인당

  var CT_BRACKETS = [
    { upTo: 14000000, rate: 0.06, prog: 0 },
    { upTo: 50000000, rate: 0.15, prog: 1260000 },
    { upTo: 88000000, rate: 0.24, prog: 5760000 },
    { upTo: 150000000, rate: 0.35, prog: 15440000 },
    { upTo: 300000000, rate: 0.38, prog: 19940000 },
    { upTo: 500000000, rate: 0.40, prog: 25940000 },
    { upTo: 1000000000, rate: 0.42, prog: 35940000 },
    { upTo: Infinity, rate: 0.45, prog: 65940000 }
  ];

  function ctRound(n) {
    if (!isFinite(n)) return 0;
    return Math.round(n);
  }

  function ctComma(value) {
    var n = Math.round(Number(value));
    if (!isFinite(n)) n = 0;
    var text = '';
    try { text = n.toLocaleString('ko-KR'); } catch (e) { text = ''; }
    if (!text || (Math.abs(n) >= 1000 && text.indexOf(',') === -1)) {
      text = String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    }
    return text;
  }

  function ctWon(value) { return ctComma(value) + '원'; }

  // 조언·요약용 짧은 금액 표기 (예: 1억 2,300만원, 17만원)
  function ctMoneyShort(value) {
    var n = Math.round(Number(value));
    if (!isFinite(n) || n === 0) return '0원';
    var sign = n < 0 ? '-' : '';
    n = Math.abs(n);
    var man = Math.round(n / 10000);
    if (man >= 10000) {
      var eok = Math.floor(man / 10000);
      var rest = man % 10000;
      return sign + eok + '억' + (rest > 0 ? ' ' + ctComma(rest) + '만' : '') + '원';
    }
    if (man >= 1) return sign + ctComma(man) + '만원';
    return sign + ctComma(n) + '원';
  }

  // 근로소득공제 (소득세법 제47조)
  function ctEarnedIncomeDeduction(gross) {
    var g = Math.max(0, gross), d;
    if (g <= 5000000) d = g * 0.7;
    else if (g <= 15000000) d = 3500000 + (g - 5000000) * 0.4;
    else if (g <= 45000000) d = 7500000 + (g - 15000000) * 0.15;
    else if (g <= 100000000) d = 12000000 + (g - 45000000) * 0.05;
    else d = 14750000 + (g - 100000000) * 0.02;
    return ctRound(Math.min(d, CT_EARNED_CAP));
  }

  // 연금보험료공제에 반영되는 국민연금 근로자 부담분
  function ctNationalPension(gross) {
    var base = Math.min(Math.max(0, gross), CT_PENSION_MONTH_CAP * 12);
    return ctRound(base * CT_PENSION_RATE);
  }

  // 신용카드 등 소득공제 (총급여 25% 초과분, 신용 15% · 체크/현금 30%, 기본 한도)
  function ctCardDeduction(gross, creditUse, debitUse) {
    var limit = gross > 70000000 ? 2500000 : 3000000;
    var minUse = Math.max(0, gross) * 0.25;
    var credit = Math.max(0, creditUse);
    var debit = Math.max(0, debitUse);
    var total = credit + debit;
    var out = { minUse: ctRound(minUse), excess: 0, base: 0, deduction: 0, limit: limit };
    if (gross <= 0 || total <= minUse) return out;
    var excess = total - minUse;
    var debitPart = Math.min(debit, excess);      // 초과분은 공제율이 높은 체크·현금부터 채움
    var creditPart = excess - debitPart;
    out.excess = ctRound(excess);
    out.base = ctRound(debitPart * 0.30 + creditPart * 0.15);
    out.deduction = Math.min(out.base, limit);
    return out;
  }

  function ctBracketOf(base) {
    for (var i = 0; i < CT_BRACKETS.length; i++) {
      if (base <= CT_BRACKETS[i].upTo) return CT_BRACKETS[i];
    }
    return CT_BRACKETS[CT_BRACKETS.length - 1];
  }

  // 산출세액 = 과세표준 × 세율 − 누진공제
  function ctCalculatedTax(base) {
    if (base <= 0) return 0;
    var b = ctBracketOf(base);
    return Math.max(0, ctRound(base * b.rate - b.prog));
  }

  function ctEarnedCreditLimit(gross) {
    if (gross <= 33000000) return 740000;
    if (gross <= 70000000) return Math.max(660000, ctRound(740000 - (gross - 33000000) * 0.008));
    if (gross <= 120000000) return Math.max(500000, ctRound(660000 - (gross - 70000000) * 0.5));
    return Math.max(200000, ctRound(500000 - (gross - 120000000) * 0.5));
  }

  // 근로소득세액공제 (소득세법 제59조)
  function ctEarnedCredit(gross, tax) {
    if (tax <= 0) return 0;
    var base = tax <= 1300000 ? tax * 0.55 : 715000 + (tax - 1300000) * 0.3;
    return ctRound(Math.min(base, ctEarnedCreditLimit(gross)));
  }

  // 건강보험 · 노인장기요양보험 · 고용보험 근로자 부담분 (특별소득공제 대상)
  function ctHealthInsurance(gross) {
    var healthBase = Math.min(Math.max(0, gross), CT_HEALTH_MONTH_CAP * 12);
    var health = ctRound(healthBase * 0.03595);
    var longTermCare = ctRound(health * 0.1314);      // 건강보험료의 13.14%
    var employment = ctRound(Math.max(0, gross) * 0.009);
    return { health: health, longTermCare: longTermCare, employment: employment, total: health + longTermCare + employment };
  }

  // 기납부세액 자동 추정 (카드·월세·연금 자료가 없다고 보고 계산한 결정세액)
  function ctEstimateWithheld(gross, dependents) {
    if (gross <= 0) return 0;
    var income = Math.max(0, gross - ctEarnedIncomeDeduction(gross));
    var base = Math.max(0, income - ctNationalPension(gross) - dependents * CT_BASIC_PER_HEAD - ctHealthInsurance(gross).total);
    var tax = ctCalculatedTax(base);
    var decided = Math.max(0, tax - ctEarnedCredit(gross, tax));
    return Math.round(decided / 10000) * 10000;
  }

  function calcYearend(input) {
    var gross = Math.max(0, ctRound(input.salaryMan * 10000));
    var dependents = Math.min(10, Math.max(1, ctRound(input.dependents)));
    var creditUse = Math.max(0, ctRound(input.cardMan * 10000));
    var debitUse = Math.max(0, ctRound(input.debitMan * 10000));
    var rentUse = Math.max(0, ctRound(input.rentMan * 10000));
    var pensionUse = Math.max(0, ctRound(input.pensionMan * 10000));

    var earnedDeduction = ctEarnedIncomeDeduction(gross);
    var earnedIncome = Math.max(0, gross - earnedDeduction);
    var pensionInsurance = ctNationalPension(gross);
    var basicDeduction = dependents * CT_BASIC_PER_HEAD;
    var card = ctCardDeduction(gross, creditUse, debitUse);

    // 근로자 부담 4대보험료
    var insurance = ctHealthInsurance(gross);
    var insuranceTotal = pensionInsurance + insurance.total;

    var pensionPaidCapped = Math.min(pensionUse, CT_PENSION_SAVE_LIMIT);
    var pensionRate = gross <= 55000000 ? 0.15 : 0.12;   // 국세 기준 (지방세 포함 16.5% / 13.2%)
    var pensionCredit = ctRound(pensionPaidCapped * pensionRate);

    var rentEligible = !!input.rentEligible && gross > 0 && gross <= 80000000;
    var rentPaidCapped = rentEligible ? Math.min(rentUse, CT_RENT_LIMIT) : 0;
    var rentRate = gross <= 55000000 ? 0.17 : 0.15;
    var rentCreditMax = ctRound(rentPaidCapped * rentRate);

    // 특별소득공제(건강·장기요양·고용보험료 + 월세)와 표준세액공제는 택일 → 유리한 쪽 적용
    function buildPath(withSpecial) {
      var special = withSpecial ? insurance.total : 0;
      var base = Math.max(0, earnedIncome - pensionInsurance - basicDeduction - special - card.deduction);
      var tax = ctCalculatedTax(base);
      var earned = ctEarnedCredit(gross, tax);
      var rent = withSpecial ? rentCreditMax : 0;
      var standard = (!withSpecial && tax > 0) ? CT_STANDARD_CREDIT : 0;

      // 세액공제는 산출세액 한도 안에서 순서대로 적용 (근로소득 → 연금계좌 → 월세/표준)
      var remaining = tax;
      var earnedUsed = Math.min(earned, remaining); remaining -= earnedUsed;
      var pensionUsed = Math.min(pensionCredit, remaining); remaining -= pensionUsed;
      var rentUsed = Math.min(rent, remaining); remaining -= rentUsed;
      var standardUsed = Math.min(standard, remaining); remaining -= standardUsed;
      var lost = (earned + pensionCredit + rent + standard) - (earnedUsed + pensionUsed + rentUsed + standardUsed);

      return {
        withSpecial: withSpecial, insuranceDeduction: special, taxBase: base, calculated: tax,
        earnedCredit: earnedUsed, pensionCredit: pensionUsed, rentCredit: rentUsed, standardCredit: standardUsed,
        creditSum: earnedUsed + pensionUsed + rentUsed + standardUsed, lostCredit: lost, decided: remaining
      };
    }
    var pathSpecial = buildPath(true);
    var pathStandard = buildPath(false);
    var path = pathStandard.decided < pathSpecial.decided ? pathStandard : pathSpecial;

    var taxBase = path.taxBase;
    var calculated = path.calculated;
    var bracket = ctBracketOf(taxBase);
    var earnedCredit = path.earnedCredit;
    var rentCredit = path.rentCredit;
    var standardCredit = path.standardCredit;
    var creditSum = path.creditSum;
    var lostCredit = path.lostCredit;
    var decided = path.decided;
    var usedStandard = !path.withSpecial;
    var localDecided = ctRound(decided / 10);

    var paidAuto = (input.paidMan === null || input.paidMan === undefined);
    var paid = paidAuto ? ctEstimateWithheld(gross, dependents) : Math.max(0, ctRound(input.paidMan * 10000));
    var paidLocal = ctRound(paid / 10);

    var refundNational = paid - decided;
    var refundLocal = paidLocal - localDecided;
    var refundTotal = refundNational + refundLocal;

    var result = {
      gross: gross,
      dependents: dependents,
      paidAuto: paidAuto,
      paid: paid,
      paidLocal: paidLocal,
      earnedDeduction: earnedDeduction,
      earnedIncome: earnedIncome,
      pensionInsurance: pensionInsurance,
      basicDeduction: basicDeduction,
      card: card,
      cardRoom: Math.max(0, card.limit - card.deduction),
      taxBase: taxBase,
      bracket: bracket,
      marginal: bracket.rate,
      calculated: calculated,
      earnedCredit: earnedCredit,
      pensionPaid: pensionUse,
      pensionPaidCapped: pensionPaidCapped,
      pensionRoom: Math.max(0, CT_PENSION_SAVE_LIMIT - pensionUse),
      pensionRate: pensionRate,
      pensionCredit: path.pensionCredit,
      pensionCreditFull: pensionCredit,
      rentUse: rentUse,
      rentEligible: rentEligible,
      rentPaidCapped: rentPaidCapped,
      rentRate: rentRate,
      rentCredit: rentCredit,
      standardCredit: standardCredit,
      creditSum: creditSum,
      lostCredit: lostCredit,
      decided: decided,
      localDecided: localDecided,
      refundNational: refundNational,
      refundLocal: refundLocal,
      refundTotal: refundTotal,
      effectiveRate: gross > 0 ? decided / gross : 0,
      usedStandard: usedStandard,
      insuranceDeduction: path.insuranceDeduction,
      decidedSpecial: pathSpecial.decided,
      decidedStandard: pathStandard.decided,
      health: insurance.health,
      longTermCare: insurance.longTermCare,
      employment: insurance.employment,
      insuranceTotal: insuranceTotal
    };
    result.advice = ctAdvice(result);
    return result;
  }

  // 절세 조언 문구 (계산 결과만으로 만드는 순수 함수)
  function ctAdvice(r) {
    var out = { main: '', sub: '' };
    if (r.gross <= 0) {
      out.main = '총급여를 입력하면 남은 12월에 무엇을 더 챙길지 알려 드려요.';
      return out;
    }

    var m = r.marginal * 1.1;                                  // 지방세 포함 한계세율
    var cardSaving = r.cardRoom > 0 ? ctRound(Math.min(r.cardRoom, 150000) * m) : 0;
    var pensionAdd = Math.min(r.pensionRoom, 1000000);
    var pensionSaving = ctRound(pensionAdd * r.pensionRate * 1.1);

    var cardText = '같은 100만원을 신용카드 대신 체크카드·현금영수증으로 쓰면 세금이 약 ' +
      ctMoneyShort(cardSaving) + ' 줄어요.';
    var pensionText = '연금저축·IRP에 ' + ctComma(Math.round(pensionAdd / 10000)) + '만원 더 넣으면 세금이 약 ' +
      ctMoneyShort(pensionSaving) + ' 돌아와요.';

    if (r.decided <= 0 && r.calculated <= 0) {
      out.main = '과세표준이 0원이라 결정세액도 0원이에요. 더 넣어도 환급이 늘지 않으니 납입은 내년 계획으로 미루세요.';
      out.sub = '카드 소득공제는 과세표준이 0원이 되기 전까지만 효과가 있어요.';
      return out;
    }
    if (r.decided <= 0) {
      out.main = '결정세액이 0원이에요. 이미 낸 세금을 전부 돌려받는 상태라 추가 공제는 환급으로 이어지지 않아요.';
      out.sub = '세액공제는 비환급성이라 0원 아래로 내려가지 않아요. 남는 한도는 내년 납입 계획에 쓰세요.';
      return out;
    }
    if (r.cardRoom <= 0 && r.pensionRoom <= 0) {
      out.main = '카드 소득공제와 연금계좌 한도를 모두 채웠어요. 남은 건 부양가족·월세·의료비 서류 점검이에요.';
      out.sub = '카드 한도 ' + ctMoneyShort(r.card.limit) + ' · 연금계좌 900만원을 이미 다 썼어요.';
      return out;
    }

    out.main = pensionSaving >= cardSaving ? pensionText : cardText;

    var sub = [];
    if (r.cardRoom > 0) {
      sub.push('카드 소득공제는 한도까지 ' + ctMoneyShort(r.cardRoom) + ' 남았어요.');
    } else {
      sub.push('카드 소득공제는 한도(' + ctMoneyShort(r.card.limit) + ')를 다 채웠어요.');
    }
    if (pensionSaving >= cardSaving && r.cardRoom > 0 && cardSaving >= 50000) {
      sub.push('체크카드로 바꾸면 약 ' + ctMoneyShort(cardSaving) + '.');
    } else if (pensionSaving < cardSaving && r.pensionRoom > 0) {
      sub.push('연금계좌는 ' + ctComma(Math.round(r.pensionAdd / 10000)) + '만원 더 넣을 수 있어요.');
    }
    if (r.pensionRoom <= 0) sub.push('연금계좌 한도(900만원)도 모두 채웠어요.');
    if (r.rentUse > 0 && !r.rentEligible) {
      sub.push(r.gross > 80000000
        ? '총급여가 8,000만원을 넘어 월세 세액공제 대상이 아니에요.'
        : '무주택 세대주 요건을 체크하면 월세 세액공제가 붙어요.');
    }
    out.sub = sub.join(' ');
    return out;
  }
  /* calc-core:end */

  global.CheckLabYearend = {
    calcYearend: calcYearend,
    advice: ctAdvice,
    comma: ctComma,
    won: ctWon,
    moneyShort: ctMoneyShort
  };

  if (typeof document === 'undefined') return;

  /* =========================================================
     화면 연결
     ========================================================= */
  var root = document.getElementById('yeApp');
  if (!root) return;

  function $(id) { return document.getElementById(id); }

  var els = {
    salary: $('ye-salary'),
    paid: $('ye-paid'),
    paidHint: $('ye-paid-hint'),
    dependents: $('ye-dependents'),
    card: $('ye-card'),
    debit: $('ye-debit'),
    rent: $('ye-rent'),
    rentHome: $('ye-renthome'),
    pension: $('ye-pension'),
    salaryChips: root.querySelectorAll('.js-ye-salary'),
    dependentChips: root.querySelectorAll('.js-ye-dependents'),
    hero: $('ye-hero'),
    heroLabel: $('ye-hero-label'),
    heroValue: $('ye-hero-value'),
    heroSub: $('ye-hero-sub'),
    adviceMain: $('ye-advice-main'),
    adviceSub: $('ye-advice-sub'),
    decided: $('ye-decided'),
    decidedSub: $('ye-decided-sub'),
    paidOut: $('ye-paid-out'),
    paidSub: $('ye-paid-sub'),
    base: $('ye-base'),
    baseSub: $('ye-base-sub'),
    rate: $('ye-rate'),
    rateSub: $('ye-rate-sub'),
    cardOut: $('ye-card-out'),
    cardSub: $('ye-card-sub'),
    creditOut: $('ye-credit-out'),
    creditSub: $('ye-credit-sub'),
    tableBody: $('ye-table-body'),
    noteBox: $('ye-note-box')
  };

  if (!els.salary || !els.paid || !els.dependents || !els.tableBody) return;

  var state = {
    salaryMan: 5000,
    paidMan: null,        // null이면 자동 추정
    dependents: 1,
    cardMan: 1500,
    debitMan: 500,
    rentMan: 0,
    pensionMan: 0,
    rentEligible: false
  };

  /* ---------- 입력 읽기 / 표시 ---------- */
  function digitsOnly(el, maxDigits) {
    return el.value.replace(/[^\d]/g, '').slice(0, maxDigits || 7);
  }

  function readMan(el, maxMan) {
    var digits = digitsOnly(el);
    if (!digits) return 0;
    var n = parseInt(digits, 10);
    if (!isFinite(n)) return 0;
    if (typeof maxMan === 'number') n = Math.min(n, maxMan);
    return n;
  }

  function formatMan(el, maxMan) {
    var pos = (typeof el.selectionStart === 'number') ? el.selectionStart : el.value.length;
    var before = el.value.slice(0, pos).replace(/[^\d]/g, '').length;
    var digits = digitsOnly(el);
    var num = digits ? parseInt(digits, 10) : 0;
    if (typeof maxMan === 'number' && num > maxMan) num = maxMan;
    el.value = num > 0 ? ctComma(num) : (digits === '0' ? '0' : '');
    if (typeof el.setSelectionRange === 'function') {
      var idx = 0, seen = 0;
      while (idx < el.value.length && seen < before) {
        var ch = el.value.charAt(idx);
        if (ch >= '0' && ch <= '9') seen++;
        idx++;
      }
      try { el.setSelectionRange(idx, idx); } catch (e) {}
    }
    return num;
  }

  function bindMan(el, maxMan, apply) {
    el.addEventListener('input', function () {
      var v = formatMan(el, maxMan);
      apply(v);
      render();
    });
    el.addEventListener('blur', function () {
      var v = readMan(el, maxMan);
      el.value = v > 0 ? ctComma(v) : '';
      apply(v);
      render();
    });
  }

  bindMan(els.salary, 1000000, function (v) { state.salaryMan = v; });
  bindMan(els.dependents, 10, function (v) { state.dependents = v < 1 ? 1 : v; });
  bindMan(els.card, 1000000, function (v) { state.cardMan = v; });
  bindMan(els.debit, 1000000, function (v) { state.debitMan = v; });
  bindMan(els.rent, 1000000, function (v) { state.rentMan = v; });
  bindMan(els.pension, 1000000, function (v) { state.pensionMan = v; });

  // 기납부세액: 칸을 비우면 자동 추정, 숫자를 넣으면(0 포함) 그 값을 그대로 쓴다
  function syncPaidState() {
    if (!/\d/.test(els.paid.value)) {
      state.paidMan = null;
      return;
    }
    state.paidMan = readMan(els.paid, 1000000);
  }

  els.paid.addEventListener('input', function () {
    formatMan(els.paid, 1000000);
    syncPaidState();
    render();
  });
  els.paid.addEventListener('blur', function () {
    syncPaidState();
    els.paid.value = (state.paidMan === null) ? '' : ctComma(state.paidMan);
    render();
  });

  els.rentHome.addEventListener('change', function () {
    state.rentEligible = !!els.rentHome.checked;
    render();
  });

  var i;
  for (i = 0; i < els.salaryChips.length; i++) {
    els.salaryChips[i].addEventListener('click', function () {
      var v = parseInt(this.getAttribute('data-value'), 10);
      if (!isFinite(v) || v <= 0) return;
      state.salaryMan = v;
      els.salary.value = ctComma(v);
      render();
    });
  }
  for (i = 0; i < els.dependentChips.length; i++) {
    els.dependentChips[i].addEventListener('click', function () {
      var v = parseInt(this.getAttribute('data-value'), 10);
      if (!isFinite(v) || v < 1) return;
      state.dependents = v;
      els.dependents.value = String(v);
      render();
    });
  }

  /* ---------- 화면 그리기 ---------- */
  function syncChips() {
    var j;
    for (j = 0; j < els.salaryChips.length; j++) {
      var chip = els.salaryChips[j];
      chip.classList.toggle('is-active', parseInt(chip.getAttribute('data-value'), 10) === state.salaryMan);
    }
    for (j = 0; j < els.dependentChips.length; j++) {
      var dchip = els.dependentChips[j];
      dchip.classList.toggle('is-active', parseInt(dchip.getAttribute('data-value'), 10) === state.dependents);
    }
  }

  function tableRow(label, value, cls) {
    return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + label + '</td><td>' + value + '</td></tr>';
  }

  function minusWon(value) {
    return value > 0 ? '−' + ctWon(value) : '0원';
  }

  function render() {
    syncChips();

    var r = calcYearend({
      salaryMan: state.salaryMan,
      paidMan: state.paidMan,
      dependents: state.dependents,
      cardMan: state.cardMan,
      debitMan: state.debitMan,
      rentMan: state.rentMan,
      rentEligible: state.rentEligible,
      pensionMan: state.pensionMan
    });

    var isRefund = r.refundTotal >= 0;
    els.hero.className = 'result-hero' + (isRefund ? '' : ' result-hero--danger');
    els.heroLabel.textContent = isRefund ? '예상 환급액 (지방세 포함)' : '예상 추가 납부액 (지방세 포함)';
    els.heroValue.textContent = ctComma(Math.abs(r.refundTotal));
    if (r.gross <= 0) {
      els.heroSub.textContent = '총급여를 입력하면 바로 계산돼요.';
    } else if (isRefund) {
      els.heroSub.textContent = r.decided <= 0
        ? '국세 ' + ctWon(r.refundNational) + ' + 지방소득세 ' + ctWon(r.refundLocal) + ' · 결정세액이 0원이라 낸 세금을 전부 돌려받아요.'
        : '국세 ' + ctWon(r.refundNational) + ' + 지방소득세 ' + ctWon(r.refundLocal) +
          ' · 결정세액의 ' + Math.round(r.effectiveRate * 1000) / 10 + '%만 세금으로 냈어요.';
    } else {
      els.heroSub.textContent = '국세 ' + ctWon(Math.abs(r.refundNational)) + ' + 지방소득세 ' +
        ctWon(Math.abs(r.refundLocal)) + '을 2월 급여에서 더 뗍니다.';
    }

    els.adviceMain.textContent = r.advice.main;
    els.adviceSub.textContent = r.advice.sub;

    els.decided.textContent = ctWon(r.decided);
    els.decidedSub.textContent = '지방세 포함 ' + ctWon(r.decided + r.localDecided);
    els.paidOut.textContent = ctWon(r.paid);
    els.paidSub.textContent = r.paidAuto ? '자동 추정값 (공제 자료 없음 기준)' : '직접 입력값 · 지방세 포함 ' + ctWon(r.paid + r.paidLocal);
    els.base.textContent = ctWon(r.taxBase);
    els.baseSub.textContent = '근로소득금액 ' + ctMoneyShort(r.earnedIncome);
    els.rate.textContent = Math.round(r.bracket.rate * 100) + '%';
    els.rateSub.textContent = (r.bracket.upTo === Infinity ? '10억원 초과' : ctMoneyShort(r.bracket.upTo) + ' 이하') +
      ' 구간 · 누진공제 ' + ctMoneyShort(r.bracket.prog);
    els.cardOut.textContent = ctWon(r.card.deduction);
    els.cardSub.textContent = '한도 ' + ctMoneyShort(r.card.limit) + ' · 초과분 ' + ctMoneyShort(r.card.excess);
    els.creditOut.textContent = ctWon(r.creditSum);
    els.creditSub.textContent = '근로소득 ' + ctMoneyShort(r.earnedCredit) + ' · 연금 ' + ctMoneyShort(r.pensionCredit) +
      (r.usedStandard ? ' · 표준 ' + ctMoneyShort(r.standardCredit) : (r.rentCredit > 0 ? ' · 월세 ' + ctMoneyShort(r.rentCredit) : '')) +
      (r.lostCredit > 0 ? ' · 초과분 ' + ctMoneyShort(r.lostCredit) + ' 소멸' : '');

    var rows = '';
    rows += tableRow('총급여', ctWon(r.gross));
    rows += tableRow('근로소득공제', minusWon(r.earnedDeduction));
    rows += tableRow('국민연금(연금보험료) 공제', minusWon(r.pensionInsurance));
    rows += tableRow('기본공제 · 부양가족 ' + r.dependents + '명', minusWon(r.basicDeduction));
    if (!r.usedStandard) {
      rows += tableRow('건강·장기요양·고용보험료 공제', minusWon(r.insuranceDeduction));
    }
    rows += tableRow('신용카드 등 소득공제', minusWon(r.card.deduction));
    rows += tableRow('과세표준', ctWon(r.taxBase), 'is-strong');
    rows += tableRow('산출세액 (' + Math.round(r.bracket.rate * 100) + '% 구간)', ctWon(r.calculated));
    rows += tableRow('근로소득세액공제', minusWon(r.earnedCredit));
    rows += tableRow('연금계좌 세액공제 (국세 ' + Math.round(r.pensionRate * 100) + '% · 지방 포함 ' +
      (r.pensionRate * 110).toFixed(1) + '%)', minusWon(r.pensionCredit));
    if (r.usedStandard) {
      rows += tableRow('표준세액공제 (보험료·월세 공제 대신)', minusWon(r.standardCredit));
    } else if (r.rentCredit > 0) {
      rows += tableRow('월세 세액공제 (' + Math.round(r.rentRate * 100) + '%)', minusWon(r.rentCredit));
    }
    rows += tableRow('결정세액 (국세)', ctWon(r.decided), 'is-strong');
    rows += tableRow('기납부 소득세', ctWon(r.paid));
    rows += tableRow('차액 (국세)', (r.refundNational >= 0 ? '+' : '−') + ctWon(Math.abs(r.refundNational)));
    rows += tableRow('지방소득세 포함 최종', (r.refundTotal >= 0 ? '환급 ' : '추가 납부 ') + ctWon(Math.abs(r.refundTotal)), 'is-strong');
    els.tableBody.innerHTML = rows;

    els.noteBox.innerHTML =
      '4대보험 근로자 부담 예상(연간): <b>' + ctWon(r.insuranceTotal) + '</b> — 국민연금 ' + ctWon(r.pensionInsurance) +
      ' · 건강보험 ' + ctWon(r.health) + ' · 장기요양 ' + ctWon(r.longTermCare) + ' · 고용보험 ' + ctWon(r.employment) +
      '. ' + (r.usedStandard
        ? '이번 조건은 표준세액공제(13만원)가 유리해 건강보험료 공제를 반영하지 않았어요.'
        : '국민연금은 연금보험료공제로, 건강보험·장기요양·고용보험료는 특별소득공제로 빼 줬어요.');

    els.paidHint.textContent = r.paidAuto
      ? '비워 두면 예상 원천징수액 ' + ctComma(r.paid / 10000) + '만원으로 계산해요. 급여명세서의 소득세 합계를 넣으면 더 정확합니다.'
      : '급여명세서의 ‘소득세’ 12개월 합계를 넣으면 더 정확해요. 지우면 자동 추정값으로 돌아갑니다.';
  }

  /* ---------- 시작 ---------- */
  if (els.rentHome.checked) state.rentEligible = true;
  render();

  // 검증용 (화면에는 영향 없음)
  root.yearendDebug = { calcYearend: calcYearend, state: state, render: render };
})(typeof window !== 'undefined' ? window : globalThis);
