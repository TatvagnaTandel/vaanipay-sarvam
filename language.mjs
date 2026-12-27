import {liteCopy} from './lite-copy.mjs'

export const languages = {
  hi: {
    name: 'हिन्दी', checkout: 'भुगतान', history: 'इतिहास', title: 'भुगतान से पहले',
    demo: 'डेमो वॉलेट', balance: 'कुल राशि', rent: 'किराए के लिए अलग', available: 'उपलब्ध',
    choose: 'श्रेणी चुनें', price: 'तय कीमत', compare: 'UPI अनुरोध जाँचें', request: 'माँगी गई राशि',
    left: 'किराए के बाद शेष', over: 'बजट से ज़्यादा', blocked: 'भुगतान रोका गया',
    more: 'तय कीमत से ज़्यादा', less: 'तय कीमत से कम',
    listen: 'सुनें', pause: 'रोकें', resume: 'जारी रखें', replay: 'फिर सुनें',
    loading: 'आवाज़ तैयार हो रही है…', error: 'आवाज़ उपलब्ध नहीं है। फिर कोशिश करें।',
    invalid: '₹1 से ₹99,999 तक भरें', skip: 'छोड़ें', decline: 'मना करें', pay: 'डेमो भुगतान करें',
    paid: 'भुगतान किया', skipped: 'छोड़ा', declined: 'मना किया', done: 'हो गया',
    noMoney: 'सिर्फ़ डेमो भुगतान', empty: 'अभी कोई लेन-देन नहीं', spent: 'कुल खर्च',
    newPayment: 'नया भुगतान', reset: 'डेमो रीसेट करें', confirmReset: 'इतिहास मिटाकर ₹8,000 वापस रखें?',
    cancel: 'रद्द करें', storageError: 'इस डिवाइस पर इतिहास सहेजा नहीं जा सका।', device: 'डिवाइस की आवाज़',
    categories: ['जूते', 'किराना', 'बाहर खाना', 'यात्रा', 'इलेक्ट्रॉनिक्स', 'कपड़े'],
  },
  en: {
    name: 'English', checkout: 'Pay', history: 'History', title: 'Before you pay',
    demo: 'Demo wallet', balance: 'Balance', rent: 'Rent reserved', available: 'Available',
    choose: 'Choose a category', price: 'Agreed price', compare: 'Check UPI request', request: 'Requested amount',
    left: 'Left after rent', over: 'Over budget', blocked: 'Payment blocked',
    more: 'above agreed price', less: 'below agreed price',
    listen: 'Listen', pause: 'Pause', resume: 'Resume', replay: 'Replay',
    loading: 'Preparing voice…', error: 'Voice unavailable. Try again.',
    invalid: 'Enter ₹1 to ₹99,999', skip: 'Skip', decline: 'Decline', pay: 'Simulate payment',
    paid: 'Paid', skipped: 'Skipped', declined: 'Declined', done: 'Done',
    noMoney: 'Simulated payments only', empty: 'No transactions yet', spent: 'Total spent',
    newPayment: 'New payment', reset: 'Reset demo', confirmReset: 'Clear history and restore ₹8,000?',
    cancel: 'Cancel', storageError: 'Could not save history on this device.', device: 'Device voice',
    categories: ['Shoes', 'Groceries', 'Dining', 'Travel', 'Electronics', 'Clothing'],
  },
  gu: {
    name: 'ગુજરાતી', checkout: 'ચુકવણી', history: 'ઇતિહાસ', title: 'ચુકવણી પહેલાં',
    demo: 'ડેમો વૉલેટ', balance: 'કુલ રકમ', rent: 'ભાડા માટે અલગ', available: 'ઉપલબ્ધ',
    choose: 'શ્રેણી પસંદ કરો', price: 'નક્કી કરેલી કિંમત', compare: 'UPI વિનંતી તપાસો', request: 'માગેલી રકમ',
    left: 'ભાડા પછી બાકી', over: 'બજેટથી વધુ', blocked: 'ચુકવણી રોકી છે',
    more: 'નક્કી કરેલી કિંમતથી વધુ', less: 'નક્કી કરેલી કિંમતથી ઓછી',
    listen: 'સાંભળો', pause: 'થોભો', resume: 'ચાલુ રાખો', replay: 'ફરી સાંભળો',
    loading: 'અવાજ તૈયાર થઈ રહ્યો છે…', error: 'અવાજ ઉપલબ્ધ નથી. ફરી પ્રયાસ કરો.',
    invalid: '₹1 થી ₹99,999 સુધી દાખલ કરો', skip: 'છોડી દો', decline: 'નકારો', pay: 'ડેમો ચુકવણી કરો',
    paid: 'ચૂકવ્યું', skipped: 'છોડી દીધું', declined: 'નકાર્યું', done: 'થઈ ગયું',
    noMoney: 'ફક્ત ડેમો ચુકવણી', empty: 'હજુ કોઈ વ્યવહાર નથી', spent: 'કુલ ખર્ચ',
    newPayment: 'નવી ચુકવણી', reset: 'ડેમો રીસેટ કરો', confirmReset: 'ઇતિહાસ કાઢીને ₹8,000 પાછા મૂકવા છે?',
    cancel: 'રદ કરો', storageError: 'આ ઉપકરણ પર ઇતિહાસ સાચવી શકાયો નથી.', device: 'ઉપકરણનો અવાજ',
    categories: ['જૂતાં', 'કરિયાણું', 'બહાર જમવું', 'મુસાફરી', 'ઇલેક્ટ્રોનિક્સ', 'કપડાં'],
  },
  mr: {
    name: 'मराठी', checkout: 'पेमेंट', history: 'इतिहास', title: 'पैसे देण्यापूर्वी',
    demo: 'डेमो वॉलेट', balance: 'एकूण रक्कम', rent: 'भाड्यासाठी राखीव', available: 'उपलब्ध',
    choose: 'श्रेणी निवडा', price: 'ठरलेली किंमत', compare: 'UPI विनंती तपासा', request: 'मागितलेली रक्कम',
    left: 'भाड्यानंतर शिल्लक', over: 'बजेटपेक्षा जास्त', blocked: 'पेमेंट रोखले',
    more: 'ठरलेल्या किमतीपेक्षा जास्त', less: 'ठरलेल्या किमतीपेक्षा कमी',
    listen: 'ऐका', pause: 'थांबा', resume: 'पुढे ऐका', replay: 'पुन्हा ऐका',
    loading: 'आवाज तयार होत आहे…', error: 'आवाज उपलब्ध नाही. पुन्हा प्रयत्न करा.',
    invalid: '₹1 ते ₹99,999 पर्यंत भरा', skip: 'वगळा', decline: 'नाकारा', pay: 'डेमो पेमेंट करा',
    paid: 'पैसे दिले', skipped: 'वगळले', declined: 'नाकारले', done: 'झाले',
    noMoney: 'फक्त डेमो पेमेंट', empty: 'अजून व्यवहार नाहीत', spent: 'एकूण खर्च',
    newPayment: 'नवे पेमेंट', reset: 'डेमो रीसेट करा', confirmReset: 'इतिहास पुसून ₹8,000 परत ठेवायचे?',
    cancel: 'रद्द करा', storageError: 'या उपकरणावर इतिहास साठवता आला नाही.', device: 'उपकरणाचा आवाज',
    categories: ['बूट', 'किराणा', 'बाहेर जेवण', 'प्रवास', 'इलेक्ट्रॉनिक्स', 'कपडे'],
  },
  bn: {
    name: 'বাংলা', checkout: 'পেমেন্ট', history: 'ইতিহাস', title: 'পেমেন্টের আগে',
    demo: 'ডেমো ওয়ালেট', balance: 'মোট টাকা', rent: 'ভাড়ার জন্য রাখা', available: 'খরচযোগ্য',
    choose: 'বিভাগ বেছে নিন', price: 'ঠিক করা দাম', compare: 'UPI অনুরোধ দেখুন', request: 'চাওয়া পরিমাণ',
    left: 'ভাড়ার পর বাকি', over: 'বাজেটের বেশি', blocked: 'পেমেন্ট আটকানো হয়েছে',
    more: 'ঠিক করা দামের চেয়ে বেশি', less: 'ঠিক করা দামের চেয়ে কম',
    listen: 'শুনুন', pause: 'থামান', resume: 'চালিয়ে যান', replay: 'আবার শুনুন',
    loading: 'অডিও তৈরি হচ্ছে…', error: 'অডিও পাওয়া যাচ্ছে না। আবার চেষ্টা করুন।',
    invalid: '₹1 থেকে ₹99,999 লিখুন', skip: 'এড়িয়ে যান', decline: 'প্রত্যাখ্যান করুন', pay: 'ডেমো পেমেন্ট করুন',
    paid: 'পরিশোধিত', skipped: 'এড়ানো হয়েছে', declined: 'প্রত্যাখ্যাত', done: 'হয়েছে',
    noMoney: 'শুধু ডেমো পেমেন্ট', empty: 'এখনও কোনো লেনদেন নেই', spent: 'মোট খরচ',
    newPayment: 'নতুন পেমেন্ট', reset: 'ডেমো রিসেট', confirmReset: 'ইতিহাস মুছে ₹8,000 ফিরিয়ে আনবেন?',
    cancel: 'বাতিল', storageError: 'এই ডিভাইসে ইতিহাস সংরক্ষণ করা যায়নি।', device: 'ডিভাইসের কণ্ঠ',
    categories: ['জুতো', 'মুদিখানা', 'বাইরে খাওয়া', 'ভ্রমণ', 'ইলেকট্রনিক্স', 'পোশাক'],
  },
  ta: {
    name: 'தமிழ்', checkout: 'செலுத்து', history: 'வரலாறு', title: 'பணம் செலுத்தும் முன்',
    demo: 'மாதிரி வாலெட்', balance: 'மொத்தம்', rent: 'வாடகைக்கு ஒதுக்கியது', available: 'கிடைக்கும் தொகை',
    choose: 'வகையைத் தேர்ந்தெடு', price: 'ஒப்புக்கொண்ட விலை', compare: 'UPI கோரிக்கையைச் சரிபார்', request: 'கேட்ட தொகை',
    left: 'வாடகைக்குப் பின் மீதி', over: 'பட்ஜெட்டை மீறியது', blocked: 'பணம் செலுத்துவது தடுக்கப்பட்டது',
    more: 'ஒப்புக்கொண்ட விலையை விட அதிகம்', less: 'ஒப்புக்கொண்ட விலையை விடக் குறைவு',
    listen: 'கேள்', pause: 'இடைநிறுத்து', resume: 'தொடர்', replay: 'மீண்டும் கேள்',
    loading: 'குரல் தயாராகிறது…', error: 'குரல் கிடைக்கவில்லை. மீண்டும் முயலவும்.',
    invalid: '₹1 முதல் ₹99,999 வரை உள்ளிடவும்', skip: 'தவிர்', decline: 'மறு', pay: 'மாதிரி பணம் செலுத்து',
    paid: 'செலுத்தப்பட்டது', skipped: 'தவிர்க்கப்பட்டது', declined: 'மறுக்கப்பட்டது', done: 'முடிந்தது',
    noMoney: 'மாதிரி பரிவர்த்தனைகள் மட்டும்', empty: 'இதுவரை பரிவர்த்தனை இல்லை', spent: 'மொத்தச் செலவு',
    newPayment: 'புதிய பரிவர்த்தனை', reset: 'மாதிரியை மீட்டமை', confirmReset: 'வரலாற்றை அழித்து ₹8,000 மீட்டமைக்கவா?',
    cancel: 'ரத்து செய்', storageError: 'இந்தச் சாதனத்தில் வரலாற்றைச் சேமிக்க முடியவில்லை.', device: 'சாதனக் குரல்',
    categories: ['காலணிகள்', 'மளிகை', 'வெளியே உணவு', 'பயணம்', 'மின்னணுப் பொருட்கள்', 'ஆடைகள்'],
  },
  te: {
    name: 'తెలుగు', checkout: 'చెల్లింపు', history: 'చరిత్ర', title: 'చెల్లించే ముందు',
    demo: 'డెమో వాలెట్', balance: 'మొత్తం', rent: 'అద్దెకు కేటాయింపు', available: 'అందుబాటులో',
    choose: 'వర్గాన్ని ఎంచుకోండి', price: 'ఒప్పుకున్న ధర', compare: 'UPI అభ్యర్థనను చూడండి', request: 'అడిగిన మొత్తం',
    left: 'అద్దె పోగా మిగిలేది', over: 'బడ్జెట్ కంటే ఎక్కువ', blocked: 'చెల్లింపు నిలిపివేశారు',
    more: 'ఒప్పుకున్న ధర కంటే ఎక్కువ', less: 'ఒప్పుకున్న ధర కంటే తక్కువ',
    listen: 'వినండి', pause: 'ఆపండి', resume: 'కొనసాగించండి', replay: 'మళ్లీ వినండి',
    loading: 'వాయిస్ సిద్ధమవుతోంది…', error: 'వాయిస్ అందుబాటులో లేదు. మళ్లీ ప్రయత్నించండి.',
    invalid: '₹1 నుంచి ₹99,999 వరకు నమోదు చేయండి', skip: 'దాటవేయండి', decline: 'తిరస్కరించండి', pay: 'డెమో చెల్లింపు చేయండి',
    paid: 'చెల్లించారు', skipped: 'దాటవేశారు', declined: 'తిరస్కరించారు', done: 'పూర్తయింది',
    noMoney: 'డెమో చెల్లింపులు మాత్రమే', empty: 'ఇంకా లావాదేవీలు లేవు', spent: 'మొత్తం ఖర్చు',
    newPayment: 'కొత్త చెల్లింపు', reset: 'డెమో రీసెట్', confirmReset: 'చరిత్రను తొలగించి ₹8,000 తిరిగి ఉంచాలా?',
    cancel: 'రద్దు', storageError: 'ఈ పరికరంలో చరిత్రను సేవ్ చేయలేకపోయాం.', device: 'పరికరం వాయిస్',
    categories: ['బూట్లు', 'కిరాణా', 'బయట భోజనం', 'ప్రయాణం', 'ఎలక్ట్రానిక్స్', 'దుస్తులు'],
  },
  kn: {
    name: 'ಕನ್ನಡ', checkout: 'ಪಾವತಿ', history: 'ಇತಿಹಾಸ', title: 'ಪಾವತಿಸುವ ಮೊದಲು',
    demo: 'ಡೆಮೋ ವಾಲೆಟ್', balance: 'ಒಟ್ಟು ಹಣ', rent: 'ಬಾಡಿಗೆಗೆ ಮೀಸಲು', available: 'ಲಭ್ಯ',
    choose: 'ವರ್ಗ ಆಯ್ಕೆಮಾಡಿ', price: 'ಒಪ್ಪಿದ ಬೆಲೆ', compare: 'UPI ವಿನಂತಿ ಪರಿಶೀಲಿಸಿ', request: 'ಕೇಳಿದ ಮೊತ್ತ',
    left: 'ಬಾಡಿಗೆ ನಂತರ ಉಳಿಕೆ', over: 'ಬಜೆಟ್‌ಗಿಂತ ಹೆಚ್ಚು', blocked: 'ಪಾವತಿ ತಡೆಹಿಡಿಯಲಾಗಿದೆ',
    more: 'ಒಪ್ಪಿದ ಬೆಲೆಗಿಂತ ಹೆಚ್ಚು', less: 'ಒಪ್ಪಿದ ಬೆಲೆಗಿಂತ ಕಡಿಮೆ',
    listen: 'ಕೇಳಿ', pause: 'ನಿಲ್ಲಿಸಿ', resume: 'ಮುಂದುವರಿಸಿ', replay: 'ಮತ್ತೆ ಕೇಳಿ',
    loading: 'ಧ್ವನಿ ಸಿದ್ಧವಾಗುತ್ತಿದೆ…', error: 'ಧ್ವನಿ ಲಭ್ಯವಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    invalid: '₹1 ರಿಂದ ₹99,999 ವರೆಗೆ ನಮೂದಿಸಿ', skip: 'ಬಿಟ್ಟುಬಿಡಿ', decline: 'ತಿರಸ್ಕರಿಸಿ', pay: 'ಡೆಮೋ ಪಾವತಿ ಮಾಡಿ',
    paid: 'ಪಾವತಿಸಲಾಗಿದೆ', skipped: 'ಬಿಟ್ಟುಬಿಡಲಾಗಿದೆ', declined: 'ತಿರಸ್ಕರಿಸಲಾಗಿದೆ', done: 'ಮುಗಿದಿದೆ',
    noMoney: 'ಡೆಮೋ ಪಾವತಿಗಳು ಮಾತ್ರ', empty: 'ಇನ್ನೂ ವಹಿವಾಟುಗಳಿಲ್ಲ', spent: 'ಒಟ್ಟು ಖರ್ಚು',
    newPayment: 'ಹೊಸ ಪಾವತಿ', reset: 'ಡೆಮೋ ಮರುಹೊಂದಿಸಿ', confirmReset: 'ಇತಿಹಾಸ ಅಳಿಸಿ ₹8,000 ಮರಳಿ ಸೇರಿಸಬೇಕೇ?',
    cancel: 'ರದ್ದುಮಾಡಿ', storageError: 'ಈ ಸಾಧನದಲ್ಲಿ ಇತಿಹಾಸ ಉಳಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.', device: 'ಸಾಧನದ ಧ್ವನಿ',
    categories: ['ಬೂಟುಗಳು', 'ದಿನಸಿ', 'ಹೊರಗೆ ಊಟ', 'ಪ್ರಯಾಣ', 'ಎಲೆಕ್ಟ್ರಾನಿಕ್ಸ್', 'ಬಟ್ಟೆ'],
  },
  ml: {
    name: 'മലയാളം', checkout: 'പണമടയ്ക്കുക', history: 'ചരിത്രം', title: 'പണമടയ്ക്കും മുമ്പ്',
    demo: 'ഡെമോ വാലറ്റ്', balance: 'ആകെ തുക', rent: 'വാടകയ്ക്ക് മാറ്റിവച്ചത്', available: 'ലഭ്യമായ തുക',
    choose: 'വിഭാഗം തിരഞ്ഞെടുക്കുക', price: 'സമ്മതിച്ച വില', compare: 'UPI അഭ്യർഥന പരിശോധിക്കുക', request: 'ആവശ്യപ്പെട്ട തുക',
    left: 'വാടക കഴിഞ്ഞ് ബാക്കി', over: 'ബജറ്റിൽ കൂടുതൽ', blocked: 'പണമടയ്ക്കുന്നത് തടഞ്ഞു',
    more: 'സമ്മതിച്ച വിലയേക്കാൾ കൂടുതൽ', less: 'സമ്മതിച്ച വിലയേക്കാൾ കുറവ്',
    listen: 'കേൾക്കുക', pause: 'നിർത്തുക', resume: 'തുടരുക', replay: 'വീണ്ടും കേൾക്കുക',
    loading: 'ശബ്ദം തയ്യാറാകുന്നു…', error: 'ശബ്ദം ലഭ്യമല്ല. വീണ്ടും ശ്രമിക്കുക.',
    invalid: '₹1 മുതൽ ₹99,999 വരെ നൽകുക', skip: 'ഒഴിവാക്കുക', decline: 'നിരസിക്കുക', pay: 'ഡെമോ പേയ്‌മെന്റ് ചെയ്യുക',
    paid: 'അടച്ചു', skipped: 'ഒഴിവാക്കി', declined: 'നിരസിച്ചു', done: 'പൂർത്തിയായി',
    noMoney: 'ഡെമോ പേയ്‌മെന്റുകൾ മാത്രം', empty: 'ഇതുവരെ ഇടപാടുകളില്ല', spent: 'ആകെ ചെലവ്',
    newPayment: 'പുതിയ പേയ്‌മെന്റ്', reset: 'ഡെമോ റീസെറ്റ്', confirmReset: 'ചരിത്രം മായ്ച്ച് ₹8,000 തിരികെ ചേർക്കണോ?',
    cancel: 'റദ്ദാക്കുക', storageError: 'ഈ ഉപകരണത്തിൽ ചരിത്രം സൂക്ഷിക്കാനായില്ല.', device: 'ഉപകരണത്തിന്റെ ശബ്ദം',
    categories: ['ഷൂസ്', 'പലചരക്ക്', 'പുറത്ത് ഭക്ഷണം', 'യാത്ര', 'ഇലക്ട്രോണിക്സ്', 'വസ്ത്രങ്ങൾ'],
  },
  pa: {
    name: 'ਪੰਜਾਬੀ', checkout: 'ਭੁਗਤਾਨ', history: 'ਇਤਿਹਾਸ', title: 'ਭੁਗਤਾਨ ਤੋਂ ਪਹਿਲਾਂ',
    demo: 'ਡੈਮੋ ਵਾਲਿਟ', balance: 'ਕੁੱਲ ਰਕਮ', rent: 'ਕਿਰਾਏ ਲਈ ਰਾਖਵੀਂ', available: 'ਉਪਲਬਧ',
    choose: 'ਸ਼੍ਰੇਣੀ ਚੁਣੋ', price: 'ਤੈਅ ਕੀਮਤ', compare: 'UPI ਬੇਨਤੀ ਜਾਂਚੋ', request: 'ਮੰਗੀ ਰਕਮ',
    left: 'ਕਿਰਾਏ ਤੋਂ ਬਾਅਦ ਬਾਕੀ', over: 'ਬਜਟ ਤੋਂ ਵੱਧ', blocked: 'ਭੁਗਤਾਨ ਰੋਕਿਆ ਗਿਆ',
    more: 'ਤੈਅ ਕੀਮਤ ਤੋਂ ਵੱਧ', less: 'ਤੈਅ ਕੀਮਤ ਤੋਂ ਘੱਟ',
    listen: 'ਸੁਣੋ', pause: 'ਰੋਕੋ', resume: 'ਜਾਰੀ ਰੱਖੋ', replay: 'ਫਿਰ ਸੁਣੋ',
    loading: 'ਆਵਾਜ਼ ਤਿਆਰ ਹੋ ਰਹੀ ਹੈ…', error: 'ਆਵਾਜ਼ ਉਪਲਬਧ ਨਹੀਂ। ਫਿਰ ਕੋਸ਼ਿਸ਼ ਕਰੋ।',
    invalid: '₹1 ਤੋਂ ₹99,999 ਤੱਕ ਭਰੋ', skip: 'ਛੱਡੋ', decline: 'ਇਨਕਾਰ ਕਰੋ', pay: 'ਡੈਮੋ ਭੁਗਤਾਨ ਕਰੋ',
    paid: 'ਭੁਗਤਾਨ ਕੀਤਾ', skipped: 'ਛੱਡਿਆ', declined: 'ਇਨਕਾਰ ਕੀਤਾ', done: 'ਹੋ ਗਿਆ',
    noMoney: 'ਸਿਰਫ਼ ਡੈਮੋ ਭੁਗਤਾਨ', empty: 'ਹਾਲੇ ਕੋਈ ਲੈਣ-ਦੇਣ ਨਹੀਂ', spent: 'ਕੁੱਲ ਖ਼ਰਚ',
    newPayment: 'ਨਵਾਂ ਭੁਗਤਾਨ', reset: 'ਡੈਮੋ ਰੀਸੈੱਟ ਕਰੋ', confirmReset: 'ਇਤਿਹਾਸ ਮਿਟਾ ਕੇ ₹8,000 ਵਾਪਸ ਰੱਖਣੇ ਹਨ?',
    cancel: 'ਰੱਦ ਕਰੋ', storageError: 'ਇਸ ਡਿਵਾਈਸ ’ਤੇ ਇਤਿਹਾਸ ਸੰਭਾਲਿਆ ਨਹੀਂ ਜਾ ਸਕਿਆ।', device: 'ਡਿਵਾਈਸ ਦੀ ਆਵਾਜ਼',
    categories: ['ਜੁੱਤੇ', 'ਕਰਿਆਨਾ', 'ਬਾਹਰ ਖਾਣਾ', 'ਸਫ਼ਰ', 'ਇਲੈਕਟ੍ਰਾਨਿਕਸ', 'ਕੱਪੜੇ'],
  },
  od: {
    name: 'ଓଡ଼ିଆ', checkout: 'ଦେୟ', history: 'ଇତିହାସ', title: 'ଦେୟ ପୂର୍ବରୁ',
    demo: 'ଡେମୋ ୱାଲେଟ୍', balance: 'ମୋଟ ଟଙ୍କା', rent: 'ଭଡ଼ା ପାଇଁ ରଖାଯାଇଛି', available: 'ଉପଲବ୍ଧ',
    choose: 'ବର୍ଗ ବାଛନ୍ତୁ', price: 'ଠିକ୍ ହୋଇଥିବା ଦାମ', compare: 'UPI ଅନୁରୋଧ ଯାଞ୍ଚ କରନ୍ତୁ', request: 'ମଗାଯାଇଥିବା ରାଶି',
    left: 'ଭଡ଼ା ପରେ ବାକି', over: 'ବଜେଟ୍‌ଠାରୁ ଅଧିକ', blocked: 'ଦେୟ ଅଟକାଯାଇଛି',
    more: 'ଠିକ୍ ହୋଇଥିବା ଦାମଠାରୁ ଅଧିକ', less: 'ଠିକ୍ ହୋଇଥିବା ଦାମଠାରୁ କମ୍',
    listen: 'ଶୁଣନ୍ତୁ', pause: 'ରୋକନ୍ତୁ', resume: 'ଚାଲୁ ରଖନ୍ତୁ', replay: 'ପୁଣି ଶୁଣନ୍ତୁ',
    loading: 'ସ୍ୱର ପ୍ରସ୍ତୁତ ହେଉଛି…', error: 'ସ୍ୱର ମିଳୁନାହିଁ। ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।',
    invalid: '₹1 ରୁ ₹99,999 ଯାଏଁ ଲେଖନ୍ତୁ', skip: 'ଛାଡ଼ନ୍ତୁ', decline: 'ମନା କରନ୍ତୁ', pay: 'ଡେମୋ ଦେୟ ଦିଅନ୍ତୁ',
    paid: 'ଦେୟ ଦିଆଗଲା', skipped: 'ଛାଡ଼ିଦେଲେ', declined: 'ମନା କଲେ', done: 'ସରିଲା',
    noMoney: 'କେବଳ ଡେମୋ ଦେୟ', empty: 'ଏଯାଏଁ କୌଣସି କାରବାର ନାହିଁ', spent: 'ମୋଟ ଖର୍ଚ୍ଚ',
    newPayment: 'ନୂଆ ଦେୟ', reset: 'ଡେମୋ ରିସେଟ୍', confirmReset: 'ଇତିହାସ ଲିଭାଇ ₹8,000 ଫେରାଇ ଆଣିବେ କି?',
    cancel: 'ବାତିଲ୍', storageError: 'ଏହି ଡିଭାଇସ୍‌ରେ ଇତିହାସ ସଞ୍ଚୟ ହୋଇପାରିଲା ନାହିଁ।', device: 'ଡିଭାଇସ୍‌ର ସ୍ୱର',
    categories: ['ଜୋତା', 'ତେଜରାତି', 'ବାହାରେ ଖାଇବା', 'ଯାତ୍ରା', 'ଇଲେକ୍ଟ୍ରୋନିକ୍ସ', 'ପୋଷାକ'],
  },
}

export function narration(lang, { price, cost, difference, left, category }) {
  const item = languages[lang].categories[category] ?? liteCopy[lang].transfer
  const shortfall = Math.abs(left)

  switch (lang) {
    case 'hi':
      if (difference) return `रुकिए। तय कीमत ${price} रुपये है, लेकिन ${cost} रुपये माँगे गए हैं। भुगतान रोका गया है।`
      if (!left) return `${item}। कीमत ${price} रुपये है। किराया अलग रखने पर 0 रुपये बचेंगे।`
      if (Math.abs(left) === 1) return `${item}। कीमत ${price} रुपये है। किराया अलग रखने पर ${left < 0 ? 'एक रुपया कम पड़ेगा' : 'एक रुपया बचेगा'}।`
      return `${item}। कीमत ${price} रुपये है। किराया अलग रखने पर ${left < 0 ? `${shortfall} रुपये कम पड़ेंगे` : `${left} रुपये बचेंगे`}।`
    case 'en':
      if (difference) return `Stop. The agreed price is ${price} rupees but the request is for ${cost} rupees. Payment blocked.`
      const amount = n => n === 1 ? '1 rupee' : n + ' rupees'
      return `${item}. The price is ${amount(price)}. After rent, ${left < 0 ? `you'll be short by ${amount(shortfall)}` : `you'll have ${amount(left)} left`}.`
    case 'gu':
      if (difference) return `થોભો. નક્કી કરેલી કિંમત ${price} રૂપિયા છે, પણ ${cost} રૂપિયા માંગવામાં આવ્યા છે. ચુકવણી રોકી છે.`
      return `${item}. કિંમત ${price} રૂપિયા છે. ભાડું અલગ રાખ્યા પછી ${left < 0 ? `${shortfall} રૂપિયા ઓછા પડશે` : `${left} રૂપિયા બચશે`}.`
    case 'mr':
      if (difference) return `थांबा. ठरलेली किंमत ${price} रुपये आहे, पण ${cost} रुपये मागितले आहेत. पेमेंट रोखले आहे.`
      return `${item}. किंमत ${price} रुपये आहे. भाडे बाजूला ठेवल्यावर ${left < 0 ? `${shortfall} रुपये कमी पडतील` : `${left} रुपये उरतील`}.`
    case 'bn':
      if (difference) return `থামুন। ঠিক করা দাম ${price} টাকা, কিন্তু চাওয়া হয়েছে ${cost} টাকা। পেমেন্ট আটকানো হয়েছে।`
      return `${item}। দাম ${price} টাকা। ভাড়ার টাকা আলাদা রাখলে ${left < 0 ? `${shortfall} টাকা কম পড়বে` : `${left} টাকা বাকি থাকবে`}।`
    case 'ta':
      if (difference) return `நிறுத்துங்கள். ஒப்புக்கொண்ட விலை ${price} ரூபாய். ஆனால் ${cost} ரூபாய் கேட்கிறார்கள். பணம் செலுத்துவது தடுக்கப்பட்டது.`
      return `${item}. விலை ${price} ரூபாய். வாடகைக்கு பணம் ஒதுக்கிய பின் ${left < 0 ? `${shortfall} ரூபாய் பற்றாக்குறை ஏற்படும்` : `${left} ரூபாய் மீதமிருக்கும்`}.`
    case 'te':
      if (difference) return `ఆగండి. ఒప్పుకున్న ధర ${price} రూపాయలు. కానీ ${cost} రూపాయలు అడిగారు. చెల్లింపు నిలిపివేశారు.`
      return `${item}. ధర ${price} రూపాయలు. అద్దెకు డబ్బు పక్కన పెడితే ${left < 0 ? `${shortfall} రూపాయలు తక్కువ అవుతాయి` : `${left} రూపాయలు మిగులుతాయి`}.`
    case 'kn':
      if (difference) return `ನಿಲ್ಲಿಸಿ. ಒಪ್ಪಿದ ಬೆಲೆ ${price} ರೂಪಾಯಿ. ಆದರೆ ${cost} ರೂಪಾಯಿ ಕೇಳಿದ್ದಾರೆ. ಪಾವತಿ ತಡೆಹಿಡಿಯಲಾಗಿದೆ.`
      return `${item}. ಬೆಲೆ ${price} ರೂಪಾಯಿ. ಬಾಡಿಗೆಗೆ ಹಣ ಮೀಸಲಿಟ್ಟರೆ ${left < 0 ? `${shortfall} ರೂಪಾಯಿ ಕೊರತೆಯಾಗುತ್ತದೆ` : `${left} ರೂಪಾಯಿ ಉಳಿಯುತ್ತದೆ`}.`
    case 'ml':
      if (difference) return `നിർത്തുക. സമ്മതിച്ച വില ${price} രൂപയാണ്. പക്ഷേ ആവശ്യപ്പെട്ടത് ${cost} രൂപയാണ്. പണമടയ്ക്കുന്നത് തടഞ്ഞു.`
      return `${item}. വില ${price} രൂപയാണ്. വാടകയ്ക്ക് പണം മാറ്റിവച്ചാൽ ${left < 0 ? `${shortfall} രൂപ കുറവുണ്ടാകും` : `${left} രൂപ ബാക്കിയുണ്ടാകും`}.`
    case 'pa':
      if (difference) return `ਰੁਕੋ। ਤੈਅ ਕੀਮਤ ${price} ਰੁਪਏ ਹੈ, ਪਰ ${cost} ਰੁਪਏ ਮੰਗੇ ਗਏ ਹਨ। ਭੁਗਤਾਨ ਰੋਕਿਆ ਗਿਆ ਹੈ।`
      return `${item}। ਕੀਮਤ ${price} ਰੁਪਏ ਹੈ। ਕਿਰਾਇਆ ਵੱਖ ਰੱਖਣ ਤੋਂ ਬਾਅਦ ${left < 0 ? `${shortfall} ਰੁਪਏ ਘੱਟ ਪੈਣਗੇ` : `${left} ਰੁਪਏ ਬਚਣਗੇ`}।`
    case 'od':
      if (difference) return `ରୁହନ୍ତୁ। ଦାମ ${price} ଟଙ୍କା ଠିକ୍ ହୋଇଥିଲା, କିନ୍ତୁ ${cost} ଟଙ୍କା ମଗାଯାଇଛି। ଦେୟ ଅଟକାଯାଇଛି।`
      return `${item}। ଦାମ ${price} ଟଙ୍କା। ଭଡ଼ା ପାଇଁ ଟଙ୍କା ଅଲଗା ରଖିଲେ ${left < 0 ? `${shortfall} ଟଙ୍କା କମ୍ ପଡ଼ିବ` : `${left} ଟଙ୍କା ବଳିବ`}।`
  }
}
