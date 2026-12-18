(function(){
 const words=[
  {word:'planet',hint:'A large object that moves around a star.'},
  {word:'garden',hint:'A place where flowers or vegetables grow.'},
  {word:'bridge',hint:'A structure built over a river or road.'},
  {word:'pencil',hint:'A tool used for writing or drawing.'},
  {word:'window',hint:'An opening in a wall that lets in light.'},
  {word:'orange',hint:'A citrus fruit and also a colour.'},
  {word:'school',hint:'A place where students learn.'},
  {word:'puzzle',hint:'A game that tests your thinking.'},
  {word:'forest',hint:'A large area covered with trees.'},
  {word:'rocket',hint:'A vehicle designed to travel into space.'}
 ];
 const $=id=>document.getElementById(id);
 let order=[],index=0,score=0,answered=false,finishedSaved=false,hintVisible=false,feedbackKey='',feedbackExtra='',gameRunId=0;
 const labels={
  en:{instruction:'Unscramble the letters to make a word.',placeholder:'Type the correct word',check:'Check Answer',hint:'Show Hint',next:'Next Word',score:'Score:',round:'Round:',correct:'Correct! Well done.',wrong:'Not quite. Try again.',answer:'The answer was: ',finished:'You completed all 10 words! Final score: ',empty:'Please type an answer first.',saving:'Saving score...',saved:'Score saved to your account.',saveUnavailable:'Score not saved. Log in and check your connection.',answerLabel:"Your word answer"},
  bn:{instruction:'অক্ষরগুলো সাজিয়ে সঠিক শব্দটি তৈরি করুন।',placeholder:'সঠিক শব্দ লিখুন',check:'উত্তর যাচাই',hint:'ইঙ্গিত দেখুন',next:'পরের শব্দ',score:'স্কোর:',round:'পর্ব:',correct:'সঠিক! খুব ভালো করেছেন।',wrong:'এখনো সঠিক হয়নি। আবার চেষ্টা করুন।',answer:'সঠিক উত্তর ছিল: ',finished:'১০টি শব্দ শেষ করেছেন! মোট স্কোর: ',empty:'প্রথমে একটি উত্তর লিখুন।',saving:'স্কোর সংরক্ষণ হচ্ছে...',saved:'আপনার অ্যাকাউন্টে স্কোর সংরক্ষিত হয়েছে।',saveUnavailable:'স্কোর সংরক্ষণ হয়নি। লগইন করে সংযোগ পরীক্ষা করুন।',answerLabel:"আপনার শব্দের উত্তর"},
  hi:{instruction:'अक्षरों को सही क्रम में लगाकर शब्द बनाएँ।',placeholder:'सही शब्द लिखें',check:'उत्तर जाँचें',hint:'संकेत दिखाएँ',next:'अगला शब्द',score:'स्कोर:',round:'राउंड:',correct:'सही! बहुत अच्छा।',wrong:'अभी सही नहीं है। फिर कोशिश करें।',answer:'सही उत्तर था: ',finished:'आपने सभी 10 शब्द पूरे किए! अंतिम स्कोर: ',empty:'पहले अपना उत्तर लिखें।',answerLabel:"आपका शब्द उत्तर"},
  ur:{instruction:'حروف کو ترتیب دے کر درست لفظ بنائیں۔',placeholder:'درست لفظ لکھیں',check:'جواب چیک کریں',hint:'اشارہ دکھائیں',next:'اگلا لفظ',score:'اسکور:',round:'مرحلہ:',correct:'درست! بہت خوب۔',wrong:'ابھی درست نہیں۔ دوبارہ کوشش کریں۔',answer:'درست جواب تھا: ',finished:'آپ نے تمام 10 الفاظ مکمل کر لیے! آخری اسکور: ',empty:'پہلے اپنا جواب لکھیں۔',answerLabel:"آپ کا لفظی جواب"},
  ne:{instruction:'अक्षरहरू मिलाएर सही शब्द बनाउनुहोस्।',placeholder:'सही शब्द लेख्नुहोस्',check:'उत्तर जाँच्नुहोस्',hint:'संकेत देखाउनुहोस्',next:'अर्को शब्द',score:'स्कोर:',round:'चरण:',correct:'सही! राम्रो गर्नुभयो।',wrong:'अझै सही भएन। फेरि प्रयास गर्नुहोस्।',answer:'सही उत्तर थियो: ',finished:'तपाईंले सबै १० शब्द पूरा गर्नुभयो! अन्तिम स्कोर: ',empty:'पहिले उत्तर लेख्नुहोस्।',answerLabel:"तपाईंको शब्दको उत्तर"},
  si:{instruction:'අකුරු නිවැරදිව සකසා වචනයක් සාදන්න.',placeholder:'නිවැරදි වචනය ලියන්න',check:'පිළිතුර පරීක්ෂා කරන්න',hint:'ඉඟිය පෙන්වන්න',next:'ඊළඟ වචනය',score:'ලකුණු:',round:'වටය:',correct:'නිවැරදියි! හොඳයි.',wrong:'තවම නිවැරදි නැහැ. නැවත උත්සාහ කරන්න.',answer:'නිවැරදි පිළිතුර: ',finished:'ඔබ වචන 10ම සම්පූර්ණ කළා! අවසන් ලකුණු: ',empty:'පළමුව පිළිතුරක් ලියන්න.',answerLabel:"ඔබේ වචන පිළිතුර"},
  ar:{instruction:'رتّب الحروف لتكوين كلمة صحيحة.',placeholder:'اكتب الكلمة الصحيحة',check:'تحقق من الإجابة',hint:'عرض التلميح',next:'الكلمة التالية',score:'النتيجة:',round:'الجولة:',correct:'صحيح! أحسنت.',wrong:'ليس صحيحًا بعد. حاول مرة أخرى.',answer:'كانت الإجابة: ',finished:'أكملت الكلمات العشر! النتيجة النهائية: ',empty:'اكتب إجابة أولاً.',answerLabel:"إجابتك بالكلمة"},
  fr:{instruction:'Remettez les lettres dans l’ordre pour former un mot.',placeholder:'Saisissez le bon mot',check:'Vérifier la réponse',hint:'Afficher l’indice',next:'Mot suivant',score:'Score :',round:'Manche :',correct:'Correct ! Bravo.',wrong:'Pas encore. Réessayez.',answer:'La réponse était : ',finished:'Vous avez terminé les 10 mots ! Score final : ',empty:'Saisissez d’abord une réponse.',answerLabel:"Votre réponse"},
  es:{instruction:'Ordena las letras para formar una palabra.',placeholder:'Escribe la palabra correcta',check:'Comprobar respuesta',hint:'Mostrar pista',next:'Siguiente palabra',score:'Puntuación:',round:'Ronda:',correct:'¡Correcto! Muy bien.',wrong:'Todavía no. Inténtalo de nuevo.',answer:'La respuesta era: ',finished:'¡Completaste las 10 palabras! Puntuación final: ',empty:'Escribe una respuesta primero.',answerLabel:"Tu respuesta"},
  pt:{instruction:'Organize as letras para formar uma palavra.',placeholder:'Digite a palavra correta',check:'Verificar resposta',hint:'Mostrar dica',next:'Próxima palavra',score:'Pontuação:',round:'Rodada:',correct:'Correto! Muito bem.',wrong:'Ainda não. Tente novamente.',answer:'A resposta era: ',finished:'Você concluiu as 10 palavras! Pontuação final: ',empty:'Digite uma resposta primeiro.',answerLabel:"Sua resposta"},
  ru:{instruction:'Расставьте буквы, чтобы составить слово.',placeholder:'Введите правильное слово',check:'Проверить ответ',hint:'Показать подсказку',next:'Следующее слово',score:'Счёт:',round:'Раунд:',correct:'Верно! Отлично.',wrong:'Пока неверно. Попробуйте ещё раз.',answer:'Правильный ответ: ',finished:'Вы прошли все 10 слов! Итоговый счёт: ',empty:'Сначала введите ответ.',answerLabel:"Ваш ответ"},
  ms:{instruction:'Susun huruf untuk membentuk perkataan.',placeholder:'Taip perkataan yang betul',check:'Semak Jawapan',hint:'Tunjukkan Petunjuk',next:'Perkataan Seterusnya',score:'Skor:',round:'Pusingan:',correct:'Betul! Syabas.',wrong:'Belum tepat. Cuba lagi.',answer:'Jawapannya ialah: ',finished:'Anda telah melengkapkan semua 10 perkataan! Skor akhir: ',empty:'Sila taip jawapan dahulu.',answerLabel:"Jawapan perkataan anda"},
  id:{instruction:'Susun huruf menjadi sebuah kata.',placeholder:'Ketik kata yang benar',check:'Periksa Jawaban',hint:'Tampilkan Petunjuk',next:'Kata Berikutnya',score:'Skor:',round:'Babak:',correct:'Benar! Bagus sekali.',wrong:'Belum tepat. Coba lagi.',answer:'Jawabannya adalah: ',finished:'Anda menyelesaikan semua 10 kata! Skor akhir: ',empty:'Masukkan jawaban terlebih dahulu.',answerLabel:"Jawaban kata Anda"},
  th:{instruction:'เรียงตัวอักษรให้เป็นคำที่ถูกต้อง',placeholder:'พิมพ์คำที่ถูกต้อง',check:'ตรวจคำตอบ',hint:'แสดงคำใบ้',next:'คำถัดไป',score:'คะแนน:',round:'รอบ:',correct:'ถูกต้อง! เก่งมาก',wrong:'ยังไม่ถูกต้อง ลองอีกครั้ง',answer:'คำตอบคือ: ',finished:'คุณทำครบทั้ง 10 คำแล้ว! คะแนนสุดท้าย: ',empty:'กรุณาพิมพ์คำตอบก่อน',answerLabel:"คำตอบของคุณ"},
  fil:{instruction:'Ayusin ang mga titik upang makabuo ng salita.',placeholder:'I-type ang tamang salita',check:'Suriin ang Sagot',hint:'Ipakita ang Pahiwatig',next:'Susunod na Salita',score:'Iskor:',round:'Round:',correct:'Tama! Mahusay.',wrong:'Hindi pa tama. Subukan muli.',answer:'Ang sagot ay: ',finished:'Natapos mo ang lahat ng 10 salita! Panghuling iskor: ',empty:'Mag-type muna ng sagot.',answerLabel:"Iyong sagot na salita"},
  zh:{instruction:'重新排列字母，组成正确的单词。',placeholder:'输入正确的单词',check:'检查答案',hint:'显示提示',next:'下一个单词',score:'得分：',round:'回合：',correct:'正确！做得好。',wrong:'还不正确，请再试一次。',answer:'正确答案是：',finished:'你已完成全部10个单词！最终得分：',empty:'请先输入答案。',answerLabel:"你的单词答案"}
 };
 const translatedHints={
  bn:['একটি বড় বস্তু যা একটি নক্ষত্রকে কেন্দ্র করে ঘোরে।','এমন জায়গা যেখানে ফুল বা সবজি জন্মায়।','নদী বা রাস্তার ওপর নির্মিত একটি কাঠামো।','লেখা বা আঁকার কাজে ব্যবহৃত একটি সরঞ্জাম।','দেয়ালের এমন খোলা অংশ দিয়ে আলো প্রবেশ করে।','একটি সাইট্রাস ফল, আবার একটি রংও।','যেখানে শিক্ষার্থীরা পড়াশোনা করে।','চিন্তাশক্তি যাচাই করে এমন একটি খেলা।','গাছে ঢাকা বিশাল এলাকা।','মহাকাশে যাওয়ার জন্য তৈরি একটি যান।'],
  hi:['एक बड़ा पिंड जो किसी तारे के चारों ओर घूमता है।','ऐसी जगह जहाँ फूल या सब्जियाँ उगती हैं।','नदी या सड़क के ऊपर बना ढाँचा।','लिखने या चित्र बनाने का उपकरण।','दीवार का ऐसा खुला हिस्सा जिससे रोशनी आती है।','एक खट्टे फलों में से एक, और एक रंग भी।','वह जगह जहाँ विद्यार्थी सीखते हैं।','सोचने की क्षमता परखने वाला खेल।','पेड़ों से ढका एक बड़ा क्षेत्र।','अंतरिक्ष यात्रा के लिए बनाया गया वाहन।'],
  ur:['ایک بڑا جسم جو کسی ستارے کے گرد گردش کرتا ہے۔','ایسی جگہ جہاں پھول یا سبزیاں اگتی ہیں۔','دریا یا سڑک کے اوپر بنایا گیا ڈھانچہ۔','لکھنے یا تصویر بنانے کا ایک آلہ۔','دیوار میں ایسا کھلا حصہ جہاں سے روشنی آتی ہے۔','ترش پھلوں میں سے ایک، اور ایک رنگ بھی۔','وہ جگہ جہاں طلبہ سیکھتے ہیں۔','سوچنے کی صلاحیت آزمانے والا کھیل۔','درختوں سے ڈھکا ایک وسیع علاقہ۔','خلائی سفر کے لیے بنایا گیا ایک جہاز۔'],
  ne:['ताराको वरिपरि घुम्ने ठूलो खगोलीय वस्तु।','फूल वा तरकारी उम्रने ठाउँ।','नदी वा सडक माथि बनाइएको संरचना।','लेख्न वा चित्र बनाउन प्रयोग गरिने साधन।','भित्तामा भएको यस्तो खुला भाग जहाँबाट प्रकाश आउँछ।','एउटा अमिलो फल र एउटा रङ पनि।','विद्यार्थीहरूले सिक्ने ठाउँ।','सोच्ने क्षमता जाँच्ने खेल।','रूखहरूले ढाकेको ठूलो क्षेत्र।','अन्तरिक्ष यात्रा गर्न बनाइएको वाहन।'],
  si:['තරුවක් වටා ගමන් කරන විශාල වස්තුවක්.','මල් හෝ එළවළු වගා කරන ස්ථානයක්.','ගඟක් හෝ මාර්ගයක් මතින් ඉදිකළ ව්‍යුහයක්.','ලිවීමට හෝ ඇඳීමට භාවිත කරන උපකරණයක්.','ආලෝකය ඇතුළට එන බිත්තියේ විවෘත කොටසක්.','සිට්‍රස් පලතුරක් සහ වර්ණයක් ද වේ.','සිසුන් ඉගෙන ගන්නා ස්ථානයක්.','සිතීමේ හැකියාව පරීක්ෂා කරන ක්‍රීඩාවක්.','ගස්වලින් වැසුණු විශාල ප්‍රදේශයක්.','අභ්‍යවකාශයට යාමට නිර්මාණය කළ වාහනයක්.'],
  ar:['جسم كبير يدور حول نجم.','مكان تنمو فيه الأزهار أو الخضروات.','هيكل يُبنى فوق نهر أو طريق.','أداة تُستخدم للكتابة أو الرسم.','فتحة في الجدار تسمح بدخول الضوء.','فاكهة حمضية، وهو أيضًا اسم لون.','مكان يتعلم فيه الطلاب.','لعبة تختبر قدرتك على التفكير.','منطقة واسعة تغطيها الأشجار.','مركبة صُممت للسفر إلى الفضاء.'],
  fr:['Un grand objet qui tourne autour d’une étoile.','Un endroit où poussent des fleurs ou des légumes.','Une structure construite au-dessus d’une rivière ou d’une route.','Un outil utilisé pour écrire ou dessiner.','Une ouverture dans un mur qui laisse entrer la lumière.','Un agrume qui est aussi le nom d’une couleur.','Un lieu où les élèves apprennent.','Un jeu qui teste votre réflexion.','Une vaste zone couverte d’arbres.','Un véhicule conçu pour voyager dans l’espace.'],
  es:['Un objeto grande que gira alrededor de una estrella.','Un lugar donde crecen flores o verduras.','Una estructura construida sobre un río o una carretera.','Una herramienta para escribir o dibujar.','Una abertura en una pared por donde entra la luz.','Una fruta cítrica que también es un color.','Un lugar donde aprenden los estudiantes.','Un juego que pone a prueba tu pensamiento.','Una gran zona cubierta de árboles.','Un vehículo diseñado para viajar al espacio.'],
  pt:['Um objeto grande que gira ao redor de uma estrela.','Um lugar onde crescem flores ou vegetais.','Uma estrutura construída sobre um rio ou uma estrada.','Uma ferramenta usada para escrever ou desenhar.','Uma abertura na parede que deixa a luz entrar.','Uma fruta cítrica que também é uma cor.','Um lugar onde os alunos aprendem.','Um jogo que testa seu raciocínio.','Uma grande área coberta por árvores.','Um veículo projetado para viajar pelo espaço.'],
  ru:['Большой объект, который движется вокруг звезды.','Место, где растут цветы или овощи.','Сооружение над рекой или дорогой.','Инструмент для письма или рисования.','Отверстие в стене, через которое проходит свет.','Цитрусовый фрукт, а также название цвета.','Место, где учатся ученики.','Игра, проверяющая ваше мышление.','Большая территория, покрытая деревьями.','Транспорт, предназначенный для полётов в космос.'],
  ms:['Objek besar yang bergerak mengelilingi bintang.','Tempat bunga atau sayur-sayuran tumbuh.','Struktur yang dibina merentasi sungai atau jalan.','Alat yang digunakan untuk menulis atau melukis.','Bukaan pada dinding yang membenarkan cahaya masuk.','Buah sitrus yang juga merupakan nama warna.','Tempat pelajar belajar.','Permainan yang menguji pemikiran anda.','Kawasan luas yang dipenuhi pokok.','Kenderaan yang direka untuk mengembara ke angkasa.'],
  id:['Benda besar yang bergerak mengelilingi sebuah bintang.','Tempat bunga atau sayuran tumbuh.','Bangunan yang dibuat melintasi sungai atau jalan.','Alat untuk menulis atau menggambar.','Bagian terbuka pada dinding yang membiarkan cahaya masuk.','Buah sitrus yang juga merupakan nama warna.','Tempat para siswa belajar.','Permainan yang menguji kemampuan berpikir.','Wilayah luas yang dipenuhi pepohonan.','Kendaraan yang dirancang untuk bepergian ke luar angkasa.'],
  th:['วัตถุขนาดใหญ่ที่โคจรรอบดาวฤกษ์','สถานที่ที่ดอกไม้หรือผักเติบโต','โครงสร้างที่สร้างข้ามแม่น้ำหรือถนน','เครื่องมือที่ใช้สำหรับเขียนหรือวาดภาพ','ช่องเปิดบนผนังที่ให้แสงส่องเข้ามา','ผลไม้ตระกูลส้ม และยังเป็นชื่อสีด้วย','สถานที่ที่นักเรียนมาเรียนรู้','เกมที่ทดสอบความคิดของคุณ','พื้นที่ขนาดใหญ่ที่ปกคลุมด้วยต้นไม้','ยานพาหนะที่ออกแบบมาเพื่อเดินทางสู่อวกาศ'],
  fil:['Isang malaking bagay na umiikot sa isang bituin.','Lugar kung saan tumutubo ang mga bulaklak o gulay.','Estrakturang itinayo sa ibabaw ng ilog o kalsada.','Kagamitang ginagamit sa pagsusulat o pagguhit.','Butas sa dingding na nagpapapasok ng liwanag.','Isang citrus na prutas at pangalan din ng kulay.','Lugar kung saan natututo ang mga mag-aaral.','Larong sumusubok sa iyong pag-iisip.','Malawak na lugar na natatakpan ng mga puno.','Sasakyang idinisenyo para maglakbay sa kalawakan.'],
  zh:['围绕恒星运行的大型天体。','鲜花或蔬菜生长的地方。','建在河流或道路上方的结构。','用于书写或绘画的工具。','墙上让光线进入的开口。','一种柑橘类水果，也是一种颜色。','学生学习的地方。','考验思维能力的游戏。','一大片长满树木的区域。','专为太空旅行设计的飞行器。']
 };
 const getHint=wordIndex=>(translatedHints[window.takiyaLang]||words.map(item=>item.hint))[wordIndex]||words[wordIndex].hint;
 const t=key=>(labels[window.takiyaLang]||labels.en)[key]||labels.en[key];
 function shuffle(word){
  const chars=word.split('');
  for(let i=chars.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[chars[i],chars[j]]=[chars[j],chars[i]];}
  if(chars.join('')===word)chars.push(chars.shift());
  return chars.join(' ').toUpperCase();
 }
 function updateLabels(){
  $('wordHint').textContent=index>=order.length?t('finished')+score+'/10':(hintVisible?getHint(order[index]):t('instruction'));
  $('wordAnswer').placeholder=t('placeholder');$('wordAnswer').setAttribute('aria-label',t('answerLabel'));
  $('checkWordBtn').textContent=t('check');$('wordHintBtn').textContent=t('hint');$('nextWordBtn').textContent=t('next');
  $('wordScoreLabel').textContent=t('score');$('wordRoundLabel').textContent=t('round');
  $('wordFeedback').textContent=feedbackKey?t(feedbackKey)+feedbackExtra:'';
 }
 function render(){
  if(index>=order.length){$('scrambledWord').textContent='✓';$('wordHint').textContent=t('finished')+score+'/10';if(!finishedSaved){finishedSaved=true;const submittedRunId=gameRunId;if(typeof window.isTakiyaUserLoggedIn==='function'&&window.isTakiyaUserLoggedIn()&&typeof window.saveTakiyaGameScore==='function'){feedbackKey='saving';updateLabels();Promise.resolve().then(()=>window.saveTakiyaGameScore(score,'word_scramble')).then(saved=>{if(gameRunId!==submittedRunId||index<order.length)return;feedbackKey=saved?'saved':'saveUnavailable';updateLabels();}).catch(error=>{if(gameRunId!==submittedRunId||index<order.length)return;console.error('Word Scramble score save error:',error);feedbackKey='saveUnavailable';updateLabels();});}else{feedbackKey='saveUnavailable';updateLabels();}} $('wordAnswer').disabled=true;$('checkWordBtn').disabled=true;$('wordHintBtn').disabled=true;$('nextWordBtn').disabled=true;return;}
  $('scrambledWord').textContent=shuffle(words[order[index]].word);
  hintVisible=false;$('wordHint').textContent=t('instruction');$('wordAnswer').value='';$('wordAnswer').disabled=false;
  $('checkWordBtn').disabled=false;$('wordHintBtn').disabled=false;$('nextWordBtn').disabled=false;
  feedbackKey='';feedbackExtra='';$('wordFeedback').textContent='';$('wordScore').textContent=score;$('wordRound').textContent=index+1;answered=false;
 }
 function start(){gameRunId++;finishedSaved=false;order=words.map((_,i)=>i);for(let i=order.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[order[i],order[j]]=[order[j],order[i]];}index=0;score=0;updateLabels();render();}
 $('checkWordBtn').addEventListener('click',()=>{
  if(answered||index>=order.length)return;
  const answer=$('wordAnswer').value.trim().toLowerCase();
  if(!answer){feedbackKey='empty';feedbackExtra='';$('wordFeedback').textContent=t('empty');return;}
  if(answer===words[order[index]].word){score++;answered=true;feedbackKey='correct';feedbackExtra='';$('wordFeedback').textContent=t('correct');$('wordScore').textContent=score;$('checkWordBtn').disabled=true;}
  else {feedbackKey='wrong';feedbackExtra='';$('wordFeedback').textContent=t('wrong');}
 });
 $('wordHintBtn').addEventListener('click',()=>{if(index<order.length){hintVisible=true;$('wordHint').textContent=getHint(order[index]);}});
 $('nextWordBtn').addEventListener('click',()=>{
  if(index>=order.length)return;
  if(!answered){feedbackKey='answer';feedbackExtra=words[order[index]].word;$('wordFeedback').textContent=t('answer')+feedbackExtra;}
  index++;render();
 });
 $('wordAnswer').addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.isComposing){event.preventDefault();$('checkWordBtn').click();}});
 document.addEventListener('takiya-language-changed',updateLabels);
 start();
})();
