const $ = id => document.getElementById(id);

let supabase = null;
let currentUser = null;

function message(text) {
  const target = $('authMessage');
  target.dataset.messageSource = text;
  target.textContent = window.localizeTakiya ? window.localizeTakiya(text) : text;
}

document.addEventListener('takiya-language-changed', () => {
  const target = $('authMessage');
  if (target?.dataset.messageSource !== undefined) {
    target.textContent = window.localizeTakiya
      ? window.localizeTakiya(target.dataset.messageSource)
      : target.dataset.messageSource;
  }
});

// SHOW LOGIN

function showLogin() {
  $('authForms').classList.remove('hidden');
  $('forgotArea').classList.add('hidden');
  $('recoveryArea').classList.add('hidden');
  $('userArea').classList.add('hidden');
}

// SHOW FORGOT PASSWORD

function showForgot() {
  $('authForms').classList.add('hidden');
  $('forgotArea').classList.remove('hidden');
  $('recoveryArea').classList.add('hidden');
  $('userArea').classList.add('hidden');

  $('forgotEmail').value =
    $('loginEmail').value.trim() ||
    $('email').value.trim();

  message('');
}

// SHOW RECOVERY

function showRecovery() {
  $('authForms').classList.add('hidden');
  $('forgotArea').classList.add('hidden');
  $('userArea').classList.add('hidden');
  $('recoveryArea').classList.remove('hidden');

  message('নতুন পাসওয়ার্ড সেট করুন।');

  $('recoveryArea').scrollIntoView({
    behavior:'smooth',
    block:'center'
  });
}

// RECENT GAME ACTIVITY
let activityRequestId = 0;

async function loadRecentActivity(user) {
  const requestId = ++activityRequestId;
  const summary = $('activitySummary');
  const list = $('recentScores');
  if (!summary || !list) return;
  list.replaceChildren();
  if (!user || !supabase) {
    summary.textContent = '';
    return;
  }
  summary.textContent = window.localizeTakiya('সর্বশেষ স্কোর লোড হচ্ছে...');
  try {
    const {data,error} = await supabase
      .from('game_scores')
      .select('score,created_at')
      .eq('user_id',user.id)
      .order('created_at',{ascending:false})
      .limit(20);
    if (requestId !== activityRequestId || currentUser?.id !== user.id) return;
    if (error) throw error;
    if (!data || data.length === 0) {
      summary.textContent = window.localizeTakiya('এখনো কোনো সংরক্ষিত গেম স্কোর নেই।');
      return;
    }
    summary.textContent = window.localizeTakiya('আপনার সর্বশেষ ২০টি সংরক্ষিত স্কোর:');
    data.forEach(item => {
      const row = document.createElement('li');
      const scoreText = document.createElement('strong');
      scoreText.textContent = window.localizeTakiya('স্কোর: ') + item.score;
      const date = document.createElement('time');
      const parsed = new Date(item.created_at);
      date.dateTime = item.created_at;
      date.textContent = Number.isNaN(parsed.getTime()) ? '' : parsed.toLocaleString(window.takiyaLang||'en');
      row.append(scoreText,date);
      list.append(row);
    });
  } catch (error) {
    if (requestId !== activityRequestId || currentUser?.id !== user.id) return;
    summary.textContent = window.localizeTakiya('গেমের কার্যক্রম এখন লোড করা যাচ্ছে না।');
    console.error('Recent activity error:',error);
  }
}

document.addEventListener('takiya-language-changed', () => {
  if (currentUser) loadRecentActivity(currentUser);
});

// Shared score saver for games running outside this module.
window.saveTakiyaGameScore = async function(gameScore) {
  const scoreOwner = currentUser;
  if (!scoreOwner || !supabase || !Number.isInteger(gameScore) || gameScore < 0 || gameScore > 100000) return false;
  try {
    const {error} = await supabase
      .from('game_scores')
      .insert({user_id:scoreOwner.id,score:gameScore});
    if (error) throw error;
    if (currentUser?.id === scoreOwner.id) await loadRecentActivity(scoreOwner);
    return true;
  } catch (error) {
    console.error('Game score save error:',error);
    return false;
  }
};

window.isTakiyaUserLoggedIn = () => Boolean(currentUser && supabase);

// PROFILE

async function saveProfile(user) {
  if (!user || !supabase) return;

  const username =
    user.user_metadata?.username ||
    user.user_metadata?.full_name ||
    user.user_metadata?.name ||
    user.email?.split('@')[0] ||
    'User';

  const { error } = await supabase
    .from('profiles')
    .upsert({
      id:user.id,
      username:username,
      ...(user.user_metadata?.phone ? {phone:user.user_metadata.phone} : {})
}, {onConflict:'id'});

  if (error) {
    console.error('Profile error:',error);
  }

  await loadRecentActivity(user);
  await loadTakiyaWallet(user);
}

// DEMO-ONLY WALLET
let walletRequestId = 0;
const walletLanguage = (en, bn) => String(window.takiyaLang || 'en').startsWith('bn') ? bn : en;

async function loadTakiyaWallet(user) {
  const requestId = ++walletRequestId;
  const reward = $('rewardPointsBalance');
  const cash = $('cashDemoBalance');
  const list = $('walletTransactions');
  if (!reward || !cash || !list) return;
  if (!user || !supabase) {
    reward.textContent = '0'; cash.textContent = '0.00'; list.replaceChildren(); return;
  }
  const status = $('walletMessage');
  if (status) status.textContent = walletLanguage('Loading wallet...', 'ওয়ালেট লোড হচ্ছে...');
  try {
    const {data, error} = await supabase.rpc('ensure_takiya_wallet');
    if (error) throw error;
    if (requestId !== walletRequestId || currentUser?.id !== user.id) return;
    const balance = Array.isArray(data) ? data[0] : data;
    if (!balance) throw new Error('Wallet balance unavailable');
    reward.textContent = String(balance.reward_points ?? 0);
    cash.textContent = Number(balance.cash_demo ?? 0).toFixed(2);
    const result = await supabase.from('wallet_transactions')
      .select('sender_id,recipient_id,transaction_type,asset,amount,description,created_at')
      .or(`sender_id.eq.${user.id},recipient_id.eq.${user.id}`)
      .order('created_at', {ascending:false}).limit(30);
    if (result.error) throw result.error;
    if (requestId !== walletRequestId || currentUser?.id !== user.id) return;
    list.replaceChildren();
    if (!result.data?.length) {
      const li = document.createElement('li');
      li.textContent = walletLanguage('No wallet transactions yet.', 'এখনো কোনো ওয়ালেট লেনদেন নেই।');
      list.append(li);
    } else result.data.forEach(item => {
      const li = document.createElement('li');
      const detail = document.createElement('span');
      const time = document.createElement('time');
      detail.textContent = item.transaction_type === 'cash_transfer' && item.recipient_id === user.id
        ? walletLanguage(`Received ${item.amount} Cash Demo`, `${item.amount} Cash Demo পেয়েছেন`)
        : (item.description || `${item.transaction_type}: ${item.amount} ${item.asset}`);
      const date = new Date(item.created_at);
      time.dateTime = item.created_at;
      time.textContent = Number.isNaN(date.getTime()) ? '' : date.toLocaleString(window.takiyaLang || 'en');
      li.append(detail, time); list.append(li);
    });
    if (status) status.textContent = '';
  } catch (error) {
    if (requestId !== walletRequestId || currentUser?.id !== user.id) return;
    if (status) status.textContent = walletLanguage(
      'Wallet is not ready. Run the latest supabase/setup.sql in Supabase SQL Editor.',
      'ওয়ালেট প্রস্তুত নয়। Supabase SQL Editor-এ সর্বশেষ supabase/setup.sql চালান।'
    );
    console.error('Wallet load error:', error);
  }
}

const convertButton = $('convertRewardsBtn');
if (convertButton) convertButton.addEventListener('click', async () => {
  const field = $('rewardConvertAmount');
  const status = $('walletMessage');
  const points = Number(field?.value);
  if (!Number.isSafeInteger(points) || points < 10 || points % 10 !== 0) {
    if (status) status.textContent = walletLanguage('Enter a whole number in multiples of 10.', '১০-এর গুণিতকে পূর্ণসংখ্যা লিখুন।');
    return;
  }
  if (!currentUser || !supabase) {
    if (status) status.textContent = walletLanguage('Log in to use your wallet.', 'ওয়ালেট ব্যবহার করতে লগইন করুন।');
    return;
  }
  convertButton.disabled = true;
  if (status) status.textContent = walletLanguage('Converting...', 'রূপান্তর হচ্ছে...');
  try {
    const {error} = await supabase.rpc('convert_takiya_rewards', {p_points:points});
    if (error) throw error;
    field.value = '';
    await loadTakiyaWallet(currentUser);
    if (status) status.textContent = walletLanguage('Conversion completed.', 'রূপান্তর সম্পন্ন হয়েছে।');
  } catch (error) {
    if (status) status.textContent = error.message || walletLanguage('Conversion failed.', 'রূপান্তর করা যায়নি।');
    console.error('Wallet conversion error:', error);
  } finally { convertButton.disabled = false; }
});

document.addEventListener('takiya-language-changed', () => {
  if (currentUser) loadTakiyaWallet(currentUser);
});

// UPDATE ACCOUNT

function updateAccount(user) {
  const previousUserId = currentUser?.id || null;
  currentUser = user;
  if (previousUserId !== (user?.id || null)) {
    recipientSearchRequestId += 1;
    selectedWalletRecipient = null;
    if ($('walletRecipientQuery')) $('walletRecipientQuery').value = '';
    if ($('walletTransferAmount')) $('walletTransferAmount').value = '';
    $('walletRecipientSelected')?.classList.add('hidden');
    const recipientStatus = $('walletRecipientStatus');
    if (recipientStatus) recipientStatus.textContent = '';
  }
  if (!user) loadRecentActivity(null);

  if (user) {
    $('authForms').classList.add('hidden');
    $('forgotArea').classList.add('hidden');
    $('recoveryArea').classList.add('hidden');
    $('userArea').classList.remove('hidden');

    $('userEmail').textContent = user.email || '';

    $('userName').textContent =
      user.user_metadata?.username ||
      user.user_metadata?.full_name ||
      user.user_metadata?.name ||
      user.email?.split('@')[0] ||
      (window.localizeTakiya ? window.localizeTakiya('বন্ধু') : 'বন্ধু');

  } else {
    $('authForms').classList.remove('hidden');
    $('forgotArea').classList.add('hidden');
    $('recoveryArea').classList.add('hidden');
    $('userArea').classList.add('hidden');
  }
}

// KEYBOARD SUBMISSION FOR ACCOUNT FLOWS
function bindEnterSubmit(inputIds,buttonId) {
  inputIds.forEach(id => {
    const field = $(id);
    if (!field) return;
    field.addEventListener('keydown', event => {
      if (event.key !== 'Enter' || event.isComposing) return;
      event.preventDefault();
      const button = $(buttonId);
      if (button && !button.disabled && !button.classList.contains('hidden')) button.click();
    });
  });
}
bindEnterSubmit(['username','email','phone','password'],'signupBtn');
bindEnterSubmit(['loginEmail','loginPassword'],'loginBtn');
bindEnterSubmit(['forgotEmail'],'sendResetBtn');
bindEnterSubmit(['newPassword','confirmPassword'],'updatePasswordBtn');

// SIGN UP

$('signupBtn').addEventListener('click', async () => {

  if (!supabase) {
    message('Supabase সংযোগ হচ্ছে না।');
    return;
  }

  const username = $('username').value.trim();
  const email = $('email').value.trim();
  const phone = $('phone')?.value.trim() || '';
  const password = $('password').value;

  if (!username || !email || !password) {
    message('সব ঘর পূরণ করুন।');
    return;
  }

  if (
    password.length < 8 ||
    !/[A-Za-z]/.test(password) ||
    !/[0-9]/.test(password)
  ) {
    message('পাসওয়ার্ডে কমপক্ষে ৮ অক্ষর, ইংরেজি অক্ষর ও সংখ্যা দিন।');
    return;
  }

  $('signupBtn').disabled = true;
  message('অ্যাকাউন্ট তৈরি হচ্ছে...');

  try {

    const {data,error} = await supabase.auth.signUp({
      email,
      password,
      options:{
        data:{username, phone},
        emailRedirectTo:location.origin
      }
    });

    if (error) throw error;

    if (data.session) {
      updateAccount(data.user);
      await saveProfile(data.user);
      message('অ্যাকাউন্ট তৈরি হয়েছে!');

    } else {
      message('ইমেইল চেক করুন এবং ভেরিফাই করুন।');
    }

  } catch(error) {
    message('সমস্যা: আবার চেষ্টা করুন।');

  } finally {
    $('signupBtn').disabled = false;
  }

});

// EMAIL LOGIN

$('loginBtn').addEventListener('click', async () => {

  if (!supabase) {
    message('Supabase সংযোগ হয়নি।');
    return;
  }

  const email = $('loginEmail').value.trim();
  const password = $('loginPassword').value;

  if (!email || !password) {
    message('ইমেইল ও পাসওয়ার্ড দিন।');
    return;
  }

  $('loginBtn').disabled = true;
  message('লগইন হচ্ছে...');

  try {

    const {data,error} =
      await supabase.auth.signInWithPassword({
        email,
        password
      });

    if (error) throw error;

    updateAccount(data.user);
    await saveProfile(data.user);

    message('সফলভাবে লগইন হয়েছে!');

  } catch(error) {
    message('সমস্যা: আবার চেষ্টা করুন।');

  } finally {
    $('loginBtn').disabled = false;
  }

});

// GOOGLE LOGIN

$('googleLoginBtn').addEventListener('click', async () => {

  if (!supabase) {
    message('Supabase সংযোগ হয়নি।');
    return;
  }

  $('googleLoginBtn').disabled = true;
  message('Google Login চালু হচ্ছে...');

  try {

    const {error} = await supabase.auth.signInWithOAuth({
      provider:'google',
      options:{
        redirectTo:location.origin
      }
    });

    if (error) throw error;

  } catch(error) {
    message('Google Login সমস্যা: আবার চেষ্টা করুন।');
    $('googleLoginBtn').disabled = false;
  }

});

// FORGOT PASSWORD

$('forgotBtn').addEventListener('click',showForgot);

$('backLoginBtn').addEventListener('click',() => {
  showLogin();
  message('');
});

// SEND RESET EMAIL

$('sendResetBtn').addEventListener('click',async () => {

  if (!supabase) {
    message('Supabase সংযোগ হয়নি।');
    return;
  }

  const email = $('forgotEmail').value.trim();

  if (!email) {
    message('আপনার ইমেইল লিখুন।');
    return;
  }

  $('sendResetBtn').disabled = true;
  message('রিসেট ইমেইল পাঠানো হচ্ছে...');

  try {

    const {error} =
      await supabase.auth.resetPasswordForEmail(email,{
        redirectTo:location.origin
      });

    if (error) throw error;

    message('রিসেট লিংক পাঠানো হয়েছে। Gmail চেক করুন।');

  } catch(error) {
    message('সমস্যা: আবার চেষ্টা করুন।');

  } finally {
    $('sendResetBtn').disabled = false;
  }

});

// UPDATE PASSWORD

$('updatePasswordBtn').addEventListener('click',async () => {

  if (!supabase) {
    message('Supabase সংযোগ হয়নি।');
    return;
  }

  const password = $('newPassword').value;
  const confirmPassword = $('confirmPassword').value;

  if (!password || !confirmPassword) {
    message('দুটি পাসওয়ার্ডের ঘর পূরণ করুন।');
    return;
  }

  if (password !== confirmPassword) {
    message('দুটি পাসওয়ার্ড মিলছে না।');
    return;
  }

  if (
    password.length < 8 ||
    !/[A-Za-z]/.test(password) ||
    !/[0-9]/.test(password)
  ) {
    message('কমপক্ষে ৮ অক্ষর, ইংরেজি অক্ষর ও সংখ্যা দিন।');
    return;
  }

  $('updatePasswordBtn').disabled = true;
  message('পাসওয়ার্ড আপডেট হচ্ছে...');

  try {

    const {data,error} = await supabase.auth.updateUser({
      password
    });

    if (error) throw error;

    updateAccount(data.user);

    $('newPassword').value = '';
    $('confirmPassword').value = '';

    if (data.user) {
      await saveProfile(data.user);
    }

    message('সফল! আপনার নতুন পাসওয়ার্ড সংরক্ষণ হয়েছে।');

    history.replaceState(
      {},
      document.title,
      location.pathname + location.search
    );

  } catch(error) {
    message('পাসওয়ার্ড আপডেট হয়নি: আবার চেষ্টা করুন।');

  } finally {
    $('updatePasswordBtn').disabled = false;
  }

});

// LOGOUT

$('logoutBtn').addEventListener('click',async () => {

  if (!supabase) {
    message('Supabase সংযোগ হয়নি।');
    return;
  }

  $('logoutBtn').disabled = true;
  try {

    const {error} = await supabase.auth.signOut();

    if (error) throw error;

    updateAccount(null);
    message('লগআউট হয়েছে।');

  } catch(error) {
    message('লগআউট হয়নি। আবার চেষ্টা করুন।');
  } finally {
    $('logoutBtn').disabled = false;
  }

});

// COMMUNITY: SHARE LINK AND NON-MONETARY LEARNING STREAK
(function(){
  const $id = id => document.getElementById(id);
  const todayKey=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
  const dayNumber=key=>{const [y,m,d]=key.split('-').map(Number);return Math.floor(Date.UTC(y,m-1,d)/86400000);};
  const readProgress=()=>{try{return JSON.parse(localStorage.getItem('takiyaDailyDemoRewards')||'{"lastDay":"","claimedDay":0,"streak":0}');}catch(_){return {lastDay:'',claimedDay:0,streak:0};}};
  const progress=readProgress();const today=todayKey();const gap=progress.lastDay?dayNumber(today)-dayNumber(progress.lastDay):0;
  const status=$id('checkinStatus');const grid=$id('dailyRewardsGrid');
  const render=()=>{
    const bn=String(window.takiyaLang||'en').startsWith('bn');const claimed=progress.lastDay===today;
    const currentDay=gap>1||gap<0?0:(Number(progress.claimedDay)||0);const nextDay=claimed?currentDay:Math.min(7,currentDay+1||1);
    if(grid){grid.replaceChildren();for(let day=1;day<=7;day++){
      const card=document.createElement('article');card.className='daily-reward-card'+(day<nextDay?' is-claimed':'');
      const title=document.createElement('strong');title.textContent=(bn?'দিন ':'Day ')+day;
      const amount=document.createElement('span');amount.textContent=bn?'1.0 ডেমো ক্রেডিট':'1.0 Demo Credit';
      const button=document.createElement('button');button.type='button';button.textContent=day<nextDay?(bn?'সংগ্রহ করা হয়েছে':'Claimed'):(day===nextDay&&!claimed?'Claim':(bn?'লক':'Locked'));
      button.disabled=day!==nextDay||claimed;
      button.addEventListener('click',()=>{if(button.disabled)return;const current=readProgress();const now=todayKey();if(current.lastDay===now)return;const daysGap=current.lastDay?dayNumber(now)-dayNumber(current.lastDay):0;const reset=daysGap>1||daysGap<0;const next=reset?1:Math.min(7,(Number(current.claimedDay)||0)+1);progress.lastDay=now;progress.claimedDay=next;progress.streak=reset?1:Math.max(0,Number(current.streak)||0)+1;try{localStorage.setItem('takiyaDailyDemoRewards',JSON.stringify(progress));}catch(_){/* Keep this session's display responsive. */}render();});
      card.append(title,amount,button);grid.append(card);
    }}
    if(status)status.textContent=claimed?(bn?'আজকের ডেমো চেক-ইন শুধু এই ডিভাইসে সংরক্ষিত হয়েছে; ওয়ালেটে কোনো ব্যালেন্স যোগ হয়নি।':'Today’s demo check-in is recorded on this device only; it does not add funds to your wallet.'):(bn?'আজকের ডেমো ক্রেডিট সংগ্রহ করতে Claim চাপুন।':'Press Claim to collect today’s demo credit.');
  };
  const share = $id('shareInviteBtn');
  const copyReferral = $id('copyReferralLinkBtn');
  const inviteUrl = () => {
    const url = new URL(location.origin + location.pathname);
    if (currentUser?.id) url.searchParams.set('ref', currentUser.id);
    return url.toString();
  };
  const copyText = async value => {
    if(navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(value);
    const field=document.createElement('textarea');field.value=value;field.setAttribute('readonly','');
    field.style.position='fixed';field.style.opacity='0';document.body.appendChild(field);field.select();
    const copied=document.execCommand('copy');field.remove();if(!copied)throw new Error('copy unavailable');
  };
  if(copyReferral) copyReferral.addEventListener('click',async()=>{
    const bn=String(window.takiyaLang||'en').startsWith('bn');const out=$id('inviteStatus');
    try {
      if(!currentUser?.id) throw new Error('login required');
      await copyText(inviteUrl());
      if(out) out.textContent=bn?'আপনার রেফারেল লিংক কপি হয়েছে। তবে ডাউনলাইন ট্র্যাকিং এখনো চালু নয়।':'Referral link copied. Downline tracking is not active yet.';
    } catch(error) {
      if(out) out.textContent=bn?(error.message==='login required'?'রেফারেল লিংক তৈরি করতে আগে লগইন করুন।':'লিংক কপি করা যায়নি।'):(error.message==='login required'?'Log in to create your referral link.':'Could not copy the link.');
    }
  });
  if(share) share.addEventListener('click',async()=>{
    const url = inviteUrl();
    const bn = String(window.takiyaLang||'en').startsWith('bn');
    const message = bn ? 'Takiya Win-এ দক্ষতাভিত্তিক গেম খেলতে আসুন!' : 'Join me on Takiya Win for skill-based games!';
    const out = $id('inviteStatus');
    try {
      if(navigator.share) await navigator.share({title:'Takiya Win',text:message,url});
      else await copyText(url);
      if(out) out.textContent=bn?'আমন্ত্রণের লিংক শেয়ার/কপি হয়েছে। ডাউনলাইন ট্র্যাকিং এখনো চালু নয়।':'Invite link shared or copied. Downline tracking is not active yet.';
    } catch(error) {
      if(out) out.textContent=bn?'শেয়ার করা যায়নি। পরে আবার চেষ্টা করুন।':'Could not share the link. Please try again.';
    }
  });
  render();
  document.addEventListener('takiya-language-changed',render);
})();

// SIDEBAR NAVIGATION
const menuToggle = document.getElementById('menuToggle');
const siteSidebar = document.getElementById('siteSidebar');
const sidebarBackdrop = document.getElementById('sidebarBackdrop');
function setSidebarOpen(open) {
  if (!siteSidebar || !menuToggle || !sidebarBackdrop) return;
  siteSidebar.classList.toggle('is-open', open);
  sidebarBackdrop.classList.toggle('is-visible', open);
  menuToggle.setAttribute('aria-expanded', String(open));
  document.body.style.overflow = open ? 'hidden' : '';
}
if (menuToggle) menuToggle.addEventListener('click', () => {
  setSidebarOpen(!siteSidebar.classList.contains('is-open'));
});
if (sidebarBackdrop) sidebarBackdrop.addEventListener('click', () => setSidebarOpen(false));
if (siteSidebar) siteSidebar.querySelectorAll('a, [data-browse-category], [data-browse-provider-category]').forEach(link => {
  link.addEventListener('click', () => setSidebarOpen(false));
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') setSidebarOpen(false);
});

// STARTUP

newQuestion();

async function startApp() {

  message('Supabase সংযোগ হচ্ছে...');

  try {

    const {createClient} = await import(
      'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm'
    );

    const SUPABASE_URL =
      'https://kqmntqjskwcoxkhcssat.supabase.co';

    const SUPABASE_KEY =
      'sb_publishable_Pw9AH3_YecYS7O04JvltkA_NUnRik4W';

    supabase = createClient(
      SUPABASE_URL,
      SUPABASE_KEY
    );

    // AUTH STATE

    supabase.auth.onAuthStateChange((event,session) => {

      if (event === 'PASSWORD_RECOVERY') {
        showRecovery();

      } else if (
        event === 'SIGNED_IN' ||
        event === 'INITIAL_SESSION' ||
        event === 'USER_UPDATED'
      ) {
        updateAccount(session?.user || null);

        // OAuth and email-confirmation sign-ins also need a profile row.
        // Run after the auth callback returns to avoid doing Supabase work inside it.
        if (event === 'SIGNED_IN' && session?.user) {
          const signedInUser = session.user;
          setTimeout(() => {
            if (currentUser?.id === signedInUser.id) {
              saveProfile(signedInUser);
            }
          }, 0);
        }

      } else if (event === 'SIGNED_OUT') {
        updateAccount(null);
        loadTakiyaWallet(null);
      }

    });

    // CHECK EXISTING SESSION

    const {data,error} = await supabase.auth.getSession();

    if (error) throw error;

    updateAccount(data.session?.user || null);

    if (data.session?.user) {
      await saveProfile(data.session.user);
    }

    // CHECK PASSWORD RECOVERY

    const hashParams = new URLSearchParams(
      location.hash.substring(1)
    );

    const queryParams = new URLSearchParams(
      location.search
    );

    if (
      hashParams.get('type') === 'recovery' ||
      queryParams.get('type') === 'recovery'
    ) {
      showRecovery();
    }

    if (!$('recoveryArea').classList.contains('hidden')) {
      message('নতুন পাসওয়ার্ড সেট করুন।');
    } else {
      message('সিস্টেম প্রস্তুত।');
    }

  } catch(error) {

    console.error('Startup error:',error);
    message('সিস্টেম চালু করা যাচ্ছে না। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।');

  }

}

startApp();


// DEMO-ONLY WALLET TRANSFERS
let selectedWalletRecipient = null;
let recipientSearchRequestId = 0;
const recipientSearchButton = $('walletRecipientSearch');
const recipientConfirmButton = $('walletTransferConfirm');
const recipientQueryField = $('walletRecipientQuery');

if (recipientQueryField) recipientQueryField.addEventListener('input', () => {
  recipientSearchRequestId += 1;
  if (recipientSearchButton) recipientSearchButton.disabled = false;
  selectedWalletRecipient = null;
  $('walletRecipientSelected')?.classList.add('hidden');
  const status = $('walletRecipientStatus');
  if (status) status.textContent = walletLanguage(
    'Search again to verify the updated recipient.',
    'প্রাপকের তথ্য পরিবর্তন হয়েছে। আবার খুঁজে যাচাই করুন।'
  );
});

if (recipientSearchButton) recipientSearchButton.addEventListener('click', async () => {
  const query = $('walletRecipientQuery')?.value.trim() || '';
  const requestId = ++recipientSearchRequestId;
  const status = $('walletRecipientStatus');
  const selected = $('walletRecipientSelected');
  selectedWalletRecipient = null;
  selected?.classList.add('hidden');
  if (!currentUser || !supabase) {
    if (status) status.textContent = walletLanguage('Log in to find a recipient.', 'প্রাপক খুঁজতে লগইন করুন।');
    return;
  }
  if (query.length < 5) {
    if (status) status.textContent = walletLanguage('Enter an email or mobile number.', 'ইমেইল বা মোবাইল নম্বর লিখুন।');
    return;
  }
  const searchUserId = currentUser.id;
  recipientSearchButton.disabled = true;
  if (status) status.textContent = walletLanguage('Searching...', 'খোঁজা হচ্ছে...');
  try {
    const {data, error} = await supabase.rpc('find_takiya_wallet_recipient', {p_query:query});
    if (requestId !== recipientSearchRequestId || currentUser?.id !== searchUserId || $('walletRecipientQuery')?.value.trim() !== query) return;
    if (error) throw error;
    const recipient = Array.isArray(data) ? data[0] : data;
    if (!recipient) {
      if (status) status.textContent = walletLanguage('No matching Takiya Win account found.', 'মিল পাওয়া Takiya Win অ্যাকাউন্ট পাওয়া যায়নি।');
      return;
    }
    selectedWalletRecipient = recipient;
    $('walletRecipientName').textContent = walletLanguage('Recipient: ', 'প্রাপক: ') + (recipient.username || 'Takiya Win user');
    selected?.classList.remove('hidden');
    if (status) status.textContent = walletLanguage('Check the recipient before transferring.', 'ট্রান্সফারের আগে প্রাপক যাচাই করুন।');
  } catch (error) {
    if (requestId === recipientSearchRequestId && currentUser?.id === searchUserId && $('walletRecipientQuery')?.value.trim() === query) {
      if (status) status.textContent = error.message || walletLanguage('Recipient search failed.', 'প্রাপক খোঁজা যায়নি।');
      console.error('Wallet recipient search error:', error);
    }
  } finally {
    if (requestId === recipientSearchRequestId) recipientSearchButton.disabled = false;
  }
});

if (recipientConfirmButton) recipientConfirmButton.addEventListener('click', async () => {
  const amountField = $('walletTransferAmount');
  const status = $('walletRecipientStatus');
  const amountText = amountField?.value.trim() || '';
  const amount = Number(amountText);
  if (!selectedWalletRecipient || !currentUser || !supabase) {
    if (status) status.textContent = walletLanguage('Find and verify a recipient first.', 'আগে প্রাপক খুঁজে যাচাই করুন।');
    return;
  }
  if (!/^\d+(?:\.\d{1,2})?$/.test(amountText) || !Number.isFinite(amount) || amount <= 0) {
    if (status) status.textContent = walletLanguage('Enter a valid amount with up to 2 decimals.', 'সঠিক পরিমাণ লিখুন (সর্বোচ্চ ২ দশমিক)।');
    return;
  }
  recipientConfirmButton.disabled = true;
  if (status) status.textContent = walletLanguage('Transferring demo credits...', 'ডেমো ক্রেডিট পাঠানো হচ্ছে...');
  try {
    const {data, error} = await supabase.rpc('transfer_takiya_cash_demo', {
      p_recipient_id:selectedWalletRecipient.user_id,
      p_amount:amount
    });
    if (error) throw error;
    const result = Array.isArray(data) ? data[0] : data;
    selectedWalletRecipient = null;
    $('walletRecipientSelected')?.classList.add('hidden');
    $('walletRecipientQuery').value = '';
    amountField.value = '';
    await loadTakiyaWallet(currentUser);
    if (status) status.textContent = walletLanguage(
      'Demo credits sent successfully to ' + (result?.recipient_name || 'the recipient') + '.',
      (result?.recipient_name || 'প্রাপক') + '-কে ডেমো ক্রেডিট পাঠানো হয়েছে।'
    );
  } catch (error) {
    if (status) status.textContent = error.message || walletLanguage('Transfer failed.', 'ট্রান্সফার করা যায়নি।');
    console.error('Wallet transfer error:', error);
  } finally {
    recipientConfirmButton.disabled = false;
  }
});
