// Sprite atlas: pixel rects [x, y, w, h] measured from sprite-sheet.png (1536x1024).
// The sheet has an opaque near-black background; loadSheet() keys it out.

const ATLAS = {
  player: {
    idle:  [30, 74, 49, 71],
    left:  [114, 74, 39, 74],
    right: [178, 74, 48, 70],
    thrust: [
      [28, 185, 48, 85], [101, 185, 48, 85], [173, 185, 48, 85],
      [245, 185, 48, 89], [320, 185, 48, 89],
    ],
    spawn: [
      [27, 448, 48, 67], [97, 448, 47, 67], [166, 448, 46, 66],
      [234, 448, 48, 66], [301, 445, 56, 67],
    ],
    damage: [
      [99, 301, 47, 94], [170, 306, 48, 89], [239, 314, 47, 77], [308, 314, 53, 79],
    ],
  },

  fighter: [
    [495, 65, 56, 56], [570, 62, 59, 57], [646, 62, 60, 56], [722, 62, 58, 55],
  ],
  bomber: [
    [588, 154, 49, 62], [656, 153, 49, 59], [726, 152, 51, 58],
  ],
  drone: [
    [494, 253, 38, 39], [566, 255, 38, 36], [633, 252, 33, 39], [704, 255, 33, 37],
  ],
  turret: [
    [497, 324, 41, 52], [567, 325, 39, 50], [634, 325, 39, 49], [698, 324, 39, 50],
  ],
  boss: [
    [424, 396, 86, 126], [534, 407, 85, 113], [642, 407, 88, 110],
  ],
  bossDeath: [746, 397, 101, 123],

  deaths: {
    fighter: [910, 448, 58, 58],
    bomber:  [1000, 447, 68, 64],
    drone:   [1094, 448, 60, 54],
    turret:  [1187, 445, 63, 64],
  },
  explosion: [
    [967, 348, 44, 42], [1030, 345, 52, 50], [1104, 341, 61, 60],
    [1182, 338, 68, 65], [1268, 336, 65, 65], [1349, 338, 55, 65],
  ],

  bullets: {
    beam:    [1196, 56, 9, 51],    // player: blue beam
    spread:  [1199, 197, 13, 27],  // player: green bolt
    ball:    [908, 106, 15, 19],   // enemy: orange fireball
    bolt:    [911, 53, 8, 37],     // enemy: red bolt
    orb:     [905, 205, 23, 22],   // enemy: purple orb
  },

  powerups: {
    rapid:  [30, 592, 57, 70],
    spread: [109, 586, 49, 82],
    shield: [340, 586, 46, 82],
    bomb:   [415, 586, 48, 82],
  },
  pickups: {
    gem:  [511, 624, 34, 34],
    oneUp: [573, 627, 40, 31],
    coin: [647, 625, 28, 32],
  },

  bg: {
    nebulaPurple: [22, 904, 72, 78],
    nebulaBlue:   [113, 906, 71, 72],
    starPatch:    [201, 905, 91, 75],
    planet:       [410, 905, 82, 80],
    asteroids: [
      [512, 902, 43, 45], [598, 902, 32, 28], [660, 895, 56, 58],
      [730, 890, 86, 82], [560, 935, 36, 40], [615, 941, 42, 37],
    ],
  },
};

// Loads sprite-sheet.png and returns a canvas with the near-black
// background converted to transparency.
function loadSheet(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = img.width;
      c.height = img.height;
      const g = c.getContext("2d");
      g.drawImage(img, 0, 0);
      const data = g.getImageData(0, 0, c.width, c.height);
      const p = data.data;
      for (let i = 0; i < p.length; i += 4) {
        const m = Math.max(p[i], p[i + 1], p[i + 2]);
        if (m < 16) p[i + 3] = 0;
        else if (m < 34) p[i + 3] = Math.round(((m - 16) / 18) * 255);
      }
      g.putImageData(data, 0, 0);
      resolve(c);
    };
    img.onerror = () => reject(new Error("failed to load " + src));
    img.src = src;
  });
}
