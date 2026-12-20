// Writes public/art.js from the five locked drawings in public/art/*.svg.
// Each drawing goes into the page's own code, so a phone never has to fetch a picture file to show an animal.
// Run after changing a drawing: node tools/build-art.js   (testart.js fails if art.js and the files disagree)
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..', 'public', 'art');
const NAMES = { ostrich: 'ostrich', ostrichCarry: 'ostrich-carry', vulture: 'vulture', hyena: 'hyena', badger: 'badger' };
function build() {
  const data = {};
  for (const k in NAMES) data[NAMES[k]] = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(DIR, NAMES[k] + '.svg')).toString('base64');
  return `// The four animals: one locked drawing each (approved by Brian, 2026-11-08), the same in every theme.
// Drawn as images, so no theme stylesheet can restyle their lines or fills.
// The drawings are built into this file (made by tools/build-art.js from public/art/*.svg), so they show with no picture file to fetch.
(function(){
const D=${JSON.stringify(data)};
const img=n=>'<img class="aimg aimg-'+n+'" src="'+D[n]+'" alt="" aria-hidden="true" draggable="false">';
window.ART={${Object.keys(NAMES).map(k => k + ":img('" + NAMES[k] + "')").join(',')}};
})();
`;
}
if (require.main === module) { fs.writeFileSync(path.join(__dirname, '..', 'public', 'art.js'), build()); console.log('wrote public/art.js'); }
module.exports = { build, NAMES };
