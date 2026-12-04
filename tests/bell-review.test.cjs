const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('dist/bell-review.js','utf-8');
const portal=fs.readFileSync('dist/portal.html','utf-8');
const original=fs.readFileSync('dist/app.js','utf-8');
assert.ok(portal.indexOf('bell-review.js')>portal.indexOf('theory-portal.js'));
assert.match(original,/admin\?menu\.filter/);
const els=new Map();
const browser={uid:null,token:null,role:'guest',page:'login',menu:[['dashboard']],views:{},
 location:{hash:'#bell-review',pathname:'/portal',search:''},
 window:{addEventListener(){}},history:{replaceState(){browser.location.hash=''}},
 go(id){browser.page=id;browser.render()},
 title:(title,subtitle)=>title+subtitle,document:{getElementById(id){return els.get(id)},body:{append(d){browser.dialog=d}},
 createElement(tag){return {attrs:{},setAttribute(k,v){this.attrs[k]=v},append(f){this.child=f},addEventListener(name,fn){this[name+'Event']=fn},querySelector(x){return x==='button'?{addEventListener(){}}:this.child},showModal(){this.open=true},close(){this.open=false;this.closeEvent?.()},remove(){this.removed=true},tag}}},
 render(){
  if(browser.page==='bell_review'&&browser.role==='admin'){els.set('bell-review-open',{});els.set('bell-review-status',{});}
  else els.clear();
 },
 api:async()=>[{html:'<!doctype html><title>Belland</title>'}]};
vm.createContext(browser);vm.runInContext(source,browser);
browser.render();assert.equal(browser.page,'login');assert.equal(browser.views.bell_review(),'');
Object.assign(browser,{uid:'a',token:'x',role:'student',page:'portal'});
browser.render();assert.equal(browser.page,'portal');assert.equal(browser.views.bell_review(),'');
Object.assign(browser,{role:'admin',page:'dashboard'});
browser.render();assert.equal(browser.page,'bell_review');assert.match(browser.views.bell_review(),/۴ تا ۹ سال/);
(async()=>{
 await els.get('bell-review-open').onclick();
 assert.equal(browser.dialog.open,true);assert.equal(browser.dialog.child.attrs.sandbox,'allow-scripts');assert.match(browser.dialog.child.srcdoc,/Belland/);
 const opened=browser.dialog;
 Object.assign(browser,{uid:null,token:null,role:'guest',page:'login'});
 browser.render();assert.equal(opened.open,false);assert.equal(opened.removed,true);assert.equal(opened.child.removed,true);
 console.log('Guest and student access denied; manager deep link, isolated preview and cleanup passed.');
})().catch(e=>{process.exitCode=1;console.error(e);});
