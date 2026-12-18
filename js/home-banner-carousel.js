(function(){
 const carousel=document.querySelector('.home-carousel');
 const slides=[...document.querySelectorAll('[data-home-slide]')];
 const dots=[...document.querySelectorAll('[data-home-dot]')];
 const prev=document.getElementById('homeSlidePrev');
 const next=document.getElementById('homeSlideNext');
 if(!carousel||!slides.length||!prev||!next||dots.length!==slides.length)return;

 let active=0;
 slides.forEach((slide,index)=>{
  slide.setAttribute('role','group');
  slide.setAttribute('aria-roledescription','slide');
  slide.setAttribute('aria-label',`${index+1} of ${slides.length}`);
 });
 dots.forEach((dot,index)=>{
  dot.setAttribute('aria-label',`Show slide ${index+1} of ${slides.length}`);
 });

 function show(index){
  active=(index+slides.length)%slides.length;
  slides.forEach((slide,i)=>{
   const selected=i===active;
   slide.hidden=!selected;
   slide.classList.toggle('is-active',selected);
   slide.setAttribute('aria-hidden',String(!selected));
  });
  dots.forEach((dot,i)=>{
   const selected=i===active;
   dot.classList.toggle('is-active',selected);
   if(selected)dot.setAttribute('aria-current','true');
   else dot.removeAttribute('aria-current');
  });
 }

 prev.addEventListener('click',()=>show(active-1));
 next.addEventListener('click',()=>show(active+1));
 dots.forEach((dot,i)=>dot.addEventListener('click',()=>show(i)));
 carousel.addEventListener('keydown',event=>{
  if(event.target&&/^(INPUT|SELECT|TEXTAREA)$/.test(event.target.tagName))return;
  if(event.key==='ArrowLeft'){event.preventDefault();show(active-1);}
  if(event.key==='ArrowRight'){event.preventDefault();show(active+1);}
 });
 show(0);
})();
