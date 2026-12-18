const $ = id => document.getElementById(id);

let supabase = null;
let currentUser = null;
let a, b, score = 0, active = false;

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
      username:username
}, {onConflict:'id'});

  if (error) {
    console.error('Profile error:',error);
  }
  await loadRecentActivity(user);
}

// UPDATE ACCOUNT

function updateAccount(user) {
  currentUser = user;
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
bindEnterSubmit(['username','email','password'],'signupBtn');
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
        data:{username},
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

// MATH GAME

function newQuestion() {
  a = Math.floor(Math.random()*20)+1;
  b = Math.floor(Math.random()*20)+1;

  $('question').textContent = a+' + '+b+' = ?';
  $('answer').value = '';
  $('result').textContent = '';

  active = true;
}

$('newBtn').addEventListener('click',newQuestion);

$('answer').addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.isComposing){event.preventDefault();$('answerBtn').click();}});

$('answerBtn').addEventListener('click',async () => {

  if (!active) {
    $('result').textContent = window.localizeTakiya('আগে নতুন প্রশ্ন নিন।');
    return;
  }

  const answer = $('answer').value;

  if (answer === '') {
    $('result').textContent = window.localizeTakiya('উত্তর লিখুন।');
    return;
  }

  // Lock this question before any asynchronous score request to prevent duplicate submissions.
  active = false;

  if (Number(answer) === a+b) {

    score++;

    $('result').textContent = window.localizeTakiya('অভিনন্দন! সঠিক উত্তর।');

    if (currentUser && supabase) {

      const saved = await window.saveTakiyaGameScore(score);
      if (saved) {
        $('result').textContent = window.localizeTakiya('সঠিক উত্তর! স্কোর জমা হয়েছে।');
      } else {
        $('result').textContent = window.localizeTakiya('স্কোর জমা হয়নি: আবার চেষ্টা করুন।');
      }

    } else {
      $('result').textContent = window.localizeTakiya('সঠিক উত্তর! স্কোর জমাতে লগইন করুন।');
    }

  } else {
    $('result').textContent = window.localizeTakiya('ভুল হয়েছে। আবার চেষ্টা করুন।');
  }

  $('score').textContent = score;
  active = false;

});

// COMMUNITY: SHARE LINK AND NON-MONETARY LEARNING STREAK
(function(){
  const $id = id => document.getElementById(id);
  const todayKey = () => {
    const d = new Date();
    return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  };
  const dayNumber = key => {
    const [y,m,d] = key.split('-').map(Number);
    return Math.floor(Date.UTC(y,m-1,d)/86400000);
  };
  const readProgress = () => {
    try { return JSON.parse(localStorage.getItem('takiyaLearningCheckin') || '{"lastDay":"","streak":0}'); }
    catch (_) { return {lastDay:'',streak:0}; }
  };
  const progress = readProgress();
  const today = todayKey();
  const gap = progress.lastDay ? dayNumber(today)-dayNumber(progress.lastDay) : 0;
  let streak = Number.isInteger(progress.streak) && progress.streak > 0 ? progress.streak : 0;
  if(gap > 1 || gap < 0) streak = 0;
  if(gap === 1) streak = Math.max(0,streak);
  const count = $id('learningStreak');
  const status = $id('checkinStatus');
  const button = $id('dailyCheckinBtn');
  const render = () => {
    const bn = String(window.takiyaLang||'en').startsWith('bn');
    if(count) count.textContent = String(streak);
    if(button) {
      const done = progress.lastDay === today;
      button.disabled = done;
      button.textContent = done ? (bn?'আজ উপস্থিতি দেওয়া হয়েছে':'Checked In Today') : (bn?'আজকের উপস্থিতি দিন':'Check In Today');
    }
    if(status) status.textContent = progress.lastDay === today
      ? (bn?'আজকের উপস্থিতি সম্পন্ন। আগামীকাল আবার আসুন।':'Today’s check-in is complete. Come back tomorrow.')
      : (bn?'আজ উপস্থিতি দিয়ে আপনার ধারাবাহিকতা বজায় রাখুন।':'Check in today to maintain your learning streak.');
  };
  if(button) button.addEventListener('click',()=>{
    const current = readProgress();
    const currentGap = current.lastDay ? dayNumber(todayKey())-dayNumber(current.lastDay) : 0;
    streak = currentGap === 1 ? Math.max(0,Number(current.streak)||0)+1 : (currentGap === 0 ? Math.max(1,Number(current.streak)||1) : 1);
    progress.lastDay = todayKey();
    progress.streak = streak;
    try { localStorage.setItem('takiyaLearningCheckin',JSON.stringify(progress)); }
    catch (_) { /* The check-in remains visible for this page session. */ }
    render();
  });
  const share = $id('shareInviteBtn');
  if(share) share.addEventListener('click',async()=>{
    const url = location.origin + location.pathname;
    const bn = String(window.takiyaLang||'en').startsWith('bn');
    const message = bn ? 'Takiya Win-এ দক্ষতাভিত্তিক গেম খেলতে আসুন!' : 'Join me on Takiya Win for skill-based games!';
    const out = $id('inviteStatus');
    try {
      if(navigator.share) await navigator.share({title:'Takiya Win',text:message,url});
      else if(navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(url);
      else {
        const field=document.createElement('textarea');field.value=url;field.setAttribute('readonly','');
        field.style.position='fixed';field.style.opacity='0';document.body.appendChild(field);field.select();
        const copied=document.execCommand('copy');field.remove();if(!copied)throw new Error('copy unavailable');
      }
      if(out) out.textContent=bn?'আমন্ত্রণের লিংক শেয়ার/কপি হয়েছে।':'Invite link shared or copied.';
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
if (siteSidebar) siteSidebar.querySelectorAll('a').forEach(link => {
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
