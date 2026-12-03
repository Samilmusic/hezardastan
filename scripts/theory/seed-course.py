from pathlib import Path
import json
root=Path(__file__).resolve().parents[2]
course=json.loads((root/'dist/theory/course.json').read_text());questions=json.loads((root/'content/theory/questions.json').read_text())
def literal(v):return "'"+json.dumps(v,ensure_ascii=False,separators=(',',':')).replace("'","''")+"'::jsonb"
lessons=[{'id':x['id'],'level':x['level'],'position':x['index'],'title':x['title']} for x in course['lessons']]
rows=[{'id':x['id'],'lesson_id':x['lesson_id'],'level':x['level'],'skill':x['skill'],'payload':x} for x in questions]
sql='-- Original assessment bank. Never serve this file as a public static asset.\n'
sql+='insert into academy_private.theory_lessons select * from jsonb_to_recordset('+literal(lessons)+') as x(id text,level int,position int,title text);\n'
sql+='insert into academy_private.theory_questions select * from jsonb_to_recordset('+literal(rows)+') as x(id text,lesson_id text,level int,skill text,payload jsonb);\n'
(root/'db/theory_seed.sql').write_text(sql)
print('Seed bytes:',len(sql.encode()))
