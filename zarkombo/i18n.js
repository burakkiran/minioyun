/* ZARKOMBO — TR/EN metinleri */
(function () {
  'use strict';
  var D = {
    tr: {
      tagline: 'Roguelike kombo tahtası',
      round: 'Tur', moves: 'Hamle', target: 'Hedef', total: 'Toplam', hold: 'Sakla',
      hand: 'El', normal: 'Normal Oyun', daily: 'Günlük Seed', best: 'En iyi', dailyBest: 'Bugünün en iyisi',
      howto: 'Nasıl Oynanır', play: 'Oyna', close: 'Kapat', menu: 'Menü', restart: 'Yeniden Başlat',
      again: 'Tekrar Oyna', gameOver: 'Oyun Bitti', victory: 'ZAFER!', endless: 'Sonsuz Mod',
      reachedRound: 'Ulaşılan tur', score: 'Skor', maxChain: 'En uzun zincir', explosions: 'Süper patlama',
      overMoves: 'Hamlen bitti, hedefe ulaşılamadı.', overFull: 'Tahta doldu!',
      relicTitle: 'Relik Seç', relicSub: 'Tur {r} temizlendi! 3 relikten birini al.',
      reroll: 'Yenile', rerollFree: 'Yenile (ücretsiz)', rerollCost: 'Yenile (−{c} puan)', skip: 'Geç',
      replaceTitle: 'Relik yuvaları dolu — hangisi gitsin?', cancel: 'Vazgeç',
      bossKilit: 'BOSS · Kilitli Merkez', bossKisit: 'BOSS · Kısıtlı Hamle (Sakla kapalı)',
      bossNext: 'Sonraki tur BOSS!', chain: 'ZİNCİR', superBlast: 'SÜPER PATLAMA!', capHit: 'Zincir sınırı!',
      roundClear: 'TUR TEMİZ!', bonus: 'Hamle bonusu', refund: '+1 Hamle', cloned: 'Klon → Sakla',
      holdLocked: 'Sakla kilitli', holdUsed: 'Bu hamlede zaten sakladın', cantPlace: 'Buraya koyulamaz',
      noRelics: 'Relik yok — tur geçtikçe kazanırsın', newBest: 'YENİ REKOR!',
      rarityC: 'Sıradan', rarityR: 'Nadir', rarityE: 'Efsanevi',
      sound: 'Ses', lang: 'Dil', help: 'Yardım', dailyMode: 'GÜNLÜK', normalMode: 'NORMAL',
      helpBody: [
        ['🎯', 'Taşı seç (1/2/3), 5×5 tahtada boş bir kareye koy. Tur hedef puanına hamlelerin bitmeden ulaş.'],
        ['🔗', 'Aynı sayıdan 3+ taş yatay/dikey bitişince, son koyduğun karede bir üst sayıya birleşir.'],
        ['⚡', 'Yeni taş tekrar eşleşirse ZİNCİR olur: çarpan ×1 → ×2 → ×3…'],
        ['💥', '6\'lar birleşince Süper Patlama: 3×3 alan temizlenir, dev puan.'],
        ['✨', 'Altın taş puanı ×2; Joker (★) her sayıyla eşleşir.'],
        ['📦', 'Sakla (H): seçili taşı kenara al / geri al — hamle başına 1 kez.'],
        ['🏺', 'Her tur sonunda 3 relikten birini seç (maks. 5). Relikler kuralları bozar!'],
        ['👹', 'Tur 4 ve 8 BOSS turu. 8. turdan sonra Sonsuz Mod.'],
        ['📅', 'Günlük Seed: bugün herkes aynı taş sırasıyla oynar.']
      ],
      keys: 'Kısayollar: 1/2/3 taş seç · H sakla · Ok tuşları + Enter yerleştir · R yeniden · M ses · ? yardım',
      touchHint: 'Parmağını tahtada gezdir → önizleme · kaldır → yerleştir'
    },
    en: {
      tagline: 'Roguelike combo board',
      round: 'Round', moves: 'Moves', target: 'Target', total: 'Total', hold: 'Hold',
      hand: 'Hand', normal: 'Normal Run', daily: 'Daily Seed', best: 'Best', dailyBest: 'Today\'s best',
      howto: 'How to Play', play: 'Play', close: 'Close', menu: 'Menu', restart: 'Restart',
      again: 'Play Again', gameOver: 'Game Over', victory: 'VICTORY!', endless: 'Endless Mode',
      reachedRound: 'Round reached', score: 'Score', maxChain: 'Longest chain', explosions: 'Super blasts',
      overMoves: 'Out of moves before reaching the target.', overFull: 'The board is full!',
      relicTitle: 'Pick a Relic', relicSub: 'Round {r} cleared! Take one of 3 relics.',
      reroll: 'Reroll', rerollFree: 'Reroll (free)', rerollCost: 'Reroll (−{c} pts)', skip: 'Skip',
      replaceTitle: 'Relic slots full — which one goes?', cancel: 'Cancel',
      bossKilit: 'BOSS · Locked Center', bossKisit: 'BOSS · Limited Moves (Hold off)',
      bossNext: 'Next round is a BOSS!', chain: 'CHAIN', superBlast: 'SUPER BLAST!', capHit: 'Chain cap!',
      roundClear: 'ROUND CLEAR!', bonus: 'Move bonus', refund: '+1 Move', cloned: 'Clone → Hold',
      holdLocked: 'Hold is locked', holdUsed: 'Already held this move', cantPlace: 'Can\'t place here',
      noRelics: 'No relics yet — earn them by clearing rounds', newBest: 'NEW BEST!',
      rarityC: 'Common', rarityR: 'Rare', rarityE: 'Legendary',
      sound: 'Sound', lang: 'Language', help: 'Help', dailyMode: 'DAILY', normalMode: 'NORMAL',
      helpBody: [
        ['🎯', 'Pick a die (1/2/3) and drop it on an empty cell of the 5×5 board. Reach the round target before moves run out.'],
        ['🔗', '3+ equal numbers touching horizontally/vertically merge into the next number on the cell you just played.'],
        ['⚡', 'If the new die matches again it is a CHAIN: multiplier ×1 → ×2 → ×3…'],
        ['💥', 'Merging 6s triggers a Super Blast: clears a 3×3 area for huge points.'],
        ['✨', 'Gold dice score ×2; Jokers (★) match any number.'],
        ['📦', 'Hold (H): stash the selected die / swap it back — once per move.'],
        ['🏺', 'After each round pick 1 of 3 relics (max 5). Relics break the rules!'],
        ['👹', 'Rounds 4 and 8 are BOSS rounds. Endless Mode after round 8.'],
        ['📅', 'Daily Seed: everyone plays the same dice order today.']
      ],
      keys: 'Keys: 1/2/3 select · H hold · Arrows + Enter place · R restart · M sound · ? help',
      touchHint: 'Slide your finger over the board → preview · lift → place'
    }
  };
  var R = {
    tr: {
      capraz_ates: ['Çapraz Ateş', 'Çapraz komşular da eşleşir.'],
      bulasici_kivilcim: ['Bulaşıcı Kıvılcım', 'Birleşen taşın 4 komşusu +1 değer alır (her biri +25×zincir bonus).'],
      zincir_reaktoru: ['Zincir Reaktörü', 'Zincir çarpanı karesel artar: ×1, ×4, ×9…'],
      tek_sayi_tarikati: ['Tek Sayı Tarikatı', 'Torbadan yalnızca tek sayılar çıkar; tek sayı birleşmeleri ×2.'],
      son_nefes: ['Son Nefes', 'Turun son 2 hamlesinde tüm puanlar ×3.'],
      kirik_zar: ['Kırık Zar', '1\'ler joker gibi her sayıyla eşleşir.'],
      klon_makinesi: ['Klon Makinesi', 'Birleşmeden doğan en yüksek taşın kopyası boş Sakla yuvasına düşer.'],
      midas_boslugu: ['Midas Boşluğu', 'Hiç komşusu olmayan kareye koyulan taş Altın (×2) olur.'],
      asiri_yuk: ['Aşırı Yük', '5+ taşlık grup +2 değer atlar ve zinciri bir kademe fazla ilerletir.'],
      kumarbaz: ['Kumarbaz', 'Joker ve Altın taş gelme şansı 3 kat.'],
      ayna: ['Ayna', 'Koyduğun taşın ayna kopyası karşı sütuna da bedava düşer.'],
      fazla_mesai: ['Fazla Mesai', 'Her tur +3 hamle; ama Sakla yuvası kilitlenir.'],
      kum_saati: ['Kum Saati', '2+ halkalı zincir 1 hamleyi geri verir.'],
      yercekimi: ['Yerçekimi', 'Taşlar aşağı düşer; her düşüş yeni zincir başlatabilir.'],
      kara_delik: ['Kara Delik', '6\'lar ikili grupta bile patlar; patlama 5×5 ve çarpan ×2.'],
      kisa_devre: ['Kısa Devre', 'Sadece 2 taş da birleşir; ama taban puan yarıya iner.'],
      momentum: ['Momentum', 'Bu turdaki her zincir halkası kalıcı +0.25 çarpan ekler.'],
      bos_alan: ['Boş Alan Felsefesi', 'Her boş kare çarpana +0.1 ekler.'],
      kanibal: ['Kanibal', 'Birleşen taş kendinden küçük komşularını yutar (değer×30 puan).'],
      altin_dokunus: ['Altın Dokunuş', 'Birleşmeden doğan taş %25 ihtimalle Altın olur.']
    },
    en: {
      capraz_ates: ['Crossfire', 'Diagonal neighbours match too.'],
      bulasici_kivilcim: ['Contagious Spark', 'A merged die gives +1 to its 4 neighbours (+25×chain bonus each).'],
      zincir_reaktoru: ['Chain Reactor', 'Chain multiplier grows squared: ×1, ×4, ×9…'],
      tek_sayi_tarikati: ['Cult of Odds', 'The bag only gives odd numbers; odd merges score ×2.'],
      son_nefes: ['Last Breath', 'All points ×3 during the last 2 moves of a round.'],
      kirik_zar: ['Broken Die', '1s act as jokers and match any number.'],
      klon_makinesi: ['Clone Machine', 'A copy of the highest merged die drops into an empty Hold slot.'],
      midas_boslugu: ['Midas Void', 'A die placed with no neighbours turns Gold (×2).'],
      asiri_yuk: ['Overload', 'Groups of 5+ jump +2 values and advance the chain one extra step.'],
      kumarbaz: ['Gambler', 'Joker and Gold dice are 3× more likely.'],
      ayna: ['Mirror', 'A free mirrored copy of your die lands in the opposite column.'],
      fazla_mesai: ['Overtime', '+3 moves every round, but the Hold slot is locked.'],
      kum_saati: ['Hourglass', 'Chains of 2+ links refund 1 move.'],
      yercekimi: ['Gravity', 'Dice fall down; every drop can start a new chain.'],
      kara_delik: ['Black Hole', '6s blast even in pairs; blasts are 5×5 with ×2 multiplier.'],
      kisa_devre: ['Short Circuit', 'Pairs merge too, but base points are halved.'],
      momentum: ['Momentum', 'Each chain link this round adds a permanent +0.25 multiplier.'],
      bos_alan: ['Void Philosophy', 'Each empty cell adds +0.1 to the multiplier.'],
      kanibal: ['Cannibal', 'A merged die eats smaller neighbours (value×30 points).'],
      altin_dokunus: ['Golden Touch', 'Merged dice have a 25% chance to turn Gold.']
    }
  };
  var lang = 'tr';
  try { var saved = localStorage.getItem('zk.lang'); if (saved === 'en' || saved === 'tr') lang = saved; } catch (e) { /* yok say */ }

  function t(key, vars) {
    var s = D[lang][key];
    if (s == null) s = D.tr[key];
    if (s == null) return key;
    if (vars && typeof s === 'string') s = s.replace(/\{(\w+)\}/g, function (_, k) { return vars[k] != null ? vars[k] : ''; });
    return s;
  }
  window.ZKI18n = {
    t: t,
    get lang() { return lang; },
    setLang: function (l) {
      lang = l === 'en' ? 'en' : 'tr';
      try { localStorage.setItem('zk.lang', lang); } catch (e) { /* yok say */ }
      document.documentElement.lang = lang;
    },
    relicName: function (id) { return (R[lang][id] || [id])[0]; },
    relicDesc: function (id) { return (R[lang][id] || ['', ''])[1]; }
  };
})();
