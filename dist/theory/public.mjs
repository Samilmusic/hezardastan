import {mountTheory} from './app.mjs?v=20261204b';
const studio=await mountTheory(document.getElementById('theory-public'));
addEventListener('pagehide',()=>studio.destroy(),{once:true});
