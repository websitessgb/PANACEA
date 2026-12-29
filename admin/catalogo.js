(() => {
'use strict';
const $ = id => document.getElementById(id);
const clone = value => JSON.parse(JSON.stringify(value));
let original = typeof PRODUCTS !== 'undefined' && Array.isArray(PRODUCTS) ? clone(PRODUCTS) : [];
let products = clone(original);
let selected = new Set();
let imageFiles = new Map();
let dirtyFields = new Set();
let deletedImagePaths = new Set();
const imageVersion = Date.now();

const moneyFmt = n => new Intl.NumberFormat('es-CU',{maximumFractionDigits:2}).format(Number(n)||0);
const categoryName = c => ({'reposteria-panaderia':'Repostería y Panadería',aseo:'Aseo y Limpieza',ferreteria:'Ferretería','ofertas-pallet':'Ofertas por pallet',otros:'Otros'}[c]||c);
const escapeHtml = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const markDirty = (id,field) => dirtyFields.add(`${id}:${field}`);
function notify(message,error=false){const box=$('messageBox');box.textContent=message;box.hidden=false;box.classList.toggle('error',error);box.scrollIntoView({behavior:'smooth',block:'nearest'});}
function visibleProducts(){const q=$('searchProducts').value.trim().toLowerCase(),cat=$('categoryFilter').value,av=$('availabilityFilter').value;return products.filter(p=>(!q||`${p.name} ${p.id}`.toLowerCase().includes(q))&&(!cat||p.category===cat)&&(!av||p.availability===av));}
function render(){
 $('productCount').textContent=products.length;
 $('selectedCount').textContent=selected.size;
 $('changeSummary').textContent=(dirtyFields.size||imageFiles.size||deletedImagePaths.size)?`${dirtyFields.size} cambio(s) de datos · ${imageFiles.size} imagen(es) · ${deletedImagePaths.size} archivo(s) de imagen por eliminar`:'Sin cambios pendientes.';
 $('publishBtn').disabled=!dirtyFields.size&&!imageFiles.size&&!deletedImagePaths.size;
 $('productsBody').innerHTML=visibleProducts().map(p=>`<tr data-id="${escapeHtml(p.id)}">
 <td><input type="checkbox" data-select="${escapeHtml(p.id)}" ${selected.has(p.id)?'checked':''}></td>
 <td><div class="cm-product"><img src="../${escapeHtml(p.image)}?v=${imageVersion}" alt="" onerror="this.style.opacity='.25'"><div><strong>${escapeHtml(p.name)}</strong><small>${escapeHtml(categoryName(p.category))} · ${escapeHtml(p.presentation)}<br>ID: ${escapeHtml(p.id)}</small></div></div></td>
 <td><input type="number" min="0" step="any" data-field="price" value="${p.price??''}" aria-label="Precio de ${escapeHtml(p.name)}"></td>
 <td><select data-field="currency"><option value="CUP" ${p.currency==='CUP'?'selected':''}>CUP</option><option value="USD" ${p.currency==='USD'?'selected':''}>USD</option></select></td>
 <td><select data-field="availability"><option value="unlimited" ${p.availability==='unlimited'?'selected':''}>Disponible</option><option value="limited" ${p.availability==='limited'?'selected':''}>Limitado</option><option value="out" ${p.availability==='out'?'selected':''}>Agotado</option></select>${p.availability==='limited'?`<label class="cm-stock">Quedan<input type="number" min="1" step="1" data-field="stock" value="${p.stock??''}" aria-label="Cantidad disponible de ${escapeHtml(p.name)}"></label>`:''}</td>
 <td class="cm-image-cell"><label>📷 Reemplazar imagen<input type="file" accept="image/jpeg,image/png,image/webp" data-image="${escapeHtml(p.id)}"></label><small>${escapeHtml(imageFiles.has(p.id)?imageFiles.get(p.id).name:p.image)}</small></td>
 <td><button type="button" class="cm-delete-btn" data-delete="${escapeHtml(p.id)}">Eliminar</button></td></tr>`).join('')||'<tr><td colspan="7" class="cm-loading">No hay productos que coincidan.</td></tr>';
}
function updateField(id,field,value){const p=products.find(x=>x.id===id);if(!p)return;p[field]=field==='price'?(value===''||!(Number(value)>=0)?null:Number(value)):field==='stock'?(Number(value)>0?Math.floor(Number(value)):null):value;markDirty(id,field);if(field==='availability'){p.stock=value==='out'?0:null;markDirty(id,'stock');render();return;}renderSummaryOnly();}
function renderSummaryOnly(){$('selectedCount').textContent=selected.size;$('changeSummary').textContent=`${dirtyFields.size} cambio(s) de datos · ${imageFiles.size} imagen(es) · ${deletedImagePaths.size} imagen(es) por eliminar`;$('publishBtn').disabled=!dirtyFields.size&&!imageFiles.size&&!deletedImagePaths.size;}
$('productsBody').addEventListener('click',e=>{const btn=e.target.closest('[data-delete]');if(!btn)return;const id=btn.dataset.delete,p=products.find(x=>x.id===id);if(!p)return;if(!confirm(`¿Eliminar "${p.name}" del catálogo? Esta acción se aplicará a la página cuando publiques los cambios.`))return;products=products.filter(x=>x.id!==id);selected.delete(id);imageFiles.delete(id);const published=original.find(x=>x.id===id);if(published?.image)deletedImagePaths.add(published.image);dirtyFields.add(`${id}:deleted`);render();notify(`Producto "${p.name}" marcado para eliminar. Publica los cambios para retirarlo de la tienda.`);});
$('productsBody').addEventListener('change',async e=>{
 const select=e.target.closest('[data-select]');if(select){select.checked?selected.add(select.dataset.select):selected.delete(select.dataset.select);renderSummaryOnly();return;}
 const field=e.target.dataset.field;if(field){const row=e.target.closest('tr');updateField(row.dataset.id,field,e.target.value);return;}
 const fileInput=e.target.closest('[data-image]');if(fileInput&&fileInput.files[0]){const id=fileInput.dataset.image;let file=fileInput.files[0];if(!/^image\/(jpeg|png|webp)$/.test(file.type)){notify('Formato no permitido. Usa JPG, PNG o WEBP.',true);return;}if(file.size>8*1024*1024){notify('La imagen supera 8 MB. Reduce su tamaño antes de subirla.',true);return;}file=await shrinkImage(file);const p=products.find(x=>x.id===id),ext=imageExtension(file);if(!p)return;imageFiles.set(id,file);p.image=`assets/products/${p.category}/${p.id}.${ext}`;markDirty(id,'image');render();notify(`Imagen preparada para ${p.name}. Recuerda publicar los cambios.`);}
});
$('productsBody').addEventListener('input',e=>{const field=e.target.dataset.field;if(field==='price'||field==='stock'){const row=e.target.closest('tr');updateField(row.dataset.id,field,e.target.value);}});
$('searchProducts').addEventListener('input',render);$('categoryFilter').addEventListener('change',render);$('availabilityFilter').addEventListener('change',render);
$('selectAll').addEventListener('change',e=>{visibleProducts().forEach(p=>e.target.checked?selected.add(p.id):selected.delete(p.id));render();});
$('clearSelectionBtn').addEventListener('click',()=>{selected.clear();$('selectAll').checked=false;render();});
$('applyBulkBtn').addEventListener('click',()=>{const amount=Number($('bulkAmount').value);if(!selected.size)return notify('Selecciona primero los productos que deseas modificar.',true);if(!Number.isFinite(amount))return notify('Introduce un valor válido.',true);const op=$('bulkOperation').value;products.forEach(p=>{if(!selected.has(p.id)||p.price===null)return;p.price=op==='percent'?Math.max(0,Math.round(p.price*(1+amount/100)*100)/100):Math.max(0,Math.round((p.price+amount)*100)/100);markDirty(p.id,'price');});render();notify(`Se ajustaron los precios de ${selected.size} productos. Revisa los importes antes de publicar.`);});
function slugify(value){return value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,60);}
// Reduce la foto a 900 px y la guarda en WebP para que la tienda cargue rápido. Si el navegador no puede, sube la original.
async function shrinkImage(file){
 try{
  const bitmap=await createImageBitmap(file),scale=Math.min(1,900/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
  canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.82));
  if(!blob||blob.type!=='image/webp'||blob.size>=file.size)return file;
  return new File([blob],file.name.replace(/\.[^.]+$/,'')+'.webp',{type:'image/webp'});
 }catch{return file;}
}
function imageExtension(file){return file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';}
$('newAvailability').addEventListener('change',e=>{$('newStockField').hidden=e.target.value!=='limited';});
$('addProductBtn').addEventListener('click',async()=>{
 const name=$('newName').value.trim(),idRaw=$('newId').value.trim(),category=$('newCategory').value,presentation=$('newPresentation').value.trim(),price=Number($('newPrice').value),currency=$('newCurrency').value,priceLabel=$('newPriceLabel').value.trim(),availability=$('newAvailability').value,description=$('newDescription').value.trim();let file=$('newImage').files[0];
 if(!name||!presentation||$('newPrice').value===''||!Number.isFinite(price)||price<0)return notify('Completa el nombre, la presentación y un precio válido (puede ser 0).',true);
 const newStock=Math.floor(Number($('newStock').value));if(availability==='limited'&&!(newStock>0))return notify('Indica la cantidad disponible (1 o más) para existencias limitadas.',true);
 if(!file)return notify('Selecciona una fotografía para el nuevo producto.',true);
 if(!/^image\/(jpeg|png|webp)$/.test(file.type))return notify('Formato no permitido. Usa JPG, PNG o WEBP.',true);
 if(file.size>8*1024*1024)return notify('La imagen supera 8 MB. Reduce su tamaño antes de añadirla.',true);
 const id=slugify(idRaw||name);if(!id)return notify('No se pudo generar un ID válido. Introduce uno manualmente.',true);
 if(products.some(p=>p.id.toLowerCase()===id.toLowerCase()))return notify(`Ya existe un producto con el ID \"${id}\". Usa otro identificador.`,true);
 $('addProductBtn').disabled=true;file=await shrinkImage(file);$('addProductBtn').disabled=false;
 const ext=imageExtension(file),imagePath=`assets/products/${category}/${id}.${ext}`;
 products.push({id,name,category,presentation,price,currency,priceLabel:priceLabel||'por unidad',availability,stock:availability==='out'?0:availability==='limited'?newStock:null,image:imagePath,description});
 imageFiles.set(id,file);dirtyFields.add(`${id}:new`);render();
 ['newName','newId','newPresentation','newPrice','newPriceLabel','newDescription','newStock'].forEach(k=>$(k).value='');$('newStockField').hidden=true;$('newAvailability').value='unlimited';$('newCurrency').value='CUP';$('newImage').value='';
 notify(`Producto \"${name}\" añadido al catálogo. Recuerda publicar para que aparezca en la tienda.`);
});

function csvCell(v){const s=String(v??'');return /[",\n;]/.test(s)?`"${s.replace(/"/g,'""')}"`:s;}
$('exportCsvBtn').addEventListener('click',()=>{const headers=['id','name','category','presentation','price','currency','priceLabel','availability','stock','image','description'];const csv=[headers.join(';'),...products.map(p=>headers.map(h=>csvCell(p[h])).join(';'))].join('\r\n');download(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}),'panacea_catalogo.csv');});
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
// Excel en español separa con ; y usa la coma para los decimales: el separador se deduce de la primera línea.
function parseCsv(text){
 const head=text.split('\n',1)[0],sep=[';','\t',','].map(c=>({c,n:head.split(c).length})).sort((a,b)=>b.n-a.n)[0].c;
 const rows=[];let row=[],cell='',quoted=false;
 for(let i=0;i<text.length;i++){const c=text[i],next=text[i+1];if(quoted){if(c==='"'&&next==='"'){cell+='"';i++;}else if(c==='"')quoted=false;else cell+=c;}else if(c==='"'&&cell==='')quoted=true;else if(c===sep){row.push(cell);cell='';}else if(c==='\n'){row.push(cell.replace(/\r$/,''));rows.push(row);row=[];cell='';}else cell+=c;}
 if(cell.length||row.length){row.push(cell.replace(/\r$/,''));rows.push(row);}
 return rows.filter(r=>r.some(x=>x.trim()));
}
// Excel puede guardar el CSV sin UTF-8; en ese caso se lee como Windows para no romper las tildes.
async function readText(file){const bytes=await file.arrayBuffer();try{return new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{return new TextDecoder('windows-1252').decode(bytes);}}
// "4090,5" y "4090.5" son decimales; "47.000", "47,000" y "47 000" son miles. Devuelve null si no es un número.
function parsePrice(value){
 const s=value.replace(/[\s\u00a0\u202f]/g,'');
 if(/^\d+$/.test(s)||/^0[.,]\d+$/.test(s))return Number(s.replace(',','.'));
 const m=s.match(/^(\d+|\d{1,3}(?:[.,]\d{3})+)(?:[.,](\d{1,2}))?$/);
 return m?Number(`${m[1].replace(/[.,]/g,'')}.${m[2]||0}`):null;
}
const AVAILABILITY={unlimited:'unlimited',disponible:'unlimited',limited:'limited',limitado:'limited','existencias limitadas':'limited',out:'out',agotado:'out'};
// Comprueba una fila completa antes de aplicarla. Lanza un error con el motivo si algo no es válido.
function readCsvRow(headers,row){
 if(row.slice(headers.length).some(x=>x.trim()))throw Error('tiene más columnas de las esperadas');
 const out={};
 headers.forEach((h,i)=>{
  const v=(row[i]??'').trim();if(!v)return;
  if(h==='price'){out.price=parsePrice(v);if(out.price===null)throw Error(`precio no válido: ${v}`);}
  else if(h==='stock'){if(v==='null')return;if(!/^\d+$/.test(v))throw Error(`cantidad no válida: ${v}`);out.stock=Number(v);}
  else if(h==='currency'){out.currency=v.toUpperCase();if(!['CUP','USD'].includes(out.currency))throw Error(`moneda no válida: ${v}`);}
  else if(h==='availability'){out.availability=AVAILABILITY[v.toLowerCase()];if(!out.availability)throw Error(`disponibilidad no válida: ${v}`);}
  else if(['name','presentation','priceLabel','description'].includes(h))out[h]=v;
 });
 return out;
}
$('importCsvInput').addEventListener('change',async e=>{
 const file=e.target.files[0];if(!file)return;
 try{
  const rows=parseCsv((await readText(file)).replace(/^\ufeff/,'')),headers=(rows.shift()||[]).map(x=>x.trim()),idx=headers.indexOf('id');
  if(idx<0)throw Error('El CSV debe incluir una columna id.');
  let updated=0;const skipped=[];
  for(const row of rows){
   const id=(row[idx]||'').trim(),p=products.find(x=>x.id===id);
   if(!p){skipped.push(`${id||'fila sin id'} (no está en el catálogo)`);continue;}
   let values;try{values=readCsvRow(headers,row);}catch(err){skipped.push(`${p.name} (${err.message})`);continue;}
   const next={...p,...values};
   if(next.availability==='out')next.stock=0;if(next.availability==='unlimited')next.stock=null;
   const changed=Object.keys(next).filter(k=>next[k]!==p[k]);if(!changed.length)continue;
   changed.forEach(k=>{p[k]=next[k];markDirty(id,k);});updated++;
  }
  render();
  notify(`Importación terminada: ${updated} producto(s) con cambios. Revisa la tabla antes de publicar.${skipped.length?` No se importaron ${skipped.length}: ${skipped.join('; ')}.`:''}`,skipped.length>0);
 }catch(err){notify(`No se pudo importar el CSV: ${err.message}`,true);}
 e.target.value='';
});
window.addEventListener('beforeunload',e=>{if(dirtyFields.size||imageFiles.size||deletedImagePaths.size){e.preventDefault();e.returnValue='';}});
function b64(file){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]);r.onerror=reject;r.readAsDataURL(file);});}
async function api(url,token,options={}){const res=await fetch(`https://api.github.com${url}`,{...options,headers:{Authorization:`Bearer ${token}`,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28',...(options.headers||{})}});const data=await res.json().catch(()=>({}));if(!res.ok)throw Error(data.message||`GitHub respondió ${res.status}`);return data;}
function serializeProducts(list){return 'const PRODUCTS = '+JSON.stringify(list,null,2)+';\n';}
async function fetchPublishedProducts(owner,name,sha,token){
 const file=await api(`/repos/${owner}/${name}/contents/products.js?ref=${sha}`,token);
 const text=new TextDecoder().decode(Uint8Array.from(atob(file.content.replace(/\s/g,'')),c=>c.charCodeAt(0)));
 return JSON.parse(text.slice(text.indexOf('['),text.lastIndexOf(']')+1));
}
// Aplica solo lo editado en esta pantalla sobre el último catálogo publicado, para no pisar cambios más recientes.
function mergeChanges(latest){
 let merged=clone(latest);
 const changes=[...dirtyFields].map(x=>{const i=x.lastIndexOf(':');return {id:x.slice(0,i),field:x.slice(i+1)};});
 changes.filter(c=>c.field==='deleted').forEach(c=>{merged=merged.filter(p=>p.id!==c.id);});
 const added=new Set(changes.filter(c=>c.field==='new').map(c=>c.id));
 for(const id of added){const mine=products.find(p=>p.id===id);if(!mine)continue;if(merged.some(p=>p.id===id))throw Error(`Ya se publicó otro producto con el ID "${id}". Recarga la página`);merged.push(clone(mine));}
 for(const {id,field} of changes){
  if(field==='deleted'||field==='new'||added.has(id))continue;
  const mine=products.find(p=>p.id===id);if(!mine)continue;
  const target=merged.find(p=>p.id===id);if(!target)throw Error(`El producto "${mine.name}" ya no está en el catálogo publicado. Recarga la página`);
  target[field]=mine[field];
 }
 return merged;
}
$('publishBtn').addEventListener('click',async()=>{
 const token=$('githubToken').value.trim(),repo=$('repoName').value.trim(),branch=$('branchName').value.trim();
 if(!dirtyFields.size&&!imageFiles.size&&!deletedImagePaths.size)return;
 if(!token)return notify('Introduce tu token de GitHub para publicar. El token no se guardará.',true);
 if(!/^[\w.-]+\/[\w.-]+$/.test(repo)||!branch)return notify('Comprueba el nombre del repositorio y la rama.',true);
 const sinCantidad=products.find(p=>p.availability==='limited'&&!(Number(p.stock)>0)&&[...dirtyFields].some(x=>x.startsWith(`${p.id}:`)));
 if(sinCantidad)return notify(`Indica cuántas unidades quedan de "${sinCantidad.name}" antes de publicar.`,true);
 const sinPrecio=products.find(p=>p.price===null||!Number.isFinite(p.price));
 if(sinPrecio)return notify(`Escribe el precio de "${sinPrecio.name}" antes de publicar.`,true);
 const deleted=[...dirtyFields].filter(x=>x.endsWith(':deleted')).length;
 const summary=`Se publicará el catálogo con ${products.length} productos.\nCambios de datos: ${dirtyFields.size}.\nProductos nuevos: ${[...dirtyFields].filter(x=>x.endsWith(':new')).length}.\nProductos eliminados: ${deleted}.\nImágenes nuevas/reemplazadas: ${imageFiles.size}.\nImágenes que se eliminarán del repositorio: ${deletedImagePaths.size}.\n\n¿Deseas continuar?`;
 if(!confirm(summary))return;
 const btn=$('publishBtn');btn.disabled=true;btn.textContent='Publicando…';$('connectionStatus').textContent='Conectando…';
 try{
   const [owner,name]=repo.split('/');
   const ref=await api(`/repos/${owner}/${name}/git/ref/heads/${encodeURIComponent(branch)}`,token);
   const parentSha=ref.object.sha;
   const commit=await api(`/repos/${owner}/${name}/git/commits/${parentSha}`,token);
   const treeItems=[];
   const merged=mergeChanges(await fetchPublishedProducts(owner,name,parentSha,token));
   const productBlob=await api(`/repos/${owner}/${name}/git/blobs`,token,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({content:serializeProducts(merged),encoding:'utf-8'})});
   treeItems.push({path:'products.js',mode:'100644',type:'blob',sha:productBlob.sha});
   for(const [id,file] of imageFiles){const p=products.find(x=>x.id===id);if(!p)continue;const blob=await api(`/repos/${owner}/${name}/git/blobs`,token,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({content:await b64(file),encoding:'base64'})});treeItems.push({path:p.image,mode:'100644',type:'blob',sha:blob.sha});}
   for(const path of deletedImagePaths){if(!treeItems.some(item=>item.path===path)&&!merged.some(p=>p.image===path))treeItems.push({path,mode:'100644',type:'blob',sha:null});}
   const tree=await api(`/repos/${owner}/${name}/git/trees`,token,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({base_tree:commit.tree.sha,tree:treeItems})});
   const newCommit=await api(`/repos/${owner}/${name}/git/commits`,token,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:`Actualización del catálogo PANACEA (${new Date().toLocaleDateString('es-ES')})`,tree:tree.sha,parents:[parentSha]})});
   await api(`/repos/${owner}/${name}/git/refs/heads/${encodeURIComponent(branch)}`,token,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({sha:newCommit.sha,force:false})});
   products=merged;original=clone(products);dirtyFields.clear();imageFiles.clear();deletedImagePaths.clear();selected.clear();$('githubToken').value='';$('connectionStatus').textContent='Publicado ✓';notify('¡Publicación completada! GitHub recibió los cambios. La página se desplegará automáticamente cuando termine GitHub Actions.');render();
 }catch(err){$('connectionStatus').textContent='Error';notify(`No se pudo publicar: ${err.message}. Comprueba el token, los permisos Contents (read/write), el nombre de la rama y que GitHub Actions esté habilitado.`,true);}
 finally{btn.disabled=!dirtyFields.size&&!imageFiles.size&&!deletedImagePaths.size;btn.textContent='✓ Revisar y publicar cambios';}
});
if(!original.length){$('productsBody').innerHTML='<tr><td colspan="6">No se pudo cargar PRODUCTS. Abre esta página desde GitHub Pages o desde un servidor web.</td></tr>';notify('No se pudo leer products.js. Comprueba la ruta o abre esta página desde el sitio publicado.',true);}else render();
})();