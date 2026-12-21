/* GEOVISOR PERÚ — interacción aislada del módulo Premium. */
(() => {
  'use strict';
  const WA = '51942827023';
  const API_BASE = 'https://geovisor-uwu.onrender.com';
  const modal = () => document.getElementById('gp-premium-modal');
  const open = () => { const el=modal(); if(el){el.classList.add('gp-open');el.setAttribute('aria-hidden','false');document.body.style.overflow='hidden';} };
  const close = () => { const el=modal(); if(el){el.classList.remove('gp-open');el.setAttribute('aria-hidden','true');document.body.style.overflow='';} };
  const send = message => window.open('https://wa.me/'+WA+'?text='+encodeURIComponent(message),'_blank','noopener');
  document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('gp-premium-trigger')?.addEventListener('click',open);
    document.getElementById('gp-premium-close')?.addEventListener('click',close);
    modal()?.addEventListener('click',e=>{if(e.target===modal())close();});
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&modal()?.classList.contains('gp-open'))close();});
    document.querySelectorAll('[data-gp-plan]').forEach(btn=>btn.addEventListener('click',()=>{
      const plan=btn.dataset.gpPlan;
      const plans={'Básico':'S/ 30 — 1 mes','Profesional':'S/ 90 — 3 meses','Investigador':'S/ 120 — 6 meses','Avanzado':'S/ 180 — 9 meses','Anual':'S/ 240 — 12 meses'};
      send('Hola, deseo adquirir el plan GEOVISOR PERÚ Premium '+plan+' ('+plans[plan]+'). Por favor, indícame los datos para realizar el pago y el procedimiento de activación.');
    }));
    document.getElementById('gp-premium-code-send')?.addEventListener('click', async (event)=>{
      const input=document.getElementById('gp-premium-code');
      const button=event.currentTarget;
      const code=input?.value.trim();
      if(!code){alert('Ingresa tu código individual.');return;}
      button.disabled=true;
      const original=button.textContent;
      button.textContent='Verificando acceso…';
      try{
        const headers={'Content-Type':'application/json','Cache-Control':'no-cache'};
        const payload=JSON.stringify({code});
        // La llave maestra habilita simultáneamente el rol administrativo y el nivel Premium anual.
        const adminResponse=await fetch(API_BASE+'/premium/admin-auth',{method:'POST',headers,body:payload,cache:'no-store'});
        if(adminResponse.ok){
          const admin=await adminResponse.json();
          if(admin.role==='admin' && admin.access_token){
            sessionStorage.setItem('gp_premium_admin_token',admin.access_token);
            const labResponse=await fetch(API_BASE+'/premium/lab-auth',{method:'POST',headers,body:payload,cache:'no-store'});
            if(!labResponse.ok) throw new Error('ADMIN_OK_LAB_ERROR');
            const lab=await labResponse.json();
            if(lab.role!=='premium'||lab.tier!=='anual'||!lab.access_token) throw new Error('LAB_ROLE_INVALID');
            sessionStorage.setItem('gp_premium_lab_token',lab.access_token);
            window.location.replace(new URL('premium/laboratorio.html?v=20261221-3',window.location.href).href);
            return;
          }
        }
        // Los códigos de clientes nunca se convierten en credenciales administrativas.
        send('Hola, solicito validar mi código individual de GEOVISOR PERÚ Premium: '+code+'. Mi correo de acceso es: [escribe aquí tu correo].');
      }catch(error){
        console.error('Error de autenticación Premium:',error);
        alert(error.message==='ADMIN_OK_LAB_ERROR'
          ? 'La llave fue reconocida, pero el servicio del laboratorio aún no responde. Espera la actualización del servidor e inténtalo de nuevo.'
          : 'No se pudo completar la autenticación. Verifica la conexión con el servidor e inténtalo nuevamente.');
      }finally{
        button.disabled=false;
        button.textContent=original;
      }
    });
    document.getElementById('gp-premium-contact')?.addEventListener('click',()=>send('Hola, deseo información sobre GEOVISOR PERÚ Premium.'));
  });
})();
