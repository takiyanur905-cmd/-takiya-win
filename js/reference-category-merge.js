(function(){
 'use strict';
 const labels={
  'Live Casino':{en:'Live Casino',bn:'লাইভ ক্যাসিনো',descriptionEn:'Reference category retained separately from the existing Casino label. Provider names are listed in the provider directory; no game launch is connected.',descriptionBn:'বিদ্যমান Casino নামটি অক্ষত রেখে রেফারেন্সের Live Casino আলাদা রাখা হয়েছে। প্রোভাইডার ডিরেক্টরিতে নাম দেখা যাবে; কোনো গেম চালুর সংযোগ নেই.',icon:'🎥'},
  'Casino Games':{en:'Casino Games',bn:'ক্যাসিনো গেমস',descriptionEn:'This is a separate reference category. Its exact provider and game list has not been verified, and no game launch is connected.',descriptionBn:'এটি রেফারেন্সের আলাদা ক্যাটাগরি। এর নির্দিষ্ট প্রোভাইডার ও গেমের তালিকা যাচাই হয়নি এবং কোনো গেম চালুর সংযোগ নেই।',icon:'🎰'}
 };
 const explore=document.querySelector('#categories .catalog-grid');
 if(explore){
  Object.entries(labels).forEach(([key,item])=>{
   if(explore.querySelector('[data-reference-merged-category="'+key+'"]'))return;
   const card=document.createElement('article');card.className='catalog-card';card.dataset.referenceMergedCategory=key;
   const title=document.createElement('h3');title.dataset.en=item.en;title.dataset.bn=item.bn;title.textContent=item.icon+' '+(window.takiyaLang==='bn'?item.bn:item.en);
   const desc=document.createElement('p');desc.dataset.en=item.descriptionEn;desc.dataset.bn=item.descriptionBn;desc.textContent=window.takiyaLang==='bn'?item.descriptionBn:item.descriptionEn;
   const status=document.createElement('span');status.className='status';status.dataset.en='Listed · Not connected';status.dataset.bn='তালিকাভুক্ত · সংযুক্ত নয়';status.textContent=window.takiyaLang==='bn'?'তালিকাভুক্ত · সংযুক্ত নয়':'Listed · Not connected';
   const button=document.createElement('button');button.type='button';button.dataset.browseProviderCategory=key;button.dataset.en='Browse providers';button.dataset.bn='প্রোভাইডার দেখুন';button.textContent=window.takiyaLang==='bn'?'প্রোভাইডার দেখুন':'Browse providers';
   card.append(title,desc,status,button);explore.append(card);
  });
 }
 const category=document.getElementById('gameCategory');
 if(category){
  Object.entries(labels).forEach(([key,item])=>{
   const value=key==='Live Casino'?'live-casino':'casino-games';
   if(category.querySelector('option[value="'+value+'"]'))return;
   const option=document.createElement('option');option.value=value;option.dataset.en=item.en;option.dataset.bn=item.bn;option.textContent=window.takiyaLang==='bn'?item.bn:item.en;category.append(option);
  });
 }
 document.addEventListener('takiya-language-changed',()=>{
  document.querySelectorAll('[data-reference-merged-category]').forEach(card=>card.querySelectorAll('[data-en][data-bn]').forEach(node=>{node.textContent=window.takiyaLang==='bn'?node.dataset.bn:node.dataset.en;}));
  if(category)category.querySelectorAll('option[data-en][data-bn]').forEach(option=>{option.textContent=window.takiyaLang==='bn'?option.dataset.bn:option.dataset.en;});
 });
})();
