// Take an animal in the lobby. The lobby redraws while other robots join, and a role can turn
// disabled (for example the 5-player hunter rule) between the count and the click. So each click
// gets a short timeout, and a failed click moves on to the next role instead of waiting 30 seconds.
const CLICK_MS = 1500;
async function tryClick(loc, ms) {
  try {
    if (!(await loc.count())) return false;
    await loc.first().click({ timeout: ms });
    return true;
  } catch (e) { return false; }
}
async function claim(page, prefer, ms = CLICK_MS) {
  for (const role of prefer) {
    if (await tryClick(page.locator('[data-role="' + role + '"]:not([disabled])'), ms)) return role;
  }
  for (let i = 0; i < 3; i++) {
    if (await tryClick(page.locator('[data-role]:not([disabled])'), ms)) return 'first-open';
  }
  return null;
}
module.exports = { claim, CLICK_MS };
