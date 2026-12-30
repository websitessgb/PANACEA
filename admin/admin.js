const ADMIN_STORAGE_KEY='panacea-admin-orders';
const BACKUP_META_KEY='panacea-admin-backup-meta';
const BACKUP_SNAPSHOT_KEY='panacea-admin-backup-snapshot';
const WAITING_STORAGE_KEY='panacea-admin-waiting-customers';
const ORDER_SEQ_KEY='panacea-admin-order-seq';

let orders=loadOrders(),
    waitingCustomers=loadWaitingCustomers(),
    activeStatus='all',
    searchTerm='',
    pendingParsedOrder=null,
    pendingFlexibleOrder=null;


/* ==========================================
   FILTRO DE FECHA / CALENDARIO
========================================== */

let dateFilter={
  type:'all',
  date:null,
  week:null,
  year:null,
  month:null
};


/* Mes que se está mostrando en el calendario */

let calendarDate=new Date();


/* ==========================================
   ELEMENTOS
========================================== */

const ordersList=document.getElementById('ordersList'),
emptyOrders=document.getElementById('emptyOrders'),
ordersCount=document.getElementById('ordersCount'),
searchOrders=document.getElementById('searchOrders'),
newOrderDialog=document.getElementById('newOrderDialog'),
importDialog=document.getElementById('importDialog'),
flexibleDialog=document.getElementById('flexibleDialog'),
orderDialog=document.getElementById('orderDialog'),
whatsappMessage=document.getElementById('whatsappMessage'),
flexibleCustomerInput=document.getElementById('flexibleCustomerInput'),
flexiblePhoneInput=document.getElementById('flexiblePhoneInput'),
flexibleProductFields=document.getElementById('flexibleProductFields'),
flexibleNotesInput=document.getElementById('flexibleNotesInput'),
flexibleToqueInput=document.getElementById('flexibleToqueInput'),
flexibleFactorInput=document.getElementById('flexibleFactorInput'),
importPreview=document.getElementById('importPreview'),
flexiblePreview=document.getElementById('flexiblePreview'),
parseError=document.getElementById('parseError'),
flexibleError=document.getElementById('flexibleError'),
saveImportBtn=document.getElementById('saveImportBtn'),
previewImportBtn=document.getElementById('previewImportBtn'),
saveFlexibleBtn=document.getElementById('saveFlexibleBtn'),
previewFlexibleBtn=document.getElementById('previewFlexibleBtn'),
orderDetail=document.getElementById('orderDetail'),
adminToast=document.getElementById('adminToast'),
waitingList=document.getElementById('waitingList'),
waitingSearch=document.getElementById('waitingSearch'),
waitingStatusFilter=document.getElementById('waitingStatusFilter'),
waitingCount=document.getElementById('waitingCount'),
waitingEmpty=document.getElementById('waitingEmpty'),
waitingDialog=document.getElementById('waitingDialog'),
waitingForm=document.getElementById('waitingForm'),
waitingCustomerInput=document.getElementById('waitingCustomer'),
waitingPhoneInput=document.getElementById('waitingPhone'),
waitingProductInput=document.getElementById('waitingProduct'),
waitingQuantityInput=document.getElementById('waitingQuantity'),
waitingNotesInput=document.getElementById('waitingNotes'),
waitingSourceOrderInput=document.getElementById('waitingSourceOrder'),
waitingStatusInput=document.getElementById('waitingStatus');


/* ==========================================
   ELEMENTOS DEL CALENDARIO
========================================== */

const calendarClose=document.getElementById('calendarClose');
const calendarToggle=document.getElementById('calendarToggle');
const calendarPopover=document.getElementById('calendarPopover');
const calendarMonthTitle=document.getElementById('calendarMonthTitle');
const calendarGrid=document.getElementById('calendarGrid');
const calendarPrev=document.getElementById('calendarPrev');
const calendarNext=document.getElementById('calendarNext');
const calendarClear=document.getElementById('calendarClear');
const calendarActiveText=document.getElementById('calendarActiveText');
const dateFilterSummary=document.getElementById('dateFilterSummary');


/* ==========================================
   FUNCIONES BÁSICAS
========================================== */

function money(v,c='CUP'){
  return`${new Intl.NumberFormat('es-CU').format(Number(v)||0)} ${c}`;
}


function formatDate(v){

  const d=new Date(v);

  return Number.isNaN(d.getTime())
    ?v||''
    :new Intl.DateTimeFormat('es-CU',{
        day:'2-digit',
        month:'2-digit',
        year:'numeric',
        hour:'2-digit',
        minute:'2-digit'
      }).format(d);
}


function getISOWeek(d=new Date()){

  d=new Date(
    Date.UTC(
      d.getFullYear(),
      d.getMonth(),
      d.getDate()
    )
  );

  const day=d.getUTCDay()||7;

  d.setUTCDate(
    d.getUTCDate()+4-day
  );

  const y=new Date(
    Date.UTC(
      d.getUTCFullYear(),
      0,
      1
    )
  );

  return Math.ceil(
    (((d-y)/86400000)+1)/7
  );
}


function getISOYear(d=new Date()){

  d=new Date(
    Date.UTC(
      d.getFullYear(),
      d.getMonth(),
      d.getDate()
    )
  );

  const day=d.getUTCDay()||7;

  d.setUTCDate(
    d.getUTCDate()+4-day
  );

  return d.getUTCFullYear();
}


function loadWaitingCustomers(){
  try{
    const x=JSON.parse(
      localStorage.getItem(WAITING_STORAGE_KEY)||'[]'
    );
    return Array.isArray(x)?x:[];
  }catch(e){
    return[];
  }
}

function saveWaitingCustomers(){
  localStorage.setItem(
    WAITING_STORAGE_KEY,
    JSON.stringify(waitingCustomers)
  );
  updateWaitingUI();
  updateBackupUI();
}

function waitingId(){
  return `ESP-${Date.now()}-${Math.random().toString(36).slice(2,7)}`;
}

function waitingStatusLabel(status){
  return {
    waiting:'En espera',
    available:'Disponible',
    contacted:'Contactado',
    completed:'Atendido',
    cancelled:'Cancelado'
  }[status]||'En espera';
}

function waitingStatusClass(status){
  return {
    waiting:'waiting',
    available:'available',
    contacted:'contacted',
    completed:'completed',
    cancelled:'cancelled'
  }[status]||'waiting';
}

function normalizeWaitingText(value){
  return String(value||'')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g,'');
}

function addWaitingCustomer(data){
  const customer=String(data.customer||'').trim();
  const phone=String(data.phone||'').trim();
  const product=String(data.product||'').trim();
  const quantity=Math.max(1,Number(data.quantity)||1);

  if(!customer||!phone||!product){
    showToast('Completa cliente, teléfono y producto.');
    return false;
  }

  syncFromStorage();

  const keyCustomer=normalizeWaitingText(customer);
  const keyPhone=String(phone).replace(/\D/g,'');
  const keyProduct=normalizeWaitingText(product);
  const duplicate=waitingCustomers.find(x=>
    normalizeWaitingText(x.customer)===keyCustomer &&
    String(x.phone||'').replace(/\D/g,'')===keyPhone &&
    normalizeWaitingText(x.product)===keyProduct &&
    x.status!=='cancelled' && x.status!=='completed'
  );

  if(duplicate){
    duplicate.quantity=Math.max(1,Number(duplicate.quantity)||1)+quantity;
    duplicate.updatedAt=new Date().toISOString();
    if(data.notes)duplicate.notes=String(data.notes).trim();
    saveWaitingCustomers();
    showToast('Ya existía una solicitud igual. Se actualizó la cantidad.');
    return true;
  }

  const now=new Date().toISOString();
  waitingCustomers.unshift({
    id:waitingId(),
    customer,
    phone,
    product,
    quantity,
    notes:String(data.notes||'').trim(),
    status:data.status||'waiting',
    sourceOrder:String(data.sourceOrder||'').trim(),
    createdAt:now,
    updatedAt:now,
    lastContactAt:null
  });

  saveWaitingCustomers();
  showToast('⏳ Cliente añadido a la lista de espera.');
  return true;
}

function openWaitingDialog(prefill={}){
  if(!waitingDialog)return;
  waitingCustomerInput.value=prefill.customer||'';
  waitingPhoneInput.value=prefill.phone||'';
  waitingProductInput.value=prefill.product||'';
  waitingQuantityInput.value=Math.max(1,Number(prefill.quantity)||1);
  waitingNotesInput.value=prefill.notes||'';
  waitingSourceOrderInput.value=prefill.sourceOrder||'';
  waitingStatusInput.value=prefill.status||'waiting';
  waitingDialog.showModal();
  setTimeout(()=>waitingCustomerInput.focus(),80);
}

function closeWaitingDialog(){
  if(waitingDialog?.open)waitingDialog.close();
}

function resetWaitingFormForNext(){
  if(!waitingForm)return;
  waitingProductInput.value='';
  waitingQuantityInput.value='1';
  waitingNotesInput.value='';
  waitingSourceOrderInput.value='';
  waitingStatusInput.value='waiting';
  waitingProductInput.focus();
}

function saveWaitingForm({keepOpen=false}={}){
  const ok=addWaitingCustomer({
    customer:waitingCustomerInput.value,
    phone:waitingPhoneInput.value,
    product:waitingProductInput.value,
    quantity:waitingQuantityInput.value,
    notes:waitingNotesInput.value,
    status:'waiting',
    sourceOrder:waitingSourceOrderInput.value
  });

  if(!ok)return false;

  if(keepOpen){
    resetWaitingFormForNext();
    showToast('✅ Solicitud guardada. Puedes registrar otro producto.');
  }else{
    closeWaitingDialog();
  }

  return true;
}

function filteredWaitingCustomers(){
  const q=normalizeWaitingText(waitingSearch?.value||'');
  const status=waitingStatusFilter?.value||'all';
  return waitingCustomers.filter(item=>{
    if(status!=='all'&&item.status!==status)return false;
    if(!q)return true;
    return [item.customer,item.phone,item.product,item.notes]
      .some(v=>normalizeWaitingText(v).includes(q));
  });
}

function renderWaitingList(){
  if(!waitingList)return;
  const list=filteredWaitingCustomers();
  waitingCount.textContent=`${list.length} ${list.length===1?'solicitud':'solicitudes'}`;
  waitingEmpty.hidden=list.length>0;
  waitingList.innerHTML=list.map(item=>`
    <article class="waiting-card">
      <div class="waiting-card-main">
        <div class="waiting-card-top">
          <div>
            <strong>${escapeHTML(item.customer)}</strong>
            <span>${escapeHTML(item.phone)}</span>
          </div>
          <span class="waiting-status ${waitingStatusClass(item.status)}">${waitingStatusLabel(item.status)}</span>
        </div>
        <div class="waiting-product">
          <span>📦</span>
          <div>
            <strong>${escapeHTML(item.product)}</strong>
            <small>${item.quantity} unidad${Number(item.quantity)===1?'':'es'} · ${escapeHTML(formatDate(item.createdAt))}</small>
          </div>
        </div>
        ${item.notes?`<p class="waiting-notes">📝 ${escapeHTML(item.notes)}</p>`:''}
      </div>
      <div class="waiting-card-actions">
        <button type="button" data-waiting-whatsapp="${escapeHTML(item.id)}">📲 WhatsApp</button>
        <button type="button" data-waiting-status="${escapeHTML(item.id)}">🔄 Estado</button>
        <button type="button" class="danger" data-waiting-delete="${escapeHTML(item.id)}">🗑️</button>
      </div>
    </article>
  `).join('');

  waitingList.querySelectorAll('[data-waiting-whatsapp]').forEach(btn=>{
    btn.onclick=()=>contactWaitingCustomer(btn.dataset.waitingWhatsapp);
  });
  waitingList.querySelectorAll('[data-waiting-status]').forEach(btn=>{
    btn.onclick=()=>cycleWaitingStatus(btn.dataset.waitingStatus);
  });
  waitingList.querySelectorAll('[data-waiting-delete]').forEach(btn=>{
    btn.onclick=()=>deleteWaitingCustomer(btn.dataset.waitingDelete);
  });
}

function updateWaitingUI(){
  renderWaitingList();
}

function contactWaitingCustomer(id){
  syncFromStorage();
  const item=waitingCustomers.find(x=>x.id===id);
  if(!item)return;
  const phone=normalizeCubanPhone(item.phone);
  if(!phone)return showToast('El teléfono de este cliente no es válido.');
  const message=`Hola ${item.customer}, le contactamos de PANACEA. Ya tenemos disponibilidad de *${item.product}*. Usted había solicitado *${item.quantity}* unidad${Number(item.quantity)===1?'':'es'}. Si aún está interesado, por favor confírmenos.`;
  const encoded=encodeURIComponent(message);
  window.open(`https://wa.me/${phone}?text=${encoded}`,'_blank','noopener');
  item.status='contacted';
  item.lastContactAt=new Date().toISOString();
  item.updatedAt=item.lastContactAt;
  saveWaitingCustomers();
}

function cycleWaitingStatus(id){
  syncFromStorage();
  const item=waitingCustomers.find(x=>x.id===id);
  if(!item)return;
  const sequence=['waiting','available','contacted','completed'];
  const index=sequence.indexOf(item.status);
  item.status=sequence[(index+1+sequence.length)%sequence.length];
  item.updatedAt=new Date().toISOString();
  saveWaitingCustomers();
  showToast(`Estado: ${waitingStatusLabel(item.status)}.`);
}

function deleteWaitingCustomer(id){
  syncFromStorage();
  const item=waitingCustomers.find(x=>x.id===id);
  if(!item)return;
  if(!confirm(`¿Eliminar la solicitud de ${item.customer} para ${item.product}?`))return;
  syncFromStorage();
  waitingCustomers=waitingCustomers.filter(x=>x.id!==id);
  saveWaitingCustomers();
  showToast('Solicitud eliminada.');
}

function addWaitingFromOrder(order,productIndex){
  const product=(order.products||[])[productIndex];
  if(!product)return;
  openWaitingDialog({
    customer:order.customer,
    phone:order.phone,
    product:product.name,
    quantity:product.quantity,
    sourceOrder:order.orderNumber
  });
}

function addWaitingFromPendingOrder(order){
  if(!order)return;
  const product=(order.products||[])[0];
  openWaitingDialog({
    customer:order.customer,
    phone:order.phone,
    product:product?.name||'',
    quantity:product?.quantity||1,
    sourceOrder:order.orderNumber
  });
}

function loadOrders(){

  try{

    const x=JSON.parse(
      localStorage.getItem(ADMIN_STORAGE_KEY)||'[]'
    );

    return Array.isArray(x)?x:[];

  }catch(e){

    return[];
  }
}


function saveOrders(){
  localStorage.setItem(ADMIN_STORAGE_KEY,JSON.stringify(orders));
  localStorage.setItem(BACKUP_SNAPSHOT_KEY,JSON.stringify({updatedAt:new Date().toISOString(),orders,waitingCustomers}));
  updateBackupUI();
}


/*
  Otra pestaña del panel puede haber guardado cambios.
  Antes de modificar nada se lee lo último guardado
  para no pisar esos pedidos.
*/
function syncFromStorage(){
  orders=loadOrders();
  waitingCustomers=loadWaitingCustomers();
}


function escapeHTML(v){

  return String(v??'')
    .replace(/&/g,'&amp;')
    .replace(/</g,'&lt;')
    .replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;')
    .replace(/'/g,'&#039;');
}


function statusLabel(s){

  return{
    pending:'Pendiente',
    confirmed:'Confirmado',
    invoiced:'Facturado',
    delivered:'Entregado',
    cancelled:'Cancelado'
  }[s]||'Pendiente';
}


function statusClass(s){

  return`status-${s||'pending'}`;
}


/* ==========================================
   FUNCIONES DE FECHA
========================================== */


/*
  Convierte una fecha YYYY-MM-DD
  en una fecha LOCAL.

  Esto evita que el navegador la interprete
  como UTC y cambie el día.
*/

function parseLocalDateKey(value){

  if(value instanceof Date){

    return new Date(
      value.getFullYear(),
      value.getMonth(),
      value.getDate()
    );
  }


  const text=String(value||'');

  const match=text.match(
    /^(\d{4})-(\d{2})-(\d{2})$/
  );


  if(match){

    return new Date(
      Number(match[1]),
      Number(match[2])-1,
      Number(match[3])
    );
  }


  const d=new Date(value);

  return Number.isNaN(d.getTime())
    ?new Date(NaN)
    :d;
}


/* Comparar dos fechas ignorando hora */

function sameLocalDay(a,b){

  if(!a||!b)return false;

  const da=parseLocalDateKey(a);
  const db=parseLocalDateKey(b);

  return(
    da.getFullYear()===db.getFullYear() &&
    da.getMonth()===db.getMonth() &&
    da.getDate()===db.getDate()
  );
}


/* Obtener lunes de la semana */

function getMonday(date){

  const d=new Date(date);

  d.setHours(0,0,0,0);

  const day=d.getDay()||7;

  d.setDate(
    d.getDate()-(day-1)
  );

  return d;
}


/* Obtener domingo de la semana */

function getSunday(date){

  const d=getMonday(date);

  d.setDate(
    d.getDate()+6
  );

  return d;
}


/* Clave YYYY-MM-DD */

function dateKey(date){

  const d=parseLocalDateKey(date);

  if(Number.isNaN(d.getTime()))
    return'';

  const y=d.getFullYear();

  const m=String(
    d.getMonth()+1
  ).padStart(2,'0');

  const day=String(
    d.getDate()
  ).padStart(2,'0');

  return`${y}-${m}-${day}`;
}


/* Fecha corta */

function shortDate(date){

  const d=parseLocalDateKey(date);

  if(Number.isNaN(d.getTime()))
    return'';

  return new Intl.DateTimeFormat(
    'es-CU',
    {
      day:'2-digit',
      month:'2-digit'
    }
  ).format(d);
}


/* Inicio de una semana ISO */

function getISOWeekStart(year,week){

  const jan4=new Date(
    year,
    0,
    4
  );

  const monday=getMonday(jan4);

  monday.setDate(
    monday.getDate()+
    (week-1)*7
  );

  return monday;
}


/* Texto del rango semanal */

function weekRangeText(year,week){

  const start=getISOWeekStart(
    year,
    week
  );

  const end=new Date(start);

  end.setDate(
    end.getDate()+6
  );

  return`${shortDate(start)} – ${shortDate(end)}`;
}


/* ==========================================
   FILTRO ACTIVO
========================================== */

function setActiveDateFilterButton(type){

  document
    .querySelectorAll('[data-date-filter]')
    .forEach(button=>{

      button.classList.toggle(
        'active',
        button.dataset.dateFilter===type
      );

    });
}


/* ==========================================
   ACTUALIZAR TEXTO DEL CALENDARIO
========================================== */

function updateCalendarActiveText(){

  if(!calendarActiveText)return;


  calendarActiveText.classList.toggle(
    'filtered',
    dateFilter.type!=='all'
  );


  if(dateFilter.type==='day'){

    const d=parseLocalDateKey(
      dateFilter.date
    );

    calendarActiveText.textContent=
      `Día: ${shortDate(d)}`;

    return;
  }


  if(dateFilter.type==='week'){

    calendarActiveText.textContent=
      `Semana S${String(dateFilter.week).padStart(2,'0')} · ${weekRangeText(dateFilter.year,dateFilter.week)}`;

    return;
  }


  if(dateFilter.type==='month'){

    const d=new Date(
      Number(dateFilter.year),
      Number(dateFilter.month),
      1
    );

    const monthName=
      new Intl.DateTimeFormat(
        'es-ES',
        {
          month:'long',
          year:'numeric'
        }
      ).format(d);

    calendarActiveText.textContent=
      `Mes: ${monthName.charAt(0).toUpperCase()+monthName.slice(1)}`;

    return;
  }


  calendarActiveText.textContent=
    'Todos los pedidos';
}


/* ==========================================
   FILTRAR POR DÍA
========================================== */

function filterByDay(date){

  const d=parseLocalDateKey(date);

  if(Number.isNaN(d.getTime()))
    return;


  dateFilter={
    type:'day',
    date:dateKey(d),
    week:null,
    year:null,
    month:null
  };


  /*
    Si se selecciona un día de otro mes,
    el calendario cambia a ese mes.
  */

  calendarDate=new Date(
    d.getFullYear(),
    d.getMonth(),
    1
  );


  setActiveDateFilterButton('day');

  renderAll();

  renderCalendar();
}


/* ==========================================
   FILTRAR POR SEMANA
========================================== */

function filterByWeek(year,week){

  const numericYear=Number(year);
  const numericWeek=Number(week);


  dateFilter={
    type:'week',
    date:null,
    week:numericWeek,
    year:numericYear,
    month:null
  };


  /*
    Colocamos el calendario en el mes
    donde comienza la semana.
  */

  const start=getISOWeekStart(
    numericYear,
    numericWeek
  );


  calendarDate=new Date(
    start.getFullYear(),
    start.getMonth(),
    1
  );


  setActiveDateFilterButton('week');

  renderAll();

  renderCalendar();
}


/* ==========================================
   FILTRAR POR MES
========================================== */

function filterByMonth(year,month){

  dateFilter={
    type:'month',
    date:null,
    week:null,
    year:Number(year),
    month:Number(month)
  };


  calendarDate=new Date(
    Number(year),
    Number(month),
    1
  );


  setActiveDateFilterButton('month');

  renderAll();

  renderCalendar();
}


/* ==========================================
   QUITAR FILTRO DE FECHA
========================================== */

function clearDateFilter(){

  dateFilter={
    type:'all',
    date:null,
    week:null,
    year:null,
    month:null
  };


  setActiveDateFilterButton('all');

  renderAll();

  renderCalendar();
}


/* ==========================================
   FILTROS RÁPIDOS
========================================== */

function applyQuickDateFilter(type){

  const today=new Date();

  today.setHours(
    0,
    0,
    0,
    0
  );


  /* TODOS */

  if(type==='all'){

    clearDateFilter();

    return;
  }


  /* POR DÍA */

  if(type==='day'){

    filterByDay(today);

    return;
  }


  /* POR SEMANA */

  if(type==='week'){

    filterByWeek(
      getISOYear(today),
      getISOWeek(today)
    );

    return;
  }


  /* POR MES */

  if(type==='month'){

    filterByMonth(
      today.getFullYear(),
      today.getMonth()
    );

    return;
  }
}


/* ==========================================
   RENDERIZAR CALENDARIO
========================================== */

function renderCalendar(){

  if(!calendarGrid)return;


  const year=calendarDate.getFullYear();
  const month=calendarDate.getMonth();


  /* Título */

  const monthName=new Intl.DateTimeFormat(
    'es-ES',
    {
      month:'long',
      year:'numeric'
    }
  ).format(calendarDate);


  if(calendarMonthTitle){

    calendarMonthTitle.textContent=
      monthName.charAt(0).toUpperCase()+
      monthName.slice(1);
  }


  /*
    Primer día y último día
    del mes mostrado.
  */

  const firstDay=new Date(
    year,
    month,
    1
  );

  const lastDay=new Date(
    year,
    month+1,
    0
  );


  /*
    Convertimos:
    domingo = 0
    lunes = 1

    a:
    lunes = 0
    martes = 1
    ...
    domingo = 6
  */

  const startOffset=
    (firstDay.getDay()+6)%7;


  /*
    La primera fecha del calendario
    será el lunes de la semana que
    contiene al día 1.
  */

  const firstCalendarDate=new Date(
    year,
    month,
    1-startOffset
  );


  /*
    Último domingo necesario.
  */

  const endOffset=
    7-((lastDay.getDay()+6)%7)-1;


  const lastCalendarDate=new Date(
    year,
    month,
    lastDay.getDate()+endOffset
  );


  let html='';


  const today=new Date();


  /*
    Recorremos semana por semana.
  */

  let weekStart=new Date(
    firstCalendarDate
  );


  while(
    weekStart<=lastCalendarDate
  ){

    const weekEnd=new Date(
      weekStart
    );

    weekEnd.setDate(
      weekEnd.getDate()+6
    );


    const week=
      getISOWeek(weekStart);

    const weekYear=
      getISOYear(weekStart);


    const isCurrentWeek=
      getISOWeek(today)===week &&
      getISOYear(today)===weekYear;


    const isSelectedWeek=
      dateFilter.type==='week' &&
      Number(dateFilter.week)===week &&
      Number(dateFilter.year)===weekYear;


    let rowClasses=[
      'calendar-row'
    ];


    if(isCurrentWeek)
      rowClasses.push(
        'current-week'
      );


    if(isSelectedWeek)
      rowClasses.push(
        'selected-week-row'
      );


    const weekNumberClass=
      isSelectedWeek
        ?'calendar-week-number selected'
        :'calendar-week-number';


    html+=`

      <div class="${rowClasses.join(' ')}">

        <button
          type="button"
          class="${weekNumberClass}"
          data-calendar-week="${week}"
          data-calendar-year="${weekYear}"
          title="Filtrar por S${String(week).padStart(2,'0')}"
        >
          S${String(week).padStart(2,'0')}
        </button>
    `;


    /*
      Siete días:
      lunes → domingo.
    */

    for(let i=0;i<7;i++){

      const d=new Date(
        weekStart
      );

      d.setDate(
        d.getDate()+i
      );


      const currentMonth=
        d.getMonth()===month;


      const isToday=
        sameLocalDay(
          d,
          today
        );


      const isSelectedDay=
        dateFilter.type==='day' &&
        dateFilter.date===dateKey(d);


      const dayWeek=
        getISOWeek(d);

      const dayWeekYear=
        getISOYear(d);


      const isSelectedWeekDay=
        dateFilter.type==='week' &&
        Number(dateFilter.week)===dayWeek &&
        Number(dateFilter.year)===dayWeekYear;


      const isSelectedMonth=
        dateFilter.type==='month' &&
        Number(dateFilter.year)===d.getFullYear() &&
        Number(dateFilter.month)===d.getMonth();


      let classes=[
        'calendar-day'
      ];


      if(!currentMonth)
        classes.push(
          'other-month'
        );


      if(isToday)
        classes.push(
          'today'
        );


      if(isSelectedDay)
        classes.push(
          'selected'
        );


      if(isSelectedWeekDay)
        classes.push(
          'selected-week'
        );


      if(isSelectedMonth)
        classes.push(
          'selected-month'
        );


      html+=`

        <button
          type="button"
          class="${classes.join(' ')}"
          data-calendar-day="${dateKey(d)}"
          title="Filtrar pedidos del ${shortDate(d)}"
        >
          <span class="calendar-day-number">
            ${d.getDate()}
          </span>
        </button>

      `;
    }


    html+=`

      </div>

    `;


    weekStart.setDate(
      weekStart.getDate()+7
    );
  }


  calendarGrid.innerHTML=html;


  /* ==========================================
     CLICK EN DÍA
  ========================================== */

  calendarGrid
    .querySelectorAll('[data-calendar-day]')
    .forEach(day=>{

      day.addEventListener(
  'click',
  e=>{
    e.stopPropagation();

    filterByDay(
      day.dataset.calendarDay
    );
  }
);

    });


  /* ==========================================
     CLICK EN SEMANA
  ========================================== */

  calendarGrid
    .querySelectorAll('[data-calendar-week]')
    .forEach(week=>{

      week.addEventListener(
        'click',
        e=>{

          e.stopPropagation();

          filterByWeek(
            Number(
              week.dataset.calendarYear
            ),
            Number(
              week.dataset.calendarWeek
            )
          );

        }
      );

    });


  updateCalendarActiveText();
}


/* ==========================================
   COMPROBAR FILTRO DE FECHA
========================================== */

function matchesDateFilter(order){

  if(dateFilter.type==='all')
    return true;


  const d=new Date(
    order.createdAt
  );


  if(Number.isNaN(d.getTime()))
    return false;


  /* DÍA */

  if(dateFilter.type==='day'){

    return(
      dateKey(d)===dateFilter.date
    );
  }


  /* SEMANA */

  if(dateFilter.type==='week'){

    return(
      getISOWeek(d)===
        Number(dateFilter.week) &&
      getISOYear(d)===
        Number(dateFilter.year)
    );
  }


  /* MES */

  if(dateFilter.type==='month'){

    return(
      d.getFullYear()===
        Number(dateFilter.year) &&
      d.getMonth()===
        Number(dateFilter.month)
    );
  }


  return true;
}


/* ==========================================
   PEDIDOS DEL FILTRO DE FECHA
========================================== */

function dateFilteredOrders(){

  return orders.filter(
    matchesDateFilter
  );
}


/* ==========================================
   RESUMEN DEL FILTRO
========================================== */

function renderDateFilterSummary(){

  if(!dateFilterSummary)return;


  if(dateFilter.type==='all'){

    dateFilterSummary.innerHTML='';
    dateFilterSummary.hidden=true;

    return;
  }


  /*
    El resumen siempre cuenta TODOS los
    pedidos del período seleccionado,
    independientemente del filtro de estado
    o del buscador.
  */

  const list=dateFilteredOrders();


  const pending=list.filter(
    o=>o.status==='pending'
  ).length;


  const invoiced=list.filter(
    o=>o.status==='invoiced'
  ).length;


  const cancelled=list.filter(
    o=>o.status==='cancelled'
  ).length;


  const total=list.length;


  let filterText='';


  if(dateFilter.type==='day'){

    filterText=
      `📅 ${shortDate(dateFilter.date)}`;
  }


  else if(dateFilter.type==='week'){

    filterText=
      `📅 S${String(dateFilter.week).padStart(2,'0')} · ${weekRangeText(dateFilter.year,dateFilter.week)}`;
  }


  else if(dateFilter.type==='month'){

    const d=new Date(
      Number(dateFilter.year),
      Number(dateFilter.month),
      1
    );


    const name=
      new Intl.DateTimeFormat(
        'es-ES',
        {
          month:'long',
          year:'numeric'
        }
      ).format(d);


    filterText=
      `📅 ${name.charAt(0).toUpperCase()+name.slice(1)}`;
  }


  dateFilterSummary.innerHTML=`

    <strong>
      ${escapeHTML(filterText)}
    </strong>

    <span class="date-summary-count">
      ${total}
      ${total===1?'pedido':'pedidos'}
    </span>

    <span class="date-summary-status pending">
      🟠 ${pending}
      ${pending===1?'Pendiente':'Pendientes'}
    </span>

    <span class="date-summary-status invoiced">
      🟢 ${invoiced}
      ${invoiced===1?'Facturado':'Facturados'}
    </span>

    <span class="date-summary-status cancelled">
      🔴 ${cancelled}
      ${cancelled===1?'Cancelado':'Cancelados'}
    </span>

  `;


  dateFilterSummary.hidden=false;
}


/* ==========================================
   CALENDARIO: ABRIR / CERRAR
========================================== */

function openCalendar(){

  if(!calendarPopover)return;


  calendarPopover.hidden=false;


  calendarToggle?.setAttribute(
    'aria-expanded',
    'true'
  );


  renderCalendar();
}


function closeCalendar(){

  if(!calendarPopover)return;


  calendarPopover.hidden=true;


  calendarToggle?.setAttribute(
    'aria-expanded',
    'false'
  );
}


/* ==========================================
   EVENTO BOTÓN CALENDARIO
========================================== */

if(calendarToggle){

  calendarToggle.addEventListener(
    'click',
    e=>{

      e.stopPropagation();


      if(calendarPopover?.hidden){

        openCalendar();

      }else{

        closeCalendar();

      }

    }
  );
}

/* ==========================================
   CERRAR CALENDARIO CON LA ✕
========================================== */

if(calendarClose){

  calendarClose.addEventListener(
    'click',
    e=>{

      e.stopPropagation();

      closeCalendar();

    }
  );
}
/* ==========================================
   MES ANTERIOR
========================================== */

if(calendarPrev){

  calendarPrev.addEventListener(
    'click',
    e=>{

      e.stopPropagation();


      calendarDate=new Date(
        calendarDate.getFullYear(),
        calendarDate.getMonth()-1,
        1
      );


      /*
        Si estamos usando "Por mes",
        cambiar de mes también cambia
        el filtro al nuevo mes.
      */

      if(dateFilter.type==='month'){

        filterByMonth(
          calendarDate.getFullYear(),
          calendarDate.getMonth()
        );

      }else{

        renderCalendar();

      }

    }
  );
}


/* ==========================================
   MES SIGUIENTE
========================================== */

if(calendarNext){

  calendarNext.addEventListener(
    'click',
    e=>{

      e.stopPropagation();


      calendarDate=new Date(
        calendarDate.getFullYear(),
        calendarDate.getMonth()+1,
        1
      );


      /*
        Si estamos usando "Por mes",
        cambiar de mes también cambia
        el filtro al nuevo mes.
      */

      if(dateFilter.type==='month'){

        filterByMonth(
          calendarDate.getFullYear(),
          calendarDate.getMonth()
        );

      }else{

        renderCalendar();

      }

    }
  );
}


/* ==========================================
   QUITAR FILTRO
========================================== */

if(calendarClear){

  calendarClear.addEventListener(
    'click',
    e=>{

      e.stopPropagation();

      clearDateFilter();

    }
  );
}


/* ==========================================
   CERRAR AL TOCAR FUERA
========================================== */

document.addEventListener(
  'click',
  e=>{

    if(
      !calendarPopover ||
      calendarPopover.hidden
    )
      return;


    if(
      !calendarPopover.contains(e.target) &&
      !calendarToggle?.contains(e.target)
    ){

      closeCalendar();

    }

  }
);


/* ==========================================
   FILTROS RÁPIDOS
========================================== */

document
  .querySelectorAll('[data-date-filter]')
  .forEach(button=>{

    button.addEventListener(
  'click',
  e=>{
    e.stopPropagation();

    applyQuickDateFilter(
      button.dataset.dateFilter
    );
  }
);

  });


/* ==========================================
   IMPORTAR PEDIDO
========================================== */

function openNewOrderChooser(){ if(newOrderDialog) newOrderDialog.showModal(); }
function closeNewOrderChooser(){ if(newOrderDialog?.open) newOrderDialog.close(); }
function openWhatsAppImportFromChooser(){ closeNewOrderChooser(); openImport(); }

function normalizeFlexibleText(v){ return String(v||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim(); }
function flexibleCustomer(t){ const m=String(t||'').match(/(?:^|\n)\s*(?:nombre\s+del\s+cliente|nombre|cliente)\s*:\s*(.+)\s*$/im); return m?m[1].trim():''; }
function flexiblePhone(t){ const m=String(t||'').match(/(?:^|\n)\s*(?:telefono|tel[eé]fono|numero|n[uú]mero)\s*:\s*([0-9+\-\s()]+)/im); return m?m[1].trim().replace(/[^\d+]/g,''):''; }
function flexibleProductsSection(t){ const m=String(t||'').match(/(?:^|\n)\s*productos?\s*:\s*/i); return m?String(t).slice(m.index+m[0].length):''; }
function parseFlexibleProductLine(line){

  let x = String(line || '')
    .trim()
    .replace(/^[•\-*·]\s*/, '')
    .trim();

  if(!x) return null;


  let q = null;
  let name = x;
  let m;


  /* ==========================================
     CANTIDAD AL PRINCIPIO

     Ejemplos:

     2 cajas de Jabón
     3 botellas de Aceite
     2 Aceite Castrol
     ========================================== */

  m = x.match(/^(\d+)\s+(?:[x×]\s*)?(.+)$/i);

  if(m){

    q = Number(m[1]);
    name = m[2].trim();

  }else{


    /* ==========================================
       CANTIDAD AL FINAL

       Ejemplos:

       Aceite Castrol x2
       Aceite Castrol x 2
       ========================================== */

    m = x.match(/^(.+?)\s*[x×]\s*(\d+)$/i);

    if(m){

      name = m[1].trim();
      q = Number(m[2]);

    }

  }


  if(!q || q < 1) return null;


  /* ==========================================
     UNIDAD FLEXIBLE

     Busca:

     [UNIDAD] de [PRODUCTO]

     Ejemplos:

     cajas de Jabón
     botellas de Aceite
     rollos de Papel
     sacos de Arroz
     garrafones de Agua
     ========================================== */

  let presentation = 'unidad';

  m = name.match(/^(.+?)\s+de\s+(.+)$/i);


  if(m){

    presentation = m[1].trim().toLowerCase();

    name = m[2].trim();

  }


  if(!name) return null;


  return {

    name,

    quantity: q,

    presentation,

    unitPrice: 0,

    currency: 'CUP',

    total: 0

  };

}
function flexibleProductCatalog(){ const map=new Map(); orders.forEach(o=>(o.products||[]).forEach(p=>{const name=p.name||p.product||p.title||'';const key=normalizeFlexibleText(name);if(!key)return;const old=map.get(key);if(!old||Number(p.unitPrice||0)>Number(old.unitPrice||0))map.set(key,{...p,name});}));return Array.from(map.values()); }
function flexibleCandidates(name){ const q=normalizeFlexibleText(name),qt=new Set(q.split(/\s+/).filter(Boolean)); if(!q)return[]; return flexibleProductCatalog().map(p=>{const n=normalizeFlexibleText(p.name);if(n===q)return {...p,_score:1};const nt=new Set(n.split(/\s+/).filter(Boolean));let common=0;qt.forEach(t=>{if(nt.has(t))common++;});const score=(n.includes(q)||q.includes(n))?Math.max(.82,common/Math.max(qt.size,nt.size,1)):common/Math.max(qt.size,nt.size,1);return {...p,_score:score};}).filter(p=>p._score>=.55).sort((a,b)=>b._score-a._score).slice(0,3); }
function parseFlexibleOrder(text){
 const t=String(text||'').replace(/\r/g,'');if(!t.trim())throw new Error('Pega primero el mensaje del pedido.');const customer=flexibleCustomer(t);if(!customer)throw new Error('No pude encontrar el nombre. Usa: Nombre: Juan Pérez');const phone=flexiblePhone(t);if(!phone)throw new Error('No pude encontrar el teléfono. Usa: Teléfono: 55059588');const section=flexibleProductsSection(t);if(!section)throw new Error('No encontré la sección Productos:.');const products=section.split('\n').map(parseFlexibleProductLine).filter(Boolean);if(!products.length)throw new Error('No pude interpretar ningún producto.');products.forEach(p=>{p.candidates=flexibleCandidates(p.name);if(p.candidates.length&&p.candidates[0]._score>=.82){const b=p.candidates[0];p.name=b.name;p.unitPrice=Number(b.unitPrice)||0;p.currency=b.currency||'CUP';p.total=p.quantity*p.unitPrice;p.matched=true;}else p.matched=false;});const totals={CUP:0,USD:0};products.forEach(p=>{const c=String(p.currency||'CUP').toUpperCase()==='USD'?'USD':'CUP';totals[c]+=Number(p.total)||0;});const now=new Date();return {orderNumber:nextOrderNumber(now),createdAt:now.toISOString(),week:getISOWeek(now),year:getISOYear(now),customer,phone,products,totals,status:'pending',source:'flexible',rawMessage:t};
}
function renderFlexiblePreview(){
 if(!pendingFlexibleOrder)return;
 flexiblePreview.innerHTML=`<div class="preview-header"><strong>Vista previa</strong><span>${escapeHTML(pendingFlexibleOrder.orderNumber)}</span></div><div class="preview-grid"><div><small>Cliente</small><strong>${escapeHTML(pendingFlexibleOrder.customer)}</strong></div><div><small>Teléfono</small><strong>${escapeHTML(pendingFlexibleOrder.phone)}</strong></div></div><div class="flexible-products-preview"><div class="flexible-preview-title">Productos</div>${pendingFlexibleOrder.products.map(p=>`<div class="flexible-product-row"><div class="flexible-product-main"><strong>${p.quantity} × ${escapeHTML(p.name)}</strong><small>${escapeHTML(p.presentation)} · ${p.unitPrice.toLocaleString('es-ES')} CUP / ${p.unitPriceUSD.toFixed(2)} USD por unidad</small></div><strong>${p.total.toLocaleString('es-ES')} CUP<br>${p.totalUSD.toFixed(2)} USD</strong></div>`).join('')}</div><div class="flexible-preview-note">Cambio aplicado: ${pendingFlexibleOrder.exchangeRate} + ${pendingFlexibleOrder.exchangeFactor}. Total: ${pendingFlexibleOrder.totals.CUP.toLocaleString('es-ES')} CUP / ${pendingFlexibleOrder.totals.USD.toFixed(2)} USD.</div><button type="button" class="waiting-preview-btn" id="addWaitingFromFlexibleBtn">⏳ Añadir a lista de espera</button>`;
}
function updateFlexibleUsd(row){
 const cup=Number(row.querySelector('.flex-entry-price-cup').value)||0;
 const toque=Number(flexibleToqueInput.value),factor=Number(flexibleFactorInput.value)||0;
 const denominator=toque+factor;
 row.querySelector('.flex-entry-price-usd').value=(cup>0&&denominator>0)?(cup/denominator).toFixed(2):'';
}
function refreshFlexibleUsd(){flexibleProductFields.querySelectorAll('.flexible-entry-row').forEach(updateFlexibleUsd);}
function addFlexibleProductField(name='',quantity='1',presentation='unidad'){
 const row=document.createElement('div');row.className='flexible-entry-row';
 row.innerHTML=`<label>Producto<input class="flex-entry-name" type="text" placeholder="Nombre del producto" required></label><label>Cantidad<input class="flex-entry-quantity" type="number" min="1" step="1" value="1" required></label><label>Presentación<input class="flex-entry-presentation" type="text" value="unidad" placeholder="unidad, caja, saco..."></label><label>Precio CUP<input class="flex-entry-price-cup" type="number" min="0" step="any" placeholder="0" required></label><label>Precio USD (calculado)<input class="flex-entry-price-usd" type="number" readonly tabindex="-1" placeholder="—"></label><button type="button" class="flex-entry-remove" aria-label="Eliminar producto" title="Eliminar producto">×</button>`;
 row.querySelector('.flex-entry-name').value=name;row.querySelector('.flex-entry-quantity').value=quantity;row.querySelector('.flex-entry-presentation').value=presentation;
 row.querySelector('.flex-entry-price-cup').addEventListener('input',()=>updateFlexibleUsd(row));
 row.querySelector('.flex-entry-remove').addEventListener('click',()=>{if(flexibleProductFields.children.length===1){showToast('El pedido debe tener al menos un producto.');return;}row.remove();resetFlexiblePreview();});
 flexibleProductFields.appendChild(row);updateFlexibleUsd(row);
}
function buildFlexibleOrderFromForm(){
 const customer=flexibleCustomerInput.value.trim(),phone=flexiblePhoneInput.value.trim();
 if(!customer)throw new Error('Escribe el nombre del cliente.');if(!phone)throw new Error('Escribe el teléfono del cliente.');
 const toque=Number(flexibleToqueInput.value),factor=Number(flexibleFactorInput.value);
 if(!Number.isFinite(toque)||toque<=0)throw new Error('Introduce un valor válido de El Toque.');
 if(!Number.isFinite(factor))throw new Error('Introduce un factor válido.');
 const denominator=toque+factor;if(denominator<=0)throw new Error('El valor de El Toque más el factor debe ser mayor que cero.');
 const rows=[...flexibleProductFields.querySelectorAll('.flexible-entry-row')];
 const products=rows.map(row=>{const cup=Number(row.querySelector('.flex-entry-price-cup').value);return {name:row.querySelector('.flex-entry-name').value.trim(),quantity:Number(row.querySelector('.flex-entry-quantity').value),presentation:row.querySelector('.flex-entry-presentation').value.trim()||'unidad',unitPrice:cup,unitPriceUSD:Number((cup/denominator).toFixed(2)),currency:'CUP',total:cup*Number(row.querySelector('.flex-entry-quantity').value),totalUSD:Number((cup/denominator).toFixed(2))*Number(row.querySelector('.flex-entry-quantity').value),exchangeRate:toque,factor,matched:false};});
 if(!products.length||products.some(p=>!p.name||!Number.isInteger(p.quantity)||p.quantity<1||!Number.isFinite(p.unitPrice)||p.unitPrice<0))throw new Error('Completa correctamente nombre, cantidad y precio CUP de cada producto.');
 const totals={CUP:products.reduce((a,p)=>a+p.total,0),USD:products.reduce((a,p)=>a+p.totalUSD,0)};
 const now=new Date(),notes=flexibleNotesInput.value.trim();const rawMessage=`Formulario flexible\nCliente: ${customer}\nTeléfono: ${phone}\n${products.map(p=>`${p.quantity} ${p.presentation} de ${p.name} - ${p.unitPrice} CUP / ${p.unitPriceUSD.toFixed(2)} USD`).join('\n')}\nEl Toque: ${toque}\nFactor: ${factor}${notes?'\nObservaciones: '+notes:''}\n${now.toISOString()}`;
 return {orderNumber:nextOrderNumber(now),createdAt:now.toISOString(),week:getISOWeek(now),year:getISOYear(now),customer,phone,products,totals,status:'pending',source:'flexible',rawMessage,notes,exchangeRate:toque,exchangeFactor:factor};
}
function openFlexibleImport(){flexibleCustomerInput.value='';flexiblePhoneInput.value='';flexibleNotesInput.value='';flexibleToqueInput.value='';flexibleFactorInput.value='0';flexibleProductFields.innerHTML='';addFlexibleProductField();flexiblePreview.hidden=true;flexibleError.hidden=true;saveFlexibleBtn.hidden=true;previewFlexibleBtn.hidden=false;pendingFlexibleOrder=null;flexibleDialog.showModal();setTimeout(()=>flexibleCustomerInput.focus(),100);}
function closeFlexibleImport(){if(flexibleDialog.open)flexibleDialog.close();}
function previewFlexibleImport(){flexibleError.hidden=true;try{pendingFlexibleOrder=buildFlexibleOrderFromForm();renderFlexiblePreview();flexiblePreview.hidden=false;saveFlexibleBtn.hidden=false;previewFlexibleBtn.hidden=true;const b=document.getElementById('addWaitingFromFlexibleBtn');if(b)b.onclick=()=>addWaitingFromPendingOrder(pendingFlexibleOrder);}catch(e){pendingFlexibleOrder=null;flexiblePreview.hidden=true;saveFlexibleBtn.hidden=true;previewFlexibleBtn.hidden=false;flexibleError.textContent=e.message;flexibleError.hidden=false;}}
function createFlexibleOrder(){if(!pendingFlexibleOrder)return;syncFromStorage();const d=orders.find(o=>o.rawMessage===pendingFlexibleOrder.rawMessage);if(d){flexibleError.textContent=`Este pedido ya fue importado como ${d.orderNumber}.`;flexibleError.hidden=false;return;}pendingFlexibleOrder.orderNumber=nextOrderNumber(new Date(pendingFlexibleOrder.createdAt));rememberOrderNumber(pendingFlexibleOrder.orderNumber);orders.unshift(pendingFlexibleOrder);saveOrders();closeFlexibleImport();renderAll();showToast(`Pedido ${pendingFlexibleOrder.orderNumber} creado correctamente.`);pendingFlexibleOrder=null;}

function openImport(){

  whatsappMessage.value='';

  importPreview.hidden=true;

  parseError.hidden=true;

  saveImportBtn.hidden=true;

  previewImportBtn.hidden=false;

  pendingParsedOrder=null;

  importDialog.showModal();

  setTimeout(
    ()=>whatsappMessage.focus(),
    100
  );
}


function closeImport(){

  if(importDialog.open)
    importDialog.close();
}


function parseCustomer(t){

  /* Los emojis son decorativos: la palabra "Cliente" es la clave. */
  const m=t.match(
    /(?:^|\n)\s*[^A-Za-zÁÉÍÓÚáéíóúÑñ0-9\n]*Cliente\s*:\s*(.+)\s*$/im
  );

  return m?m[1].trim():'';
}


function parsePhone(t){

  /* Los emojis son decorativos: la palabra "Teléfono" es la clave. */
  const m=t.match(
    /(?:^|\n)\s*[^A-Za-zÁÉÍÓÚáéíóúÑñ0-9\n]*Teléfono\s*:\s*([0-9+\-\s()]+)/im
  );

  return m
    ?m[1].trim().replace(/[^\d+]/g,'')
    :'';
}


function getProductsSection(t){

  /*
    NO dependemos del emoji 📦.
    WhatsApp Web puede conservarlo, eliminarlo o convertirlo en ??.
    La palabra PRODUCTOS es la clave estable del formato.
  */
  const m=t.match(
    /(?:^|\n)\s*[^A-Za-zÁÉÍÓÚáéíóúÑñ0-9\n]*PRODUCTOS\s*:?/im
  );

  if(!m)return'';

  const a=t.slice(m.index+m[0].length);

  /* Detenernos antes de la línea separadora o del TOTAL. */
  const x=a.search(
    /(?:^|\n)\s*(?:[-_=─━]{4,}|TOTAL\s+(?:CUP|USD)\s*:)/i
  );

  return x!==-1
    ?a.slice(0,x)
    :a;
}


/* Líneas de productos que no se pudieron leer en la última importación. */
let unreadProductLines=[];

function parseProducts(t){

  const s=getProductsSection(t);

  if(!s)return[];

  unreadProductLines=[];


  return s.split('\n')
    .map(line=>{

      /*
        Las viñetas también son decorativas.
        Aceptamos producto con •, ·, -, *, ?? u otros símbolos delante,
        e incluso sin ningún símbolo.
      */
      const c=String(line||'')
        .trim()
        .replace(/^[^A-Za-zÁÉÍÓÚáéíóúÑñ0-9]+/,'')
        .trim();

      if(!c)return null;

      /* El producto se reconoce por su estructura, no por la viñeta. */
      const m=c.match(
        /^(.+?)\s+—\s+(\d+)\s+(.+?)\s+×\s+([\d.,]+)\s+(CUP|USD)\s+=\s+([\d.,]+)\s+(CUP|USD)\s*$/i
      );

      if(!m){
        unreadProductLines.push(c);
        return null;
      }

      return{
        name:m[1].trim(),
        quantity:Number(m[2]),
        presentation:m[3].trim(),
        unitPrice:parseNumber(m[4]),
        currency:m[5].toUpperCase(),
        total:parseNumber(m[6])
      };

    })
    .filter(Boolean);
}


function parseNumber(v){

  /* "46,500" son miles; "100.5" o "100,50" son decimales:
     solo es decimal el último separador seguido de 1 o 2 cifras. */
  const s=String(v??'').replace(/[^\d.,-]/g,'');
  const m=s.match(/^(.*)[.,](\d{1,2})$/);

  return Number(
    m
      ?`${m[1].replace(/[.,]/g,'')||0}.${m[2]}`
      :s.replace(/[.,]/g,'')
  )||0;
}


function parseTotals(t){

  const cup=t.match(
    /TOTAL\s+CUP\s*:\s*([\d.,]+)\s*CUP/i
  );


  const usd=t.match(
    /TOTAL\s+USD\s*:\s*([\d.,]+)\s*USD/i
  );


  return{
    CUP:cup?parseNumber(cup[1]):0,
    USD:usd?parseNumber(usd[1]):0
  };
}


function loadOrderSeq(){
  try{
    return JSON.parse(localStorage.getItem(ORDER_SEQ_KEY)||'{}')||{};
  }catch(e){
    return{};
  }
}


/* Recuerda el número más alto usado cada semana para no repetirlo. */
function rememberOrderNumber(orderNumber){

  const m=String(orderNumber||'').match(/^(.*-)(\d+)$/);

  if(!m)return;

  const seq=loadOrderSeq();

  seq[m[1]]=Math.max(Number(seq[m[1]])||0,Number(m[2]));

  localStorage.setItem(ORDER_SEQ_KEY,JSON.stringify(seq));
}


function nextOrderNumber(d=new Date()){

  const prefix=
    `PAN-${getISOYear(d)}-S${String(getISOWeek(d)).padStart(2,'0')}-`;


  /* También cuentan los números de pedidos ya eliminados. */
  let n=Number(loadOrderSeq()[prefix])||0;


  orders
    .filter(o=>
      String(o.orderNumber||'')
        .startsWith(prefix)
    )
    .forEach(o=>{

      const m=String(o.orderNumber)
        .match(/-(\d+)$/);


      if(m){

        n=Math.max(
          n,
          Number(m[1])
        );

      }

    });


  return prefix+
    String(n+1).padStart(3,'0');
}


function parseWhatsAppOrder(text){

  const t=String(text||'')
    .replace(/\r/g,'');


  if(!t.trim())
    throw new Error(
      'Pega primero el mensaje completo de WhatsApp.'
    );


  if(!/PEDIDO\s+PANACEA/i.test(t))
    throw new Error(
      'No parece ser un pedido generado por PANACEA.'
    );


  const customer=parseCustomer(t);


  if(!customer)
    throw new Error(
      'No pude encontrar el nombre del cliente.'
    );


  const phone=parsePhone(t);


  if(!phone)
    throw new Error(
      'No pude encontrar el teléfono del cliente.'
    );


  const products=parseProducts(t);


  if(!products.length)
    throw new Error(
      'No pude interpretar los productos. Asegúrate de pegar el mensaje completo.'
    );


  const totals=parseTotals(t);


  if(!totals.CUP&&!totals.USD){

    totals.CUP=
      products
        .filter(p=>p.currency==='CUP')
        .reduce(
          (s,p)=>s+p.total,
          0
        );


    totals.USD=
      products
        .filter(p=>p.currency==='USD')
        .reduce(
          (s,p)=>s+p.total,
          0
        );
  }


  const now=new Date();


  return{
    orderNumber:nextOrderNumber(now),
    createdAt:now.toISOString(),
    week:getISOWeek(now),
    year:getISOYear(now),
    customer,
    phone,
    products,
    totals,
    status:'pending',
    source:'whatsapp',
    rawMessage:t
  };
}


function showParseError(m){

  parseError.textContent=m;

  parseError.hidden=false;
}


function formatTotals(t){

  const r=[];


  if(Number(t?.CUP)>0)
    r.push(
      money(t.CUP,'CUP')
    );


  if(Number(t?.USD)>0)
    r.push(
      money(t.USD,'USD')
    );


  return r.join(' · ')||'0';
}


function previewImport(){

  parseError.hidden=true;


  try{

    pendingParsedOrder=
      parseWhatsAppOrder(
        whatsappMessage.value
      );


    importPreview.hidden=false;

    saveImportBtn.hidden=false;

    previewImportBtn.hidden=true;


    document.getElementById(
      'previewOrderNumber'
    ).textContent=
      pendingParsedOrder.orderNumber;


    document.getElementById(
      'previewCustomer'
    ).textContent=
      pendingParsedOrder.customer;


    document.getElementById(
      'previewPhone'
    ).textContent=
      pendingParsedOrder.phone;


    document.getElementById(
      'previewProducts'
    ).textContent=
      `${pendingParsedOrder.products.length} producto(s)`;


    document.getElementById(
      'previewTotal'
    ).textContent=
      formatTotals(
        pendingParsedOrder.totals
      );

    const warning=document.getElementById('previewWarning');
    warning.hidden=!unreadProductLines.length;
    warning.textContent=unreadProductLines.length
      ?`⚠️ No pude leer ${unreadProductLines.length===1?'esta línea':'estas líneas'}: ${unreadProductLines.map(x=>`«${x}»`).join(', ')}. Corrígela en el mensaje o añade el producto después con «Editar pedido».`
      :'';

    const waitingPreviewBtn=document.getElementById('addWaitingFromImportBtn');
    if(waitingPreviewBtn)waitingPreviewBtn.onclick=()=>addWaitingFromPendingOrder(pendingParsedOrder);


  }catch(e){

    pendingParsedOrder=null;

    importPreview.hidden=true;

    saveImportBtn.hidden=true;

    previewImportBtn.hidden=false;

    showParseError(e.message);
  }
}


function createOrder(){

  if(!pendingParsedOrder)
    return showParseError(
      'Primero debes revisar el pedido.'
    );


  syncFromStorage();

  const d=orders.find(
    o=>o.rawMessage===
      pendingParsedOrder.rawMessage
  );


  if(d)
    return showParseError(
      `Este pedido ya fue importado como ${d.orderNumber}.`
    );


  pendingParsedOrder.orderNumber=nextOrderNumber(new Date(pendingParsedOrder.createdAt));
  rememberOrderNumber(pendingParsedOrder.orderNumber);

  orders.unshift(
    pendingParsedOrder
  );


  saveOrders();

  closeImport();

  renderAll();


  showToast(
    `Pedido ${pendingParsedOrder.orderNumber} creado correctamente.`
  );


  pendingParsedOrder=null;
}


/* ==========================================
   LISTADO
========================================== */

function filteredOrders(){

  const q=searchTerm
    .toLowerCase()
    .trim();


  return orders.filter(o=>{


    /* FILTRO DE ESTADO */

    if(
      activeStatus!=='all' &&
      o.status!==activeStatus
    )
      return false;


    /* FILTRO DE FECHA */

    if(!matchesDateFilter(o))
      return false;


    /* BÚSQUEDA */

    if(!q)return true;


    const s=[
      o.orderNumber,
      ...(o.previousOrderNumbers||[]),
      o.customer,
      o.phone,
      ...(o.products||[])
        .map(p=>p.name)
    ]
      .join(' ')
      .toLowerCase();


    return s.includes(q);
  });
}


/* ==========================================
   RENDERIZAR PEDIDOS
========================================== */

function renderOrders(){

  const list=filteredOrders();


  ordersCount.textContent=
    `${list.length} ${list.length===1?'pedido':'pedidos'}`;


  ordersList.innerHTML=
    list.map(o=>{

      const products=(o.products||[])
        .map(p=>
          `${p.quantity} ${p.name}`
        )
        .join(' · ');


      return`

        <article class="order-card">

          <div>

            <div class="order-number">
              ${escapeHTML(o.orderNumber)}
            </div>

            <div class="order-date">
              ${escapeHTML(
                formatDate(o.createdAt)
              )}
            </div>

          </div>


          <div>

            <div class="order-customer">
              ${escapeHTML(o.customer)}
            </div>

            <div class="order-phone">
              ${escapeHTML(o.phone)}
            </div>

            <div class="order-summary">
              ${escapeHTML(products)}
            </div>

          </div>


          <div class="order-right">

            <div class="order-total">
              ${escapeHTML(
                formatTotals(o.totals)
              )}
            </div>

            <span
              class="status-badge ${statusClass(o.status)}"
            >
              ${escapeHTML(
                statusLabel(o.status)
              )}
            </span>

            <br>

            <button
              type="button"
              class="order-open-btn"
              data-open-order="${escapeHTML(o.orderNumber)}"
            >
              Ver pedido →
            </button>

          </div>

        </article>

      `;

    })
    .join('');


  emptyOrders.hidden=
    list.length!==0;


  ordersList.hidden=
    list.length===0;


  document
    .querySelectorAll('[data-open-order]')
    .forEach(b=>
      b.addEventListener(
        'click',
        ()=>openOrder(
          b.dataset.openOrder
        )
      )
    );


  renderDateFilterSummary();
}


/* ==========================================
   ESTADÍSTICAS
========================================== */

function renderStats(){

  document.getElementById(
    'statTotal'
  ).textContent=
    orders.length;


  document.getElementById(
    'statPending'
  ).textContent=
    orders.filter(
      o=>o.status==='pending'
    ).length;


  document.getElementById(
    'statInvoiced'
  ).textContent=
    orders.filter(
      o=>o.status==='invoiced'
    ).length;


  document.getElementById(
    'statCancelled'
  ).textContent=
    orders.filter(
      o=>o.status==='cancelled'
    ).length;
}


/* ==========================================
   RENDER GENERAL
========================================== */

function renderAll(){

  renderStats();

  renderOrders();

  renderWaitingList();
  updateCalendarActiveText();
}


/* ==========================================
   VER PEDIDO
========================================== */
/* ==========================================
   EDITAR PEDIDO
========================================== */

function recalculateOrderTotals(order){

  /* Los pedidos flexibles guardan también su equivalente en USD. */
  const rate=
    (Number(order.exchangeRate)||0)+
    (Number(order.exchangeFactor)||0);

  const totals={
    CUP:0,
    USD:0
  };


  (order.products||[]).forEach(product=>{

    product.quantity=
      Math.max(
        1,
        Number(product.quantity)||1
      );


    product.unitPrice=
      Math.max(
        0,
        Number(product.unitPrice)||0
      );


    product.currency=
      String(
        product.currency||'CUP'
      ).toUpperCase()==='USD'
        ?'USD'
        :'CUP';


    product.total=
      product.quantity*
      product.unitPrice;


    totals[
      product.currency
    ]+=product.total;

    if(order.source==='flexible'&&rate>0&&product.currency==='CUP'){
      product.unitPriceUSD=Number((product.unitPrice/rate).toFixed(2));
      product.totalUSD=product.unitPriceUSD*product.quantity;
      totals.USD+=product.totalUSD;
    }

  });


  order.totals=totals;

  return order;
}


function createEmptyEditableProduct(){

  return{

    name:'',

    presentation:'unidad',

    quantity:1,

    unitPrice:0,

    currency:'CUP',

    total:0

  };

}


function openOrderEditor(orderNumber){

  const order=orders.find(
    o=>o.orderNumber===orderNumber
  );


  if(!order)return;


  /* Se edita una copia: el pedido solo cambia al pulsar Guardar. */
  const draft=
    JSON.parse(
      JSON.stringify(order)
    );


  function renderEditor(){

    const editableOrder=draft;


    if(!editableOrder)return;


    const productsHTML=
      (editableOrder.products||[])
        .map(
          (product,index)=>`

            <div
              class="order-editor-product"
              data-editor-product="${index}"
            >

              <div class="order-editor-product-head">

                <strong>
                  Producto ${index+1}
                </strong>

                <button
                  type="button"
                  class="order-editor-remove"
                  data-remove-product="${index}"
                  ${
                    editableOrder.products.length===1
                      ?'disabled'
                      :''
                  }
                >
                  🗑️ Eliminar
                </button>

              </div>


              <div class="order-editor-grid">

                <div class="order-editor-field order-editor-field-wide">

                  <label>
                    Producto
                  </label>

                  <input
                    type="text"
                    data-edit-product-name="${index}"
                    value="${escapeHTML(product.name||'')}"
                  >

                </div>


                <div class="order-editor-field">

                  <label>
                    Presentación
                  </label>

                  <input
                    type="text"
                    data-edit-product-presentation="${index}"
                    value="${escapeHTML(product.presentation||'unidad')}"
                  >

                </div>


                <div class="order-editor-field">

                  <label>
                    Cantidad
                  </label>

                  <input
                    type="number"
                    min="1"
                    step="1"
                    data-edit-product-quantity="${index}"
                    value="${Number(product.quantity)||1}"
                  >

                </div>


                <div class="order-editor-field">

                  <label>
                    Precio unitario
                  </label>

                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    data-edit-product-price="${index}"
                    value="${Number(product.unitPrice)||0}"
                  >

                </div>


                <div class="order-editor-field">

                  <label>
                    Moneda
                  </label>

                  <select
                    data-edit-product-currency="${index}"
                  >

                    <option
                      value="CUP"
                      ${
                        String(product.currency||'CUP')
                        .toUpperCase()==='CUP'
                          ?'selected'
                          :''
                      }
                    >
                      CUP
                    </option>

                    <option
                      value="USD"
                      ${
                        String(product.currency||'CUP')
                        .toUpperCase()==='USD'
                          ?'selected'
                          :''
                      }
                    >
                      USD
                    </option>

                  </select>

                </div>

              </div>

            </div>

          `
        )
        .join('');


    orderDetail.innerHTML=`

      <div class="order-detail order-editor">

        <button
          type="button"
          class="dialog-x"
          data-close-editor
          aria-label="Cerrar"
        >
          ×
        </button>


        <div class="detail-top">

          <div>

            <div class="detail-number">
              ✏️ Editar ${escapeHTML(
                editableOrder.orderNumber
              )}
            </div>

            <div class="detail-date">
              Modifica la información y guarda
              los cambios cuando termines.
            </div>

          </div>

        </div>


        <div class="order-editor-customer">

          <div class="order-editor-field">

            <label>
              CLIENTE
            </label>

            <input
              type="text"
              data-edit-customer
              value="${escapeHTML(
                editableOrder.customer||''
              )}"
            >

          </div>


          <div class="order-editor-field">

            <label>
              TELÉFONO
            </label>

            <input
              type="tel"
              data-edit-phone
              value="${escapeHTML(
                editableOrder.phone||''
              )}"
            >

          </div>

        </div>


        <div class="order-editor-products">

          <div class="order-editor-products-title">

            <h3>
              Productos
            </h3>

            <button
              type="button"
              class="order-editor-add"
              data-add-product
            >
              ＋ Agregar producto
            </button>

          </div>


          <div
            data-editor-products-list
          >
            ${productsHTML}
          </div>

        </div>

        <div class="waiting-from-order-box">
          <strong>⏳ ¿Algún producto está agotado?</strong>
          <span>Añádelo a la lista de espera del cliente con un clic.</span>
          <div class="waiting-from-order-products">
            ${(editableOrder.products||[]).map((product,index)=>`
              <button type="button" data-add-waiting-product="${index}">
                ⏳ ${escapeHTML(product.name||`Producto ${index+1}`)} · ${Number(product.quantity)||1}
              </button>
            `).join('')}
          </div>
        </div>

        <div
          class="order-editor-total-preview"
        >

          <small>
            Total actualizado
          </small>

          <strong
            data-editor-total
          >
            ${escapeHTML(
              formatTotals(
                recalculateOrderTotals(
                  editableOrder
                ).totals
              )
            )}
          </strong>

        </div>


        <div class="detail-actions">

          <button
            type="button"
            data-save-order-editor
          >
            💾 Guardar cambios
          </button>


          <button
            type="button"
            data-cancel-order-editor
          >
            ↩️ Cancelar edición
          </button>

        </div>

      </div>

    `;


    attachEditorEvents();

  }


  function updateTotalPreview(){

    const editableOrder=draft;


    if(!editableOrder)return;


    recalculateOrderTotals(
      editableOrder
    );


    const totalElement=
      orderDetail.querySelector(
        '[data-editor-total]'
      );


    if(totalElement){

      totalElement.textContent=
        formatTotals(
          editableOrder.totals
        );

    }

  }


  function attachEditorEvents(){

    const customerInput=
      orderDetail.querySelector(
        '[data-edit-customer]'
      );


    customerInput?.addEventListener(
      'input',
      ()=>{

        const editableOrder=draft;


        if(editableOrder){

          editableOrder.customer=
            customerInput.value;

        }

      }
    );


    const phoneInput=
      orderDetail.querySelector(
        '[data-edit-phone]'
      );


    phoneInput?.addEventListener(
      'input',
      ()=>{

        const editableOrder=draft;


        if(editableOrder){

          editableOrder.phone=
            phoneInput.value;

        }

      }
    );


    orderDetail
      .querySelectorAll(
        '[data-edit-product-name]'
      )
      .forEach(input=>{

        input.addEventListener(
          'input',
          ()=>{

            const index=
              Number(
                input.dataset
                  .editProductName
              );


            const editableOrder=draft;


            if(
              editableOrder?.products[index]
            ){

              editableOrder
                .products[index]
                .name=input.value;

            }

          }
        );

      });


    orderDetail
      .querySelectorAll(
        '[data-edit-product-presentation]'
      )
      .forEach(input=>{

        input.addEventListener(
          'input',
          ()=>{

            const index=
              Number(
                input.dataset
                  .editProductPresentation
              );


            const editableOrder=draft;


            if(
              editableOrder?.products[index]
            ){

              editableOrder
                .products[index]
                .presentation=input.value;

            }

          }
        );

      });


    orderDetail
      .querySelectorAll(
        '[data-edit-product-quantity]'
      )
      .forEach(input=>{

        input.addEventListener(
          'input',
          ()=>{

            const index=
              Number(
                input.dataset
                  .editProductQuantity
              );


            const editableOrder=draft;


            if(
              editableOrder?.products[index]
            ){

              editableOrder
                .products[index]
                .quantity=
                  Math.max(
                    1,
                    Number(input.value)||1
                  );


              updateTotalPreview();

            }

          }
        );

      });


    orderDetail
      .querySelectorAll(
        '[data-edit-product-price]'
      )
      .forEach(input=>{

        input.addEventListener(
          'input',
          ()=>{

            const index=
              Number(
                input.dataset
                  .editProductPrice
              );


            const editableOrder=draft;


            if(
              editableOrder?.products[index]
            ){

              editableOrder
                .products[index]
                .unitPrice=
                  Math.max(
                    0,
                    Number(input.value)||0
                  );


              updateTotalPreview();

            }

          }
        );

      });


    orderDetail
      .querySelectorAll(
        '[data-edit-product-currency]'
      )
      .forEach(select=>{

        select.addEventListener(
          'change',
          ()=>{

            const index=
              Number(
                select.dataset
                  .editProductCurrency
              );


            const editableOrder=draft;


            if(
              editableOrder?.products[index]
            ){

              editableOrder
                .products[index]
                .currency=
                  select.value;


              updateTotalPreview();

            }

          }
        );

      });


    orderDetail
      .querySelectorAll(
        '[data-remove-product]'
      )
      .forEach(button=>{

        button.addEventListener(
          'click',
          ()=>{

            const index=
              Number(
                button.dataset
                  .removeProduct
              );


            const editableOrder=draft;


            if(
              !editableOrder||
              editableOrder.products.length<=1
            )
              return;


            editableOrder.products.splice(
              index,
              1
            );


            renderEditor();

          }
        );

      });


    orderDetail
      .querySelector(
        '[data-add-product]'
      )
      ?.addEventListener(
        'click',
        ()=>{

          const editableOrder=draft;


          if(!editableOrder)return;


          editableOrder.products.push(
            createEmptyEditableProduct()
          );


          renderEditor();

        }
      );


    orderDetail
      .querySelectorAll('[data-add-waiting-product]')
      .forEach(button=>{
        button.addEventListener('click',()=>{
          const editableOrder=draft;
          if(!editableOrder)return;
          addWaitingFromOrder(editableOrder,Number(button.dataset.addWaitingProduct));
        });
      });


    orderDetail
      .querySelector(
        '[data-save-order-editor]'
      )
      ?.addEventListener(
        'click',
        ()=>{

          const editableOrder=draft;


          if(!editableOrder)return;


          editableOrder.customer=
            String(
              editableOrder.customer||''
            ).trim();


          editableOrder.phone=
            String(
              editableOrder.phone||''
            ).trim();


          if(!editableOrder.customer){

            showToast(
              'Escribe el nombre del cliente.'
            );

            return;

          }


          if(!editableOrder.phone){

            showToast(
              'Escribe el teléfono del cliente.'
            );

            return;

          }


          const invalidProduct=
            editableOrder.products.some(
              product=>
                !String(
                  product.name||''
                ).trim()
            );


          if(invalidProduct){

            showToast(
              'Todos los productos deben tener nombre.'
            );

            return;

          }


          recalculateOrderTotals(
            editableOrder
          );


          syncFromStorage();

          const current=orders.find(
            o=>o.orderNumber===orderNumber
          );

          if(!current||current.status==='cancelled'){
            showToast(
              'Este pedido se eliminó o canceló en otra pestaña.'
            );
            return;
          }

          Object.assign(current,{
            customer:draft.customer,
            phone:draft.phone,
            products:draft.products,
            totals:draft.totals,
            updatedAt:new Date().toISOString()
          });


          saveOrders();

          renderAll();

          openOrder(
            orderNumber
          );


          showToast(
            'Pedido actualizado correctamente.'
          );

        }
      );


    orderDetail
      .querySelector(
        '[data-cancel-order-editor]'
      )
      ?.addEventListener(
        'click',
        ()=>{



          openOrder(
            orderNumber
          );

        }
      );


    orderDetail
      .querySelector(
        '[data-close-editor]'
      )
      ?.addEventListener(
        'click',
        ()=>{



          orderDialog.close();

        }
      );

  }


  renderEditor();

 }

function openOrder(orderNumber){

  const o=orders.find(
    x=>x.orderNumber===orderNumber
  );


  if(!o)return;


  const products=(o.products||[])
    .map(p=>`

      <div class="detail-product">

        <div>

          <strong>
            ${escapeHTML(p.name)}
          </strong>

          <br>

          <small>
            ${escapeHTML(p.presentation)}
          </small>

        </div>

        <div>
          ${p.quantity}
        </div>

        <div>
          ${escapeHTML(
            money(p.total,p.currency)
          )}
        </div>

      </div>

    `)
    .join('');


  const cancellation=o.cancellation?`

    <div
      style="
        margin-top:15px;
        padding:14px;
        background:#fff7f7;
        border:1px solid #e5caca;
        border-radius:14px
      "
    >

      <strong>
        ❌ Información de cancelación
      </strong>

      <p style="margin:8px 0">

        <b>Estado:</b>

        ${
          o.cancellation.type==='partial'
            ?'Cancelación parcial'
            :'Cancelación total'
        }

      </p>

      <p style="margin:8px 0">

        <b>Motivo:</b>

        ${escapeHTML(
          o.cancellation.reason
        )}

      </p>

      <p style="margin:8px 0">

        <b>Productos cancelados:</b><br>

        ${
          (o.cancellation.products||[])
            .map(p=>
              `• ${escapeHTML(p.name)} — ${p.quantity} ${escapeHTML(p.presentation)}`
            )
            .join('<br>')
        }

      </p>

      <small>
        ${escapeHTML(
          formatDate(
            o.cancellation.cancelledAt
          )
        )}
      </small>

    </div>

  `:'';


  const cancellationButton=`

    ${o.cancellation?`
      <button
        type="button"
        data-send-cancellation="${o.orderNumber}"
      >
        👤 Enviar cancelación al cliente
      </button>
    `:''}

    ${o.status!=='cancelled'?`
      <button
        type="button"
        class="danger"
        data-cancel-order="${o.orderNumber}"
      >
        ❌ Cancelar pedido
      </button>
    `:''}

  `;


  orderDetail.innerHTML=`

    <div class="order-detail">

      <button
        type="button"
        class="dialog-x"
        data-close-order
        aria-label="Cerrar"
      >
        ×
      </button>


      <div class="detail-top">

        <div>

          <div class="detail-number">
            ${escapeHTML(
              o.orderNumber
            )}
          </div>

          <div class="detail-date">

            ${escapeHTML(
              formatDate(o.createdAt)
            )}

            · Semana ${o.week}

            ${o.previousOrderNumbers?.length
              ?`<br>Número anterior: ${escapeHTML(o.previousOrderNumbers.join(', '))}`
              :''}

          </div>

        </div>


        <span
          class="status-badge ${statusClass(o.status)}"
        >
          ${escapeHTML(
            statusLabel(o.status)
          )}
        </span>

      </div>


      <div class="detail-customer">

        <div class="detail-box">

          <small>CLIENTE</small>

          <strong>
            ${escapeHTML(o.customer)}
          </strong>

        </div>


        <div class="detail-box">

          <small>TELÉFONO</small>

          <strong>
            ${escapeHTML(o.phone)}
          </strong>

        </div>

      </div>


      <div class="detail-products">

        <h3>Productos</h3>

        ${products}

      </div>


      <div class="detail-totals">

        <div class="detail-total">
          ${escapeHTML(
            formatTotals(o.totals)
          )}
        </div>

      </div>


      ${cancellation}


      <div class="detail-actions">

<button
  type="button"
  data-edit-order="${o.orderNumber}"
  ${o.status==='cancelled'?'disabled':''}
>
  ✏️ Editar pedido
</button>

        <button
          type="button"
          data-status="${o.orderNumber}"
          ${o.status==='cancelled'?'disabled':''}
        >
          🔄 Cambiar estado
        </button>


        <button
          type="button"
          data-send-client="${o.orderNumber}"
        >
          👤 Enviar al cliente
        </button>


        <button
          type="button"
          data-send-info="${o.orderNumber}"
        >
          ‼️ Informaciones importantes
        </button>


        <button
          type="button"
          data-send-biller="${o.orderNumber}"
          data-biller="1"
        >
          🧾 Enviar a facturadora 1
        </button>


        <button
          type="button"
          data-send-biller="${o.orderNumber}"
          data-biller="2"
        >
          🧾 Enviar a facturadora 2
        </button>


        <button
          type="button"
          data-add-waiting-order="${o.orderNumber}"
        >
          ⏳ Añadir a lista de espera
        </button>


        <button
          type="button"
          data-copy-order="${o.orderNumber}"
        >
          📋 Copiar pedido
        </button>


        ${cancellationButton}


        <button
          type="button"
          class="danger"
          data-delete-order="${o.orderNumber}"
        >
          🗑️ Eliminar
        </button>

      </div>

    </div>
  `;


  orderDialog.showModal();


  orderDetail
    .querySelector('[data-close-order]')
    ?.addEventListener(
      'click',
      ()=>orderDialog.close()
    );


  orderDetail
    .querySelector('[data-send-client]')
    ?.addEventListener(
      'click',
      ()=>sendToClient(orderNumber)
    );


  orderDetail
    .querySelector('[data-send-info]')
    ?.addEventListener(
      'click',
      ()=>sendImportantInfo(orderNumber)
    );


  orderDetail
    .querySelectorAll('[data-send-biller]')
    .forEach(button=>{

      button.addEventListener(
        'click',
        ()=>sendToBiller(
          orderNumber,
          button.dataset.biller
        )
      );

    });


  orderDetail
    .querySelector('[data-add-waiting-order]')
    ?.addEventListener('click',()=>addWaitingFromOrder(o,0));


  orderDetail
    .querySelector('[data-copy-order]')
    ?.addEventListener(
      'click',
      ()=>copyOrder(orderNumber)
    );

orderDetail
  .querySelector('[data-edit-order]')
  ?.addEventListener(
    'click',
    ()=>openOrderEditor(
      orderNumber
    )
  );
    
  orderDetail
    .querySelector('[data-status]')
    ?.addEventListener(
      'click',
      ()=>changeStatus(orderNumber)
    );


  orderDetail
    .querySelector('[data-cancel-order]')
    ?.addEventListener(
      'click',
      ()=>cancelOrder(orderNumber)
    );


  orderDetail
    .querySelector('[data-send-cancellation]')
    ?.addEventListener(
      'click',
      ()=>sendCancellationToClient(
        orderNumber
      )
    );


  orderDetail
    .querySelector('[data-delete-order]')
    ?.addEventListener(
      'click',
      ()=>deleteOrder(orderNumber)
    );
}


/* ==========================================
   CAMBIAR ESTADO
========================================== */

function changeStatus(orderNumber){

  const order=orders.find(
    o=>o.orderNumber===orderNumber
  );


  if(!order)return;


  if(order.status==='cancelled')
    return showToast(
      'Este pedido ya está cancelado.'
    );


  const detail=
    document.getElementById(
      'orderDetail'
    );


  const button=
    detail.querySelector(
      '[data-status]'
    );


  if(
    !button||
    detail.querySelector(
      '[data-status-editor]'
    )
  )
    return;


  const box=document.createElement('div');

  box.dataset.statusEditor='';


  box.innerHTML=`

    <div
      style="
        margin-top:15px;
        padding:15px;
        background:#f6f4ef;
        border:1px solid #ddd;
        border-radius:14px
      "
    >

      <label
        style="
          display:block;
          font-weight:700;
          margin-bottom:8px
        "
      >
        Cambiar estado del pedido
      </label>


      <select
        data-status-select
        style="
          width:100%;
          padding:12px;
          border:1px solid #ccc;
          border-radius:10px;
          font-size:16px;
          background:#fff
        "
      >

        <option
          value="pending"
          ${order.status==='pending'?'selected':''}
        >
          Pendiente
        </option>


        <option
          value="invoiced"
          ${order.status==='invoiced'?'selected':''}
        >
          Facturado
        </option>

      </select>


      <div
        style="
          display:flex;
          gap:8px;
          margin-top:10px
        "
      >

        <button
          type="button"
          data-save-status
          style="
            flex:1;
            padding:11px;
            border:0;
            border-radius:10px;
            background:#263a32;
            color:#fff;
            font-weight:700
          "
        >
          ✓ Guardar
        </button>


        <button
          type="button"
          data-cancel-status
          style="
            flex:1;
            padding:11px;
            border:1px solid #ccc;
            border-radius:10px;
            background:#fff;
            font-weight:600
          "
        >
          Cancelar
        </button>

      </div>

    </div>

  `;


  button.insertAdjacentElement(
    'afterend',
    box
  );


  button.hidden=true;


  const select=
    box.querySelector(
      '[data-status-select]'
    );


  box.querySelector(
    '[data-save-status]'
  ).onclick=()=>{

    syncFromStorage();

    const current=orders.find(
      o=>o.orderNumber===orderNumber
    );

    if(!current||current.status==='cancelled')
      return showToast(
        'Este pedido se eliminó o canceló en otra pestaña.'
      );

    order.status=current.status=select.value;

    saveOrders();

    box.remove();

    button.hidden=false;

    renderAll();


    const badge=
      detail.querySelector(
        '.detail-top .status-badge'
      );


    if(badge){

      badge.className=
        `status-badge ${statusClass(order.status)}`;

      badge.textContent=
        statusLabel(order.status);
    }


    showToast(
      `Estado cambiado a: ${statusLabel(order.status)}`
    );
  };


  box.querySelector(
    '[data-cancel-status]'
  ).onclick=()=>{

    box.remove();

    button.hidden=false;
  };


  select.focus();
}


/* ==========================================
   CANCELAR PEDIDO
========================================== */

function cancelOrder(orderNumber){

  const order=orders.find(
    o=>o.orderNumber===orderNumber
  );


  if(!order)return;


  if(order.status==='cancelled')
    return showToast(
      'Este pedido ya está cancelado.'
    );


  const detail=
    document.getElementById(
      'orderDetail'
    );


  if(
    detail.querySelector(
      '[data-cancellation-editor]'
    )
  )
    return;


  const button=
    detail.querySelector(
      '[data-cancel-order]'
    );


  if(!button)return;


  const box=document.createElement('div');

  box.dataset.cancellationEditor='';


  box.innerHTML=`

    <div
      style="
        margin-top:15px;
        padding:15px;
        background:#fff7f7;
        border:1px solid #e5caca;
        border-radius:14px
      "
    >

      <strong
        style="
          display:block;
          margin-bottom:12px
        "
      >
        ❌ Cancelar pedido
      </strong>


      <label
        style="
          display:block;
          font-weight:700;
          margin-bottom:8px
        "
      >
        Tipo de cancelación
      </label>


      <div
        style="
          display:flex;
          gap:15px;
          flex-wrap:wrap;
          margin-bottom:14px
        "
      >

        <label>

          <input
            type="radio"
            name="cancelType"
            value="total"
            checked
          >

          Cancelación total

        </label>


        <label>

          <input
            type="radio"
            name="cancelType"
            value="partial"
          >

          Cancelación parcial

        </label>

      </div>


      <div
        data-cancel-products
        hidden
      >

        <label
          style="
            display:block;
            font-weight:700;
            margin-bottom:8px
          "
        >
          Cantidades a cancelar
        </label>


        ${(order.products||[])
          .map((p,i)=>`

            <div
              style="
                display:flex;
                align-items:center;
                gap:8px;
                margin-bottom:9px
              "
            >

              <div style="flex:1">

                <strong>
                  ${escapeHTML(p.name)}
                </strong>

                <small
                  style="display:block"
                >
                  Pedidas:
                  ${p.quantity}
                  ${escapeHTML(p.presentation)}
                </small>

              </div>


              <input
                type="number"
                min="0"
                max="${p.quantity}"
                value="0"
                data-cancel-qty="${i}"
                style="
                  width:75px;
                  padding:9px;
                  border:1px solid #ccc;
                  border-radius:8px
                "
              >

            </div>

          `)
          .join('')}

      </div>


      <label
        style="
          display:block;
          font-weight:700;
          margin:12px 0 6px
        "
      >
        Motivo de la cancelación
      </label>


      <textarea
        data-cancel-reason
        rows="4"
        placeholder="Escribe el motivo..."
        style="
          width:100%;
          padding:10px;
          border:1px solid #ccc;
          border-radius:10px;
          resize:vertical
        "
      ></textarea>


      <div
        style="
          display:flex;
          gap:8px;
          margin-top:10px
        "
      >

        <button
          type="button"
          data-save-cancellation
          style="
            flex:1;
            padding:11px;
            border:0;
            border-radius:10px;
            background:#9b3030;
            color:#fff;
            font-weight:700
          "
        >
          ✓ Guardar cancelación
        </button>


        <button
          type="button"
          data-cancel-cancellation
          style="
            flex:1;
            padding:11px;
            border:1px solid #ccc;
            border-radius:10px;
            background:#fff;
            font-weight:600
          "
        >
          Cancelar
        </button>

      </div>

    </div>

  `;


  button.insertAdjacentElement(
    'afterend',
    box
  );


  button.hidden=true;


  const productsBox=
    box.querySelector(
      '[data-cancel-products]'
    );


  box.querySelectorAll(
    '[name="cancelType"]'
  ).forEach(radio=>{

    radio.addEventListener(
      'change',
      ()=>{

        productsBox.hidden=
          radio.value!=='partial';

      }
    );

  });


  box.querySelector(
    '[data-save-cancellation]'
  )
  .addEventListener(
    'click',
    ()=>saveCancellation(
      orderNumber
    )
  );


  box.querySelector(
    '[data-cancel-cancellation]'
  )
  .addEventListener(
    'click',
    ()=>{

      box.remove();

      button.hidden=false;

    }
  );


  box.querySelector(
    '[data-cancel-reason]'
  ).focus();
}


/* ==========================================
   GUARDAR CANCELACIÓN
========================================== */

function saveCancellation(orderNumber){

  syncFromStorage();

  const order=orders.find(
    o=>o.orderNumber===orderNumber
  );


  if(!order||order.status==='cancelled')
    return showToast(
      'Este pedido se eliminó o canceló en otra pestaña.'
    );


  const box=document.querySelector(
    '[data-cancellation-editor]'
  );


  if(!box)return;


  let type=
    box.querySelector(
      '[name="cancelType"]:checked'
    )?.value;


  const reason=
    box.querySelector(
      '[data-cancel-reason]'
    )?.value.trim();


  if(!reason)
    return showToast(
      'Debes escribir el motivo de la cancelación.'
    );


  let cancelledProducts=[];
  const cancelledQty={};


  /* CANCELACIÓN TOTAL */

  if(type==='total'){

    cancelledProducts=
      (order.products||[])
        .map(p=>({
          name:p.name,
          quantity:p.quantity,
          presentation:p.presentation
        }));
  }


  /* CANCELACIÓN PARCIAL */

  else{

    box.querySelectorAll(
      '[data-cancel-qty]'
    )
    .forEach(input=>{

      const index=
        Number(
          input.dataset.cancelQty
        );


      const product=
        order.products[index];


      if(!product)return;


      const max=
        Number(product.quantity)||0;


      const qty=Math.min(
        Math.max(
          Math.floor(Number(input.value))||0,
          0
        ),
        max
      );


      if(qty>0){

        cancelledQty[index]=qty;


        cancelledProducts.push({
          name:product.name,
          quantity:qty,
          presentation:product.presentation
        });

      }

    });


    if(!cancelledProducts.length)
      return showToast(
        'Selecciona al menos una cantidad para cancelar.'
      );
  }


  /* GUARDAR */

  /*
    En una cancelación parcial el pedido sigue activo
    con las cantidades que quedan.
  */

  if(type==='partial'){

    const remaining=(order.products||[])
      .map((p,index)=>({
        ...p,
        quantity:
          Number(p.quantity)-
          (cancelledQty[index]||0)
      }))
      .filter(p=>p.quantity>0);

    if(remaining.length){
      order.products=remaining;
      recalculateOrderTotals(order);
    }else{
      type='total';
    }
  }

  if(type==='total')
    order.status='cancelled';

  if(order.cancellation)
    order.previousCancellations=[
      ...(order.previousCancellations||[]),
      order.cancellation
    ];

  order.updatedAt=new Date().toISOString();

  order.cancellation={

    type:type,

    reason:reason,

    products:cancelledProducts,

    cancelledAt:
      new Date().toISOString(),

    clientNotified:false

  };


  saveOrders();


  /*
    NO abre WhatsApp automáticamente.
  */

  orderDialog.close();

  renderAll();

  openOrder(orderNumber);


  showToast(
    type==='partial'
      ?`Cancelación parcial guardada. El pedido ${order.orderNumber} sigue activo.`
      :`Pedido ${order.orderNumber} cancelado correctamente.`
  );
}


/* ==========================================
   ELIMINAR
========================================== */

function deleteOrder(orderNumber){

  const o=orders.find(
    x=>x.orderNumber===orderNumber
  );


  if(!o)return;


  if(
    !confirm(
      `¿Eliminar el pedido ${o.orderNumber}?`
    )
  )
    return;


  syncFromStorage();
  rememberOrderNumber(orderNumber);

  orders=orders.filter(
    x=>x.orderNumber!==orderNumber
  );


  saveOrders();

  orderDialog.close();

  renderAll();


  showToast(
    'Pedido eliminado.'
  );
}


/* ==========================================
   WHATSAPP
========================================== */

function buildOrderMessage(o){

  const lines=(o.products||[])
    .map(p=>
      `• ${p.name} — ${p.quantity} ${p.presentation} × ${money(p.unitPrice,p.currency)} = ${money(p.total,p.currency)}`
    );


  let totals='';


  if(Number(o.totals?.CUP)>0)
    totals+=
      `💰 TOTAL CUP: ${money(o.totals.CUP,'CUP')}\n`;


  if(Number(o.totals?.USD)>0)
    totals+=
      `💵 TOTAL USD: ${money(o.totals.USD,'USD')}\n`;


  return`🛍️ PEDIDO PANACEA

🔢 Pedido: ${o.orderNumber}

👤 Cliente: ${o.customer}
📞 Teléfono: ${o.phone}

📦 PRODUCTOS
${lines.join('\n')}

━━━━━━━━━━━━━━
${totals}
📌 Estado: ${statusLabel(o.status)}`;
}


function buildClientMessage(o){

  const lines=(o.products||[])
    .map(p=>
      `• ${p.name} - ${p.quantity} - ${p.presentation}`
    );


  const state={

    pending:
      'Pendiente de Facturación',

    confirmed:
      'Confirmado',

    invoiced:
      'Facturado',

    delivered:
      'Entregado',

    cancelled:
      'Cancelado'

  }[o.status]||
    'Pendiente de Facturación';


  return`Estimado cliente su # de preorden es: *${o.orderNumber}*

👤 *Nombre:* ${o.customer}

📦 *Productos:*
${lines.join('\n')}

📌 Estado: ${state}.

❗️Esta preorden no reserva su producto. La compra solo está asegurada una vez obtenga la factura del producto en nuestra oficina❗️
✅ Usted fue atendido por: *Alejandro* - Gestor de Ventas. Información que debe comunicar a la facturadora que lo atienda.

Disfrute su producto🔖`;
}


function buildCancellationMessage(o){

  const c=o.cancellation||{};


  const type=
    c.type==='partial'
      ?'Cancelación parcial'
      :'Cancelación total';


  const lines=(c.products||[])
    .map(p=>
      `• ${p.name} - ${p.quantity} - ${p.presentation}`
    );


  return`Estimado cliente su preorden *${o.orderNumber}* ${c.type==='partial'?'ha sido cancelada parcialmente':'ha sido cancelada'}:

👤 *Nombre:* ${o.customer}

📦 *Productos y Cantidades Canceladas:*
${lines.join('\n')}

📌 Estado: ${type}
🖇 *Motivos:* ${c.reason||''}

Disculpe las molestias ocasionadas.

Gestor de Ventas - Alejandro.`;
}


function normalizeCubanPhone(phone){

  let v=String(phone||'')
    .replace(/[^\d]/g,'');


  if(v.startsWith('00'))
    v=v.slice(2);


  /* Los móviles cubanos tienen 8 cifras y muchos empiezan por 53:
     sin prefijo del país hay que añadirlo siempre. */
  return v.length===8
    ?`53${v}`
    :v;
}


/* Los teléfonos no van en el código, que es público: se guardan en este navegador. */
const BILLER_PHONES_KEY='panacea-admin-biller-phones';

function loadBillerPhones(){
  try{
    return JSON.parse(localStorage.getItem(BILLER_PHONES_KEY)||'{}')||{};
  }catch(e){
    return{};
  }
}

function saveBillerPhones(phones){
  localStorage.setItem(BILLER_PHONES_KEY,JSON.stringify(phones));
  renderBillerPhones();
}

function renderBillerPhones(){
  const phones=loadBillerPhones();
  [1,2].forEach(n=>{
    document.getElementById(`billerPhone${n}`).value=phones[n]||'';
  });
}

function submitBillerPhones(){

  const phones={};

  for(const n of [1,2]){

    const value=document.getElementById(`billerPhone${n}`).value.trim();

    if(!value)continue;

    if(!/^53[0-9]{8}$/.test(normalizeCubanPhone(value)))
      return showToast(`Revisa el teléfono de la facturadora ${n}: deben ser 8 cifras.`);

    phones[n]=value;
  }

  saveBillerPhones(phones);
  showToast('Teléfonos guardados en este navegador.');
}


function sendToBiller(orderNumber,billerNumber){

  const o=orders.find(
    x=>x.orderNumber===orderNumber
  );


  if(!o)return;


  const phone=normalizeCubanPhone(loadBillerPhones()[billerNumber]);


  if(!phone){

    orderDialog.close();

    const input=document.getElementById(`billerPhone${billerNumber}`);
    input.scrollIntoView({block:'center'});
    input.focus();

    return showToast(
      `Escribe y guarda el teléfono de la facturadora ${billerNumber}.`
    );
  }


  window.open(
    `https://wa.me/${phone}?text=${encodeURIComponent(
      buildClientMessage(o)
    )}`,
    '_blank'
  );


  showToast(
    `Abriendo WhatsApp de la facturadora ${billerNumber}.`
  );
}


function sendToClient(orderNumber){

  const o=orders.find(
    x=>x.orderNumber===orderNumber
  );


  if(!o)return;


  const phone=
    normalizeCubanPhone(o.phone);


  if(!phone)
    return showToast(
      'El teléfono del cliente no es válido.'
    );


  window.open(
    `https://wa.me/${phone}?text=${encodeURIComponent(
      buildClientMessage(o)
    )}`,
    '_blank'
  );


  showToast(
    'Abriendo WhatsApp del cliente.'
  );
}


/* ==========================================
   ENVIAR CANCELACIÓN
========================================== */

function sendCancellationToClient(orderNumber){

  syncFromStorage();

  const o=orders.find(
    x=>x.orderNumber===orderNumber
  );


  if(!o)return;


  if(!o.cancellation)
    return showToast(
      'Este pedido no tiene una cancelación guardada.'
    );


  const phone=
    normalizeCubanPhone(o.phone);


  if(!phone)
    return showToast(
      'El teléfono del cliente no es válido.'
    );


  window.open(
    `https://wa.me/${phone}?text=${encodeURIComponent(
      buildCancellationMessage(o)
    )}`,
    '_blank'
  );


  o.cancellation.clientNotified=true;

  o.cancellation.clientNotifiedAt=
    new Date().toISOString();


  saveOrders();


  showToast(
    'WhatsApp abierto con la cancelación preparada.'
  );
}


/* ==========================================
   INFORMACIONES IMPORTANTES
========================================== */

function buildImportantInfoMessage(){

  return`‼️Informaciones importantes:‼️

🧾 *Facturación:*
Callejón de los Prorestante esq. Colón, Nuevo Vedado.
▪︎ https://www.google.com/maps/search/?api=1&query=23.1195366%2C-82.3967783

📍 *Retiro en almacén:*
Agro de la EJT. Ubicado cerca de la Ciudad Deportiva. Al lado de los cajeros y la TRD.
▪︎ https://www.google.com/maps/search/?api=1&query=23.103866%2C-82.390748

⏰ *Horario:* Lunes a Viernes 10:00 a.m - 4:00 p.m | Sábados 9:30 a.m - 2:00 p.m.

💰 *Método de pago:* Efectivo (solo se recibe 20% en billetes de 50 CUP y 30% en billetes de 100 CUP por compra).`;
}


function sendImportantInfo(orderNumber){

  const o=orders.find(
    x=>x.orderNumber===orderNumber
  );


  if(!o)return;


  const phone=
    normalizeCubanPhone(o.phone);


  if(!phone)
    return showToast(
      'El teléfono del cliente no es válido.'
    );


  window.open(
    `https://wa.me/${phone}?text=${encodeURIComponent(
      buildImportantInfoMessage()
    )}`,
    '_blank'
  );


  showToast(
    'Abriendo WhatsApp con las informaciones importantes.'
  );
}


/* ==========================================
   COPIAR PEDIDO
========================================== */

async function copyOrder(orderNumber){

  const o=orders.find(
    x=>x.orderNumber===orderNumber
  );


  if(!o)return;


  try{

    await navigator.clipboard.writeText(
      buildOrderMessage(o)
    );


    showToast(
      'Pedido copiado al portapapeles.'
    );


  }catch(e){

    showToast(
      'No se pudo copiar automáticamente.'
    );

  }
}



/* RESPALDOS */
function loadBackupMeta(){try{return JSON.parse(localStorage.getItem(BACKUP_META_KEY)||'{}')}catch(e){return{}}}
/* Huella corta de un pedido o solicitud, para saber si cambió desde el respaldo. */
function backupFingerprint(x){const t=JSON.stringify(x);let h=5381;for(let i=0;i<t.length;i++)h=((h*33)^t.charCodeAt(i))>>>0;return h.toString(36)}
function backupFingerprints(){const m={};orders.forEach(o=>{m['p:'+o.orderNumber]=backupFingerprint(o)});waitingCustomers.forEach(w=>{m['e:'+w.id]=backupFingerprint(w)});return m}
function updateBackupUI(){
  const m=loadBackupMeta(),l=document.getElementById('lastBackupDate'),c=document.getElementById('ordersSinceBackup'),s=document.getElementById('backupStatus');
  if(!l)return;
  const n=getOrdersSinceBackup();
  l.textContent=m.lastBackupDate?formatDate(m.lastBackupDate):'Nunca';
  c.textContent=n;
  s.textContent=!m.lastBackupDate
    ?'Aún no has creado una copia externa'
    :n?'Tienes cambios sin respaldar'
    :m.fingerprints?'Todos los cambios están respaldados'
    :'Crea un respaldo nuevo para comprobar tus cambios';
}
function downloadBlob(b,n){const u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download=n;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000)}
function stamp(){const d=new Date(),p=n=>String(n).padStart(2,'0');return`${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}`}
function exportOrdersJSON(){syncFromStorage();const d=new Date().toISOString();downloadBlob(new Blob([JSON.stringify({app:'PANACEA',type:'orders-backup',version:2,exportedAt:d,totalOrders:orders.length,totalWaitingCustomers:waitingCustomers.length,orders,waitingCustomers,billerPhones:loadBillerPhones()},null,2)],{type:'application/json'}),`panacea_respaldo_${stamp()}.json`);localStorage.setItem(BACKUP_META_KEY,JSON.stringify({lastBackupDate:d,lastBackupOrderCount:orders.length,fingerprints:backupFingerprints()}));updateBackupUI();showToast(`✅ Respaldo creado correctamente. ${orders.length} pedidos y ${waitingCustomers.length} solicitudes en espera guardados.`)}
/* CARGAR LIBRERÍA EXCEL */
function loadXLSX(){
  return new Promise((resolve,reject)=>{
    if(window.XLSX){
      resolve(window.XLSX);
      return;
    }

    const script=document.createElement('script');
    script.src='https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';

    script.onload=()=>{
      if(window.XLSX){
        resolve(window.XLSX);
      }else{
        reject(new Error('No se pudo cargar la librería de Excel.'));
      }
    };

    script.onerror=()=>{
      reject(new Error('No se pudo cargar la librería de Excel.'));
    };

    document.head.appendChild(script);
  });
}
async function exportOrdersExcel(){
  try{
    const XLSX=await loadXLSX();

    const rows=[
      [
        'Pedido',
        'Fecha',
        'Cliente',
        'Teléfono',
        'Productos',
        'Cantidad',
        'Estado'
      ]
    ];

    /* Guardamos dónde comienza y termina cada pedido */
    const orderRanges=[];

    orders.forEach(o=>{
      const products=o.products||[];

      /* Pedido sin productos */
      if(products.length===0){
        const startRow=rows.length;

        rows.push([
          `#${o.orderNumber||''}`,
          formatDate(o.createdAt),
          o.customer||'',
          o.phone||'',
          '',
          '',
          statusLabel(o.status)
        ]);

        orderRanges.push({
          start:startRow,
          end:startRow
        });

        return;
      }

      const startRow=rows.length;

      products.forEach((p,index)=>{
        const name=
          p.name||
          p.product||
          p.title||
          'Producto';

        const qty=
          p.quantity??
          p.qty??
          1;

        rows.push([
          index===0 ? `#${o.orderNumber||''}` : '',
          index===0 ? formatDate(o.createdAt) : '',
          index===0 ? (o.customer||'') : '',
          index===0 ? (o.phone||'') : '',
          name,
          qty,
          index===0 ? statusLabel(o.status) : ''
        ]);
      });

      orderRanges.push({
        start:startRow,
        end:rows.length-1
      });
    });

    /* Crear hoja */
    const ws=XLSX.utils.aoa_to_sheet(rows);

    /* Ancho de columnas */
    ws['!cols']=[
      {wch:12}, // Pedido
      {wch:20}, // Fecha
      {wch:28}, // Cliente
      {wch:18}, // Teléfono
      {wch:35}, // Productos
      {wch:12}, // Cantidad
      {wch:18}  // Estado
    ];

    /* Altura de filas */
    ws['!rows']=rows.map((row,index)=>{
      return index===0
        ?{hpt:26}
        :{hpt:23};
    });

    /* Congelar encabezado */
    ws['!freeze']={
      xSplit:0,
      ySplit:1
    };

    /*
      ESTILOS VISUALES
      Se aplican mediante el sistema de estilos
      disponible en la librería XLSX cargada.
    */

    /* Encabezado */
    for(let col=0;col<7;col++){
      const cell=ws[
        XLSX.utils.encode_cell({
          r:0,
          c:col
        })
      ];

      if(cell){
        cell.s={
          font:{
            bold:true
          },
          alignment:{
            horizontal:'center',
            vertical:'center',
            wrapText:true
          },
          border:{
            top:{
              style:'thin'
            },
            bottom:{
              style:'thin'
            },
            left:{
              style:'thin'
            },
            right:{
              style:'thin'
            }
          }
        };
      }
    }

    /*
      BORDES POR CADA PEDIDO
      Cada pedido queda visualmente
      separado de los demás.
    */

    orderRanges.forEach(range=>{
      for(let r=range.start;r<=range.end;r++){

        for(let c=0;c<7;c++){

          const cell=ws[
            XLSX.utils.encode_cell({
              r:r,
              c:c
            })
          ];

          if(!cell)continue;

          const border={};

          /* Borde superior del pedido */
          if(r===range.start){
            border.top={
              style:'thin'
            };
          }

          /* Borde inferior del pedido */
          if(r===range.end){
            border.bottom={
              style:'thin'
            };
          }

          /* Borde izquierdo */
          if(c===0){
            border.left={
              style:'thin'
            };
          }

          /* Borde derecho */
          if(c===6){
            border.right={
              style:'thin'
            };
          }

          cell.s={
            ...(cell.s||{}),
            alignment:{
              vertical:'center',
              wrapText:true
            },
            border:{
              ...(cell.s?.border||{}),
              ...border
            }
          };
        }
      }
    });

    /* Alinear cantidades al centro */
    orderRanges.forEach(range=>{
      for(let r=range.start;r<=range.end;r++){

        const cell=ws[
          XLSX.utils.encode_cell({
            r:r,
            c:5
          })
        ];

        if(cell){
          cell.s={
            ...(cell.s||{}),
            alignment:{
              horizontal:'center',
              vertical:'center'
            }
          };
        }
      }
    });

    /* Filtro automático */
    ws['!autofilter']={
      ref:ws['!ref']
    };

    /* Crear libro */
    const wb=XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(
      wb,
      ws,
      'Pedidos'
    );

    /* Generar Excel REAL */
    XLSX.writeFile(
      wb,
      `panacea_pedidos_${stamp()}.xlsx`
    );

    showToast(
      `📊 Excel creado correctamente. ${orders.length} pedidos exportados.`
    );

  }catch(error){

    console.error(
      'Error al generar Excel:',
      error
    );

    showToast(
      '❌ No se pudo generar el archivo Excel.'
    );
  }
          }

function sameOrder(a,b){
  return ['orderNumber','createdAt','customer','phone','products','status','totals','cancellation']
    .every(k=>JSON.stringify(a[k]??null)===JSON.stringify(b[k]??null));
}

/* ==========================================
   RESTAURACIÓN CON RESOLUCIÓN DE CONFLICTOS
========================================== */

/*
  Dos dispositivos pueden dar el mismo número a pedidos distintos.
  Lo que identifica a un pedido es cuándo se creó y su mensaje original.
*/
function orderIdentity(order){
  return order?.createdAt
    ?`${order.createdAt}|${order.rawMessage||''}`
    :`número|${order?.orderNumber}`;
}


function freeOrderNumber(number,taken){

  const m=String(number||'').match(/^(.*-)(\d+)$/);
  const prefix=m?m[1]:`${number}-`;

  let n=Number(loadOrderSeq()[prefix])||0;

  taken.forEach(x=>{
    const rest=x.startsWith(prefix)?x.slice(prefix.length):'';
    if(/^\d+$/.test(rest))n=Math.max(n,Number(rest));
  });

  return prefix+String(n+1).padStart(3,'0');
}


function renumberOrder(order,to){
  return{
    ...order,
    orderNumber:to,
    previousOrderNumbers:[
      ...new Set([...(order.previousOrderNumbers||[]),order.orderNumber])
    ].filter(x=>x!==to)
  };
}


/*
  Decide qué hacer con cada pedido del respaldo sin modificar nada.
  Si un número ya lo usa otro pedido, se conservan los dos
  y el que llega recibe un número libre.
*/
function planRestore(currentOrders,backupOrders){

  const plan={
    orders:[...currentOrders],
    newOrders:[],
    equalOrders:[],
    changedOrders:[],
    renumbered:[]
  };

  const used=new Set(currentOrders.map(o=>String(o.orderNumber)));
  const reserved=new Set([...used,...backupOrders.map(o=>String(o.orderNumber))]);
  const incoming=[];

  backupOrders.forEach(backup=>{

    const id=orderIdentity(backup);
    const index=plan.orders.findIndex(o=>orderIdentity(o)===id);

    if(index===-1){
      incoming.push(backup);
      return;
    }

    let current=plan.orders[index];
    const from=String(current.orderNumber);
    const to=String(backup.orderNumber);

    /* El otro dispositivo ya le cambió el número: se usa el mismo aquí. */
    if(from!==to&&(backup.previousOrderNumbers||[]).includes(from)&&!used.has(to)){
      used.delete(from);
      used.add(to);
      current=plan.orders[index]=renumberOrder(current,to);
      plan.renumbered.push({customer:current.customer,from,to});
    }

    const candidate={...backup,orderNumber:current.orderNumber};

    if(current.previousOrderNumbers)
      candidate.previousOrderNumbers=current.previousOrderNumbers;

    if(sameOrder(current,candidate))
      plan.equalOrders.push(candidate);
    else
      plan.changedOrders.push({current,backup:candidate});
  });

  /* Primero los que conservan su número; después los que necesitan otro. */
  const clashing=[];

  incoming.forEach(order=>{
    const number=String(order.orderNumber);
    if(used.has(number)){
      clashing.push(order);
      return;
    }
    used.add(number);
    plan.newOrders.push(order);
  });

  clashing.sort((a,b)=>String(a.orderNumber).localeCompare(String(b.orderNumber)));

  clashing.forEach(order=>{
    const from=String(order.orderNumber);
    const to=freeOrderNumber(from,new Set([...used,...reserved]));
    used.add(to);
    plan.newOrders.push(renumberOrder(order,to));
    plan.renumbered.push({customer:order.customer,from,to});
  });

  return plan;
}


let pendingRestoreAnalysis=null;
let restoreConflictIndex=0;
let restoreConflictChoices=[];

function restoreProductText(order){
  const products=Array.isArray(order?.products)?order.products:[];
  if(!products.length)return '—';

  return products.map(product=>{
    const name=product.name||product.product||product.title||'Producto';
    const qty=product.quantity??product.qty??1;
    return `${name} ×${qty}`;
  }).join(', ');
}

function restoreField(value){
  return escapeHTML(value??'—');
}

function getRestoreOrderSummary(order){
  return {
    'Fecha':formatDate(order.createdAt)||'—',
    'Cliente':order.customer||'—',
    'Teléfono':order.phone||'—',
    'Productos':restoreProductText(order),
    'Estado':statusLabel(order.status),
    'Total':formatTotals(order.totals)
  };
}

function renderRestoreOrderColumn(title,order,type){
  const data=getRestoreOrderSummary(order);

  return `
    <article class="restore-order-column restore-${type}">
      <div class="restore-order-column-head">
        <span class="restore-choice-dot"></span>
        <strong>${title}</strong>
      </div>
      <div class="restore-order-number">
        Pedido #${escapeHTML(order.orderNumber)}
      </div>
      <div class="restore-order-fields">
        ${Object.entries(data).map(([label,value])=>`
          <div class="restore-order-field">
            <small>${escapeHTML(label)}</small>
            <span>${escapeHTML(value)}</span>
          </div>
        `).join('')}
      </div>
    </article>
  `;
}

function renderRestoreAnalysis(analysis){
  const box=document.getElementById('restoreAnalysis');

  pendingRestoreAnalysis=analysis;
  restoreConflictIndex=0;
  restoreConflictChoices=analysis.changedOrders.map(()=> 'current');

  const intro=document.getElementById('restoreIntro');
  if(intro)intro.hidden=true;

  box.hidden=false;

  renderRestoreSummary();
}

function renderRestoreSummary(){
  const analysis=pendingRestoreAnalysis;
  const box=document.getElementById('restoreAnalysis');

  if(!analysis||!box)return;

  const changed=analysis.changedOrders.length;
  const selectedBackup=restoreConflictChoices.filter(choice=>choice==='backup').length;

  box.innerHTML=`
    <div class="restore-analysis-header">
      <p class="admin-eyebrow">SEGURIDAD</p>
      <h2>Análisis del respaldo</h2>
      <p>Revisa el resultado antes de aplicar cualquier modificación.</p>
    </div>

    <div class="restore-summary">
      <strong>📥 Respaldo analizado</strong>

      <div class="restore-summary-list">
        <p><span>🟢 Pedidos nuevos</span><b>${analysis.newOrders.length}</b></p>
        <p><span>🟡 Ya existentes e iguales</span><b>${analysis.equalOrders.length}</b></p>
        <p><span>🟠 Existentes con cambios</span><b>${changed}</b></p>
        <p><span>🔢 Cambian de número</span><b>${analysis.renumbered.length}</b></p>
        <p><span>⏳ Clientes en espera</span><b>${analysis.backupWaitingCustomers?.length||0}</b></p>
      </div>
    </div>

    ${analysis.renumbered.length?`
      <div class="restore-conflicts-intro restore-renumbered">
        <strong>🔢 Números repetidos: se conservan todos los pedidos</strong>
        <p>Estos números también los usa otro pedido:</p>
        <ul>
          ${analysis.renumbered.map(r=>`
            <li><b>${escapeHTML(r.customer||'Sin nombre')}</b>: ${escapeHTML(r.from)} pasa a ser <b>${escapeHTML(r.to)}</b></li>
          `).join('')}
        </ul>
        <p>Si ya enviaste el número anterior al cliente o a la facturadora, avísales del nuevo.</p>
      </div>
    `:''}

    ${changed?`
      <div class="restore-conflicts-intro">
        <strong>⚠️ Hay ${changed} conflicto${changed===1?'':'s'} por revisar</strong>
        <p>Cada pedido tiene el mismo identificador, pero contiene información diferente.</p>
      </div>
    `:`
      <div class="restore-note">
        No hay conflictos. Los pedidos iguales se ignorarán y solo se agregarán los pedidos nuevos.
      </div>
    `}

    ${changed?`
      <p class="restore-selection-note">
        De momento: ${changed-selectedBackup} pedido${changed-selectedBackup===1?'':'s'} conservarán la versión actual y ${selectedBackup} usarán la versión del respaldo.
      </p>
    `:''}

    <div class="restore-analysis-actions">
      ${changed?`
        <button type="button" class="admin-secondary-btn" id="reviewConflictsBtn">
          Revisar conflictos
        </button>
      `:''}

      <button type="button" class="admin-primary-btn" id="finishRestoreBtn">
        Restaurar pedidos
      </button>

      <button type="button" class="admin-secondary-btn" id="cancelRestoreAnalysisBtn">
        Cancelar
      </button>
    </div>
  `;

  document.getElementById('cancelRestoreAnalysisBtn').onclick=closeRestoreDialog;

  const reviewBtn=document.getElementById('reviewConflictsBtn');
  if(reviewBtn){
    reviewBtn.onclick=()=>renderRestoreConflict(0);
  }

  document.getElementById('finishRestoreBtn').onclick=finishRestore;
}

function renderRestoreConflict(index){
  const analysis=pendingRestoreAnalysis;
  const box=document.getElementById('restoreAnalysis');

  if(!analysis||!box)return;

  if(index<0||index>=analysis.changedOrders.length){
    renderRestoreSummary();
    return;
  }

  restoreConflictIndex=index;

  const conflict=analysis.changedOrders[index];
  const choice=restoreConflictChoices[index];
  const total=analysis.changedOrders.length;

  box.innerHTML=`
    <div class="restore-analysis-header restore-analysis-header-compact">
      <p class="admin-eyebrow">SEGURIDAD</p>
      <h2>Análisis del respaldo</h2>
    </div>

    <div class="restore-conflict-progress">
      <span>Conflicto ${index+1} de ${total}</span>
      <div class="restore-progress-track">
        <i style="width:${((index+1)/total)*100}%"></i>
      </div>
    </div>

    <div class="restore-conflict-title">
      <strong>Pedido #${escapeHTML(conflict.current.orderNumber)}</strong>
      <p>Elige qué versión quieres conservar.</p>
    </div>

    <div class="restore-compare-grid">
      ${renderRestoreOrderColumn('🟢 Versión actual',conflict.current,'current')}
      ${renderRestoreOrderColumn('🔵 Versión del respaldo',conflict.backup,'backup')}
    </div>

    <div class="restore-choice-actions">
      <button
        type="button"
        class="restore-choice-btn keep-current ${choice==='current'?'selected':''}"
        id="keepCurrentBtn"
      >
        🟢 Conservar el pedido actual
      </button>

      <button
        type="button"
        class="restore-choice-btn use-backup ${choice==='backup'?'selected':''}"
        id="useBackupBtn"
      >
        🔵 Usar el pedido del respaldo
      </button>
    </div>

    <div class="dialog-actions restore-conflict-actions">
      <button type="button" class="admin-secondary-btn" id="restoreBackBtn">
        ${index===0?'← Resumen':'← Anterior'}
      </button>

      <button type="button" class="admin-primary-btn" id="restoreNextBtn">
        ${index===total-1?'Finalizar revisión':'Siguiente →'}
      </button>
    </div>
  `;

  document.getElementById('keepCurrentBtn').onclick=()=>{
    restoreConflictChoices[index]='current';
    renderRestoreConflict(index);
  };

  document.getElementById('useBackupBtn').onclick=()=>{
    restoreConflictChoices[index]='backup';
    renderRestoreConflict(index);
  };

  document.getElementById('restoreBackBtn').onclick=()=>{
    if(index===0)renderRestoreSummary();
    else renderRestoreConflict(index-1);
  };

  document.getElementById('restoreNextBtn').onclick=()=>{
    if(index===total-1)renderRestoreSummary();
    else renderRestoreConflict(index+1);
  };
}

function finishRestore(){
  const analysis=pendingRestoreAnalysis;
  if(!analysis)return;

  syncFromStorage();

  /* Otra pestaña guardó pedidos durante la revisión: se analiza de nuevo. */
  if(JSON.stringify(orders)!==analysis.ordersSnapshot){
    renderRestoreAnalysis({
      ...planRestore(orders,analysis.backupOrders),
      backupOrders:analysis.backupOrders,
      ordersSnapshot:JSON.stringify(orders),
      backupWaitingCustomers:analysis.backupWaitingCustomers,
      backupBillerPhones:analysis.backupBillerPhones
    });
    showToast('Tus pedidos cambiaron en otra pestaña. Revisa el resultado de nuevo.');
    return;
  }

  const restoredOrders=[...analysis.orders];

  analysis.changedOrders.forEach((conflict,index)=>{
    if(restoreConflictChoices[index]!=='backup')return;

    const currentIndex=restoredOrders.indexOf(conflict.current);

    if(currentIndex!==-1){
      restoredOrders[currentIndex]=conflict.backup;
    }
  });

  restoredOrders.push(...analysis.newOrders);
  restoredOrders.forEach(order=>rememberOrderNumber(order.orderNumber));

  const replaced=restoreConflictChoices.filter(choice=>choice==='backup').length;
  const kept=analysis.changedOrders.length-replaced;

  orders=restoredOrders;

  if(analysis.backupWaitingCustomers?.length){
    const currentWaitingById=new Map(
      waitingCustomers.map(item=>[String(item.id),item])
    );
    analysis.backupWaitingCustomers.forEach(item=>{
      if(!item||!item.id)return;
      const current=currentWaitingById.get(String(item.id));
      if(!current){
        waitingCustomers.push(item);
      }else if(new Date(item.updatedAt||item.createdAt||0)>new Date(current.updatedAt||current.createdAt||0)){
        const index=waitingCustomers.findIndex(x=>String(x.id)===String(item.id));
        if(index!==-1)waitingCustomers[index]=item;
      }
    });
    saveWaitingCustomers();
  }

  /* Los teléfonos del respaldo solo completan los que falten aquí. */
  saveBillerPhones({...analysis.backupBillerPhones,...loadBillerPhones()});

  saveOrders();
  renderAll();
  closeRestoreDialog();

  const parts=[];
  if(analysis.newOrders.length)parts.push(`${analysis.newOrders.length} nuevo${analysis.newOrders.length===1?'':'s'}`);
  if(analysis.renumbered.length)parts.push(`${analysis.renumbered.length} con número nuevo`);
  if(replaced)parts.push(`${replaced} reemplazado${replaced===1?'':'s'} por el respaldo`);
  if(kept)parts.push(`${kept} actual${kept===1?'':'es'} conservado${kept===1?'':'s'}`);

  showToast(`✅ Restauración completada: ${parts.join(' · ')||'sin cambios'}.`);

  pendingRestoreAnalysis=null;
  restoreConflictChoices=[];
  restoreConflictIndex=0;
}

function openRestoreDialog(){
  const dialog=document.getElementById('restoreDialog');
  const analysis=document.getElementById('restoreAnalysis');

  pendingRestoreAnalysis=null;
  restoreConflictChoices=[];
  restoreConflictIndex=0;

  const intro=document.getElementById('restoreIntro');

  if(intro)intro.hidden=false;

  analysis.hidden=true;
  analysis.innerHTML='';
  document.getElementById('restoreFileInput').value='';

  dialog.showModal();
}

function closeRestoreDialog(){
  const dialog=document.getElementById('restoreDialog');
  const intro=document.getElementById('restoreIntro');
  const analysis=document.getElementById('restoreAnalysis');

  if(intro)intro.hidden=false;
  if(analysis){
    analysis.hidden=true;
    analysis.innerHTML='';
  }

  dialog.close();
}

function handleRestoreFile(file){
  syncFromStorage();
  if(!file)return;

  const reader=new FileReader();

  reader.onload=()=>{
    try{
      const parsed=JSON.parse(reader.result);
      const backupOrders=Array.isArray(parsed)?parsed:parsed.orders;
      const backupWaitingCustomers=Array.isArray(parsed?.waitingCustomers)?parsed.waitingCustomers:[];

      if(!Array.isArray(backupOrders))throw Error();

      const analysis=planRestore(orders,backupOrders);

      analysis.backupOrders=backupOrders;
      analysis.ordersSnapshot=JSON.stringify(orders);
      analysis.backupWaitingCustomers=backupWaitingCustomers;
      analysis.backupBillerPhones=parsed?.billerPhones||{};
      renderRestoreAnalysis(analysis);

    }catch(error){
      showToast('⚠️ No se pudo analizar el archivo de respaldo.');
    }
  };

  reader.readAsText(file);
}

const BACKUP_REMINDER_LATER_KEY='panacea-admin-backup-reminder-later';

function getOrdersSinceBackup(){
  const m=loadBackupMeta();
  /* Respaldos hechos con la versión anterior del panel: solo se conoce la cantidad. */
  if(!m.fingerprints)return Math.max(0,orders.length-(m.lastBackupOrderCount||0));
  const now=backupFingerprints(),before=m.fingerprints;
  return new Set([...Object.keys(now),...Object.keys(before)].filter(k=>now[k]!==before[k])).size;
}

function formatBackupReminderDate(value){
  if(!value)return 'Nunca';
  const d=new Date(value);
  return Number.isNaN(d.getTime())?String(value):new Intl.DateTimeFormat('es-CU',{
    day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'
  }).format(d);
}

function backupReminderSnoozed(){
  const until=Number(localStorage.getItem(BACKUP_REMINDER_LATER_KEY)||0);
  return until>Date.now();
}

function snoozeBackupReminder(hours=8){
  localStorage.setItem(BACKUP_REMINDER_LATER_KEY,String(Date.now()+hours*60*60*1000));
}

function ensureBackupReminderDialog(){
  let dialog=document.getElementById('backupReminderDialog');
  if(dialog)return dialog;

  dialog=document.createElement('dialog');
  dialog.id='backupReminderDialog';
  dialog.setAttribute('aria-labelledby','backupReminderTitle');
  dialog.style.cssText='width:min(520px,calc(100% - 28px));border:0;border-radius:26px;padding:0;box-shadow:0 30px 100px rgba(0,0,0,.24);background:#fff;color:var(--admin-ink,#26352f)';
  dialog.innerHTML=`
    <div style="padding:32px;position:relative">
      <button type="button" id="closeBackupReminderBtn" aria-label="Cerrar" style="position:absolute;right:18px;top:15px;width:36px;height:36px;border:0;border-radius:50%;background:transparent;color:#6e7771;font-size:28px;cursor:pointer">×</button>
      <p id="backupReminderEyebrow" style="margin:0 0 10px;color:var(--admin-sage,#5f7667);font-size:11px;font-weight:800;letter-spacing:.18em;text-transform:uppercase"></p>
      <h2 id="backupReminderTitle" style="font-family:'Playfair Display',Georgia,serif;font-size:34px;line-height:1.1;margin:0"></h2>
      <div id="backupReminderBody" style="margin-top:14px;color:var(--admin-muted,#6e7771);font-size:14px;line-height:1.55"></div>
      <div style="display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;margin-top:24px">
        <button type="button" id="backupReminderLaterBtn" class="admin-secondary-btn"></button>
        <button type="button" id="backupReminderCreateBtn" class="admin-primary-btn"></button>
      </div>
    </div>`;
  document.body.appendChild(dialog);

  dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});
  dialog.querySelector('#closeBackupReminderBtn').addEventListener('click',()=>{snoozeBackupReminder();dialog.close();});
  dialog.querySelector('#backupReminderLaterBtn').addEventListener('click',()=>{snoozeBackupReminder();dialog.close();});
  dialog.querySelector('#backupReminderCreateBtn').addEventListener('click',()=>{dialog.close();exportOrdersJSON();});
  return dialog;
}

function showBackupReminder(type){
  const dialog=ensureBackupReminderDialog();
  const m=loadBackupMeta();
  const changes=getOrdersSinceBackup();
  const eyebrow=dialog.querySelector('#backupReminderEyebrow');
  const title=dialog.querySelector('#backupReminderTitle');
  const body=dialog.querySelector('#backupReminderBody');
  const later=dialog.querySelector('#backupReminderLaterBtn');
  const create=dialog.querySelector('#backupReminderCreateBtn');

  if(type==='seven-days'){
    eyebrow.textContent='🔔 SEGURIDAD';
    title.textContent='RECORDATORIO DE RESPALDO';
    body.innerHTML=`Han pasado <strong>7 días o más</strong> desde tu último respaldo.<br><br><strong>Último respaldo:</strong><br>${escapeHTML(formatBackupReminderDate(m.lastBackupDate))}<br><br><strong>Tienes ${changes} cambio${changes===1?'':'s'} sin respaldar.</strong>`;
    later.textContent='Recordarme más tarde';
    create.textContent='💾 Crear respaldo ahora';
  }else{
    eyebrow.textContent='💾 SEGURIDAD';
    title.textContent='RESPALDO SEMANAL';
    body.innerHTML=`Hoy es <strong>domingo</strong>.<br><br>Te recomendamos crear una copia de seguridad de los pedidos de PANACEA.`;
    later.textContent='Más tarde';
    create.textContent='💾 Crear respaldo ahora';
  }

  if(!dialog.open)dialog.showModal();
}

/*
  Respaldo diario: al abrir el panel, o al volver a él, descarga una copia
  si hoy todavía no hay ninguna y hay cambios desde la última.
*/
function dailyBackup(){

  syncFromStorage();

  if(!orders.length&&!waitingCustomers.length)return;

  const m=loadBackupMeta();

  if(m.lastBackupDate&&sameLocalDay(new Date(m.lastBackupDate),new Date()))return;

  /* Sin huellas no se sabe si hubo cambios: se hace el respaldo. */
  if(m.fingerprints&&!getOrdersSinceBackup())return;

  exportOrdersJSON();
  showToast('💾 Respaldo de hoy descargado. Lo tienes en tus descargas.');
}


function checkBackupReminder(){
  if(backupReminderSnoozed())return;

  /* Con todo respaldado no hace falta recordar nada. */
  if(!getOrdersSinceBackup())return;

  const m=loadBackupMeta();
  const last=m.lastBackupDate?new Date(m.lastBackupDate):null;
  const sevenDays=last&&!Number.isNaN(last.getTime())&&Date.now()-last.getTime()>=7*24*60*60*1000;

  setTimeout(()=>{
    if(sevenDays){
      showBackupReminder('seven-days');
      return;
    }

    if(new Date().getDay()===0){
      showBackupReminder('sunday');
    }
  },700);
}

/* ==========================================
   MENSAJES
========================================== */

let toastTimer=null;


function showToast(m){

  /* Una ventana abierta tapa el aviso si no está dentro de ella. */
  const openDialogs=document.querySelectorAll('dialog[open]');
  (openDialogs[openDialogs.length-1]||document.body).appendChild(adminToast);

  adminToast.textContent=m;

  adminToast.classList.add('show');


  clearTimeout(toastTimer);


  toastTimer=setTimeout(
    ()=>adminToast.classList.remove('show'),
    2800
  );
}


/* ==========================================
   EVENTOS
========================================== */

if(waitingForm){
  waitingForm.addEventListener('submit',e=>{
    e.preventDefault();
    saveWaitingForm();
  });
}

document.getElementById('closeWaitingBtn')?.addEventListener('click',closeWaitingDialog);
document.getElementById('cancelWaitingBtn')?.addEventListener('click',closeWaitingDialog);
document.getElementById('saveAndNewWaitingBtn')?.addEventListener('click',()=>saveWaitingForm({keepOpen:true}));
document.getElementById('openWaitingBtn')?.addEventListener('click',()=>openWaitingDialog());
document.getElementById('waitingHeaderToggle')?.addEventListener('click',()=>document.getElementById('clientesEnEspera')?.scrollIntoView({behavior:'smooth',block:'start'}));
waitingSearch?.addEventListener('input',renderWaitingList);
waitingStatusFilter?.addEventListener('change',renderWaitingList);

document
  .getElementById('openImportBtn')
  .addEventListener(
    'click',
    openNewOrderChooser
  );


document
  .getElementById('emptyImportBtn')
  .addEventListener(
    'click',
    openNewOrderChooser
  );

document.getElementById('closeNewOrderBtn').addEventListener('click',closeNewOrderChooser);
document.getElementById('cancelNewOrderBtn').addEventListener('click',closeNewOrderChooser);
document.getElementById('chooseWhatsAppBtn').addEventListener('click',openWhatsAppImportFromChooser);
document.getElementById('chooseFlexibleBtn').addEventListener('click',()=>{closeNewOrderChooser();openFlexibleImport();});


document
  .getElementById('closeImportBtn')
  .addEventListener(
    'click',
    closeImport
  );


document
  .getElementById('cancelImportBtn')
  .addEventListener(
    'click',
    closeImport
  );


previewImportBtn
  .addEventListener(
    'click',
    previewImport
  );


document
  .getElementById('importForm')
  .addEventListener(
    'submit',
    e=>{

      e.preventDefault();

      createOrder();

    }
  );

document.getElementById('addFlexibleProductBtn').addEventListener('click',()=>addFlexibleProductField());
flexibleToqueInput.addEventListener('input',refreshFlexibleUsd);flexibleFactorInput.addEventListener('input',refreshFlexibleUsd);
document.getElementById('closeFlexibleBtn').addEventListener('click',closeFlexibleImport);
document.getElementById('cancelFlexibleBtn').addEventListener('click',closeFlexibleImport);
previewFlexibleBtn.addEventListener('click',previewFlexibleImport);
document.getElementById('flexibleForm').addEventListener('submit',e=>{e.preventDefault();createFlexibleOrder();});


/* Si se corrige algo después de "Revisar", hay que revisar de nuevo. */

function resetImportPreview(){
  if(!pendingParsedOrder)return;
  pendingParsedOrder=null;
  importPreview.hidden=true;
  saveImportBtn.hidden=true;
  previewImportBtn.hidden=false;
}

function resetFlexiblePreview(){
  if(!pendingFlexibleOrder)return;
  pendingFlexibleOrder=null;
  flexiblePreview.hidden=true;
  saveFlexibleBtn.hidden=true;
  previewFlexibleBtn.hidden=false;
}

whatsappMessage.addEventListener('input',resetImportPreview);
document.getElementById('flexibleForm').addEventListener('input',resetFlexiblePreview);
document.getElementById('addFlexibleProductBtn').addEventListener('click',resetFlexiblePreview);


/* Refrescar esta pestaña cuando otra guarda cambios. */

window.addEventListener('storage',e=>{
  if(e.key!==null&&e.key!==ADMIN_STORAGE_KEY&&e.key!==WAITING_STORAGE_KEY)return;
  syncFromStorage();
  renderAll();
  updateBackupUI();
});


/* ==========================================
   BÚSQUEDA
========================================== */

searchOrders.addEventListener(
  'input',
  e=>{

    searchTerm=e.target.value;

    renderOrders();

  }
);


/* ==========================================
   FILTROS DE ESTADO
========================================== */

document
  .querySelectorAll('.order-filter')
  .forEach(button=>{

    button.addEventListener(
      'click',
      ()=>{

        document
          .querySelectorAll(
            '.order-filter'
          )
          .forEach(x=>
            x.classList.remove(
              'active'
            )
          );


        button.classList.add(
          'active'
        );


        activeStatus=
          button.dataset.status;


        renderOrders();

      }
    );

  });


/* ==========================================
   CERRAR DETALLE
========================================== */

orderDialog.addEventListener(
  'click',
  e=>{

    if(e.target===orderDialog)
      orderDialog.close();

  }
);


/* ACCESO RÁPIDO A RESPALDOS */
document.getElementById('backupToggle').addEventListener('click',()=>{
  document.getElementById('respaldos').scrollIntoView({
    behavior:'smooth',
    block:'start'
  });
});

/* EVENTOS DE RESPALDOS */
document.getElementById('billerForm').addEventListener('submit',e=>{e.preventDefault();submitBillerPhones();});
document.getElementById('exportOrdersBtn').addEventListener('click',exportOrdersJSON);
document.getElementById('exportExcelBtn').addEventListener('click',exportOrdersExcel);
document.getElementById('restoreOrdersBtn').addEventListener('click',openRestoreDialog);
document.getElementById('closeRestoreBtn').addEventListener('click',closeRestoreDialog);
document.getElementById('cancelRestoreBtn').addEventListener('click',closeRestoreDialog);
document.getElementById('selectRestoreFileBtn').addEventListener('click',()=>document.getElementById('restoreFileInput').click());
document.getElementById('restoreFileInput').addEventListener('change',e=>handleRestoreFile(e.target.files?.[0]));
/* ==========================================
   INICIALIZAR
========================================== */

calendarDate=new Date();

renderCalendar();

renderAll();
renderBillerPhones();
updateBackupUI();
dailyBackup();
checkBackupReminder();

document.addEventListener('visibilitychange',()=>{
  if(!document.hidden)dailyBackup();
});
