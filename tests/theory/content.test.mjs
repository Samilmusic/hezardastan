import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {frequency,makeTimeline,staffPosition,staffSVG} from '../../dist/theory/music.mjs';
const course=JSON.parse(fs.readFileSync(new URL('../../dist/theory/course.json',import.meta.url))),bank=JSON.parse(fs.readFileSync(new URL('../../content/theory/questions.json',import.meta.url))),practice=JSON.parse(fs.readFileSync(new URL('../../dist/theory/practice.json',import.meta.url)));
test('ten complete levels, fifty original lessons, private and public banks separated',()=>{assert.equal(course.levels.length,10);assert.equal(course.lessons.length,50);for(let level=1;level<=10;level++){const lessons=course.lessons.filter(l=>l.level===level);assert.equal(lessons.length,5);for(const l of lessons){assert.equal(l.paragraphs.length,2);assert.ok(l.paragraphs.every(p=>p.length>60));assert.ok(l.takeaway.length>10);for(const skill of ['recognize','apply','listen'])assert.equal(bank.filter(q=>q.lesson_id===l.id&&q.skill===skill).length,3);}}assert.equal(new Set(bank.map(q=>q.id)).size,450);assert.ok(practice.every(p=>!bank.some(q=>q.id===p.id)));});
test('every deterministic answer is representable; no impossible keyboard or missing visual',()=>{for(const q of [...bank,...practice]){assert.ok(q.explanation.length>15,q.id);if(q.type==='choice'){assert.ok(q.choices.includes(q.answer),q.id);assert.equal(q.choices.length,new Set(q.choices).size,q.id);if(q.choice_visuals)for(const c of q.choices)assert.ok(q.choice_visuals[c],q.id);}else if(q.type==='keys'){for(const n of q.answer.split(','))assert.ok(q.choices.includes(n),q.id);}else{assert.equal(q.type,'rhythm');assert.equal(Number(q.answer),q.target-q.used);}if(q.audio){assert.equal(q.audio.notes.length,q.audio.beats.length);assert.ok(q.audio.beats.every(b=>b>0));}}});
test('notation and sound use consistent pitch and scheduled durations',()=>{assert.equal(frequency(69),440);assert.equal(frequency(81),880);assert.equal(staffPosition(60),-2);assert.equal(staffPosition(67),2);assert.equal(staffPosition(53,'bass'),6);const t=makeTimeline({notes:[60,62,null],beats:[1,.5,1.5],count:true},60);assert.deepEqual(t.events.map(e=>e.time),[4,5,5.5]);assert.equal(t.duration,7);assert.equal(makeTimeline({notes:[60,64,67],beats:[2,2,2],chord:true},60).duration,1.84);assert.match(staffSVG({position:2}),/نت روی حامل/);});
test('all public checkpoints have three distinct questions; reviews cover all five lessons and shuffle answers',async()=>{
 const {samplePractice}=await import('../../dist/theory/app.mjs');
 for(const lesson of course.lessons){
  const selected=samplePractice(practice,lesson.level,lesson.id,()=>0);
  assert.equal(selected.length,3,lesson.id);
  assert.equal(new Set(selected.map(q=>JSON.stringify([q.prompt,q.audio,q.visual,q.choice_visuals]))).size,3,lesson.id);
 }
 for(let level=1;level<=10;level++){
  const selected=samplePractice(practice,level,null,()=>0);
  assert.equal(selected.length,6);
  assert.equal(new Set(selected.map(q=>q.lesson_id)).size,5);
  assert.ok(selected.some(q=>q.type==='choice'&&q.choices[0]!==q.answer));
 }
 for(const q of bank.filter(q=>q.choice_visuals)){
  assert.equal(q.answer,'rhythm-'+((Number(q.id.split('-').at(-1))%3)+1));
  assert.deepEqual(q.choice_visuals[q.answer].beats,q.audio.beats);
 }
});
