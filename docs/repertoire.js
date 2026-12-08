/* Стартовий репертуар. Групу задає частина назви до двокрапки. side: 'w' — граю білими, 'b' — чорними. */
(function (root) {
  const R = [
    // Білі: 1.c4
    ['w', 'Англійська 1…e5: Чотири коні, 4…Bb4', '1.c4 e5 2.Nc3 Nf6 3.Nf3 Nc6 4.g3 Bb4 5.Bg2 O-O 6.O-O e4 7.Ne1 Bxc3 8.dxc3 h6 9.Nc2'],
    ['w', 'Англійська 1…e5: Чотири коні, 4…d5', '1.c4 e5 2.Nc3 Nf6 3.Nf3 Nc6 4.g3 d5 5.cxd5 Nxd5 6.Bg2 Nb6 7.O-O Be7 8.d3 O-O 9.a3'],
    ['w', 'Англійська 1…e5: Чотири коні, 4…Bc5', '1.c4 e5 2.Nc3 Nf6 3.Nf3 Nc6 4.g3 Bc5 5.Bg2 d6 6.O-O O-O 7.d3'],
    ['w', 'Англійська 1…e5: Закрита система', '1.c4 e5 2.Nc3 Nc6 3.g3 g6 4.Bg2 Bg7 5.d3 d6 6.Rb1'],
    ['w', 'Англійська 1…c5: Симетричний, фіанкето', '1.c4 c5 2.Nf3 Nc6 3.Nc3 g6 4.g3 Bg7 5.Bg2 Nf6 6.O-O O-O 7.d4 cxd4 8.Nxd4 Nxd4 9.Qxd4 d6 10.Qd3'],
    ['w', 'Англійська 1…c5: Їжак', '1.c4 c5 2.Nf3 Nf6 3.Nc3 e6 4.g3 b6 5.Bg2 Bb7 6.O-O Be7 7.d4 cxd4 8.Qxd4'],
    ['w', 'Англійська 1…c5: 3…d5', '1.c4 c5 2.Nf3 Nf6 3.Nc3 d5 4.cxd5 Nxd5 5.d4'],
    ['w', 'Англійська 1…Nf6: Флор — Мікенас, 3…d5', '1.c4 Nf6 2.Nc3 e6 3.e4 d5 4.e5 d4 5.exf6 dxc3 6.bxc3 Qxf6 7.d4'],
    ['w', 'Англійська 1…Nf6: Флор — Мікенас, 3…c5', '1.c4 Nf6 2.Nc3 e6 3.e4 c5 4.e5 Ng8 5.Nf3 Nc6 6.d4 cxd4 7.Nxd4 Nxe5 8.Ndb5 a6 9.Nd6+ Bxd6 10.Qxd6'],
    ['w', 'Англійська 1…Nf6: 2…g6', '1.c4 Nf6 2.Nc3 g6 3.g3 Bg7 4.Bg2 O-O 5.Nf3 d6 6.O-O'],
    ['w', 'Англійська 1…e6: Реті-структура', '1.c4 e6 2.Nf3 d5 3.g3 Nf6 4.Bg2 Be7 5.O-O O-O 6.b3 c5 7.Bb2 Nc6 8.e3'],
    ['w', 'Англійська 1…c6: Слов\'янська постановка', '1.c4 c6 2.Nf3 d5 3.g3 Nf6 4.Bg2 Bf5 5.O-O e6 6.b3'],
    ['w', 'Англійська 1…g6', '1.c4 g6 2.Nc3 Bg7 3.g3 c5 4.Bg2 Nc6 5.Nf3 e6 6.O-O Nge7 7.d3 O-O 8.Bd2'],

    // Чорні проти 1.e4: Каро-Канн
    ['b', 'Каро-Канн: Наступ, 4.Nf3 (система Шорта)', '1.e4 c6 2.d4 d5 3.e5 Bf5 4.Nf3 e6 5.Be2 c5 6.Be3 cxd4 7.Nxd4 Ne7'],
    ['b', 'Каро-Канн: Наступ, 4.Nc3 g4', '1.e4 c6 2.d4 d5 3.e5 Bf5 4.Nc3 e6 5.g4 Bg6 6.Nge2 c5 7.h4 h5 8.Nf4 Bh7'],
    ['b', 'Каро-Канн: Наступ, 4.h4', '1.e4 c6 2.d4 d5 3.e5 Bf5 4.h4 h5 5.c4 e6 6.Nc3 Ne7'],
    ['b', 'Каро-Канн: Розмінний', '1.e4 c6 2.d4 d5 3.exd5 cxd5 4.Bd3 Nc6 5.c3 Nf6 6.Bf4 Bg4 7.Qb3 Qc8 8.Nd2 e6 9.Ngf3 Be7'],
    ['b', 'Каро-Канн: Атака Панова', '1.e4 c6 2.d4 d5 3.exd5 cxd5 4.c4 Nf6 5.Nc3 e6 6.Nf3 Bb4 7.cxd5 Nxd5 8.Qc2 Nc6'],
    ['b', 'Каро-Канн: Класична, 3.Nc3', '1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Bf5 5.Ng3 Bg6 6.h4 h6 7.Nf3 Nd7 8.h5 Bh7 9.Bd3 Bxd3 10.Qxd3 e6 11.Bd2 Ngf6 12.O-O-O Be7'],
    ['b', 'Каро-Канн: Класична, 3.Nd2', '1.e4 c6 2.d4 d5 3.Nd2 dxe4 4.Nxe4 Bf5 5.Ng3 Bg6 6.h4 h6 7.Nf3 Nd7 8.h5 Bh7 9.Bd3 Bxd3 10.Qxd3 e6'],
    ['b', 'Каро-Канн: Фантазійний, 3.f3', '1.e4 c6 2.d4 d5 3.f3 e6 4.Nc3 Bb4'],
    ['b', 'Каро-Канн: Два коні', '1.e4 c6 2.Nc3 d5 3.Nf3 Bg4 4.h3 Bxf3 5.Qxf3 e6 6.d3 Nf6 7.Bd2 Nbd7'],
    ['b', 'Каро-Канн: 2.c4', '1.e4 c6 2.c4 d5 3.exd5 cxd5 4.cxd5 Nf6 5.Nc3 Nxd5'],

    // Чорні проти 1.d4: Слов'янський, Чебаненко (4…a6)
    ['b', 'Слов\'янський (Чебаненко): 5.e3', '1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.Nc3 a6 5.e3 b5 6.b3 Bg4 7.Be2 e6 8.O-O Nbd7 9.Bb2 Bd6'],
    ['b', 'Слов\'янський (Чебаненко): 5.c5', '1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.Nc3 a6 5.c5 Bf5 6.Bf4 Nbd7 7.e3 e6 8.Be2 Be7'],
    ['b', 'Слов\'янський (Чебаненко): 5.a4', '1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.Nc3 a6 5.a4 e6 6.Bg5 h6 7.Bxf6 Qxf6 8.e3 Nd7'],
    ['b', 'Слов\'янський (Чебаненко): 5.Ne5', '1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.Nc3 a6 5.Ne5 Nbd7 6.Bf4 Nxe5 7.Bxe5 Bf5 8.e3 e6'],
    ['b', 'Слов\'янський (Чебаненко): 5.cxd5', '1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.Nc3 a6 5.cxd5 cxd5 6.Bf4 Nc6 7.e3 Bg4 8.Be2 e6'],
    ['b', 'Слов\'янський (Чебаненко): 5.Bg5', '1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.Nc3 a6 5.Bg5 Ne4 6.Bf4 Nxc3 7.bxc3 dxc4 8.e4 b5'],
    ['b', 'Слов\'янський (Чебаненко): 5.g3', '1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.Nc3 a6 5.g3 dxc4 6.Bg2 b5 7.Ne5 Ra7'],
    ['b', 'Слов\'янський: 3.Nc3, 4.e3', '1.d4 d5 2.c4 c6 3.Nc3 Nf6 4.e3 a6 5.Nf3 b5 6.b3 Bg4'],
    ['b', 'Слов\'янський: Розмінний', '1.d4 d5 2.c4 c6 3.cxd5 cxd5 4.Nc3 Nf6 5.Bf4 Nc6 6.e3 a6'],
    ['b', 'Слов\'янський: 2.Nf3', '1.d4 d5 2.Nf3 Nf6 3.c4 c6 4.Nc3 a6']
  ];
  const list = R.map(([side, name, moves]) => ({ side, name, moves }));
  if (typeof module !== 'undefined' && module.exports) module.exports = list;
  else root.STARTER_REPERTOIRE = list;
})(this);
