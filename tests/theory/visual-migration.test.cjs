const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {PGlite}=require('../../auth/browser/node_modules/@electric-sql/pglite');
const root=require('node:path').resolve(__dirname,'../..');
test('visual choice migration preserves correct rhythms, existing attempt snapshots, and reruns safely',async()=>{
 const db=new PGlite();
 try{
  await db.exec(`create schema academy_private;
  create table academy_private.theory_questions(id text primary key,payload jsonb);
  create table academy_private.theory_attempts(id int primary key,questions jsonb);`);
  const expected=JSON.parse(fs.readFileSync(root+'/content/theory/questions.json','utf8')).filter(q=>q.choice_visuals);
  assert.equal(expected.length,12);
  const old=expected.map(q=>{const {id,answer,choice_visuals,...rest}=q;
    const distractors=q.choices.filter(c=>c!==answer);
    return {id,answer:'الف',...rest,choices:['الف','ب','ج'],choice_visuals:{'الف':choice_visuals[answer],'ب':choice_visuals[distractors[0]],'ج':choice_visuals[distractors[1]]}};
  });
  for(const q of old)await db.query('insert into academy_private.theory_questions values($1,$2)',[q.id,JSON.stringify(q)]);
  await db.query('insert into academy_private.theory_attempts values(1,$1)',[JSON.stringify(old)]);
  const migration=fs.readFileSync(root+'/db/theory_visual_choices_v2.sql','utf8');
  assert.equal((await db.exec(migration))[0].affectedRows,12);
  assert.equal((await db.exec(migration))[0].affectedRows,0);
  const actual=(await db.query('select payload from academy_private.theory_questions order by id')).rows.map(x=>x.payload);
  assert.deepEqual(actual,expected.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0));
  assert.deepEqual((await db.query('select questions from academy_private.theory_attempts')).rows[0].questions,old);
 }finally{await db.close();}
});
