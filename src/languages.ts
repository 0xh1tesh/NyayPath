export const locales = ["en-IN", "hi-IN", "te-IN", "ta-IN"];
export const languages = ["English", "हिन्दी", "తెలుగు", "தமிழ்"];
const rows = `
cloudWait|Checking this sample with AWS…|AWS पर उदाहरण की जाँच…|AWSలో నమూనా తనిఖీ…|AWS வழியாக மாதிரி சரிபார்க்கப்படுகிறது…
cloudOK|AWS Step Functions returned the same sample result.|AWS Step Functions का उदाहरण परिणाम समान है।|AWS Step Functions ఫలితం సరిపోలింది.|AWS Step Functions மாதிரி முடிவு பொருந்துகிறது.
cloudDown|AWS check unavailable. Showing the local example.|AWS उपलब्ध नहीं है। स्थानीय उदाहरण दिख रहा है।|AWS అందుబాటులో లేదు. స్థానిక నమూనా చూపిస్తున్నాం.|AWS கிடைக்கவில்லை. உள்ளூர் மாதிரி காட்டப்படுகிறது.
cloudMismatch|AWS result differs. Showing only the local example.|AWS परिणाम अलग है। केवल स्थानीय उदाहरण दिख रहा है।|AWS ఫలితం వేరుగా ఉంది. స్థానిక నమూనా మాత్రమే.|AWS முடிவு வேறுபடுகிறது. உள்ளூர் மாதிரி மட்டும்.
simulation|These details are fictional. Run the sample rules on them.|ये विवरण काल्पनिक हैं। उदाहरण के नियम चलाएँ।|ఇవి కల్పిత వివరాలు. నమూనా నియమాలు వర్తింపజేయండి.|இவை கற்பனை விவரங்கள். மாதிரி விதிகளை இயக்கவும்.
info|Document summary|दस्तावेज़ सारांश|పత్ర సారాంశం|ஆவணச் சுருக்கம்
consumerTopic|This is a refund dispute. Keep the seller’s requested response time separate from any filing period.|यह रिफ़ंड विवाद है। जवाब की मांग और शिकायत की अवधि अलग हैं।|ఇది రీఫండ్ వివాదం. జవాబు గడువు వేరు, ఫిర్యాదు గడువు వేరు.|இது பணத்தைத் திரும்பப் பெறும் தகராறு. பதில் காலமும் புகார் காலமும் வேறு.
raw|Extracted text|निकाला गया पाठ|సేకరించిన వచనం|பிரித்தெடுத்த உரை
transcript|Automatic transcript. Check every word, especially amounts and dates.|रकम और तारीख समेत हर शब्द जाँचें।|మొత్తాలు, తేదీలతో సహా ప్రతి పదాన్ని తనిఖీ చేయండి.|தொகைகள், தேதிகள் உட்பட ஒவ்வொரு சொல்லையும் சரிபார்க்கவும்.
confirmType|Suggested type · Check this selection|सुझाया प्रकार जाँचें|సూచించిన రకాన్ని తనిఖీ చేయండి|பரிந்துரைத்த வகையைச் சரிபார்க்கவும்
low|No clear match. Confirm the type or get help.|सही प्रकार नहीं मिला। जाँचें या सहायता लें।|సరైన రకం తెలియలేదు. సహాయం పొందండి.|சரியான வகை தெரியவில்லை. உதவி பெறுக.
unreadable|Photo unclear? Open the original and enter missing details.|फ़ोटो साफ़ नहीं है? मूल देखकर विवरण भरें।|ఫోటో అస్పష్టంగా ఉందా? అసలు పత్రం చూసి వివరాలు నింపండి.|படம் தெளிவில்லையா? அசலைப் பார்த்து விவரங்களை நிரப்புக.
reader|Notice reader|नोटिस पढ़ें|నోటీసు చదవండి|அறிவிப்பைப் படிக்க
brief|Briefcase|ब्रीफ़केस|కేసులు|வழக்குகள்
updates|Law updates|कानून में बदलाव|చట్ట మార్పులు|சட்ட மாற்றங்கள்
help|Legal aid|कानूनी सहायता|న్యాయ సహాయం|சட்ட உதவி
a|Your legal notice,|आपका कानूनी नोटिस,|మీ నోటీసు,|உங்கள் அறிவிப்பு,
b|in plain language.|आसान भाषा में।|సులభమైన భాషలో.|எளிய மொழியில்.
intro|Understand what your notice says, check deadlines and see what you can do next.|नोटिस का मतलब, समय सीमा और अगले कदम समझें।|నోటీసు అర్థం, గడువులు, తర్వాతి చర్యలు తెలుసుకోండి.|அறிவிப்பின் பொருள், காலக்கெடு, அடுத்த படிகளை அறியுங்கள்.
upload|Upload file|फ़ाइल चुनें|ఫైల్ ఎంచుకోండి|கோப்பைத் தேர்வு செய்க
paste|Paste text|टेक्स्ट पेस्ट करें|టెక్స్ట్ అతికించండి|உரையை ஒட்டுக
voice|Use voice|बोलें|మాట్లాడండి|பேசுக
drop|Drop your notice here|यहाँ नोटिस डालें|నోటీసును ఇక్కడ వదలండి|அறிவிப்பை இங்கே இடுக
choose|Choose file|फ़ाइल चुनें|ఫైల్ ఎంచుకోండి|கோப்பு
photo|Take photo|फ़ोटो लें|ఫోటో తీయండి|படம் எடுக்க
file|PDF, JPG, PNG or WebP · Up to 15 MB · 5 pages|PDF, JPG, PNG या WebP · 15 MB तक · 5 पेज|PDF, JPG, PNG లేదా WebP · 15 MB వరకు · 5 పేజీలు|PDF, JPG, PNG அல்லது WebP · 15 MB வரை · 5 பக்கங்கள்
privacy|Your document stays on this device.|दस्तावेज़ इसी डिवाइस पर रहता है।|పత్రం ఈ పరికరంలోనే ఉంటుంది.|ஆவணம் இந்தச் சாதனத்திலேயே இருக்கும்.
samples|Try a sample notice|उदाहरण देखें|నమూనాలు చూడండి|மாதிரிகளைப் பார்க்க
refund|Consumer refund|ग्राहक रिफ़ंड|వినియోగదారు రీఫండ్|பணம் திரும்பப் பெறுதல்
heater|Faulty room heater|खराब रूम हीटर|లోపభూయిష్ట హీటర్|பழுதான ஹீட்டர்
cheque|Cheque bounce|चेक बाउंस|చెక్కు బౌన్స్|காசோலை திரும்பியது
payment|Payment demand|भुगतान की मांग|చెల్లింపు డిమాండ్|பணம் செலுத்தக் கோரல்
rent|Rental eviction|मकान खाली करना|ఇల్లు ఖాళీ చేయడం|வீட்டை காலி செய்தல்
beyond|Outside our coverage|दायरे से बाहर|మా పరిధిలో లేదు|வரம்பிற்கு வெளியே
disclaimer|Legal information only. For advice, consult an advocate.|केवल कानूनी जानकारी। सलाह के लिए वकील से बात करें।|న్యాయ సమాచారం మాత్రమే. సలహాకు న్యాయవాదిని సంప్రదించండి.|சட்டத் தகவல் மட்டும். வழக்கறிஞரிடம் ஆலோசிக்கவும்.
local|Local demo|स्थानीय डेमो|స్థానిక డెమో|உள்ளூர் மாதிரி
type|Paste or type the notice here|नोटिस यहाँ लिखें या पेस्ट करें|నోటీసు ఇక్కడ రాయండి లేదా అతికించండి|அறிவிப்பை இங்கே எழுதுக அல்லது ஒட்டுக
next|Review details|विवरण जाँचें|వివరాలు చూడండి|விவரங்களைச் சரிபார்க்க
capture|Capture photo|फ़ोटो खींचें|ఫోటో తీయండి|படம் எடுக்கவும்
pickPhoto|Choose a photo instead|फ़ोटो चुनें|ఫోటో ఎంచుకోండి|படத்தைத் தேர்ந்தெடுக்கவும்
cameraError|No camera access. Pick a saved photo instead.|कैमरा उपलब्ध नहीं है। फ़ोटो चुनें।|కెమెరా అందుబాటులో లేదు. ఫోటో ఎంచుకోండి.|கேமரா கிடைக்கவில்லை. படத்தைத் தேர்வு செய்யவும்.
record|Start recording|बोलना शुरू करें|రికార్డింగ్ ప్రారంభించండి|பதிவைத் தொடங்குக
stop|Stop|रोकें|ఆపు|நிறுத்து
dictate|Read the notice aloud for up to 25 seconds. Check the transcript before continuing.|25 सेकंड तक नोटिस पढ़ें। फिर टेक्स्ट जाँचें।|25 సెకన్ల వరకు చదవండి. వచనాన్ని తనిఖీ చేయండి.|25 வினாடிகள் வரை படிக்கவும். உரையைச் சரிபார்க்கவும்.
busy|Reading on this device…|पढ़ रहे हैं…|చదువుతున్నాము…|படிக்கிறது…
failed|Couldn’t read that. Retry or paste the text.|पढ़ नहीं पाए। फिर कोशिश करें या टेक्स्ट डालें।|చదవలేకపోయాం. మళ్లీ ప్రయత్నించండి లేదా వచనం ఇవ్వండి.|படிக்க முடியவில்லை. மீண்டும் முயலவும் அல்லது உரையை ஒட்டவும்.
cancel|Cancel|रद्द करें|రద్దు|ரத்து
back|Back|पीछे|వెనుకకు|பின்
new|Start over|फिर शुरू करें|మళ్లీ మొదలు|மீண்டும் தொடங்கு
sample|Fictional sample|काल्पनिक उदाहरण|కల్పిత నమూనా|கற்பனை மாதிரி
verify|Check the details|विवरण जाँचें|వివరాలు తనిఖీ చేయండి|விவரங்களைச் சரிபார்க்கவும்
hint|Compare each value with the original. Correct mistakes and leave unknown fields blank.|मूल से मिलाएँ। गलतियाँ सुधारें और अनजान फ़ील्ड खाली रखें।|అసలుతో పోల్చండి. తప్పులు సరిచేసి తెలియనివి ఖాళీగా ఉంచండి.|அசலுடன் ஒப்பிடுக. தவறுகளைத் திருத்தி தெரியாததை காலியாக விடுக.
original|Original notice|मूल नोटिस|అసలు నోటీసు|அசல் அறிவிப்பு
zoom|Zoom|बड़ा देखें|పెంచు|பெரிதாக்க
kind|Notice type|नोटिस का प्रकार|నోటీసు రకం|அறிவிப்பு வகை
consumer|Consumer refund|उपभोक्ता रिफ़ंड|వినియోగదారు రీఫండ్|நுகர்வோர் பணத்திருப்பம்
other|Other or unsure|अन्य या अनिश्चित|ఇతర లేదా తెలియదు|மற்றவை அல்லது தெரியாது
amount|Amount paid (₹)|भुगतान राशि (₹)|చెల్లించిన మొత్తం (₹)|செலுத்திய தொகை (₹)
face|Cheque amount (₹)|चेक राशि (₹)|చెక్కు మొత్తం (₹)|காசோலை தொகை (₹)
incident|Incident date|घटना की तारीख|ఘటన తేదీ|சம்பவ தேதி
notice|Notice date|नोटिस की तारीख|నోటీసు తేదీ|அறிவிப்பு தேதி
received|Date received|मिलने की तारीख|అందిన తేదీ|பெற்ற தேதி
days|Days demanded in notice|नोटिस में दिए दिन|ఇచ్చిన రోజుల సంఖ్య|கொடுத்த நாட்கள்
forum|Commission named|बताया आयोग|సూచించిన కమిషన్|குறிப்பிட்ட ஆணையம்
section|Cited section|लिखी धारा|సెక్షన్|சட்டப் பிரிவு
sender|Sender|भेजने वाला|పంపినవారు|அனுப்பியவர்
recipient|Recipient|प्राप्तकर्ता|గ్రహీత|பெறுநர்
district|District Commission|ज़िला आयोग|జిల్లా కమిషన్|மாவட்ட ஆணையம்
state|State Commission|राज्य आयोग|రాష్ట్ర కమిషన్|மாநில ஆணையம்
national|National Commission|राष्ट्रीय आयोग|జాతీయ కమిషన్|தேசிய ஆணையம்
uncertain|The incident date is uncertain or spans a law change|घटना की तारीख अनिश्चित है या कानून बदलने के दौरान है|ఘటన తేదీ తెలియదు లేదా చట్ట మార్పు సమయంలో జరిగింది|தேதி உறுதியில்லை அல்லது சட்ட மாற்றத்தைக் கடக்கிறது
anchor|Use this date as the start of the claim for this example|उदाहरण में इस दिन से दावे की अवधि गिनें|ఈ నమూనాలో ఈ తేదీ నుండి లెక్కించు|இந்த மாதிரியில் இந்த தேதியிலிருந்து கணக்கிடுக
confirmed|I’ve checked the notice type and details|मैंने प्रकार और विवरण जाँचे हैं|రకం, వివరాలు సరిచూశాను|வகை மற்றும் விவரங்களைச் சரிபார்த்தேன்
results|See explanation|मतलब देखें|వివరణ చూడండి|விளக்கம் காண்க
invalid|Check the highlighted values. Receipt cannot precede the notice.|जानकारी जाँचें। प्राप्ति नोटिस से पहले नहीं हो सकती।|వివరాలు చూడండి. అందుకున్న తేదీ ముందుగా ఉండకూడదు.|விவரங்களைச் சரிபார்க்கவும். பெறுதல் அறிவிப்புக்கு முன் இருக்க முடியாது.
unknown|The event date is unclear. We cannot select a rule version.|घटना की तारीख साफ़ नहीं है। नियम तय नहीं कर सकते।|ఘటన తేదీ స్పష్టంగా లేదు. నియమం ఎంచుకోలేం.|தேதி தெளிவில்லை. விதியைத் தேர்ந்தெடுக்க முடியாது.
outside|This date is outside the versions we cover.|इस तारीख के लिए नियम उपलब्ध नहीं हैं।|ఈ తేదీకి నియమాలు లేవు.|இந்தத் தேதிக்கான விதி இல்லை.
unsupported|This notice is outside our two supported scenarios.|यह नोटिस हमारे दो विषयों से बाहर है।|ఈ నోటీసు మా పరిధికి బయట ఉంది.|இது எங்கள் வரம்பிற்கு வெளியே உள்ளது.
unreviewed|Personal document. Legal review is pending, so we have withheld legal conclusions and calculated deadlines.|निजी दस्तावेज़। समीक्षा बाकी है, इसलिए निष्कर्ष और समय सीमा नहीं बताई गई।|సమీక్ష పెండింగ్‌లో ఉంది. అందుకే చట్టపరమైన ఫలితాలు, గడువులు చూపలేదు.|சட்ட மதிப்பாய்வு நிலுவையில் உள்ளது. முடிவுகளும் காலக்கெடுவும் காட்டப்படவில்லை.
stale|This rule is under review. Earlier versions are preserved.|नियम की समीक्षा जारी है। पुराने नियम सुरक्षित हैं।|నియమం సమీక్షలో ఉంది. పాత నియమాలు భద్రంగా ఉన్నాయి.|விதி பரிசீலனையில் உள்ளது. பழைய விதிகள் பாதுகாப்பாக உள்ளன.
refer|Please get a legal review|कानूनी मदद लें|న్యాయ సహాయం పొందండి|சட்ட உதவி பெறுக
aid|Contact your District Legal Services Authority or call NALSA for free legal aid.|ज़िला विधिक सेवा प्राधिकरण से संपर्क करें या नालसा को कॉल करें।|జిల్లా న్యాయ సేవా సంస్థను సంప్రదించండి లేదా నల్సాకు కాల్ చేయండి.|மாவட்ட சட்ட சேவை ஆணையத்தை அணுகவும் அல்லது நால்சாவை அழைக்கவும்.
edit|Edit details|विवरण बदलें|మార్చండి|திருத்துக
summary|Your notice explained|नोटिस का मतलब|నోటీసు వివరణ|அறிவிப்பின் விளக்கம்
demo|Illustration only · Legal and language review pending|केवल उदाहरण · कानूनी और भाषा समीक्षा बाकी|నమూనా మాత్రమే · సమీక్ష పెండింగ్|மாதிரி மட்டும் · மதிப்பாய்வு நிலுவையில் உள்ளது
exConsumer|The seller declined a refund. Their requested reply time is separate from the complaint filing period.|विक्रेता ने रिफ़ंड नहीं दिया। जवाब देने का समय शिकायत की अवधि से अलग है।|విక్రేత రీఫండ్ నిరాకరించారు. సమాధాన గడువు, ఫిర్యాదు గడువు వేర్వేరు.|விற்பனையாளர் பணத்தைத் திருப்ப மறுத்தார். பதில் காலமும் புகார் காலமும் வேறு.
exCheque|The sender says a cheque was returned unpaid and asks for payment.|भेजने वाले के अनुसार चेक का भुगतान नहीं हुआ और राशि माँगी गई है।|చెక్కు తిరిగొచ్చిందని పంపినవారు చెల్లింపు కోరారు.|காசோலை திரும்பியதாகக் கூறி பணம் கேட்கிறார்.
demand|Time requested in the notice|नोटिस में माँगा समय|నోటీసులో గడువు|அறிவிப்பில் காலம்
day|days|दिन|రోజులు|நாட்கள்
period|Illustrative filing date|उदाहरण में शिकायत की तारीख|నమూనా దాఖలు తేదీ|மாதிரி தாக்கல் தேதி
paymentDate|Illustrative payment window ends|उदाहरण में भुगतान अवधि का अंत|నమూనా చెల్లింపు ముగింపు|மாதிரி செலுத்தும் இறுதிநாள்
noDate|No calculation. Confirm the relevant start date first.|पहले सही आरंभ तिथि जाँचें।|మొదట ప్రారంభ తేదీ సరిచూడండి.|தொடக்கத் தேதியைச் சரிபார்க்கவும்.
limit|Generally {years} years from the cause of action. A late filing may require sufficient cause for delay.|आम तौर पर दावे का आधार बनने से {years} साल। देरी का पर्याप्त कारण दिखाना पड़ सकता है।|సాధారణంగా దావా కారణం నుండి {years} సంవత్సరాలు. ఆలస్యానికి కారణం అవసరం కావచ్చు.|பொதுவாக வழக்குக் காரணம் தோன்றியதிலிருந்து {years} ஆண்டுகள். தாமதத்திற்கு காரணம் தேவைப்படலாம்.
window|The example counts {days} days after receipt. Nonpayment may lead to a complaint if all legal conditions are met.|उदाहरण में प्राप्ति के बाद {days} दिन हैं। सभी शर्तें पूरी होने पर भुगतान न होने से शिकायत हो सकती है।|అందిన తర్వాత {days} రోజులు. ఇతర షరతులు నెరవేరితే చెల్లించకపోవడం వల్ల ఫిర్యాదు రావచ్చు.|பெற்ற பின் {days} நாட்கள். பிற நிபந்தனைகள் நிறைவேறினால் பணம் செலுத்தாததால் புகார் வரலாம்.
check|Points to check|जाँचने योग्य बातें|తనిఖీ చేయాల్సినవి|சரிபார்க்க வேண்டியவை
short|The demand is shorter than the general payment window.|माँगा समय सामान्य भुगतान अवधि से कम है।|ఇచ్చిన సమయం సాధారణ గడువు కంటే తక్కువ.|கோரிய காலம் பொதுவான காலத்தை விட குறைவு.
mismatch|The named commission differs from the general amount band.|बताया आयोग भुगतान राशि की सामान्य सीमा से मेल नहीं खाता।|సూచించిన కమిషన్ మొత్తం పరిమితితో సరిపోలలేదు.|குறிப்பிட்ட ஆணையம் தொகை வரம்புடன் பொருந்தவில்லை.
eraCheck|The code cited appears to differ from the incident period. Exceptions can apply.|घटना के समय और संहिता में अंतर हो सकता है। अपवाद संभव हैं।|ఘటన సమయానికి చట్టం వేరుగా ఉండవచ్చు.|சம்பவ காலத்திற்கும் சட்டத்திற்கும் வேறுபாடு இருக்கலாம்.
verifyLaw|Confirm with an advocate or DLSA.|वकील या DLSA से जाँचें।|న్యాయవాది లేదా DLSA తో నిర్ధారించండి.|வழக்கறிஞர் அல்லது DLSA உடன் சரிபார்க்கவும்.
band|General amount band|राशि के अनुसार आयोग|మొత్తం ప్రకారం|தொகை அடிப்படையில்
todo|What to gather next|अगले कदम|తదుపరి చర్యలు|அடுத்த படிகள்
goods|Invoice, warranty and photos of the defect|बिल, वारंटी और खराबी की तस्वीरें|బిల్లు, వారంటీ, లోపం ఫోటోలు|ரசீது, உத்தரவாதம், குறை படங்கள்
bank|Cheque copy and bank return memo|चेक की कॉपी और बैंक मेमो|చెక్కు కాపీ, బ్యాంక్ మెమో|காசோலை நகல், வங்கி குறிப்பு
proof|Original letter, delivery proof and correspondence|मूल पत्र, डिलीवरी प्रमाण और बातचीत|అసలు లేఖ, డెలివరీ ఆధారం, ఉత్తరాలు|அசல் கடிதம், விநியோக ஆதாரம், தகவல்கள்
listen|Listen|सुनें|వినండి|கேட்க
facts|Confirmed details|जाँचे गए विवरण|ధృవీకరించిన వివరాలు|சரிபார்த்த விவரங்கள்
sources|Sources and decision trace|स्रोत और निर्णय विवरण|మూలాలు, వివరాలు|ஆதாரங்கள் மற்றும் முடிவு
precedents|Related judgments|संबंधित फैसले|సంబంధిత తీర్పులు|தொடர்புள்ள தீர்ப்புகள்
draft|Reply draft|जवाब का मसौदा|జవాబు ముసాయిదా|பதில் வரைவு
reply|Please share the basis for your demand and the supporting records. I request a written response.|कृपया मांग का आधार और दस्तावेज़ भेजें। लिखित उत्तर दें।|దయచేసి మీ డిమాండ్ ఆధారాలు పంపి లిఖితపూర్వకంగా సమాధానం ఇవ్వండి.|கோரிக்கையின் அடிப்படையையும் ஆவணங்களையும் அனுப்பி எழுத்தில் பதிலளிக்கவும்.
copy|Copy|कॉपी|కాపీ|நகல்
copied|Copied|कॉपी हो गया|కాపీ అయింది|நகலெடுக்கப்பட்டது
download|Download|डाउनलोड|డౌన్‌లోడ్|பதிவிறக்குக
simple|Explain simply|सरल भाषा|సరళంగా|எளிய விளக்கம்
plain|A demand is what the sender wants. A statutory period is time set by law. A commission hears consumer complaints.|मांग भेजने वाले की है। कानूनी अवधि कानून तय करता है। आयोग ग्राहक शिकायत सुनता है।|డిమాండ్ పంపినవారి కోరిక. చట్టం గడువును నిర్ణయిస్తుంది. కమిషన్ ఫిర్యాదులు వింటుంది.|கோரிக்கை அனுப்பியவருடையது. காலக்கெடுவை சட்டம் நிர்ணயிக்கும். ஆணையம் புகாரை விசாரிக்கும்.
update|The hearing was adjourned. Please bring the original documents.|सुनवाई टली। मूल कागज़ लाएँ।|విచారణ వాయిదా పడింది. అసలు పత్రాలు తీసుకురండి.|விசாரணை ஒத்திவைக்கப்பட்டது. அசல் ஆவணங்களை கொண்டு வாருங்கள்.
bridgeTitle|Client and lawyer handoff|मुवक्किल और वकील के बीच मामला साझा करें|క్లయింట్, న్యాయవాది మధ్య కేసు బదిలీ|வாடிக்கையாளர் மற்றும் வழக்கறிஞர் இடையே வழக்குப் பகிர்வு
bridgeDemo|Fictional demo. This workspace resets on reload.|काल्पनिक प्रदर्शन। पेज फिर खोलने पर बदलाव मिट जाते हैं।|ఊహాత్మక డెమో. పేజీని మళ్లీ లోడ్ చేస్తే మార్పులు పోతాయి.|கற்பனை மாதிரி. பக்கத்தை மீண்டும் ஏற்றினால் மாற்றங்கள் அழியும்.
bridgeView|Preview role|भूमिका चुनें|పాత్రను ఎంచుకోండి|பாத்திரத்தைத் தேர்ந்தெடுக்கவும்
bridgeClient|Client|मुवक्किल|క్లయింట్|வாடிக்கையாளர்
bridgeLawyer|Lawyer|वकील|న్యాయవాది|வழக்கறிஞர்
bridgeUnlinked|No invitation yet.|अभी कोई निमंत्रण नहीं है।|ఇంకా ఆహ్వానం లేదు.|இன்னும் அழைப்பு இல்லை.
bridgePending|Waiting for the lawyer to accept.|वकील की स्वीकृति का इंतज़ार है।|న్యాయవాది అంగీకారం కోసం వేచి ఉంది.|வழக்கறிஞரின் ஒப்புதலுக்காகக் காத்திருக்கிறது.
bridgeLinked|Invitation accepted.|निमंत्रण स्वीकार हुआ।|ఆహ్వానం అంగీకరించబడింది.|அழைப்பு ஏற்கப்பட்டது.
bridgeInvite|Simulate lawyer invitation|वकील को निमंत्रण देने का अभ्यास करें|న్యాయవాదికి ఆహ్వానం పంపడాన్ని అనుకరించండి|வழக்கறிஞர் அழைப்பை உருவகப்படுத்தவும்
bridgeAccept|Accept demo invitation|प्रदर्शन का निमंत्रण स्वीकार करें|డెమో ఆహ్వానాన్ని అంగీకరించండి|மாதிரி அழைப்பை ஏற்கவும்
bridgeShared|Shared update|साझा सूचना|పంచుకున్న సమాచారం|பகிரப்பட்ட புதுப்பிப்பு
bridgeOpen|Preview lawyer handoff|वकील को मामला साझा करने का नमूना देखें|న్యాయవాదికి కేసును అప్పగించే నమూనా చూడండి|வழக்கறிஞரிடம் வழக்கைப் பகிரும் மாதிரியைப் பார்க்கவும்
bridgeTimeline|Matter activity|मामले की गतिविधि|కేసు కార్యకలాపాలు|வழக்கு செயல்பாடு
bridgePacket|Confirmed sample facts|जाँचे गए नमूना विवरण|ధృవీకరించిన నమూనా వివరాలు|சரிபார்த்த மாதிரி விவரங்கள்
bridgeNote|Lawyer-only note preview|केवल वकील के नोट का नमूना|న్యాయవాదికి మాత్రమే కనిపించే నమూనా గమనిక|வழக்கறிஞருக்கு மட்டும் காட்டப்படும் மாதிரிக் குறிப்பு
bridgeNoteText|Check how the sender delivered the notice before advising on timing.|समय के बारे में सलाह देने से पहले देखें कि प्रेषक ने नोटिस कैसे भेजा।|సమయం గురించి సలహా ఇచ్చే ముందు నోటీసు ఎలా అందించారో తనిఖీ చేయండి.|கால அவகாசம் குறித்து ஆலோசனை வழங்கும் முன் அறிவிப்பு எப்படி வழங்கப்பட்டது எனச் சரிபார்க்கவும்.
bridgeRequest|Request proof of delivery|डिलीवरी का प्रमाण माँगें|అందజేసిన రుజువు కోరండి|விநியோகச் சான்றைக் கோரவும்
bridgeRequested|Lawyer requested proof of delivery.|वकील ने डिलीवरी का प्रमाण माँगा।|న్యాయవాది అందజేసిన రుజువు కోరారు.|வழக்கறிஞர் விநியோகச் சான்றைக் கோரினார்.
bridgeProvide|Share fictional receipt|काल्पनिक रसीद साझा करें|ఊహాత్మక రసీదును పంచుకోండి|கற்பனை ரசீதைப் பகிரவும்
bridgeProvided|Client shared a fictional receipt.|मुवक्किल ने काल्पनिक रसीद साझा की।|క్లయింట్ ఊహాత్మక రసీదును పంచుకున్నారు.|வாடிக்கையாளர் கற்பனை ரசீதைப் பகிர்ந்தார்.
bridgeEvidence|Shared evidence|साझा साक्ष्य|పంచుకున్న ఆధారం|பகிரப்பட்ட சான்று
bridgeEvidenceText|Sample delivery receipt. A signature is recorded in the fictional receipt.|नमूना डिलीवरी रसीद। काल्पनिक रसीद पर हस्ताक्षर दर्ज हैं।|నమూనా డెలివరీ రసీదు. ఊహాత్మక రసీదులో సంతకం నమోదైంది.|மாதிரி விநியோக ரசீது. கற்பனை ரசீதில் கையொப்பம் பதிவாகியுள்ளது.
bridgePublish|Share sample finding|नमूना निष्कर्ष साझा करें|నమూనా పరిశీలనను పంచుకోండి|மாதிரி கண்டறிதலைப் பகிரவும்
bridgePublished|Lawyer shared a sample finding.|वकील ने नमूना निष्कर्ष साझा किया।|న్యాయవాది నమూనా పరిశీలనను పంచుకున్నారు.|வழக்கறிஞர் மாதிரி கண்டறிதலைப் பகிர்ந்தார்.
bridgeFindings|Shared finding|साझा निष्कर्ष|పంచుకున్న పరిశీలన|பகிரப்பட்ட கண்டறிதல்
bridgeFindingText|Keep the original receipt and notice together for the next review.|अगली समीक्षा के लिए मूल रसीद और नोटिस साथ रखें।|తదుపరి సమీక్ష కోసం అసలు రసీదును, నోటీసును కలిపి ఉంచండి.|அடுத்த ஆய்வுக்காக அசல் ரசீதையும் அறிவிப்பையும் ஒன்றாக வைத்திருங்கள்.
bridgeSendDraft|Share sample draft for review|नमूना मसौदा समीक्षा के लिए साझा करें|నమూనా ముసాయిదాను సమీక్షకు పంచుకోండి|மாதிரி வரைவை ஆய்வுக்குப் பகிரவும்
bridgeApproveDraft|Approve sample draft|नमूना मसौदा मंज़ूर करें|నమూనా ముసాయిదాను ఆమోదించండి|மாதிரி வரைவை அங்கீகரிக்கவும்
bridgeDraftShared|Lawyer shared a sample draft for review.|वकील ने समीक्षा के लिए नमूना मसौदा साझा किया।|న్యాయవాది సమీక్షకు నమూనా ముసాయిదా పంచుకున్నారు.|வழக்கறிஞர் மாதிரி வரைவை ஆய்வுக்குப் பகிர்ந்தார்.
bridgeDraftApproved|Client approved the sample draft.|मुवक्किल ने नमूना मसौदा मंज़ूर किया।|క్లయింట్ నమూనా ముసాయిదాను ఆమోదించారు.|வாடிக்கையாளர் மாதிரி வரைவை அங்கீகரித்தார்.
home|Home|होम|హోమ్|முகப்பு
l_kicker|For anyone who has just received a legal notice|जिन्हें अभी कानूनी नोटिस मिला है, उनके लिए|ఇప్పుడే న్యాయ నోటీసు అందుకున్న వారి కోసం|சட்ட அறிவிப்பு இப்போது வந்தவர்களுக்கு
l_title1|Understand the notice.|नोटिस समझें।|నోటీసు అర్థం చేసుకోండి.|அறிவிப்பைப் புரிந்துகொள்ளுங்கள்.
l_title2|Know your deadline. Work with your lawyer.|समय सीमा जानें। वकील के साथ काम करें।|గడువు తెలుసుకోండి. న్యాయవాదితో కలిసి పని చేయండి.|காலக்கெடுவை அறியுங்கள். வழக்கறிஞருடன் இணைந்து செயல்படுங்கள்.
l_intro|NyayPath reads your notice on this device, explains it in plain language, checks dates against reviewed rules and opens a private workspace with your advocate.|न्यायपथ नोटिस को इसी डिवाइस पर पढ़ता है, आसान भाषा में समझाता है, जाँचे गए नियमों से तारीखें मिलाता है और आपके वकील के साथ एक निजी कार्यक्षेत्र खोलता है।|న్యాయపథ్ మీ నోటీసును ఈ పరికరంలోనే చదివి, సులభమైన భాషలో వివరిస్తుంది, సమీక్షించిన నియమాలతో తేదీలను తనిఖీ చేసి, మీ న్యాయవాదితో ప్రైవేట్ వర్క్‌స్పేస్ తెరుస్తుంది.|நியாய்பாத் உங்கள் அறிவிப்பை இந்தச் சாதனத்திலேயே படித்து, எளிய மொழியில் விளக்கி, சரிபார்த்த விதிகளுடன் தேதிகளை ஒப்பிட்டு, உங்கள் வழக்கறிஞருடன் தனிப்பட்ட பணியிடத்தைத் திறக்கிறது.
l_read|Read a notice|नोटिस पढ़ें|నోటీసు చదవండి|அறிவிப்பைப் படிக்க
l_live|Open the live Bridge|लाइव ब्रिज खोलें|లైవ్ బ్రిడ్జ్ తెరవండి|நேரடி பிரிட்ஜைத் திறக்க
l_fictional|Demo: all sample notices and people are fictional.|डेमो: सभी उदाहरण नोटिस और लोग काल्पनिक हैं।|డెమో: అన్ని నమూనా నోటీసులు, వ్యక్తులు కల్పితం.|மாதிரி: அனைத்து அறிவிப்புகளும் நபர்களும் கற்பனையானவை.
l_cardLabel|Reply requested by|जवाब की माँग|జవాబు కోరిన గడువు|பதில் கோரப்பட்ட நாள்
l_cardValue|Check against the original|मूल से मिलाएँ|అసలుతో పోల్చండి|அசலுடன் ஒப்பிடுக
l_how|How it works|यह कैसे काम करता है|ఇది ఎలా పని చేస్తుంది|இது எப்படி செயல்படுகிறது
l_s1t|Read it privately|निजी रूप से पढ़ें|గోప్యంగా చదవండి|தனிப்பட்ட முறையில் படிக்க
l_s1|Upload a PDF or photo, paste the text or read it aloud. Reading happens in your browser, so the notice is not uploaded.|PDF या फ़ोटो चुनें, टेक्स्ट पेस्ट करें या पढ़कर सुनाएँ। पढ़ाई आपके ब्राउज़र में होती है, नोटिस अपलोड नहीं होता।|PDF లేదా ఫోటో ఇవ్వండి, వచనం అతికించండి లేదా చదివి వినిపించండి. చదవడం మీ బ్రౌజర్‌లోనే జరుగుతుంది, నోటీసు అప్‌లోడ్ కాదు.|PDF அல்லது படத்தைக் கொடுங்கள், உரையை ஒட்டுங்கள் அல்லது வாசியுங்கள். படித்தல் உங்கள் உலாவியிலேயே நடக்கும், அறிவிப்பு பதிவேற்றப்படாது.
l_s2t|Check every detail|हर विवरण जाँचें|ప్రతి వివరం తనిఖీ చేయండి|ஒவ்வொரு விவரத்தையும் சரிபார்க்க
l_s2|Confirm each amount and date against the original. A missing value is never guessed.|हर रकम और तारीख मूल से मिलाएँ। छूटी जानकारी का अनुमान कभी नहीं लगाया जाता।|ప్రతి మొత్తం, తేదీని అసలుతో పోల్చండి. లేని వివరాన్ని ఎప్పుడూ ఊహించం.|ஒவ்வொரு தொகையையும் தேதியையும் அசலுடன் உறுதிசெய்க. இல்லாத மதிப்பு ஒருபோதும் ஊகிக்கப்படாது.
l_s3t|See what it means|मतलब समझें|అర్థం తెలుసుకోండి|பொருளை அறிக
l_s3|The sender's demand and any legal deadline are shown separately, with sources and a first step.|भेजने वाले की माँग और कानूनी समय सीमा अलग-अलग दिखती हैं, स्रोत और पहले कदम के साथ।|పంపినవారి డిమాండ్, చట్టపరమైన గడువు వేర్వేరుగా, ఆధారాలు, మొదటి చర్యతో చూపిస్తాం.|அனுப்பியவரின் கோரிக்கையும் சட்டக் காலக்கெடுவும் தனித்தனியாக, ஆதாரங்கள் மற்றும் முதல் படியுடன் காட்டப்படும்.
l_s4t|Work with your advocate|अपने वकील के साथ काम करें|మీ న్యాయవాదితో పని చేయండి|உங்கள் வழக்கறிஞருடன் செயல்படுக
l_s4|A private Bridge workspace keeps messages, evidence, tasks, dates and drafts in one place.|एक निजी ब्रिज कार्यक्षेत्र में संदेश, सबूत, काम, तारीखें और ड्राफ़्ट एक जगह रहते हैं।|ప్రైవేట్ బ్రిడ్జ్ వర్క్‌స్పేస్‌లో సందేశాలు, ఆధారాలు, పనులు, తేదీలు, ముసాయిదాలు ఒకే చోట ఉంటాయి.|தனிப்பட்ட பிரிட்ஜ் பணியிடத்தில் செய்திகள், சான்றுகள், பணிகள், தேதிகள், வரைவுகள் ஒரே இடத்தில் இருக்கும்.
l_trust|Built to be trusted|भरोसे के लिए बना|నమ్మకం కోసం రూపొందించబడింది|நம்பிக்கைக்காக உருவாக்கப்பட்டது
l_t1|Notice analysis stays on your device|नोटिस का विश्लेषण आपके डिवाइस पर ही रहता है|నోటీసు విశ్లేషణ మీ పరికరంలోనే ఉంటుంది|அறிவிப்பு பகுப்பாய்வு உங்கள் சாதனத்திலேயே இருக்கும்
l_t2|Your lawyer's private notes are never shown to clients|वकील के निजी नोट क्लाइंट को कभी नहीं दिखते|న్యాయవాది ప్రైవేట్ నోట్స్ క్లయింట్‌కు ఎప్పుడూ కనిపించవు|வழக்கறிஞரின் தனிப்பட்ட குறிப்புகள் வாடிக்கையாளருக்கு ஒருபோதும் காட்டப்படாது
l_t3|Every access to a matter is recorded in an audit log|मामले तक हर पहुँच ऑडिट लॉग में दर्ज होती है|కేసుకు ప్రతి యాక్సెస్ ఆడిట్ లాగ్‌లో నమోదవుతుంది|வழக்கின் ஒவ்வொரு அணுகலும் தணிக்கைப் பதிவில் சேமிக்கப்படும்
l_t4|Hosted on AWS in Mumbai (ap-south-1)|मुंबई में AWS पर होस्ट (ap-south-1)|ముంబైలో AWS పై హోస్ట్ (ap-south-1)|மும்பையில் AWS இல் இயங்குகிறது (ap-south-1)
l_arch|Under the hood|अंदर क्या है|లోపల ఏముంది|உள்ளே என்ன இருக்கிறது
l_archText|Three paths, each doing only what it must.|तीन रास्ते, हर एक केवल ज़रूरी काम करता है।|మూడు మార్గాలు, ప్రతిదీ అవసరమైనది మాత్రమే చేస్తుంది.|மூன்று பாதைகள், ஒவ்வொன்றும் தேவையானதை மட்டும் செய்கிறது.
l_laneDevice|On your device|आपके डिवाइस पर|మీ పరికరంలో|உங்கள் சாதனத்தில்
l_laneSample|Sample check on AWS|AWS पर उदाहरण जाँच|AWS లో నమూనా తనిఖీ|AWS இல் மாதிரி சரிபார்ப்பு
l_laneBridge|Lawyer–client Bridge|वकील–क्लाइंट ब्रिज|న్యాయవాది–క్లయింట్ బ్రిడ్జ్|வழக்கறிஞர்–வாடிக்கையாளர் பிரிட்ஜ்
l_final|Received a notice? Start with the facts.|नोटिस मिला है? तथ्यों से शुरू करें।|నోటీసు వచ్చిందా? వాస్తవాలతో మొదలుపెట్టండి.|அறிவிப்பு வந்ததா? உண்மைகளிலிருந்து தொடங்குங்கள்.
`
  .trim()
  .split("\n")
  .map((row) => row.split("|"));
export const pack = Object.fromEntries(rows.map(([k, ...v]) => [k, v]));
export const translate = (lang: number) => (id: string) =>
  pack[id]?.[lang] ?? id;
export type T = ReturnType<typeof translate>;
export const dateText = (date: string, lang: number) =>
  date
    ? new Date(date).toLocaleDateString(locales[lang], {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      })
    : "—";
