// Which measured boards are smaller than the floor. floor is {themes, rows, at} as tests/board-sizes.js writes it; now maps each screen to one size per theme.
// With wholeOnly, only the boards the floor shows whole and at least 100 px wide are compared; the others are counted in `left`.
module.exports = (floor, now, wholeOnly) => {
  const themes = floor.themes.split(' '), small = []; let compared = 0, left = 0;
  for (const k of Object.keys(floor.at)) floor.rows[floor.at[k]].split(' ').forEach((was, i) => {
    const [w, h] = was.split('x').map(Number), [W, H] = now[k][i].split('x').map(Number), whole = h >= w * .7;   // on the smallest sideways screens main shows only a strip of the board, so there the strip is the floor
    if (wholeOnly && !(whole && w >= 100)) return void left++;
    compared++; if (H < h - .5 || (whole && W < w)) small.push(k + ' ' + themes[i] + ': ' + now[k][i] + ', was ' + was);
  });
  return { small, compared, left };
};
