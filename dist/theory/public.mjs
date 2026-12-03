import {mountTheory} from './app.mjs';
const studio=await mountTheory(document.getElementById('theory-public'));
addEventListener('pagehide',()=>studio.destroy(),{once:true});
