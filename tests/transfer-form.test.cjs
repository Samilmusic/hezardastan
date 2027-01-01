const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const code=fs.readFileSync('dist/tuition.js','utf8');
const bind=code.slice(code.indexOf('function bindTransfer()'),code.indexOf('async function recordTransfer'));
test('transfer UI keeps amount and form values synchronized for both payment purposes',()=>{
 const nodes={};const fields={prepend(x){nodes[x.id]=x}};const refs={};
 const mk=(value='')=>({value,addEventListener(name,fn){this[name]=fn},after(x){this.detail=x}});
 const elements={student_id:mk('a'),paid_on:mk(),payer_note:mk(),purpose:mk('tuition'),terms:mk('1'),amount:mk(),reference:mk()};
 elements.student_id.selectedOptions=[{textContent:'هنرجو — کلاس نمونه'}];
 const document={createElement(){return {setAttribute(){},querySelector(s){return refs[s]??=( {textContent:''} )}}}};
 const form={elements};const context={document,$:id=>id==='form'?form:fields,AcademyDates:{show:d=>d,today:()=> '1405/10/11'},db:{students:[{id:'a'}]},remainingDebt:()=>750000,money:String};
 vm.runInNewContext(bind+'\nbindTransfer()',context);
 const total=()=>[refs['[data-transfer-toman]'].textContent,refs['[data-transfer-rial]'].textContent];
 assert.deepEqual(total(),['2000000','20000000']);assert.equal(elements.amount.readOnly,true);
 elements.terms.value='2';elements.terms.onchange();assert.deepEqual(total(),['4000000','40000000']);
 elements.purpose.value='opening_debt';elements.purpose.onchange();assert.equal(elements.terms.disabled,true);assert.equal(elements.amount.readOnly,false);assert.deepEqual(total(),['750000','7500000']);
 elements.amount.value='500000';elements.amount.oninput();assert.deepEqual(total(),['500000','5000000']);
 assert.equal(elements.paid_on.value,'1405/10/11');assert.equal(elements.payer_note.value,'-');assert.equal(elements.student_id.detail.textContent,'کلاس نمونه');
 elements.purpose.value='tuition';elements.purpose.onchange();assert.equal(elements.terms.disabled,false);assert.equal(elements.amount.readOnly,true);assert.deepEqual(total(),['4000000','40000000']);
});
