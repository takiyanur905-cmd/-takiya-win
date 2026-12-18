(function(){
 const slides=[...document.querySelectorAll('[data-home-slide]')];
 const dots=[...document.querySelectorAll('[data-home-dot]')];
 const prev=document.getElementById('homeSlidePrev');
 const next=document.getElementById('homeSlideNext');
 if(!slides.length||!prev||!next||dots.length!==slides.length)return;
 let active=0;
 function show(index){active=(index+slides.length)%slides.length;slides.forEach((slide,i)=>{const selected=i===active;slide.hidden=!selected;slide.classList.toggle('is-active',selected);slide.setAttribute('aria-hidden',String(!selected));});dots.forEach((dot,i)=>{const selected=i===active;dot.classList.toggle('is-active',selected);dot.setAttribute('aria-current',String(selected));});}
 prev.addEventListener('click',()=>show(active-1));next.addEventListener('click',()=>show(active+1));dots.forEach((dot,i)=>dot.addEventListener('click',()=>show(i)));
 document.addEventListener('keydown',event=>{if(event.key==='ArrowLeft'&&document.activeElement===prev)show(active-1);if(event.key==='ArrowRight'&&document.activeElement===next)show(active+1);});
 show(0);
})();
