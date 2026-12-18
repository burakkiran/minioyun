/* ÇAYI DÖKME! — i18n (DOM'suz, tarayıcı + Node) */
(function (root) {
  'use strict';
  var I18N = {
    tr: {
      title: 'ÇAYI DÖKME!',
      tagline: 'Tepsiyi dengede tut, engelleri atla, tek damla bile dökme!',
      playNormal: 'OYNA',
      playDaily: 'GÜNLÜK PARKUR',
      dailyOf: 'Günlük Parkur',
      freeMode: 'Serbest',
      best: 'En iyi',
      bestDaily: 'Bugünün en iyisi',
      hintDesk: 'Fare / A-D: tepsiyi eğ · Space / W / Tık: zıpla · R: yeniden',
      hintMobile: 'Sol tarafta parmağını kaydır: tepsiyi eğ · ZIPLA: zıpla',
      jump: 'ZIPLA',
      gyro: 'Jiroskop',
      meters: 'm',
      score: 'Puan',
      milim: 'Milim',
      gameOver: 'ÇAY DÖKÜLDÜ!',
      retry: 'TEKRAR (R)',
      menu: 'MENÜ',
      copy: 'Skoru Kopyala',
      copied: 'Kopyalandı! ✔',
      copyFail: 'Kopyalanamadı — metni seç',
      newItem: '+1 BARDAK!',
      newSugar: '+ ŞEKERLİK!',
      newCoffee: '+ TÜRK KAHVESİ!',
      milimPop: 'MİLİM! +50',
      newBest: 'YENİ REKOR!',
      meow: 'Miyav!',
      wind: 'RÜZGAR!',
      door: 'KAPI!',
      mute: 'Ses',
      glasses: 'Bardak',
      itemTea: 'bardak',
      itemSugar: 'şekerlik',
      itemCoffee: 'kahve fincanı',
      // ölüm sebebi parçaları
      c_catHit: 'Kediye toslayınca',
      c_catJump: 'Kediden atlarken',
      c_curbHit: 'Kasise takılınca',
      c_curbJump: 'Kasisten atlarken',
      c_wind: 'Ani rüzgarda',
      c_puddle: 'Su birikintisinde kayınca',
      c_doorHit: 'Açılan kapıya çarpınca',
      c_doorJump: 'Kapının üstünden uçarken',
      c_landing: 'Sert inişte',
      c_drift: 'Dümdüz yolda, sebepsiz yere',
      f_fall: '{item} tepsiden uçtu!',
      f_tip: '{item} devrildi!',
      f_spill: '{item} boşaldı!',
      sp_windSugar: 'Rüzgar şekerliği aldı götürdü!',
      sp_catCoffee: 'Kedi Türk kahvesinin falına baktı, fincan devrildi!',
      sp_driftTea: 'Hiçbir şey olmadı... ama çay yine döküldü!',
      shareTitle: '☕ ÇAYI DÖKME!',
      shareGlass: 'Bardak'
    },
    en: {
      title: "DON'T SPILL!",
      tagline: 'Balance the tray, jump the obstacles, spill not a single drop!',
      playNormal: 'PLAY',
      playDaily: 'DAILY RUN',
      dailyOf: 'Daily Run',
      freeMode: 'Free',
      best: 'Best',
      bestDaily: "Today's best",
      hintDesk: 'Mouse / A-D: tilt tray · Space / W / Click: jump · R: restart',
      hintMobile: 'Drag on the left side: tilt tray · JUMP: jump',
      jump: 'JUMP',
      gyro: 'Gyro',
      meters: 'm',
      score: 'Score',
      milim: 'Close call',
      gameOver: 'TEA SPILLED!',
      retry: 'RETRY (R)',
      menu: 'MENU',
      copy: 'Copy Score',
      copied: 'Copied! ✔',
      copyFail: 'Copy failed — select the text',
      newItem: '+1 GLASS!',
      newSugar: '+ SUGAR BOWL!',
      newCoffee: '+ TURKISH COFFEE!',
      milimPop: 'CLOSE CALL! +50',
      newBest: 'NEW BEST!',
      meow: 'Meow!',
      wind: 'WIND!',
      door: 'DOOR!',
      mute: 'Sound',
      glasses: 'Glasses',
      itemTea: 'glass',
      itemSugar: 'sugar bowl',
      itemCoffee: 'coffee cup',
      c_catHit: 'Bumped into a cat —',
      c_catJump: 'Jumping over a cat —',
      c_curbHit: 'Tripped on a curb —',
      c_curbJump: 'Hopping a curb —',
      c_wind: 'Sudden gust —',
      c_puddle: 'Slipped in a puddle —',
      c_doorHit: 'Smacked by a door —',
      c_doorJump: 'Flying over a door —',
      c_landing: 'Hard landing —',
      c_drift: 'Flat road, no reason —',
      f_fall: '{item} flew off the tray!',
      f_tip: '{item} tipped over!',
      f_spill: '{item} ran dry!',
      sp_windSugar: 'The wind stole the sugar bowl!',
      sp_catCoffee: 'The cat read the coffee fortune and knocked it over!',
      sp_driftTea: 'Nothing happened... and the tea still spilled!',
      shareTitle: "☕ DON'T SPILL!",
      shareGlass: 'Glasses'
    }
  };

  function t(lang, key) {
    var d = I18N[lang] || I18N.tr;
    return d[key] != null ? d[key] : (I18N.tr[key] != null ? I18N.tr[key] : key);
  }

  function itemLabel(lang, item) {
    if (!item) return '';
    if (item.kind === 'sugar') return cap(t(lang, 'itemSugar'));
    if (item.kind === 'coffee') return cap(t(lang, 'itemCoffee'));
    // tea: numbered
    if (lang === 'en') return 'Glass #' + item.n;
    return item.n + '. ' + t(lang, 'itemTea');
  }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  /** death = {cause, fail, item:{kind,n}} */
  function deathText(lang, death) {
    if (!death) return '';
    var it = death.item || {};
    if (death.cause === 'wind' && it.kind === 'sugar') return t(lang, 'sp_windSugar');
    if ((death.cause === 'catHit' || death.cause === 'catJump') && it.kind === 'coffee') return t(lang, 'sp_catCoffee');
    if (death.cause === 'drift' && death.fail === 'spill' && it.kind === 'tea' && it.n === 1) return t(lang, 'sp_driftTea');
    var label = itemLabel(lang, it);
    var f = t(lang, 'f_' + death.fail).replace('{item}', label);
    return t(lang, 'c_' + death.cause) + ' ' + f;
  }

  var api = { I18N: I18N, t: t, deathText: deathText, itemLabel: itemLabel };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DSI18N = api;
})(typeof self !== 'undefined' ? self : this);
