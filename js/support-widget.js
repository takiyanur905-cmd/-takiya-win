(function(){'use strict';
const launcher=document.getElementById('startSupportChat');
const panel=document.getElementById('supportChatPanel');
const close=document.getElementById('endSupportChat');
const notice=document.getElementById('supportChatNotice');
if(!launcher||!panel||!close||!notice)return;
let activeTopic='';
function renderNotice(){
 const bn=(window.takiyaLang||'en')==='bn';
 if(activeTopic==='deposit')notice.textContent=bn?'পেমেন্ট/ডিপোজিট সেবা এখনো সংযুক্ত নয়। ওয়ালেট অংশে শুধু ডেমো তথ্য দেখুন।':'Payment/deposit service is not connected. The Wallet section contains demo information only.';
 if(activeTopic==='contact')notice.textContent=bn?'যাচাইকৃত সাপোর্ট যোগাযোগ এখনো প্রকাশ করা হয়নি।':'A verified support contact has not been published yet.';
}
function open(){panel.hidden=false;launcher.setAttribute('aria-expanded','true');close.focus();}
function end(){panel.hidden=true;launcher.setAttribute('aria-expanded','false');launcher.focus();}
launcher.addEventListener('click',()=>panel.hidden?open():end());
close.addEventListener('click',end);
document.addEventListener('keydown',event=>{
 if(event.key==='Escape'&&!panel.hidden)end();
});
document.addEventListener('click',event=>{
 const topic=event.target.closest('[data-support-topic]');
 if(!topic)return;
 activeTopic=topic.dataset.supportTopic==='deposit'?'deposit':'contact';
 renderNotice();
 const target=document.getElementById(activeTopic==='deposit'?'wallet':'contact');
 if(target)target.scrollIntoView({behavior:'smooth',block:'start'});
});
document.addEventListener('takiya-language-changed',renderNotice);
})();