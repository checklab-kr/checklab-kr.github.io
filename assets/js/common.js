/* 체크랩 공통 스크립트 — 테마 전환만 담당 */
(function () {
  'use strict';
  if (typeof document === 'undefined') return;

  var STORAGE_KEY = 'checklab-theme';
  var root = document.documentElement;

  function readStored() {
    try {
      var v = window.localStorage.getItem(STORAGE_KEY);
      return (v === 'dark' || v === 'light') ? v : null;
    } catch (e) {
      return null;
    }
  }

  function writeStored(value) {
    try { window.localStorage.setItem(STORAGE_KEY, value); } catch (e) { /* 저장 불가 시 무시 */ }
  }

  function currentTheme() {
    var attr = root.getAttribute('data-theme');
    if (attr === 'dark' || attr === 'light') return attr;
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark';
    return 'light';
  }

  function syncButtons(theme) {
    var buttons = document.querySelectorAll('[data-theme-toggle]');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].setAttribute('aria-label', theme === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환');
      buttons[i].setAttribute('aria-pressed', theme === 'dark' ? 'true' : 'false');
    }
  }

  function applyTheme(theme, persist) {
    root.setAttribute('data-theme', theme);
    syncButtons(theme);
    if (persist) writeStored(theme);
  }

  function init() {
    var stored = readStored();
    if (stored) root.setAttribute('data-theme', stored);
    syncButtons(currentTheme());

    var buttons = document.querySelectorAll('[data-theme-toggle]');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].addEventListener('click', function () {
        applyTheme(currentTheme() === 'dark' ? 'light' : 'dark', true);
      });
    }

    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      var onChange = function () {
        if (!readStored()) syncButtons(currentTheme());
      };
      if (typeof mq.addEventListener === 'function') mq.addEventListener('change', onChange);
      else if (typeof mq.addListener === 'function') mq.addListener(onChange);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
