export type PowerUpType = 'wide' | 'multiball' | 'shield' | 'laser' | 'fireball' | 'slow' | 'life';

export interface Brick {
  id: number;
  col: number;
  row: number;
  x: number;
  y: number;
  w: number;
  h: number;
  type: 'normal' | 'reinforced' | 'tnt' | 'star';
  hp: number;
  maxHp: number;
  color: string;
  points: number;
  powerUp?: PowerUpType;
}

/* ═══════════════════════════════════════════
   LEVEL LAYOUT GENERATOR
   ═══════════════════════════════════════════ */
export function createBricksForLevel(level: number, boardWidth: number): Brick[] {
  const bricks: Brick[] = [];
  const brickW = 42;
  const brickH = 18;
  const gapX = 5;
  const gapY = 6;
  const startY = 40;

  // Sütun sayısı tahta genişliğine göre; kenar boşlukları simetrik hesaplanır
  const cols = Math.floor((boardWidth + gapX) / (brickW + gapX));
  const rowWidth = cols * brickW + (cols - 1) * gapX;
  const paddingX = (boardWidth - rowWidth) / 2;
  // Simetrik özellik konumları için merkez sütunları (8 sütunda 3 ve 4)
  const centerL = Math.floor(cols / 2) - 1;
  const centerR = Math.floor(cols / 2);

  const rowColors = [
    { color: '#f87171', points: 30 }, // Kırmızı
    { color: '#fb923c', points: 25 }, // Turuncu
    { color: '#facc15', points: 20 }, // Sarı
    { color: '#4ade80', points: 15 }, // Yeşil
    { color: '#38bdf8', points: 15 }, // Camgöbeği
    { color: '#c084fc', points: 10 }, // Mor
    { color: '#f472b6', points: 10 }, // Pembe
  ];

  let brickIdCounter = 1;

  // Level 1: Gökkuşağı Duvarı (6 sıra)
  if (level === 1) {
    const totalRows = 5;
    for (let r = 0; r < totalRows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = paddingX + c * (brickW + gapX);
        const y = startY + r * (brickH + gapY);
        let type: Brick['type'] = 'normal';
        let powerUp: PowerUpType | undefined;

        // Belli noktalara ödül ve yıldız tuğlası
        if ((r === 1 && (c === centerL - 1 || c === centerR + 1)) || (r === 3 && c === centerL)) {
          type = 'star';
          powerUp = c % 2 === 0 ? 'wide' : 'multiball';
        }

        bricks.push({
          id: brickIdCounter++,
          col: c,
          row: r,
          x,
          y,
          w: brickW,
          h: brickH,
          type,
          hp: 1,
          maxHp: 1,
          color: type === 'star' ? '#facc15' : rowColors[r % rowColors.length].color,
          points: rowColors[r % rowColors.length].points,
          powerUp,
        });
      }
    }
    return bricks;
  }

  // Level 2: Piramit ve Zırhlı Bloklar
  if (level === 2) {
    const totalRows = 6;
    for (let r = 0; r < totalRows; r++) {
      const minCol = Math.max(0, centerL - r);
      const maxCol = Math.min(cols - 1, centerR + r);
      for (let c = minCol; c <= maxCol; c++) {
        const x = paddingX + c * (brickW + gapX);
        const y = startY + r * (brickH + gapY);
        let type: Brick['type'] = 'normal';
        let hp = 1;
        let powerUp: PowerUpType | undefined;

        if (r === 2 && (c === centerL || c === centerR)) {
          type = 'tnt';
        } else if (r === 4 && (c === centerL - 2 || c === centerR + 2)) {
          type = 'reinforced';
          hp = 2;
        } else if (r === 0 && (c === centerL || c === centerR)) {
          type = 'star';
          powerUp = 'fireball';
        } else if (r === 3 && (c === centerL - 1 || c === centerR + 1)) {
          powerUp = Math.random() < 0.5 ? 'laser' : 'shield';
        }

        bricks.push({
          id: brickIdCounter++,
          col: c,
          row: r,
          x,
          y,
          w: brickW,
          h: brickH,
          type,
          hp,
          maxHp: hp,
          color:
            type === 'tnt'
              ? '#ef4444'
              : type === 'reinforced'
              ? '#94a3b8'
              : type === 'star'
              ? '#facc15'
              : rowColors[r % rowColors.length].color,
          points: type === 'reinforced' ? 40 : rowColors[r % rowColors.length].points,
          powerUp,
        });
      }
    }
    return bricks;
  }

  // Level 3: Kale Kuleleri ve TNT Koridorları
  if (level === 3) {
    const totalRows = 7;
    for (let r = 0; r < totalRows; r++) {
      for (let c = 0; c < cols; c++) {
        // Boşluklu kule yapısı
        if (r > 1 && r < 5 && (c === centerL - 1 || c === centerR + 1)) continue;

        const x = paddingX + c * (brickW + gapX);
        const y = startY + r * (brickH + gapY);
        let type: Brick['type'] = 'normal';
        let hp = 1;
        let powerUp: PowerUpType | undefined;

        if (r === 3 && (c === centerL || c === centerR)) {
          type = 'tnt';
        } else if ((c === 0 || c === cols - 1) && r % 2 === 1) {
          type = 'reinforced';
          hp = 2;
        } else if (r === 1 && (c === centerL - 2 || c === centerR + 2)) {
          type = 'star';
          powerUp = 'multiball';
        } else if (Math.random() < 0.25) {
          const powerChoices: PowerUpType[] = ['wide', 'laser', 'shield', 'slow', 'life'];
          powerUp = powerChoices[Math.floor(Math.random() * powerChoices.length)];
        }

        bricks.push({
          id: brickIdCounter++,
          col: c,
          row: r,
          x,
          y,
          w: brickW,
          h: brickH,
          type,
          hp,
          maxHp: hp,
          color:
            type === 'tnt'
              ? '#ef4444'
              : type === 'reinforced'
              ? '#94a3b8'
              : type === 'star'
              ? '#facc15'
              : rowColors[r % rowColors.length].color,
          points: type === 'reinforced' ? 45 : rowColors[r % rowColors.length].points,
          powerUp,
        });
      }
    }
    return bricks;
  }

  // Level 4+: Galaksi Elması / İleri Seviyeler
  const totalRows = Math.min(8, 5 + (level % 4));
  for (let r = 0; r < totalRows; r++) {
    for (let c = 0; c < cols; c++) {
      // Çapraz dama / desen
      if ((r + c + level) % 5 === 0 && r > 1) continue;

      const x = paddingX + c * (brickW + gapX);
      const y = startY + r * (brickH + gapY);
      let type: Brick['type'] = 'normal';
      let hp = 1;
      let powerUp: PowerUpType | undefined;

      if ((r === 1 || r === totalRows - 2) && (c === centerL - 1 || c === centerR + 1)) {
        type = 'tnt';
      } else if (r % 2 === 0 && (c === 0 || c === cols - 1 || c === centerL || c === centerR)) {
        type = 'reinforced';
        hp = 2;
      } else if ((r === 0 || r === 2) && (c === centerL - 2 || c === centerR + 2)) {
        type = 'star';
        powerUp = Math.random() < 0.5 ? 'multiball' : 'fireball';
      } else if (Math.random() < 0.3) {
        const pool: PowerUpType[] = ['wide', 'shield', 'laser', 'slow', 'life'];
        powerUp = pool[Math.floor(Math.random() * pool.length)];
      }

      bricks.push({
        id: brickIdCounter++,
        col: c,
        row: r,
        x,
        y,
        w: brickW,
        h: brickH,
        type,
        hp,
        maxHp: hp,
        color:
          type === 'tnt'
            ? '#ef4444'
            : type === 'reinforced'
            ? '#94a3b8'
            : type === 'star'
            ? '#facc15'
            : rowColors[r % rowColors.length].color,
        points: type === 'reinforced' ? 50 : rowColors[r % rowColors.length].points,
        powerUp,
      });
    }
  }

  return bricks;
}
