import assert from "node:assert/strict";
import { loadTsModule } from "./helpers/load-ts-module.mjs";

/** Tekrarlanabilir testler için küçük deterministik rastgele üreteci. */
function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

async function letterHunt() {
  const {
    LETTER_WORDS, TURKISH_ALPHABET, createLetterRound, buildLetterOptions, maskWord,
    scoreLetterAnswer, MAX_LETTER_HUNT_SCORE, ROUNDS_PER_GAME, LOOKALIKE_LETTERS,
  } = await loadTsModule("src/components/games/letterHuntLogic.ts");

  assert.equal(TURKISH_ALPHABET.length, 29, "Türk alfabesi 29 harftir");
  const words = new Set(LETTER_WORDS.map((entry) => entry.word));
  assert.equal(words.size, LETTER_WORDS.length, "kelime bankasında tekrar yok");
  for (const { word } of LETTER_WORDS) {
    for (const letter of word) assert.ok(TURKISH_ALPHABET.includes(letter), `${word} yalnızca büyük Türkçe harf içerir`);
  }

  const rng = seeded(42);
  for (let i = 0; i < 300; i += 1) {
    const first = createLetterRound("first", [], rng);
    assert.equal(first.hiddenIndex, 0, "baş harf modunda ilk harf gizlenir");
    assert.equal(first.answer, [...first.word.word][0]);
    assert.equal(first.options.length, 3);
    assert.equal(new Set(first.options).size, 3, "seçenekler tekrar etmez");
    assert.ok(first.options.includes(first.answer), "doğru harf seçeneklerdedir");

    const missing = createLetterRound("missing", [], rng);
    assert.ok(missing.hiddenIndex >= 1, "eksik harf modunda ilk harf görünür kalır");
    assert.equal(missing.options.length, 4);
    assert.equal(new Set(missing.options).size, 4);
    assert.ok(missing.options.includes(missing.answer));
    const twin = LOOKALIKE_LETTERS[missing.answer];
    if (twin) assert.ok(missing.options.includes(twin), "benzer harf tuzak olarak eklenir");
    assert.equal(maskWord(missing)[missing.hiddenIndex], "_");
    assert.equal(maskWord(missing).filter((ch) => ch === "_").length, 1, "yalnızca bir harf gizlenir");
  }

  const recent = LETTER_WORDS.slice(0, LETTER_WORDS.length - 1).map((entry) => entry.word);
  const forced = createLetterRound("first", recent, seeded(1));
  assert.equal(forced.word.word, LETTER_WORDS.at(-1).word, "son sorulan kelimeler tekrar edilmez");

  assert.deepEqual(buildLetterOptions("Ş", 4, true, seeded(3)).sort(), [...new Set(buildLetterOptions("Ş", 4, true, seeded(3)))].sort());
  assert.ok(!buildLetterOptions("A", 3, false, seeded(9)).includes("Ğ"), "Ğ çeldirici olarak verilmez");

  assert.equal(scoreLetterAnswer(1, 1), 10);
  assert.equal(scoreLetterAnswer(1, 3), 14, "seri bonus artar");
  assert.equal(scoreLetterAnswer(1, 50), 20, "tur puanı sınırı aşmaz");
  assert.equal(scoreLetterAnswer(2, 4), 4, "ikinci denemede az puan");
  assert.equal(scoreLetterAnswer(3, 4), 0);
  assert.equal(MAX_LETTER_HUNT_SCORE, ROUNDS_PER_GAME * 20);
}

async function clock() {
  const {
    describeTime, formatDigital, toDialMinutes, fromDialMinutes, handAngles, buildClockOptions,
    randomClockTime, dragMinuteHand, pointerAngle, scoreClockAnswer, sameTime, CLOCK_LEVELS,
    MAX_CLOCK_SCORE, taskForRound,
  } = await loadTsModule("src/components/games/clockLogic.ts");

  assert.equal(describeTime({ hour: 3, minute: 0 }), "Saat üç");
  assert.equal(describeTime({ hour: 3, minute: 30 }), "Saat üç buçuk");
  assert.equal(describeTime({ hour: 3, minute: 15 }), "Saat üçü çeyrek geçiyor");
  assert.equal(describeTime({ hour: 3, minute: 45 }), "Saat dörde çeyrek var");
  assert.equal(describeTime({ hour: 6, minute: 10 }), "Saat altıyı on geçiyor");
  assert.equal(describeTime({ hour: 12, minute: 35 }), "Saat bire yirmi beş var", "12'den sonra 1 gelir");
  assert.equal(describeTime({ hour: 11, minute: 55 }), "Saat on ikiye beş var");
  assert.equal(describeTime({ hour: 4, minute: 20 }), "Saat dördü yirmi geçiyor");
  assert.equal(formatDigital({ hour: 9, minute: 5 }), "9:05");

  for (let total = 0; total < 720; total += 5) {
    assert.equal(toDialMinutes(fromDialMinutes(total)), total, "kadran dakikası gidiş-dönüş korunur");
  }
  assert.deepEqual(fromDialMinutes(0), { hour: 12, minute: 0 });
  assert.deepEqual(fromDialMinutes(-5), { hour: 11, minute: 55 });
  assert.deepEqual(handAngles({ hour: 3, minute: 30 }), { hour: 105, minute: 180 }, "akrep buçukta iki saatin ortasında");
  assert.deepEqual(handAngles({ hour: 12, minute: 0 }), { hour: 0, minute: 0 });

  const rng = seeded(7);
  for (const level of CLOCK_LEVELS) {
    for (let i = 0; i < 200; i += 1) {
      const time = randomClockTime(level.id, rng);
      assert.ok(level.minutes.includes(time.minute), `${level.id} dakikaları seviyeye uyar`);
      assert.ok(time.hour >= 1 && time.hour <= 12);
      const options = buildClockOptions(time, level.id, rng);
      assert.equal(options.length, 4);
      assert.equal(options.filter((option) => sameTime(option, time)).length, 1, "tek doğru cevap var");
      for (let a = 0; a < options.length; a += 1)
        for (let b = a + 1; b < options.length; b += 1) assert.ok(!sameTime(options[a], options[b]), "seçenekler farklı");
    }
  }

  // Yelkovan 12'yi ileri geçince akrep bir sonraki saate, geri geçince öncekine kayar.
  const atThree55 = toDialMinutes({ hour: 3, minute: 55 });
  assert.deepEqual(fromDialMinutes(dragMinuteHand(atThree55, 2)), { hour: 4, minute: 0 });
  assert.deepEqual(fromDialMinutes(dragMinuteHand(toDialMinutes({ hour: 4, minute: 0 }), 331)), { hour: 3, minute: 55 });
  assert.deepEqual(fromDialMinutes(dragMinuteHand(toDialMinutes({ hour: 12, minute: 0 }), 92)), { hour: 12, minute: 15 }, "5 dakikaya yapışır");
  assert.deepEqual(fromDialMinutes(dragMinuteHand(toDialMinutes({ hour: 12, minute: 0 }), 330)), { hour: 11, minute: 55 }, "12'den geriye 11'e iner");
  assert.equal(Math.round(pointerAngle(0, -1)), 0, "yukarı 0°");
  assert.equal(Math.round(pointerAngle(1, 0)), 90, "sağ 90°");
  assert.equal(Math.round(pointerAngle(0, 1)), 180, "aşağı 180°");
  assert.equal(Math.round(pointerAngle(-1, 0)), 270, "sol 270°");

  assert.equal(scoreClockAnswer(false, 3, "hard"), 0);
  assert.equal(scoreClockAnswer(true, 1, "easy"), 10);
  assert.equal(scoreClockAnswer(true, 1, "medium"), 15);
  assert.equal(scoreClockAnswer(true, 99, "hard"), 40, "tur sınırı");
  assert.equal(MAX_CLOCK_SCORE, 400);
  assert.equal(taskForRound(0), "read");
  assert.equal(taskForRound(1), "set");
}

async function slidePuzzle() {
  const {
    solvedBoard, isSolved, shuffleBoard, slideTile, isSolvable, tileForDirection, neighbors,
    scorePuzzle, tilesInPlace, PUZZLE_LEVELS, MAX_PUZZLE_SCORE,
  } = await loadTsModule("src/components/games/slidePuzzleLogic.ts");

  const solved = solvedBoard(3);
  assert.deepEqual(solved.tiles, [1, 2, 3, 4, 5, 6, 7, 8, 0]);
  assert.ok(isSolved(solved));
  assert.equal(tilesInPlace(solved), 8);
  assert.deepEqual(neighbors(3, 4).sort(), [1, 3, 5, 7]);
  assert.deepEqual(neighbors(3, 0).sort(), [1, 3]);

  assert.equal(slideTile(solved, 0), null, "boşlukla aynı hatta olmayan parça kaymaz");
  assert.equal(slideTile(solved, 8), null, "boşluğa dokunmak hamle değildir");
  const row = slideTile(solved, 6);
  assert.deepEqual(row.board.tiles, [1, 2, 3, 4, 5, 6, 0, 7, 8], "satırdaki iki parça birlikte kayar");
  assert.equal(row.moved, 2);
  const col = slideTile(solved, 2);
  assert.deepEqual(col.board.tiles, [1, 2, 0, 4, 5, 3, 7, 8, 6], "sütundaki iki parça birlikte kayar");
  assert.equal(solved.tiles[8], 0, "kaydırma orijinal tahtayı değiştirmez");

  assert.equal(tileForDirection(solved, "UP"), null, "alttaki boşluğa yukarı kayacak parça yok");
  assert.equal(tileForDirection(solved, "DOWN"), 5);
  assert.equal(tileForDirection(solved, "RIGHT"), 7);
  assert.equal(tileForDirection(solved, "LEFT"), null);

  const rng = seeded(11);
  for (const level of PUZZLE_LEVELS) {
    for (let i = 0; i < 60; i += 1) {
      const board = shuffleBoard(level.size, level.shuffleMoves, rng);
      assert.equal(board.tiles.length, level.size ** 2);
      assert.deepEqual([...board.tiles].sort((a, b) => a - b), solvedBoard(level.size).tiles.slice().sort((a, b) => a - b));
      assert.ok(!isSolved(board), "karışık tahta çözülmüş gelmez");
      assert.ok(isSolvable(board), `${level.id} karıştırması çözülebilir`);
    }
  }
  assert.ok(!isSolvable({ size: 3, tiles: [2, 1, 3, 4, 5, 6, 7, 8, 0] }), "tek takas çözülemez");
  assert.ok(!isSolvable({ size: 4, tiles: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15, 14, 0] }), "15-14 bulmacası çözülemez");
  assert.ok(isSolvable(solvedBoard(4)));

  assert.equal(scorePuzzle("easy", 18, 0), 300 + 180, "karıştırma uzunluğunda tam puan");
  assert.equal(scorePuzzle("easy", 36, 200), 150, "iki kat hamle yarı puan, süre bonusu biter");
  assert.equal(scorePuzzle("hard", 10_000, 999), 250, "en az %25");
  assert.ok(scorePuzzle("hard", 1, 0) <= MAX_PUZZLE_SCORE);
}

export async function run() {
  await letterHunt();
  await clock();
  await slidePuzzle();
}

export default run;
