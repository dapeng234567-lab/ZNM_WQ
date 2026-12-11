const headers={'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl=s=>{try{const u=new URL(s);return ['https:','http:'].includes(u.protocol)?u.href:null}catch{return null}};
export default {async fetch(req,env){
const u=new URL(req.url);
try{
if(u.pathname==='/health')return json({ok:true});
if(u.pathname.startsWith('/api/admin')){
if(!env.ADMIN_TOKEN||req.headers.get('authorization')!=='Bearer '+env.ADMIN_TOKEN)return json({error:'Unauthorized'},401);
if(req.method==='GET')return json({categories:(await env.DB.prepare('SELECT * FROM categories ORDER BY position,name').all()).results,resources:(await env.DB.prepare('SELECT * FROM resources ORDER BY position,title').all()).results});
if(req.method!=='POST')return json({error:'Method not allowed'},405);
const b=await req.json();
if(b.action==='category'){
if(typeof b.name!=='string'||!b.name.trim()||b.name.length>100)return json({error:'Invalid name'},400);
await env.DB.prepare('INSERT INTO categories(id,name,position) VALUES(?,?,?)').bind(crypto.randomUUID(),b.name.trim(),0).run();
}else if(b.action==='resource'){
if(typeof b.title!=='string'||!b.title.trim()||b.title.length>200||!['link','task','document','media','tool'].includes(b.kind))return json({error:'Invalid resource'},400);
const link=b.url?safeUrl(b.url):null;if(b.url&&!link)return json({error:'Invalid URL'},400);
await env.DB.prepare('INSERT INTO resources(id,category_id,title,description,url,kind,position,published) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET category_id=excluded.category_id,title=excluded.title,description=excluded.description,url=excluded.url,kind=excluded.kind,position=excluded.position,published=excluded.published,updated_at=CURRENT_TIMESTAMP').bind(b.id||crypto.randomUUID(),b.category_id,b.title.trim(),String(b.description||'').slice(0,4000),link,b.kind,Number.isInteger(b.position)?b.position:0,b.published?1:0).run();
}else if(b.action==='delete-resource'){await env.DB.prepare('DELETE FROM resources WHERE id=?').bind(b.id).run();}
else return json({error:'Unknown action'},400);
return json({ok:true});
}
if(req.method!=='GET')return json({error:'Method not allowed'},405);
if(u.pathname!=='/')return json({error:'Not found'},404);
const cats=(await env.DB.prepare('SELECT * FROM categories ORDER BY position,name').all()).results;
const selected=u.searchParams.get('category')??cats[0]?.id??'all';
const rows=(await env.DB.prepare('SELECT * FROM resources WHERE published=1 AND (?=\'all\' OR category_id=?) ORDER BY position,title').bind(selected,selected).all()).results;
const nav=[...cats,{id:'all',name:'全部'}].map(c=>'<a class="'+(selected===c.id?'active':'')+'" href="/?category='+encodeURIComponent(c.id)+'">'+esc(c.name)+'</a>').join('');
const cards=rows.map(r=>'<article><small>'+esc(r.kind)+'</small><h2>'+esc(r.title)+'</h2><p>'+esc(r.description)+'</p>'+(safeUrl(r.url)?'<a target="_blank" rel="noopener noreferrer" href="'+esc(safeUrl(r.url))+'">打开资源</a>':'')+'</article>').join('');
return new Response('<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ZNM_WQ</title><style>*{box-sizing:border-box}body{margin:0;background:#f5f6f6;color:#222;font:15px system-ui,sans-serif;display:flex;min-height:100vh}aside{width:230px;background:#fff;border-right:1px solid #ddd;padding:28px;flex-shrink:0}strong{font-size:26px}em{color:#19845c;font-style:normal}nav{margin-top:30px}nav a{display:block;padding:12px;color:#444;text-decoration:none;border-radius:7px}nav a.active{background:#e6f4ed;color:#16754f}main{padding:36px;flex:1}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:18px}article{background:white;border:1px solid #ddd;border-radius:12px;padding:22px;overflow-wrap:anywhere}h2{font-size:19px}small{color:#777}a{color:#16754f}@media(max-width:650px){body{display:block}aside{width:100%}nav{display:flex;overflow:auto}main{padding:20px}}</style><aside><strong>ZNM_<em>WQ</em></strong><nav>'+nav+'</nav></aside><main><h1>资源门户</h1><div class="grid">'+(cards||'<p>暂无已发布资源</p>')+'</div></main></html>',{headers:{'content-type':'text/html; charset=utf-8','content-security-policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",'x-content-type-options':'nosniff','cache-control':'no-store'}});
}catch(e){return json({error:'Request failed'},500)}
}};
