const $ = id => document.getElementById(id);

let supabase = null;
let currentUser = null;
let profileUpdateRequestId = 0;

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
      .select('score,game_type,created_at')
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
      const gameNames = {
        quick_math: window.takiyaLang?.startsWith('bn') ? 'দ্রুত গণিত' : 'Quick Math',
        word_scramble: window.takiyaLang?.startsWith('bn') ? 'শব্দ সাজানো' : 'Word Scramble',
        number_pattern: window.takiyaLang?.startsWith('bn') ? 'সংখ্যার ধারা' : 'Number Pattern',
        general_knowledge_quiz: window.takiyaLang?.startsWith('bn') ? 'সাধারণ জ্ঞান কুইজ' : 'General Knowledge Quiz',
        science_explorer: window.takiyaLang?.startsWith('bn') ? 'বিজ্ঞান অন্বেষণ' : 'Science Explorer',
        quick_challenge: window.takiyaLang?.startsWith('bn') ? 'কুইক চ্যালেঞ্জ' : 'Quick Challenge',
        legacy: window.takiyaLang?.startsWith('bn') ? 'পুরোনো স্কোর' : 'Legacy score'
      };
      const gameName = gameNames[item.game_type] || gameNames.legacy;
      scoreText.textContent = gameName + ' · ' + window.localizeTakiya('স্কোর: ') + item.score;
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
window.saveTakiyaGameScore = async function(gameScore, gameType = 'legacy') {
  const scoreOwner = currentUser;
  const allowedGameTypes = ['quick_math','word_scramble','number_pattern','general_knowledge_quiz','science_explorer','quick_challenge','legacy'];
  if (!scoreOwner || !supabase || !Number.isInteger(gameScore) || gameScore < 0 || gameScore > 100000 || !allowedGameTypes.includes(gameType)) return false;
  try {
    const {error} = await supabase
      .from('game_scores')
      .insert({user_id:scoreOwner.id,score:gameScore,game_type:gameType});
    if (error) throw error;
    // A completed request must not report success to a different account after an account switch.
    if (currentUser?.id !== scoreOwner.id) return false;
    await loadRecentActivity(scoreOwner);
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
      phone:user.user_metadata?.phone || null
    }, {onConflict:'id'});

  if (error) {
    console.error('Profile error:',error);
    return false;
  }

  // Do not let a delayed profile request refresh activity for a previous account.
  if (currentUser?.id !== user.id) return;
  await loadRecentActivity(user);
  await loadTakiyaWallet(user);
  window.loadTakiyaReferralDownline?.();
  return true;
}

// DEMO-ONLY WALLET
let walletRequestId = 0;
const walletLanguage = (en, bn) => String(window.takiyaLang || 'en').startsWith('bn') ? bn : en;
let pendingRewardConversion = null;
let pendingWalletTransfer = null;
const createWalletRequestKey = () => crypto.randomUUID();

function walletTransferErrorMessage(error, operation) {
  const raw = String(error?.message || '').toLowerCase();
  const messages = [
    [/authentication required|not authenticated/, 'Please log in again.', 'অনুগ্রহ করে আবার লগইন করুন।'],
    [/enter a valid email or mobile number/, 'Enter a valid email or mobile number.', 'সঠিক ইমেইল বা মোবাইল নম্বর লিখুন।'],
    [/multiple accounts match/, 'More than one account matches this mobile number. Search by exact email instead.', 'এই মোবাইল নম্বরে একাধিক অ্যাকাউন্ট পাওয়া গেছে। নির্দিষ্ট ইমেইল দিয়ে খুঁজুন।'],
    [/choose another registered user/, 'You cannot transfer credits to your own account.', 'নিজের অ্যাকাউন্টে ক্রেডিট পাঠানো যাবে না।'],
    [/enter an amount greater than zero/, 'Enter an amount greater than zero with up to 2 decimals.', 'শূন্যের বেশি পরিমাণ লিখুন (সর্বোচ্চ ২ দশমিক)।'],
    [/recipient account not found/, 'The recipient account is no longer available. Search again.', 'প্রাপকের অ্যাকাউন্ট পাওয়া যাচ্ছে না। আবার খুঁজুন।'],
    [/insufficient cash demo balance/, 'Your Cash Demo balance is insufficient.', 'আপনার Cash Demo ব্যালেন্স পর্যাপ্ত নয়।']
  ];
  const match = messages.find(([pattern]) => pattern.test(raw));
  if (match) return walletLanguage(match[1], match[2]);
  return operation === 'search'
    ? walletLanguage('Recipient search failed. Please try again.', 'প্রাপক খোঁজা যায়নি। আবার চেষ্টা করুন।')
    : walletLanguage('Transfer failed. No success was confirmed; check your wallet history before retrying.', 'ট্রান্সফার ব্যর্থ হয়েছে। সফলতা নিশ্চিত হয়নি; আবার পাঠানোর আগে লেনদেনের ইতিহাস দেখুন।');
}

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
    const rewardPoints = Number(balance.reward_points ?? 0);
    const cashDemo = Number(balance.cash_demo ?? 0);
    if (!Number.isSafeInteger(rewardPoints) || rewardPoints < 0 || !Number.isFinite(cashDemo) || cashDemo < 0) {
      throw new Error('Wallet balance response is invalid');
    }
    reward.textContent = String(rewardPoints);
    cash.textContent = cashDemo.toFixed(2);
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
      const amount = Number(item.amount);
      const amountText = Number.isFinite(amount)
        ? amount.toLocaleString(window.takiyaLang || 'en', {
            minimumFractionDigits: item.asset === 'cash_demo' ? 2 : 0,
            maximumFractionDigits: item.asset === 'cash_demo' ? 2 : 0
          })
        : String(item.amount ?? '');
      if (item.transaction_type === 'reward_to_cash') {
        const cashAmount = Number.isFinite(amount) ? (amount / 10).toFixed(2) : '—';
        detail.textContent = walletLanguage(
          `Converted ${amountText} Reward Points into ${cashAmount} Cash Demo`,
          `${amountText} রিওয়ার্ড পয়েন্ট থেকে ${cashAmount} Cash Demo-তে রূপান্তর করেছেন`
        );
      } else if (item.transaction_type === 'cash_transfer') {
        const isIncoming = item.recipient_id === user.id;
        detail.textContent = isIncoming
          ? walletLanguage(`Received ${amountText} Cash Demo`, `${amountText} Cash Demo পেয়েছেন`)
          : walletLanguage(`Sent ${amountText} Cash Demo`, `${amountText} Cash Demo পাঠিয়েছেন`);
      } else {
        detail.textContent = item.description || `${item.transaction_type}: ${amountText} ${item.asset}`;
      }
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
  const conversionUserId = currentUser.id;
  if (!pendingRewardConversion || pendingRewardConversion.userId !== conversionUserId || pendingRewardConversion.points !== points) {
    pendingRewardConversion = {userId:conversionUserId, points, requestKey:createWalletRequestKey()};
  }
  const requestKey = pendingRewardConversion.requestKey;
  convertButton.disabled = true;
  if (status) status.textContent = walletLanguage('Converting...', 'রূপান্তর হচ্ছে...');
  try {
    const {error} = await supabase.rpc('convert_takiya_rewards', {p_points:points, p_request_key:requestKey});
    if (error) throw error;
    if (currentUser?.id !== conversionUserId) return;
    pendingRewardConversion = null;
    field.value = '';
    await loadTakiyaWallet(currentUser);
    if (currentUser?.id === conversionUserId && status) status.textContent = walletLanguage('Conversion completed.', 'রূপান্তর সম্পন্ন হয়েছে।');
  } catch (error) {
    if (currentUser?.id !== conversionUserId) return;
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
  const walletContent = $('walletPageContent');
  const walletPrompt = $('walletSignInPrompt');
  if (walletContent) walletContent.classList.toggle('hidden', !user);
  if (walletPrompt) walletPrompt.classList.toggle('hidden', Boolean(user));
  if (previousUserId !== (user?.id || null)) {
    // Invalidate an older profile save before allowing the new account to edit.
    profileUpdateRequestId += 1;
    const profileButton = $('saveProfileBtn');
    if (profileButton) profileButton.disabled = false;

    // Invalidate pending account reads and clear the previous user's activity immediately.
    activityRequestId += 1;
    const activitySummary = $('activitySummary');
    const recentScores = $('recentScores');
    if (activitySummary) activitySummary.textContent = '';
    if (recentScores) recentScores.replaceChildren();
    if (user) loadRecentActivity(user);

    // Invalidate pending wallet reads so balances from the previous account cannot linger.
    walletRequestId += 1;
    $('rewardPointsBalance').textContent = '0';
    $('cashDemoBalance').textContent = '0.00';
    $('walletTransactions').replaceChildren();
    recipientSearchRequestId += 1;
    walletTransferRequestId += 1;
    pendingRewardConversion = null;
    pendingWalletTransfer = null;
    if (recipientConfirmButton) recipientConfirmButton.disabled = false;
    if (recipientQueryField) recipientQueryField.disabled = false;
    selectedWalletRecipient = null;
    if ($('walletRecipientQuery')) $('walletRecipientQuery').value = '';
    if ($('walletTransferAmount')) $('walletTransferAmount').value = '';
    if ($('rewardConvertAmount')) $('rewardConvertAmount').value = '';
    $('walletRecipientSearch').disabled = false;
    $('walletRecipientSelected')?.classList.add('hidden');
    const recipientStatus = $('walletRecipientStatus');
    if (recipientStatus) recipientStatus.textContent = '';
    const walletStatus = $('walletMessage');
    if (walletStatus) walletStatus.textContent = '';
  }
  if (!user) loadRecentActivity(null);

  if (user) {
    $('authForms').classList.add('hidden');
    $('forgotArea').classList.add('hidden');
    $('recoveryArea').classList.add('hidden');
    $('userArea').classList.remove('hidden');

    $('userEmail').textContent = user.email || '';
    if ($('profileUsername')) $('profileUsername').value =
      user.user_metadata?.username || user.user_metadata?.full_name || user.email?.split('@')[0] || '';
    if ($('profilePhone')) $('profilePhone').value = user.user_metadata?.phone || '';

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

  // Refresh/clear referral data whenever the active account changes or signs out.
  window.loadTakiyaReferralDownline?.();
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
    const referralCandidate = new URLSearchParams(location.search).get('ref') || '';
    const referrerId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(referralCandidate)
      ? referralCandidate
      : null;

    const {data,error} = await supabase.auth.signUp({
      email,
      password,
      options:{
        data:{username, phone, ...(referrerId ? {referrer_id:referrerId} : {})},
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

// UPDATE PROFILE
const saveProfileButton = $('saveProfileBtn');
if (saveProfileButton) saveProfileButton.addEventListener('click', async () => {
  const status = $('profileMessage');
  const username = $('profileUsername')?.value.trim() || '';
  const phone = $('profilePhone')?.value.trim() || '';
  const bn = String(window.takiyaLang || 'en').startsWith('bn');
  if (!currentUser || !supabase) {
    if (status) status.textContent = bn ? 'প্রোফাইল বদলাতে আগে লগইন করুন।' : 'Log in to update your profile.';
    return;
  }
  if (username.length < 2 || username.length > 40) {
    if (status) status.textContent = bn ? 'নাম ২ থেকে ৪০ অক্ষরের মধ্যে দিন।' : 'Display name must be 2 to 40 characters.';
    return;
  }
  if (phone && !/^[+0-9() .-]{7,24}$/.test(phone)) {
    if (status) status.textContent = bn ? 'সঠিক মোবাইল নম্বর দিন।' : 'Enter a valid mobile number.';
    return;
  }
  const ownerId = currentUser.id;
  const requestId = ++profileUpdateRequestId;
  if (saveProfileButton.disabled) return;
  saveProfileButton.disabled = true;
  if (status) status.textContent = bn ? 'প্রোফাইল সংরক্ষণ হচ্ছে...' : 'Saving profile...';
  try {
    const {data,error} = await supabase.auth.updateUser({
      data:{username, phone}
    });
    if (requestId !== profileUpdateRequestId || currentUser?.id !== ownerId) return;
    if (error) throw error;
    updateAccount(data.user);
    const profileSaved = await saveProfile(data.user);
    if (requestId !== profileUpdateRequestId || currentUser?.id !== ownerId) return;
    if (status) status.textContent = profileSaved
      ? (bn ? 'প্রোফাইল সংরক্ষণ হয়েছে।' : 'Profile saved.')
      : (bn ? 'অ্যাকাউন্টের তথ্য আপডেট হয়েছে, তবে প্রোফাইল তালিকায় সংরক্ষণ হয়নি।' : 'Account details updated, but the profile record could not be saved.');
  } catch (error) {
    if (requestId === profileUpdateRequestId && currentUser?.id === ownerId && status) status.textContent = bn
      ? 'প্রোফাইল সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।'
      : 'Could not save profile. Please try again.';
    console.error('Profile update error:', error);
  } finally {
    if (requestId === profileUpdateRequestId && currentUser?.id === ownerId) {
      saveProfileButton.disabled = false;
    }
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
  const share = $id('shareInviteBtn');
  const copyReferral = $id('copyReferralLinkBtn');
  const downlineStatus = $id('referralDownlineStatus');
  const downlineList = $id('referralDownlineList');
  let referralRequestId = 0;
  async function loadReferralDownline() {
    const requestId = ++referralRequestId;
    if (!downlineStatus || !downlineList) return;
    downlineList.replaceChildren();
    if (!currentUser || !supabase) {
      downlineStatus.textContent = String(window.takiyaLang||'en').startsWith('bn')
        ? 'ডাউনলাইন দেখতে লগইন করুন।' : 'Log in to view your downline.';
      return;
    }
    downlineStatus.textContent = String(window.takiyaLang||'en').startsWith('bn')
      ? 'রেফারেল তথ্য লোড হচ্ছে...' : 'Loading referral signups...';
    const ownerId = currentUser.id;
    try {
      const {data,error} = await supabase.rpc('get_takiya_referrals');
      if (error) throw error;
      if (requestId !== referralRequestId || currentUser?.id !== ownerId) return;
      const rows = Array.isArray(data)
        ? data.filter(item => item && typeof item === 'object' && !Array.isArray(item))
        : [];
      const bn = String(window.takiyaLang||'en').startsWith('bn');
      downlineStatus.textContent = bn
        ? `নিবন্ধিত রেফারেল: ${rows.length}`
        : `Registered referrals: ${rows.length}`;
      rows.forEach(item => {
        const li = document.createElement('li');
        const name = document.createElement('strong');
        const date = document.createElement('time');
        name.textContent = item.username || (bn ? 'নতুন সদস্য' : 'New member');
        date.dateTime = item.joined_at;
        const parsed = new Date(item.joined_at);
        date.textContent = Number.isNaN(parsed.getTime()) ? '' : parsed.toLocaleDateString(window.takiyaLang||'en');
        li.append(name, date);
        downlineList.append(li);
      });
      if (!rows.length) downlineStatus.textContent = bn
        ? 'এখনো কোনো যাচাইকৃত রেফারেল নিবন্ধন নেই।' : 'No attributed signups yet.';
    } catch (error) {
      if (requestId !== referralRequestId || currentUser?.id !== ownerId) return;
      downlineStatus.textContent = String(window.takiyaLang||'en').startsWith('bn')
        ? 'রেফারেল তথ্য লোড করা যায়নি। সর্বশেষ Supabase SQL চালানো হয়েছে কি না যাচাই করুন।'
        : 'Could not load referrals. Check that the latest Supabase SQL has been applied.';
      console.error('Referral list error:',error);
    }
  }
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
      if(out) out.textContent=bn?'আপনার রেফারেল লিংক কপি হয়েছে।':'Referral link copied.';
    } catch(error) {
      if(out) out.textContent=bn?(error.message==='login required'?'রেফারেল লিংক তৈরি করতে আগে লগইন করুন।':'লিংক কপি করা যায়নি।'):(error.message==='login required'?'Log in to create your referral link.':'Could not copy the link.');
    }
  });
  if(share) share.addEventListener('click',async()=>{
    const bn = String(window.takiyaLang||'en').startsWith('bn');
    const out = $id('inviteStatus');
    try {
      if(!currentUser?.id) throw new Error('login required');
      const url = inviteUrl();
      const message = bn ? 'Takiya Win-এ দক্ষতাভিত্তিক গেম খেলতে আসুন!' : 'Join me on Takiya Win for skill-based games!';
      if(navigator.share) await navigator.share({title:'Takiya Win',text:message,url});
      else await copyText(url);
      if(out) out.textContent=bn?'আমন্ত্রণের লিংক শেয়ার/কপি হয়েছে।':'Invite link shared or copied.';
    } catch(error) {
      if(out) out.textContent = error.message === 'login required'
        ? (bn ? 'আমন্ত্রণের লিংক শেয়ার করতে আগে লগইন করুন।' : 'Log in to share your referral link.')
        : (bn ? 'শেয়ার করা যায়নি। পরে আবার চেষ্টা করুন।' : 'Could not share the link. Please try again.');
    }
  });
  window.loadTakiyaReferralDownline = loadReferralDownline;
  loadReferralDownline();
  document.addEventListener('takiya-language-changed', loadReferralDownline);
})();

// STARTUP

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
let walletTransferRequestId = 0;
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
      if (status) status.textContent = walletTransferErrorMessage(error, 'search');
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
  const transferUserId = currentUser.id;
  const transferRequestId = ++walletTransferRequestId;
  const transferRecipientId = selectedWalletRecipient.user_id;
  const transferFingerprint = `${transferUserId}:${transferRecipientId}:${amount.toFixed(2)}`;
  if (!pendingWalletTransfer || pendingWalletTransfer.fingerprint !== transferFingerprint) {
    pendingWalletTransfer = {fingerprint:transferFingerprint, requestKey:createWalletRequestKey()};
  }
  const requestKey = pendingWalletTransfer.requestKey;
  recipientConfirmButton.disabled = true;
  if (recipientQueryField) recipientQueryField.disabled = true;
  if (recipientSearchButton) recipientSearchButton.disabled = true;
  if (status) status.textContent = walletLanguage('Transferring demo credits...', 'ডেমো ক্রেডিট পাঠানো হচ্ছে...');
  try {
    const {data, error} = await supabase.rpc('transfer_takiya_cash_demo', {
      p_recipient_id:transferRecipientId,
      p_amount:amount,
      p_request_key:requestKey
    });
    if (error) throw error;
    if (transferRequestId !== walletTransferRequestId || currentUser?.id !== transferUserId) return;
    const result = Array.isArray(data) ? data[0] : data;
    pendingWalletTransfer = null;
    selectedWalletRecipient = null;
    $('walletRecipientSelected')?.classList.add('hidden');
    $('walletRecipientQuery').value = '';
    amountField.value = '';
    await loadTakiyaWallet(currentUser);
    if (transferRequestId !== walletTransferRequestId || currentUser?.id !== transferUserId) return;
    if (status) status.textContent = walletLanguage(
      'Demo credits sent successfully to ' + (result?.recipient_name || 'the recipient') + '.',
      (result?.recipient_name || 'প্রাপক') + '-কে ডেমো ক্রেডিট পাঠানো হয়েছে।'
    );
  } catch (error) {
    if (transferRequestId !== walletTransferRequestId || currentUser?.id !== transferUserId) return;
    if (status) status.textContent = walletTransferErrorMessage(error, 'transfer');
    console.error('Wallet transfer error:', error);
  } finally {
    if (transferRequestId === walletTransferRequestId) {
      recipientConfirmButton.disabled = false;
      if (recipientQueryField) recipientQueryField.disabled = false;
      if (recipientSearchButton) recipientSearchButton.disabled = false;
    }
  }
});
