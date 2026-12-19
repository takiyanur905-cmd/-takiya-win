(function(){'use strict';
const launcher=document.getElementById('startSupportChat');
const panel=document.getElementById('supportChatPanel');
const close=document.getElementById('endSupportChat');
const notice=document.getElementById('supportChatNotice');
if(!launcher||!panel||!close||!notice)return;
function open(){panel.hidden=false;launcher.setAttribute('aria-expanded','true');close.focus();}
function end(){panel.hidden=true;launcher.setAttribute('aria-expanded','false');launcher.focus();}
launcher.addEventListener('click',()=>panel.hidden?open():end());
close.addEventListener('click',end);
document.addEventListener('click',event=>{
 const topic=event.target.closest('[data-support-topic]');
 if(!topic)return;
 if(topic.dataset.supportTopic==='deposit'){
   notice.textContent=(window.takiyaLang||'en')==='bn'?'পেমেন্ট/ডিপোজিট সেবা এখনো সংযুক্ত নয়। ওয়ালেট অংশে শুধু ডেমো তথ্য দেখুন।':'Payment/deposit service is not connected. The Wallet section contains demo information only.';
   const wallet=document.getElementById('wallet');
   if(wallet)wallet.scrollIntoView({behavior:'smooth',block:'start'});
 }else{
   notice.textContent=(window.takiyaLang||'en')==='bn'?'যাচাইকৃত সাপোর্ট যোগাযোগ এখনো প্রকাশ করা হয়নি।':'A verified support contact has not been published yet.';
   const contact=document.getElementById('contact');
   if(contact)contact.scrollIntoView({behavior:'smooth',block:'start'});
 }
});
document.addEventListener('takiya-language-changed',()=>{
 if(notice.textContent.includes('Payment/deposit service')||notice.textContent.includes('পেমেন্ট/ডিপোজিট'))notice.textContent=(window.takiyaLang||'en')==='bn'?'পেমেন্ট/ডিপোজিট সেবা এখনো সংযুক্ত নয়। ওয়ালেট অংশে শুধু ডেমো তথ্য দেখুন।':'Payment/deposit service is not connected. The Wallet section contains demo information only.';
});
})();