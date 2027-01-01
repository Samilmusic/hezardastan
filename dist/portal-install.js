/* A browser-installed desktop app, not a second portal or a second data store. */
(()=>{
 const button=document.getElementById('portal-install'),guide=document.getElementById('portal-install-guide'),confirm=document.getElementById('portal-install-confirm');
 if(!button||!guide||!confirm)return;
 let deferred=null,busy=false,installedThisTab=false;
 const standalone=()=>matchMedia('(display-mode: standalone)').matches||matchMedia('(display-mode: minimal-ui)').matches||navigator.standalone===true;
 const desktop=()=>matchMedia('(min-width: 760px) and (pointer: fine)').matches||/Windows NT/.test(navigator.userAgent||'');
 function paint(){
  const installed=standalone()||installedThisTab;
  button.hidden=installed||(!deferred&&!desktop());
  confirm.hidden=!deferred||installed;
  document.body.classList.toggle('portal-app-mode',standalone());
 }
 window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();deferred=event;paint();});
 window.addEventListener('appinstalled',()=>{deferred=null;installedThisTab=true;paint();if(guide.open)guide.close();});
 matchMedia('(display-mode: standalone)').addEventListener('change',paint);
 matchMedia('(min-width: 760px) and (pointer: fine)').addEventListener('change',paint);
 function show(){if(!guide.open)guide.showModal();paint();}
 button.addEventListener('click',show);
 document.getElementById('portal-install-close').addEventListener('click',()=>guide.close());
 document.getElementById('portal-install-done').addEventListener('click',()=>guide.close());
 confirm.addEventListener('click',async()=>{
  if(!deferred||busy)return;
  const prompt=deferred;deferred=null;busy=true;confirm.disabled=true;
  try{await prompt.prompt();const choice=await prompt.userChoice;if(choice?.outcome==='accepted'){installedThisTab=true;guide.close();return;}}catch{/* Browser still offers its own installation menu. */}
  finally{busy=false;confirm.disabled=false;paint();}
 });
 // Installation does not opt anyone into offline records. Only the existing office
 // offline switch can create a snapshot, store data or enable the outbox.
 if('serviceWorker' in navigator&&location.protocol!=='file:'){
  window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}),{once:true});
 }
 paint();
})();
