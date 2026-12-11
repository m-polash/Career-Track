require('dotenv').config();
const express=require('express'),mysql=require('mysql2/promise'),bcrypt=require('bcryptjs'),jwt=require('jsonwebtoken'),multer=require('multer'),path=require('path'),fs=require('fs');
const env=process.env,S=env.JWT_SECRET||'dev',DB=env.DB_NAME||'careertrack';
const cfg={host:env.DB_HOST||'localhost',port:+env.DB_PORT||3306,user:env.DB_USER||'root',password:env.DB_PASSWORD||'',allowPublicKeyRetrieval:true};
let pool;const q=(s,p)=>pool.query(s,p).then(r=>r[0]);
fs.mkdirSync('uploads',{recursive:true});
const up=multer({dest:'uploads/',limits:{fileSize:2e6},fileFilter:(r,f,cb)=>cb(null,f.mimetype==='application/pdf')});
const app=express();app.use(express.json());app.use(express.static('public'));
const bad=(res,m,c=400)=>res.status(c).json({error:m});
const h=f=>(req,res)=>f(req,res).catch(e=>res.status(e.code==='ER_DUP_ENTRY'?409:500).json({error:e.code==='ER_DUP_ENTRY'?'Already exists':e.message}));
const auth=(...roles)=>(req,res,next)=>{try{req.u=jwt.verify((req.headers.authorization||'').slice(7)||req.query.t,S)}catch{return bad(res,'Login required',401)}
 if(roles.length&&!roles.includes(req.u.role))return bad(res,'Forbidden',403);next()};
const sid=async u=>(await q('SELECT id FROM students WHERE user_id=?',[u]))[0].id;
const cid=async u=>(await q('SELECT id FROM companies WHERE user_id=?',[u]))[0].id;
const tokens=t=>(t||'').toLowerCase().split(',').map(x=>x.trim()).filter(Boolean);

// ===== 1. Register / Login =====
app.post('/api/register',h(async(req,res)=>{const{email,password,role,name}=req.body;
 if(!/^\S+@\S+\.\S+$/.test(email||''))return bad(res,'Valid email dao');
 if(!name||!password||password.length<6||!['student','company'].includes(role))return bad(res,'Invalid input (password min 6)');
 const u=await q('INSERT INTO users(email,password_hash,role) VALUES(?,?,?)',[email,await bcrypt.hash(password,10),role]);
 if(role==='student')await q('INSERT INTO students(user_id,full_name) VALUES(?,?)',[u.insertId,name]);else await q('INSERT INTO companies(user_id,name) VALUES(?,?)',[u.insertId,name]);
 res.json({ok:true})}));
app.post('/api/login',h(async(req,res)=>{const[u]=await q('SELECT * FROM users WHERE email=?',[req.body.email]);
 if(!u||!await bcrypt.compare(req.body.password||'',u.password_hash))return bad(res,'Wrong email or password',401);
 res.json({token:jwt.sign({id:u.id,role:u.role},S,{expiresIn:'1d'}),role:u.role})}));

// ===== 2. Student =====
app.get('/api/student/profile',auth('student'),h(async(req,res)=>res.json((await q('SELECT full_name,university,department,phone,skills FROM students WHERE user_id=?',[req.u.id]))[0])));
// CV upload korle CV er text pore internship er skill gulor sathe milay (auto skill detect)
async function skillsFromCV(file){
 try{
  const text=(await require('pdf-parse')(fs.readFileSync(file))).text.toLowerCase();
  const vocab=new Set((await q('SELECT skills FROM internships')).flatMap(r=>tokens(r.skills)));
  return [...vocab].filter(k=>new RegExp('(^|[^a-z0-9])'+k.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'([^a-z0-9]|$)').test(text));
 }catch{return []}
}
app.post('/api/student/profile',auth('student'),up.single('cv'),h(async(req,res)=>{const s=await sid(req.u.id);
 let skills=tokens(req.body.skills);
 if(req.file){
  await q('INSERT INTO resumes(student_id,file_name,file_path) VALUES(?,?,?)',[s,req.file.originalname,req.file.filename]);
  skills=[...new Set([...skills,...await skillsFromCV(req.file.path)])];
 }
 await q('UPDATE students SET skills=? WHERE id=?',[skills.join(', '),s]);
 res.json({ok:true,skills})}));
app.get('/api/my/resumes',auth('student'),h(async(req,res)=>res.json(await q('SELECT id,file_name,uploaded_at FROM resumes WHERE student_id=? ORDER BY id DESC',[await sid(req.u.id)]))));
app.get('/api/internships',h(async(req,res)=>{const s='%'+(req.query.search||'')+'%';
 res.json(await q("SELECT i.*,c.name company FROM internships i JOIN companies c ON c.id=i.company_id WHERE (i.title LIKE ? OR c.name LIKE ? OR IFNULL(i.skills,'') LIKE ?) AND IFNULL(i.location,'') LIKE ? ORDER BY i.id DESC",[s,s,s,'%'+(req.query.location||'')+'%']))}));
// CV upload kora + skill dewa thakle skill onujayi internship dekhabe
app.get('/api/recommended',auth('student'),h(async(req,res)=>{const s=await sid(req.u.id);
 const[st]=await q('SELECT skills FROM students WHERE id=?',[s]);const[cv]=await q('SELECT id FROM resumes WHERE student_id=? LIMIT 1',[s]);
 const mine=tokens(st.skills);if(!cv||!mine.length)return res.json([]);
 const list=await q('SELECT i.*,c.name company FROM internships i JOIN companies c ON c.id=i.company_id WHERE i.deadline IS NULL OR i.deadline>=CURDATE()');
 list.forEach(i=>{i.match=tokens(i.skills).filter(n=>mine.some(m=>n.includes(m)||m.includes(n))).length});
 res.json(list.filter(i=>i.match>0).sort((a,b)=>b.match-a.match))}));
app.post('/api/apply/:id',auth('student'),h(async(req,res)=>{const s=await sid(req.u.id),{resume_id,note}=req.body;
 const[r]=resume_id?await q('SELECT id FROM resumes WHERE id=? AND student_id=?',[resume_id,s]):await q('SELECT id FROM resumes WHERE student_id=? ORDER BY id DESC LIMIT 1',[s]);
 if(!r)return bad(res,'Age CV upload koro');
 const[i]=await q('SELECT deadline<CURDATE() closed FROM internships WHERE id=?',[req.params.id]);
 if(!i)return bad(res,'Internship not found',404);if(i.closed)return bad(res,'Deadline sesh hoye geche');
 const[n]=await q("SELECT count(*) n FROM applications WHERE student_id=? AND status IN('pending','shortlisted','accepted')",[s]);
 if(n.n>=3)return bad(res,'Maximum 3 ta application. Ekta Withdraw kore abar try koro');
 await q('INSERT INTO applications(student_id,internship_id,resume_id,note) VALUES(?,?,?,?)',[s,req.params.id,r.id,note||null]);res.json({ok:true})}));
app.get('/api/my/applications',auth('student'),h(async(req,res)=>res.json(await q('SELECT a.id,a.status,a.applied_at,a.note,i.title,c.name company FROM applications a JOIN internships i ON i.id=a.internship_id JOIN companies c ON c.id=i.company_id WHERE a.student_id=? ORDER BY a.id DESC',[await sid(req.u.id)]))));
// Edit (note / CV bodlano) ar Withdraw
app.put('/api/my/applications/:id',auth('student'),h(async(req,res)=>{const s=await sid(req.u.id),{resume_id,note}=req.body;
 if(resume_id&&!(await q('SELECT 1 FROM resumes WHERE id=? AND student_id=?',[resume_id,s])).length)return bad(res,'Invalid CV');
 await q("UPDATE applications SET note=?,resume_id=IFNULL(?,resume_id) WHERE id=? AND student_id=? AND status IN('pending','shortlisted')",[note||null,resume_id||null,req.params.id,s]);res.json({ok:true})}));
app.delete('/api/my/applications/:id',auth('student'),h(async(req,res)=>{
 await q("DELETE FROM applications WHERE id=? AND student_id=? AND status IN('pending','shortlisted')",[req.params.id,await sid(req.u.id)]);res.json({ok:true})}));

// ===== 3. Company =====
app.get('/api/company/profile',auth('company'),h(async(req,res)=>res.json((await q('SELECT name,website,description FROM companies WHERE user_id=?',[req.u.id]))[0])));
app.put('/api/company/profile',auth('company'),h(async(req,res)=>{const{name,website,description}=req.body;if(!name)return bad(res,'Name required');
 await q('UPDATE companies SET name=?,website=?,description=? WHERE user_id=?',[name,website,description,req.u.id]);res.json({ok:true})}));
app.get('/api/my/internships',auth('company'),h(async(req,res)=>res.json(await q('SELECT * FROM internships WHERE company_id=? ORDER BY id DESC',[await cid(req.u.id)]))));
app.post('/api/internships',auth('company'),h(async(req,res)=>{const b=req.body;if(!b.title)return bad(res,'Title required');
 await q('INSERT INTO internships(company_id,title,description,location,skills,vacancies,deadline) VALUES(?,?,?,?,?,?,?)',[await cid(req.u.id),b.title,b.description,b.location,b.skills,Math.max(+b.vacancies||1,1),b.deadline||null]);res.json({ok:true})}));
app.put('/api/internships/:id',auth('company'),h(async(req,res)=>{const b=req.body;
 await q('UPDATE internships SET title=?,description=?,location=?,skills=?,vacancies=?,deadline=? WHERE id=? AND company_id=?',[b.title,b.description,b.location,b.skills,Math.max(+b.vacancies||1,1),b.deadline||null,req.params.id,await cid(req.u.id)]);res.json({ok:true})}));
app.delete('/api/internships/:id',auth('company','admin'),h(async(req,res)=>{
 if(req.u.role==='admin')await q('DELETE FROM internships WHERE id=?',[req.params.id]);else await q('DELETE FROM internships WHERE id=? AND company_id=?',[req.params.id,await cid(req.u.id)]);res.json({ok:true})}));
// Kon internship e koyta application, koyta CV, koyjon selected
app.get('/api/company/summary',auth('company'),h(async(req,res)=>res.json(await q("SELECT i.id,i.title,i.vacancies,COUNT(a.id) applicants,COUNT(a.resume_id) cvs,IFNULL(SUM(a.status='accepted'),0) accepted FROM internships i LEFT JOIN applications a ON a.internship_id=i.id WHERE i.company_id=? GROUP BY i.id ORDER BY i.id DESC",[await cid(req.u.id)]))));
app.get('/api/company/applications',auth('company'),h(async(req,res)=>res.json(await q('SELECT a.id,a.status,a.applied_at,a.note,s.full_name,s.skills,u.email,i.title,r.file_path FROM applications a JOIN students s ON s.id=a.student_id JOIN users u ON u.id=s.user_id JOIN internships i ON i.id=a.internship_id LEFT JOIN resumes r ON r.id=a.resume_id WHERE i.company_id=? ORDER BY i.id DESC,a.id DESC',[await cid(req.u.id)]))));
app.patch('/api/applications/:id',auth('company'),h(async(req,res)=>{const st=req.body.status;if(!['shortlisted','accepted','rejected'].includes(st))return bad(res,'Bad status');
 const[r]=await q('SELECT a.id,a.status,a.internship_id,s.user_id FROM applications a JOIN internships i ON i.id=a.internship_id JOIN students s ON s.id=a.student_id WHERE a.id=? AND i.company_id=?',[req.params.id,await cid(req.u.id)]);
 if(!r)return bad(res,'Not found',404);
 if(st==='accepted'&&r.status!=='accepted'){ // vacancy er beshi select kora jabe na
  const[v]=await q("SELECT vacancies,(SELECT count(*) FROM applications WHERE internship_id=? AND status='accepted') acc FROM internships WHERE id=?",[r.internship_id,r.internship_id]);
  if(v.acc>=v.vacancies)return bad(res,'Shob vacancy fill hoye geche ('+v.vacancies+' jon)')}
 await q('UPDATE applications SET status=? WHERE id=?',[st,r.id]);
 await q('INSERT INTO notifications(user_id,message) VALUES(?,?)',[r.user_id,'Your application was '+st]);res.json({ok:true})}));
app.get('/api/cv/:f',auth('company','admin'),(req,res)=>{
  res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition','inline');
  res.sendFile(path.resolve('uploads',path.basename(req.params.f)));
});
app.get('/api/notifications',auth(),h(async(req,res)=>res.json(await q('SELECT * FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 20',[req.u.id]))));

// ===== 4. Admin =====
app.get('/api/admin/stats',auth('admin'),h(async(req,res)=>res.json((await q("SELECT (SELECT count(*) FROM students) students,(SELECT count(*) FROM companies) companies,(SELECT count(*) FROM internships) internships,(SELECT count(*) FROM applications) applications,(SELECT count(*) FROM applications WHERE status='accepted') selected"))[0])));
app.get('/api/admin/users',auth('admin'),h(async(req,res)=>res.json(await q('SELECT id,email,role,created_at FROM users ORDER BY id'))));
app.get('/api/admin/internships',auth('admin'),h(async(req,res)=>res.json(await q('SELECT i.id,i.title,i.vacancies,i.deadline,c.name company,(SELECT count(*) FROM applications WHERE internship_id=i.id) applicants FROM internships i JOIN companies c ON c.id=i.company_id ORDER BY i.id DESC'))));
app.get('/api/admin/applications',auth('admin'),h(async(req,res)=>res.json(await q('SELECT a.id,a.status,a.applied_at,s.full_name student,i.title,c.name company,r.file_path FROM applications a JOIN students s ON s.id=a.student_id JOIN internships i ON i.id=a.internship_id JOIN companies c ON c.id=i.company_id LEFT JOIN resumes r ON r.id=a.resume_id ORDER BY a.id DESC'))));
app.delete('/api/admin/users/:id',auth('admin'),h(async(req,res)=>{await q("DELETE FROM users WHERE id=? AND role<>'admin'",[req.params.id]);res.json({ok:true})}));

// ===== Start: database, table, notun column, admin, demo data =====
async function addCol(t,c,def){
 if(!(await q('SELECT 1 FROM information_schema.columns WHERE table_schema=? AND table_name=? AND column_name=?',[DB,t,c])).length)await q(`ALTER TABLE ${t} ADD COLUMN ${c} ${def}`)}
const DEMO=[
 ['Frontend Developer Intern','HTML, CSS, JavaScript diye company website er UI banano.','Dhaka','html,css,javascript,react'],
 ['Node.js Backend Intern','Express API ar MySQL database niye kaj.','Dhaka','node,express,mysql,javascript'],
 ['Graphic Design Intern','Social media post, banner ar logo design.','Remote','photoshop,illustrator,design,canva'],
 ['Digital Marketing Intern','Facebook ad, SEO ar content planning.','Rangpur','seo,facebook ads,marketing,content'],
 ['UI/UX Design Intern','Figma diye wireframe ar prototype toiri.','Dhaka','figma,ui,ux,design'],
 ['Database Administrator Intern','Database design, backup ar query optimization.','Chattogram','mysql,sql,database,backup'],
 ['QA Testing Intern','Website test case likha ar bug report kora.','Dhaka','testing,bug,qa,documentation'],
 ['Content Writing Intern','Blog ar website content lekha (Bangla/English).','Remote','writing,content,seo,bangla'],
 ['Flutter App Developer Intern','Mobile app er screen ar API integration.','Sylhet','flutter,dart,api,mobile'],
 ['IT Support Intern','Hardware, network ar software support.','Rangpur','hardware,network,windows,troubleshooting']];
(async()=>{try{
 const c=await mysql.createConnection({...cfg,multipleStatements:true});
 await c.query('CREATE DATABASE IF NOT EXISTS `'+DB+'`');await c.query('USE `'+DB+'`');
 await c.query(fs.readFileSync(path.join(__dirname,'database/schema.sql'),'utf8'));await c.end();
 pool=mysql.createPool({...cfg,database:DB,dateStrings:true});
 await addCol('students','skills','VARCHAR(255)');await addCol('internships','skills','VARCHAR(255)');
 await addCol('internships','vacancies','INT DEFAULT 1');await addCol('applications','note','TEXT');
 const e=env.ADMIN_EMAIL||'admin@careertrack.com';
 if(!(await q('SELECT 1 FROM users WHERE email=?',[e])).length)await q("INSERT INTO users(email,password_hash,role) VALUES(?,?,'admin')",[e,await bcrypt.hash(env.ADMIN_PASSWORD||'admin123',10)]);
 if(!(await q("SELECT 1 FROM users WHERE email='demo.company@careertrack.com'")).length){
  const u=await q("INSERT INTO users(email,password_hash,role) VALUES('demo.company@careertrack.com',?,'company')",[await bcrypt.hash('demo123',10)]);
  const co=await q('INSERT INTO companies(user_id,name,website,description) VALUES(?,?,?,?)',[u.insertId,'TechNova Ltd','https://technova.example','Software and IT services company']);
  for(const[t,d,l,k] of DEMO)await q('INSERT INTO internships(company_id,title,description,location,skills,vacancies,deadline) VALUES(?,?,?,?,?,2,DATE_ADD(CURDATE(),INTERVAL 30 DAY))',[co.insertId,t,d,l,k]);
 }
 for(const[t,,,k] of DEMO)await q("UPDATE internships SET skills=? WHERE title=? AND (skills IS NULL OR skills='')",[k,t]);
 app.listen(env.PORT||3000,()=>console.log('CareerTrack running -> http://localhost:'+(env.PORT||3000)));
 }catch(e){console.error('\nDATABASE ERROR: '+(e.message||e.code||String(e))+'\ncode='+e.code+' errno='+e.errno+'\nTrying: host='+cfg.host+' port='+cfg.port+' user='+cfg.user+' db='+DB+' passwordSet='+!!cfg.password+'\nCheck DB_HOST/DB_PORT/DB_USER/DB_PASSWORD/DB_NAME variables (XAMPP: start MySQL).');process.exit(1)}})();
