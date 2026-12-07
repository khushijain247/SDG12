'use client';
// English / हिन्दी / ಕನ್ನಡ labels. Anything without a translation falls back to English, so the app never shows a blank.
// To translate more of the app: add a key to EN below, add the same key to HI and KN, then use t('key') in the page.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type Lang = 'en' | 'hi' | 'kn';
export const LANGS: { code: Lang; label: string; native: string }[] = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
  { code: 'kn', label: 'Kannada', native: 'ಕನ್ನಡ' },
];

const EN = {
  // navigation
  'nav.home': 'Home', 'nav.deals': 'Today’s deals', 'nav.impact': 'Our impact', 'nav.how': 'How it works', 'nav.help': 'Help',
  'nav.signin': 'Staff sign in', 'nav.dashboard': 'Open dashboard',
  'nav.scan': 'Scan', 'nav.stock': 'Stock', 'nav.prices': 'Prices', 'nav.report': 'Report', 'nav.donate': 'Donate', 'nav.settings': 'Settings',
  'lang.label': 'Language',
  // statuses
  'status.Fresh': 'Fresh', 'status.Watch': 'Expiring soon', 'status.Markdown': 'Discounted', 'status.Critical': 'Last day', 'status.Expired': 'Expired',
  // categories
  'cat.Dairy': 'Dairy', 'cat.Bakery': 'Bakery', 'cat.Fresh produce': 'Fresh produce', 'cat.Packaged snacks': 'Packaged snacks',
  'cat.Beverages': 'Beverages', 'cat.Dry staples': 'Dry staples', 'cat.Canned goods': 'Canned goods', 'cat.Other': 'Other',
  // common
  'c.all': 'All', 'c.search': 'Search', 'c.clear': 'Clear filters', 'c.showing': 'Showing', 'c.of': 'of', 'c.items': 'items',
  'c.call': 'Call', 'c.whatsapp': 'WhatsApp', 'c.directions': 'Directions', 'c.email': 'Email', 'c.save': 'Save', 'c.cancel': 'Cancel',
  'c.remove': 'Remove', 'c.edit': 'Edit', 'c.add': 'Add', 'c.loading': 'Loading…', 'c.tryAgain': 'Try again', 'c.table': 'Table', 'c.chart': 'Chart',
  'c.kmAway': 'away', 'c.mrp': 'Original price', 'c.today': 'Price today', 'c.left': 'left', 'c.expires': 'Expires',
  // deals
  'deals.tag': 'Save food deals', 'deals.title': 'Fresh today, gone tomorrow',
  'deals.sub': 'Good food close to its date, now at a lower price so it gets eaten instead of thrown away.',
  'deals.none': 'No deals right now', 'deals.noneSub': 'Everything in the shop is at its normal price today. Check back soon: new deals appear as dates get close.',
  'deals.soon': 'Coming up: prices drop soon', 'deals.soonSub': 'These items are not discounted yet. Their price starts falling on the date shown.',
  'deals.from': 'Discount starts', 'deals.searchPh': 'Search deals', 'deals.sort': 'Sort', 'deals.sortExpiry': 'Expiring first', 'deals.sortDisc': 'Biggest discount',
  'deals.sortPrice': 'Lowest price', 'deals.where': 'Where', 'deals.open': 'Open', 'deals.phone': 'Phone', 'deals.callShop': 'Call the shop',
  'deals.pickShop': 'Choose a shop', 'deals.updates': 'Updates automatically',
  'deals.howto': 'How to buy: visit the shop and ask for the item. Prices are for today and can change tomorrow. Stock is limited. Prices never go above the printed price, and expired food is never sold.',
  'deals.map': 'Shop on the map',
  // prices
  'prices.title': 'Prices', 'prices.sub': 'Prices change by themselves as dates get close. Tap an item to see why.', 'prices.print': 'Print price list',
  'prices.onlyDisc': 'Only discounted items', 'prices.allItems': 'All items', 'prices.search': 'Search by name or brand',
  'prices.category': 'Food type', 'prices.status': 'Status', 'prices.sort': 'Sort by', 'prices.maxDisc': 'Discount at least',
  'prices.sortExpiry': 'Expiring soonest', 'prices.sortDisc': 'Biggest discount', 'prices.sortPriceLow': 'Price: low to high', 'prices.sortPriceHigh': 'Price: high to low', 'prices.sortName': 'Name A–Z',
  'prices.expires': 'Expires', 'prices.nothingDisc': 'Nothing is discounted right now', 'prices.noMatch': 'No items match these filters', 'prices.filters': 'Filters', 'prices.showMore': 'Show more',
  // impact
  'impact.tag': 'SDG 12.3 · Less food wasted', 'impact.title': 'Our impact', 'impact.today': 'Today', 'impact.week': 'This week', 'impact.month': 'This month', 'impact.all': 'All time',
  'impact.rescued': 'Units rescued', 'impact.rescuedSub': 'sold at a markdown instead of binned', 'impact.avoided': 'Waste avoided', 'impact.money': 'Money recovered',
  'impact.moneySub': 'from markdown sales', 'impact.co2': 'CO₂e avoided', 'impact.co2Missing': 'some factors not set', 'impact.co2Sub': 'from emission factors',
  'impact.byCat': 'Rescued vs wasted by category', 'impact.trend': 'Over time', 'impact.trendDaily': 'Last 30 days', 'impact.trendMonthly': 'Last 12 months',
  'impact.rescuedDonated': 'Rescued + donated', 'impact.wasted': 'Discarded or damaged', 'impact.wastage': 'Wastage rate',
  'impact.wastageSub': 'Units discarded ÷ units received in this period.', 'impact.noNumbers': 'No numbers yet', 'impact.nothing': 'Nothing recorded for this period yet.',
  'impact.noWeight': 'weight not entered', 'impact.units': 'units', 'impact.donatedTo': 'Donated to', 'impact.donated': 'donated', 'impact.seeDeals': 'See today’s deals', 'impact.byCo2': 'CO₂e avoided by category',
  // donations
  'don.title': 'Donations', 'don.sub': 'Your NGO and food-bank contacts, centres near your shop, and a record of what you gave.',
  'don.tabPartners': 'My contacts', 'don.tabNearby': 'Find nearby', 'don.tabLog': 'What I donated',
  'don.add': 'Add a contact', 'don.name': 'Name of NGO or centre', 'don.kind': 'Type', 'don.person': 'Contact person', 'don.phone': 'Phone', 'don.wa': 'WhatsApp',
  'don.address': 'Address', 'don.hours': 'Hours', 'don.accepts': 'What they accept', 'don.notes': 'Notes', 'don.none': 'No contacts yet',
  'don.noneSub': 'Add the NGOs or food banks you donate to, or use “Find nearby” to discover centres around your shop.',
  'don.findBtn': 'Search near my shop', 'don.useMe': 'Use my current location', 'don.radius': 'Search distance', 'don.saveAs': 'Save to my contacts', 'don.saved': 'Saved',
  'don.needLoc': 'Set your shop location first (Settings → Your shop) or use your current location.', 'don.osmNote': 'Results come from OpenStreetMap. Always call first to check that the centre is open and accepts food.',
  'don.to': 'Who is it going to?', 'don.pick': 'Choose a contact (optional)', 'don.typed': 'Or type a name', 'don.logEmpty': 'Nothing donated yet.', 'don.total': 'Total donated',
  'don.safe': 'Only donate food that is still safe and within its date. Check with the centre what they can accept.', 'don.confirmDelete': 'Remove this contact?',
  // settings
  'set.shopLoc': 'Shop location', 'set.shopLocSub': 'Used for the map on your deals page and to find donation centres near you.',
  'set.findAddr': 'Find from address', 'set.useGps': 'Use my current location', 'set.lat': 'Latitude', 'set.lng': 'Longitude', 'set.pincode': 'PIN code',
  'set.team': 'Team', 'set.teamSub': 'Everyone who can sign in to this shop, with their email.', 'set.owner': 'Owner', 'set.staff': 'Staff', 'set.makeOwner': 'Make owner', 'set.makeStaff': 'Make staff',
  'set.inviteAs': 'Invite as', 'set.name': 'Name', 'set.email': 'Email', 'set.role': 'Role', 'set.you': 'you', 'set.waiting': 'waiting to join', 'set.removeMember': 'Remove from shop',
  'set.co2': 'CO₂ factors', 'set.co2Sub': 'How many kg of CO₂e one kg of wasted food of each type causes. Use a published source and write it below.',
  'set.co2Src': 'Source and year', 'set.co2Hint': 'e.g. Poore & Nemecek 2018 (via Our World in Data)', 'set.perKg': 'kg CO₂e per kg',
  // scan / ocr
  'scan.readPhoto': 'Read from photo', 'scan.reading': 'Reading…', 'scan.expiry': 'Expiry date',
  'scan.photoTip': 'Tip: hold the phone steady, fill the frame with the printed date, and avoid shadows.',
} as const;

export type Key = keyof typeof EN;

const HI: Partial<Record<Key, string>> = {
  'nav.home': 'होम', 'nav.deals': 'आज के ऑफ़र', 'nav.impact': 'हमारा प्रभाव', 'nav.how': 'यह कैसे काम करता है', 'nav.help': 'मदद',
  'nav.signin': 'स्टाफ़ साइन इन', 'nav.dashboard': 'डैशबोर्ड खोलें',
  'nav.scan': 'स्कैन', 'nav.stock': 'स्टॉक', 'nav.prices': 'कीमतें', 'nav.report': 'रिपोर्ट', 'nav.donate': 'दान', 'nav.settings': 'सेटिंग्स',
  'lang.label': 'भाषा',
  'status.Fresh': 'ताज़ा', 'status.Watch': 'जल्द एक्सपायर', 'status.Markdown': 'छूट पर', 'status.Critical': 'आख़िरी दिन', 'status.Expired': 'एक्सपायर',
  'cat.Dairy': 'डेयरी', 'cat.Bakery': 'बेकरी', 'cat.Fresh produce': 'ताज़ा फल-सब्ज़ियाँ', 'cat.Packaged snacks': 'पैक्ड स्नैक्स',
  'cat.Beverages': 'पेय पदार्थ', 'cat.Dry staples': 'सूखा राशन', 'cat.Canned goods': 'डिब्बाबंद सामान', 'cat.Other': 'अन्य',
  'c.all': 'सभी', 'c.search': 'खोजें', 'c.clear': 'फ़िल्टर हटाएँ', 'c.showing': 'दिख रहे हैं', 'c.of': 'में से', 'c.items': 'आइटम',
  'c.call': 'कॉल करें', 'c.whatsapp': 'व्हाट्सऐप', 'c.directions': 'रास्ता', 'c.email': 'ईमेल', 'c.save': 'सहेजें', 'c.cancel': 'रद्द करें',
  'c.remove': 'हटाएँ', 'c.edit': 'बदलें', 'c.add': 'जोड़ें', 'c.loading': 'लोड हो रहा है…', 'c.tryAgain': 'फिर कोशिश करें', 'c.table': 'तालिका', 'c.chart': 'चार्ट',
  'c.kmAway': 'दूर', 'c.mrp': 'मूल कीमत', 'c.today': 'आज की कीमत', 'c.left': 'बचे', 'c.expires': 'एक्सपायरी',
  'deals.tag': 'खाना बचाओ ऑफ़र', 'deals.title': 'आज ताज़ा, कल नहीं',
  'deals.sub': 'एक्सपायरी के करीब अच्छा खाना, अब कम दाम पर, ताकि वह फेंका न जाए बल्कि खाया जाए।',
  'deals.none': 'अभी कोई ऑफ़र नहीं', 'deals.noneSub': 'आज दुकान का सारा सामान सामान्य कीमत पर है। जैसे-जैसे तारीख़ें पास आएँगी, नए ऑफ़र यहाँ दिखेंगे।',
  'deals.soon': 'जल्द आ रहे हैं: कीमत घटने वाली है', 'deals.soonSub': 'इन पर अभी छूट नहीं है। दिखाई गई तारीख़ से कीमत घटनी शुरू होगी।',
  'deals.from': 'छूट शुरू', 'deals.searchPh': 'ऑफ़र खोजें', 'deals.sort': 'क्रम', 'deals.sortExpiry': 'पहले एक्सपायर होने वाले', 'deals.sortDisc': 'सबसे ज़्यादा छूट',
  'deals.sortPrice': 'सबसे कम कीमत', 'deals.where': 'पता', 'deals.open': 'खुलने का समय', 'deals.phone': 'फ़ोन', 'deals.callShop': 'दुकान को कॉल करें',
  'deals.pickShop': 'दुकान चुनें', 'deals.updates': 'अपने आप अपडेट होता है',
  'deals.howto': 'कैसे खरीदें: दुकान पर जाकर सामान माँगें। कीमतें आज के लिए हैं और कल बदल सकती हैं। स्टॉक सीमित है। कीमत कभी छपी कीमत से ऊपर नहीं जाती और एक्सपायर हुआ खाना कभी नहीं बिकता।',
  'deals.map': 'नक़्शे पर दुकान',
  'prices.title': 'कीमतें', 'prices.sub': 'तारीख़ पास आने पर कीमतें अपने आप बदलती हैं। कारण जानने के लिए आइटम पर टैप करें।', 'prices.print': 'कीमत सूची प्रिंट करें',
  'prices.onlyDisc': 'सिर्फ़ छूट वाले आइटम', 'prices.allItems': 'सभी आइटम', 'prices.search': 'नाम या ब्रांड से खोजें',
  'prices.category': 'खाने का प्रकार', 'prices.status': 'स्थिति', 'prices.sort': 'क्रम', 'prices.maxDisc': 'कम से कम छूट',
  'prices.sortExpiry': 'जल्द एक्सपायर पहले', 'prices.sortDisc': 'सबसे ज़्यादा छूट', 'prices.sortPriceLow': 'कीमत: कम से ज़्यादा', 'prices.sortPriceHigh': 'कीमत: ज़्यादा से कम', 'prices.sortName': 'नाम A–Z',
  'prices.expires': 'एक्सपायरी', 'prices.nothingDisc': 'अभी किसी पर छूट नहीं है', 'prices.noMatch': 'इन फ़िल्टर से कोई आइटम नहीं मिला', 'prices.filters': 'फ़िल्टर', 'prices.showMore': 'और दिखाएँ',
  'impact.tag': 'SDG 12.3 · कम खाना बर्बाद', 'impact.title': 'हमारा प्रभाव', 'impact.today': 'आज', 'impact.week': 'इस हफ़्ते', 'impact.month': 'इस महीने', 'impact.all': 'अब तक',
  'impact.rescued': 'बचाई गई इकाइयाँ', 'impact.rescuedSub': 'फेंकने की जगह छूट पर बिकीं', 'impact.avoided': 'बची हुई बर्बादी', 'impact.money': 'वसूली गई रकम',
  'impact.moneySub': 'छूट वाली बिक्री से', 'impact.co2': 'बचा CO₂e', 'impact.co2Missing': 'कुछ फ़ैक्टर सेट नहीं हैं', 'impact.co2Sub': 'उत्सर्जन फ़ैक्टर से',
  'impact.byCat': 'श्रेणी के अनुसार बचाया बनाम बर्बाद', 'impact.trend': 'समय के साथ', 'impact.trendDaily': 'पिछले 30 दिन', 'impact.trendMonthly': 'पिछले 12 महीने',
  'impact.rescuedDonated': 'बचाया + दान किया', 'impact.wasted': 'फेंका या ख़राब', 'impact.wastage': 'बर्बादी की दर',
  'impact.wastageSub': 'फेंकी गई इकाइयाँ ÷ इस अवधि में आई इकाइयाँ।', 'impact.noNumbers': 'अभी कोई आँकड़े नहीं', 'impact.nothing': 'इस अवधि में अभी कुछ दर्ज नहीं है।',
  'impact.noWeight': 'वज़न दर्ज नहीं', 'impact.units': 'इकाइयाँ', 'impact.donatedTo': 'किसे दान किया', 'impact.donated': 'दान किया', 'impact.seeDeals': 'आज के ऑफ़र देखें', 'impact.byCo2': 'श्रेणी के अनुसार बचा CO₂e',
  'don.title': 'दान', 'don.sub': 'आपके NGO और फ़ूड-बैंक के संपर्क, दुकान के पास के केंद्र, और आपने क्या दिया उसका रिकॉर्ड।',
  'don.tabPartners': 'मेरे संपर्क', 'don.tabNearby': 'आसपास खोजें', 'don.tabLog': 'मैंने क्या दान किया',
  'don.add': 'संपर्क जोड़ें', 'don.name': 'NGO या केंद्र का नाम', 'don.kind': 'प्रकार', 'don.person': 'संपर्क व्यक्ति', 'don.phone': 'फ़ोन', 'don.wa': 'व्हाट्सऐप',
  'don.address': 'पता', 'don.hours': 'समय', 'don.accepts': 'वे क्या लेते हैं', 'don.notes': 'नोट्स', 'don.none': 'अभी कोई संपर्क नहीं',
  'don.noneSub': 'जिन NGO या फ़ूड बैंक को आप दान देते हैं उन्हें जोड़ें, या “आसपास खोजें” से दुकान के पास के केंद्र ढूँढें।',
  'don.findBtn': 'मेरी दुकान के पास खोजें', 'don.useMe': 'मेरी मौजूदा लोकेशन इस्तेमाल करें', 'don.radius': 'खोज की दूरी', 'don.saveAs': 'मेरे संपर्कों में सहेजें', 'don.saved': 'सहेजा गया',
  'don.needLoc': 'पहले दुकान की लोकेशन सेट करें (सेटिंग्स → आपकी दुकान) या मौजूदा लोकेशन इस्तेमाल करें।', 'don.osmNote': 'नतीजे OpenStreetMap से हैं। जाने से पहले फ़ोन करके पक्का करें कि केंद्र खुला है और खाना लेता है।',
  'don.to': 'किसे जा रहा है?', 'don.pick': 'संपर्क चुनें (वैकल्पिक)', 'don.typed': 'या नाम लिखें', 'don.logEmpty': 'अभी कुछ दान नहीं हुआ।', 'don.total': 'कुल दान',
  'don.safe': 'सिर्फ़ वही खाना दान करें जो सुरक्षित हो और तारीख़ के भीतर हो। केंद्र से पूछ लें कि वे क्या ले सकते हैं।', 'don.confirmDelete': 'यह संपर्क हटाएँ?',
  'set.shopLoc': 'दुकान की लोकेशन', 'set.shopLocSub': 'ऑफ़र पेज पर नक़्शे के लिए और पास के दान केंद्र खोजने के लिए।',
  'set.findAddr': 'पते से खोजें', 'set.useGps': 'मेरी मौजूदा लोकेशन', 'set.lat': 'अक्षांश', 'set.lng': 'देशांतर', 'set.pincode': 'पिन कोड',
  'set.team': 'टीम', 'set.teamSub': 'इस दुकान में साइन इन कर सकने वाले सभी लोग, उनके ईमेल के साथ।', 'set.owner': 'मालिक', 'set.staff': 'स्टाफ़', 'set.makeOwner': 'मालिक बनाएँ', 'set.makeStaff': 'स्टाफ़ बनाएँ',
  'set.inviteAs': 'इस रूप में बुलाएँ', 'set.name': 'नाम', 'set.email': 'ईमेल', 'set.role': 'भूमिका', 'set.you': 'आप', 'set.waiting': 'जुड़ने का इंतज़ार', 'set.removeMember': 'दुकान से हटाएँ',
  'set.co2': 'CO₂ फ़ैक्टर', 'set.co2Sub': 'हर प्रकार के 1 किलो बर्बाद खाने से कितने किलो CO₂e बनता है। प्रकाशित स्रोत इस्तेमाल करें और नीचे लिखें।',
  'set.co2Src': 'स्रोत और साल', 'set.co2Hint': 'जैसे Poore & Nemecek 2018 (Our World in Data से)', 'set.perKg': 'किलो CO₂e प्रति किलो',
  'scan.readPhoto': 'फ़ोटो से पढ़ें', 'scan.reading': 'पढ़ रहे हैं…', 'scan.expiry': 'एक्सपायरी तारीख़',
  'scan.photoTip': 'सुझाव: फ़ोन स्थिर रखें, छपी तारीख़ से फ़्रेम भरें, और परछाईं से बचें।',
};

const KN: Partial<Record<Key, string>> = {
  'nav.home': 'ಮುಖಪುಟ', 'nav.deals': 'ಇಂದಿನ ಆಫರ್‌ಗಳು', 'nav.impact': 'ನಮ್ಮ ಪರಿಣಾಮ', 'nav.how': 'ಇದು ಹೇಗೆ ಕೆಲಸ ಮಾಡುತ್ತದೆ', 'nav.help': 'ಸಹಾಯ',
  'nav.signin': 'ಸಿಬ್ಬಂದಿ ಸೈನ್ ಇನ್', 'nav.dashboard': 'ಡ್ಯಾಶ್‌ಬೋರ್ಡ್ ತೆರೆಯಿರಿ',
  'nav.scan': 'ಸ್ಕ್ಯಾನ್', 'nav.stock': 'ಸ್ಟಾಕ್', 'nav.prices': 'ಬೆಲೆಗಳು', 'nav.report': 'ವರದಿ', 'nav.donate': 'ದಾನ', 'nav.settings': 'ಸೆಟ್ಟಿಂಗ್‌ಗಳು',
  'lang.label': 'ಭಾಷೆ',
  'status.Fresh': 'ತಾಜಾ', 'status.Watch': 'ಶೀಘ್ರ ಅವಧಿ ಮುಗಿಯುತ್ತದೆ', 'status.Markdown': 'ರಿಯಾಯಿತಿಯಲ್ಲಿ', 'status.Critical': 'ಕೊನೆಯ ದಿನ', 'status.Expired': 'ಅವಧಿ ಮುಗಿದಿದೆ',
  'cat.Dairy': 'ಹಾಲಿನ ಉತ್ಪನ್ನಗಳು', 'cat.Bakery': 'ಬೇಕರಿ', 'cat.Fresh produce': 'ತಾಜಾ ಹಣ್ಣು-ತರಕಾರಿ', 'cat.Packaged snacks': 'ಪ್ಯಾಕ್ ಮಾಡಿದ ತಿಂಡಿಗಳು',
  'cat.Beverages': 'ಪಾನೀಯಗಳು', 'cat.Dry staples': 'ಒಣ ಪದಾರ್ಥಗಳು', 'cat.Canned goods': 'ಡಬ್ಬಿ ಆಹಾರ', 'cat.Other': 'ಇತರೆ',
  'c.all': 'ಎಲ್ಲಾ', 'c.search': 'ಹುಡುಕಿ', 'c.clear': 'ಫಿಲ್ಟರ್ ತೆರವುಗೊಳಿಸಿ', 'c.showing': 'ತೋರಿಸುತ್ತಿದೆ', 'c.of': 'ರಲ್ಲಿ', 'c.items': 'ವಸ್ತುಗಳು',
  'c.call': 'ಕರೆ ಮಾಡಿ', 'c.whatsapp': 'ವಾಟ್ಸಾಪ್', 'c.directions': 'ದಾರಿ', 'c.email': 'ಇಮೇಲ್', 'c.save': 'ಉಳಿಸಿ', 'c.cancel': 'ರದ್ದುಮಾಡಿ',
  'c.remove': 'ತೆಗೆಯಿರಿ', 'c.edit': 'ಬದಲಿಸಿ', 'c.add': 'ಸೇರಿಸಿ', 'c.loading': 'ಲೋಡ್ ಆಗುತ್ತಿದೆ…', 'c.tryAgain': 'ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ', 'c.table': 'ಕೋಷ್ಟಕ', 'c.chart': 'ಚಾರ್ಟ್',
  'c.kmAway': 'ದೂರ', 'c.mrp': 'ಮೂಲ ಬೆಲೆ', 'c.today': 'ಇಂದಿನ ಬೆಲೆ', 'c.left': 'ಉಳಿದಿದೆ', 'c.expires': 'ಅವಧಿ ಮುಗಿಯುವುದು',
  'deals.tag': 'ಆಹಾರ ಉಳಿಸಿ ಆಫರ್‌ಗಳು', 'deals.title': 'ಇಂದು ತಾಜಾ, ನಾಳೆ ಇಲ್ಲ',
  'deals.sub': 'ಅವಧಿ ಮುಗಿಯುವ ಹತ್ತಿರದ ಒಳ್ಳೆಯ ಆಹಾರ, ಈಗ ಕಡಿಮೆ ಬೆಲೆಯಲ್ಲಿ, ಇದರಿಂದ ಅದು ಎಸೆಯಲ್ಪಡದೆ ತಿನ್ನಲ್ಪಡುತ್ತದೆ.',
  'deals.none': 'ಈಗ ಯಾವುದೇ ಆಫರ್ ಇಲ್ಲ', 'deals.noneSub': 'ಇಂದು ಅಂಗಡಿಯ ಎಲ್ಲಾ ವಸ್ತುಗಳು ಸಾಮಾನ್ಯ ಬೆಲೆಯಲ್ಲಿವೆ. ದಿನಾಂಕ ಹತ್ತಿರವಾದಂತೆ ಹೊಸ ಆಫರ್‌ಗಳು ಇಲ್ಲಿ ಕಾಣಿಸುತ್ತವೆ.',
  'deals.soon': 'ಶೀಘ್ರದಲ್ಲಿ: ಬೆಲೆ ಇಳಿಯಲಿದೆ', 'deals.soonSub': 'ಇವುಗಳಿಗೆ ಇನ್ನೂ ರಿಯಾಯಿತಿ ಇಲ್ಲ. ತೋರಿಸಿದ ದಿನಾಂಕದಿಂದ ಬೆಲೆ ಇಳಿಯಲು ಆರಂಭವಾಗುತ್ತದೆ.',
  'deals.from': 'ರಿಯಾಯಿತಿ ಆರಂಭ', 'deals.searchPh': 'ಆಫರ್ ಹುಡುಕಿ', 'deals.sort': 'ವಿಂಗಡಿಸಿ', 'deals.sortExpiry': 'ಮೊದಲು ಅವಧಿ ಮುಗಿಯುವುದು', 'deals.sortDisc': 'ಹೆಚ್ಚು ರಿಯಾಯಿತಿ',
  'deals.sortPrice': 'ಕಡಿಮೆ ಬೆಲೆ', 'deals.where': 'ವಿಳಾಸ', 'deals.open': 'ತೆರೆಯುವ ಸಮಯ', 'deals.phone': 'ಫೋನ್', 'deals.callShop': 'ಅಂಗಡಿಗೆ ಕರೆ ಮಾಡಿ',
  'deals.pickShop': 'ಅಂಗಡಿ ಆಯ್ಕೆಮಾಡಿ', 'deals.updates': 'ತಾನಾಗಿಯೇ ನವೀಕರಣವಾಗುತ್ತದೆ',
  'deals.howto': 'ಹೇಗೆ ಖರೀದಿಸುವುದು: ಅಂಗಡಿಗೆ ಬಂದು ವಸ್ತುವನ್ನು ಕೇಳಿ. ಬೆಲೆಗಳು ಇಂದಿಗೆ ಮಾತ್ರ, ನಾಳೆ ಬದಲಾಗಬಹುದು. ಸ್ಟಾಕ್ ಸೀಮಿತ. ಬೆಲೆ ಎಂದಿಗೂ ಮುದ್ರಿತ ಬೆಲೆಗಿಂತ ಹೆಚ್ಚಾಗುವುದಿಲ್ಲ ಮತ್ತು ಅವಧಿ ಮುಗಿದ ಆಹಾರ ಎಂದಿಗೂ ಮಾರಾಟವಾಗುವುದಿಲ್ಲ.',
  'deals.map': 'ನಕ್ಷೆಯಲ್ಲಿ ಅಂಗಡಿ',
  'prices.title': 'ಬೆಲೆಗಳು', 'prices.sub': 'ದಿನಾಂಕ ಹತ್ತಿರವಾದಂತೆ ಬೆಲೆಗಳು ತಾನಾಗಿ ಬದಲಾಗುತ್ತವೆ. ಕಾರಣ ತಿಳಿಯಲು ವಸ್ತುವನ್ನು ಟ್ಯಾಪ್ ಮಾಡಿ.', 'prices.print': 'ಬೆಲೆ ಪಟ್ಟಿ ಪ್ರಿಂಟ್ ಮಾಡಿ',
  'prices.onlyDisc': 'ರಿಯಾಯಿತಿ ಇರುವ ವಸ್ತುಗಳು ಮಾತ್ರ', 'prices.allItems': 'ಎಲ್ಲಾ ವಸ್ತುಗಳು', 'prices.search': 'ಹೆಸರು ಅಥವಾ ಬ್ರಾಂಡ್‌ನಿಂದ ಹುಡುಕಿ',
  'prices.category': 'ಆಹಾರದ ವಿಧ', 'prices.status': 'ಸ್ಥಿತಿ', 'prices.sort': 'ವಿಂಗಡಣೆ', 'prices.maxDisc': 'ಕನಿಷ್ಠ ರಿಯಾಯಿತಿ',
  'prices.sortExpiry': 'ಶೀಘ್ರ ಅವಧಿ ಮುಗಿಯುವುದು ಮೊದಲು', 'prices.sortDisc': 'ಹೆಚ್ಚು ರಿಯಾಯಿತಿ', 'prices.sortPriceLow': 'ಬೆಲೆ: ಕಡಿಮೆಯಿಂದ ಹೆಚ್ಚು', 'prices.sortPriceHigh': 'ಬೆಲೆ: ಹೆಚ್ಚಿನಿಂದ ಕಡಿಮೆ', 'prices.sortName': 'ಹೆಸರು A–Z',
  'prices.expires': 'ಅವಧಿ ಮುಗಿಯುವುದು', 'prices.nothingDisc': 'ಈಗ ಯಾವುದಕ್ಕೂ ರಿಯಾಯಿತಿ ಇಲ್ಲ', 'prices.noMatch': 'ಈ ಫಿಲ್ಟರ್‌ಗಳಿಗೆ ಯಾವ ವಸ್ತುವೂ ಸಿಗಲಿಲ್ಲ', 'prices.filters': 'ಫಿಲ್ಟರ್‌ಗಳು', 'prices.showMore': 'ಇನ್ನಷ್ಟು ತೋರಿಸಿ',
  'impact.tag': 'SDG 12.3 · ಕಡಿಮೆ ಆಹಾರ ವ್ಯರ್ಥ', 'impact.title': 'ನಮ್ಮ ಪರಿಣಾಮ', 'impact.today': 'ಇಂದು', 'impact.week': 'ಈ ವಾರ', 'impact.month': 'ಈ ತಿಂಗಳು', 'impact.all': 'ಇಲ್ಲಿಯವರೆಗೆ',
  'impact.rescued': 'ಉಳಿಸಿದ ಘಟಕಗಳು', 'impact.rescuedSub': 'ಎಸೆಯುವ ಬದಲು ರಿಯಾಯಿತಿಯಲ್ಲಿ ಮಾರಾಟ', 'impact.avoided': 'ತಪ್ಪಿಸಿದ ವ್ಯರ್ಥ', 'impact.money': 'ಮರಳಿ ಪಡೆದ ಹಣ',
  'impact.moneySub': 'ರಿಯಾಯಿತಿ ಮಾರಾಟದಿಂದ', 'impact.co2': 'ತಪ್ಪಿಸಿದ CO₂e', 'impact.co2Missing': 'ಕೆಲವು ಅಂಶಗಳನ್ನು ಹೊಂದಿಸಿಲ್ಲ', 'impact.co2Sub': 'ಹೊರಸೂಸುವಿಕೆ ಅಂಶಗಳಿಂದ',
  'impact.byCat': 'ವರ್ಗವಾರು ಉಳಿಸಿದ್ದು vs ವ್ಯರ್ಥವಾದದ್ದು', 'impact.trend': 'ಕಾಲಕ್ರಮೇಣ', 'impact.trendDaily': 'ಕಳೆದ 30 ದಿನಗಳು', 'impact.trendMonthly': 'ಕಳೆದ 12 ತಿಂಗಳು',
  'impact.rescuedDonated': 'ಉಳಿಸಿದ + ದಾನ ಮಾಡಿದ', 'impact.wasted': 'ಎಸೆದ ಅಥವಾ ಹಾಳಾದ', 'impact.wastage': 'ವ್ಯರ್ಥದ ಪ್ರಮಾಣ',
  'impact.wastageSub': 'ಎಸೆದ ಘಟಕಗಳು ÷ ಈ ಅವಧಿಯಲ್ಲಿ ಬಂದ ಘಟಕಗಳು.', 'impact.noNumbers': 'ಇನ್ನೂ ಅಂಕಿಗಳಿಲ್ಲ', 'impact.nothing': 'ಈ ಅವಧಿಯಲ್ಲಿ ಇನ್ನೂ ಏನೂ ದಾಖಲಾಗಿಲ್ಲ.',
  'impact.noWeight': 'ತೂಕ ನಮೂದಿಸಿಲ್ಲ', 'impact.units': 'ಘಟಕಗಳು', 'impact.donatedTo': 'ದಾನ ನೀಡಿದ್ದು', 'impact.donated': 'ದಾನ ಮಾಡಲಾಗಿದೆ', 'impact.seeDeals': 'ಇಂದಿನ ಆಫರ್‌ಗಳನ್ನು ನೋಡಿ', 'impact.byCo2': 'ವರ್ಗವಾರು ತಪ್ಪಿಸಿದ CO₂e',
  'don.title': 'ದಾನ', 'don.sub': 'ನಿಮ್ಮ NGO ಮತ್ತು ಫುಡ್ ಬ್ಯಾಂಕ್ ಸಂಪರ್ಕಗಳು, ಅಂಗಡಿ ಹತ್ತಿರದ ಕೇಂದ್ರಗಳು, ಮತ್ತು ನೀವು ನೀಡಿದ್ದರ ದಾಖಲೆ.',
  'don.tabPartners': 'ನನ್ನ ಸಂಪರ್ಕಗಳು', 'don.tabNearby': 'ಹತ್ತಿರದವು ಹುಡುಕಿ', 'don.tabLog': 'ನಾನು ದಾನ ಮಾಡಿದ್ದು',
  'don.add': 'ಸಂಪರ್ಕ ಸೇರಿಸಿ', 'don.name': 'NGO ಅಥವಾ ಕೇಂದ್ರದ ಹೆಸರು', 'don.kind': 'ವಿಧ', 'don.person': 'ಸಂಪರ್ಕ ವ್ಯಕ್ತಿ', 'don.phone': 'ಫೋನ್', 'don.wa': 'ವಾಟ್ಸಾಪ್',
  'don.address': 'ವಿಳಾಸ', 'don.hours': 'ಸಮಯ', 'don.accepts': 'ಅವರು ಏನು ಸ್ವೀಕರಿಸುತ್ತಾರೆ', 'don.notes': 'ಟಿಪ್ಪಣಿಗಳು', 'don.none': 'ಇನ್ನೂ ಸಂಪರ್ಕಗಳಿಲ್ಲ',
  'don.noneSub': 'ನೀವು ದಾನ ನೀಡುವ NGO ಅಥವಾ ಫುಡ್ ಬ್ಯಾಂಕ್‌ಗಳನ್ನು ಸೇರಿಸಿ, ಅಥವಾ “ಹತ್ತಿರದವು ಹುಡುಕಿ” ಬಳಸಿ ಅಂಗಡಿ ಸುತ್ತಲಿನ ಕೇಂದ್ರಗಳನ್ನು ಕಂಡುಹಿಡಿಯಿರಿ.',
  'don.findBtn': 'ನನ್ನ ಅಂಗಡಿ ಹತ್ತಿರ ಹುಡುಕಿ', 'don.useMe': 'ನನ್ನ ಪ್ರಸ್ತುತ ಸ್ಥಳ ಬಳಸಿ', 'don.radius': 'ಹುಡುಕುವ ದೂರ', 'don.saveAs': 'ನನ್ನ ಸಂಪರ್ಕಗಳಲ್ಲಿ ಉಳಿಸಿ', 'don.saved': 'ಉಳಿಸಲಾಗಿದೆ',
  'don.needLoc': 'ಮೊದಲು ಅಂಗಡಿಯ ಸ್ಥಳ ಹೊಂದಿಸಿ (ಸೆಟ್ಟಿಂಗ್‌ಗಳು → ನಿಮ್ಮ ಅಂಗಡಿ) ಅಥವಾ ಪ್ರಸ್ತುತ ಸ್ಥಳ ಬಳಸಿ.', 'don.osmNote': 'ಫಲಿತಾಂಶಗಳು OpenStreetMap ನಿಂದ. ಹೋಗುವ ಮೊದಲು ಕರೆ ಮಾಡಿ ಕೇಂದ್ರ ತೆರೆದಿದೆಯೇ ಮತ್ತು ಆಹಾರ ಸ್ವೀಕರಿಸುತ್ತದೆಯೇ ಎಂದು ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ.',
  'don.to': 'ಯಾರಿಗೆ ಹೋಗುತ್ತಿದೆ?', 'don.pick': 'ಸಂಪರ್ಕ ಆಯ್ಕೆಮಾಡಿ (ಐಚ್ಛಿಕ)', 'don.typed': 'ಅಥವಾ ಹೆಸರು ಬರೆಯಿರಿ', 'don.logEmpty': 'ಇನ್ನೂ ಏನೂ ದಾನ ಮಾಡಿಲ್ಲ.', 'don.total': 'ಒಟ್ಟು ದಾನ',
  'don.safe': 'ಸುರಕ್ಷಿತವಾಗಿರುವ ಮತ್ತು ದಿನಾಂಕದೊಳಗಿನ ಆಹಾರವನ್ನು ಮಾತ್ರ ದಾನ ಮಾಡಿ. ಅವರು ಏನು ಸ್ವೀಕರಿಸಬಹುದು ಎಂದು ಕೇಂದ್ರದಲ್ಲಿ ಕೇಳಿ.', 'don.confirmDelete': 'ಈ ಸಂಪರ್ಕವನ್ನು ತೆಗೆಯಲೇ?',
  'set.shopLoc': 'ಅಂಗಡಿಯ ಸ್ಥಳ', 'set.shopLocSub': 'ಆಫರ್ ಪುಟದ ನಕ್ಷೆಗೆ ಮತ್ತು ಹತ್ತಿರದ ದಾನ ಕೇಂದ್ರಗಳನ್ನು ಹುಡುಕಲು ಬಳಸಲಾಗುತ್ತದೆ.',
  'set.findAddr': 'ವಿಳಾಸದಿಂದ ಹುಡುಕಿ', 'set.useGps': 'ನನ್ನ ಪ್ರಸ್ತುತ ಸ್ಥಳ', 'set.lat': 'ಅಕ್ಷಾಂಶ', 'set.lng': 'ರೇಖಾಂಶ', 'set.pincode': 'ಪಿನ್ ಕೋಡ್',
  'set.team': 'ತಂಡ', 'set.teamSub': 'ಈ ಅಂಗಡಿಗೆ ಸೈನ್ ಇನ್ ಆಗಬಲ್ಲ ಎಲ್ಲರೂ, ಅವರ ಇಮೇಲ್‌ನೊಂದಿಗೆ.', 'set.owner': 'ಮಾಲೀಕ', 'set.staff': 'ಸಿಬ್ಬಂದಿ', 'set.makeOwner': 'ಮಾಲೀಕರನ್ನಾಗಿ ಮಾಡಿ', 'set.makeStaff': 'ಸಿಬ್ಬಂದಿಯನ್ನಾಗಿ ಮಾಡಿ',
  'set.inviteAs': 'ಹೀಗೆ ಆಹ್ವಾನಿಸಿ', 'set.name': 'ಹೆಸರು', 'set.email': 'ಇಮೇಲ್', 'set.role': 'ಪಾತ್ರ', 'set.you': 'ನೀವು', 'set.waiting': 'ಸೇರಲು ಕಾಯುತ್ತಿದ್ದಾರೆ', 'set.removeMember': 'ಅಂಗಡಿಯಿಂದ ತೆಗೆಯಿರಿ',
  'set.co2': 'CO₂ ಅಂಶಗಳು', 'set.co2Sub': 'ಪ್ರತಿ ವಿಧದ 1 ಕೆಜಿ ವ್ಯರ್ಥ ಆಹಾರದಿಂದ ಎಷ್ಟು ಕೆಜಿ CO₂e ಉಂಟಾಗುತ್ತದೆ. ಪ್ರಕಟಿತ ಮೂಲವನ್ನು ಬಳಸಿ ಮತ್ತು ಕೆಳಗೆ ಬರೆಯಿರಿ.',
  'set.co2Src': 'ಮೂಲ ಮತ್ತು ವರ್ಷ', 'set.co2Hint': 'ಉದಾ. Poore & Nemecek 2018 (Our World in Data ಮೂಲಕ)', 'set.perKg': 'ಕೆಜಿ CO₂e ಪ್ರತಿ ಕೆಜಿಗೆ',
  'scan.readPhoto': 'ಫೋಟೋದಿಂದ ಓದಿ', 'scan.reading': 'ಓದುತ್ತಿದೆ…', 'scan.expiry': 'ಅವಧಿ ಮುಗಿಯುವ ದಿನಾಂಕ',
  'scan.photoTip': 'ಸಲಹೆ: ಫೋನ್ ಸ್ಥಿರವಾಗಿ ಹಿಡಿಯಿರಿ, ಮುದ್ರಿತ ದಿನಾಂಕದಿಂದ ಫ್ರೇಮ್ ತುಂಬಿಸಿ, ನೆರಳು ತಪ್ಪಿಸಿ.',
};

const TABLES: Record<Lang, Partial<Record<Key, string>>> = { en: EN, hi: HI, kn: KN };
const STORE_KEY = 'savefood-lang';

type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: (k: Key) => string; tc: (category: string) => string; ts: (status: string) => string };
const LangCtx = createContext<Ctx>({ lang: 'en', setLang: () => {}, t: (k) => EN[k], tc: (c) => c, ts: (s) => s });

export const translate = (lang: Lang, k: Key): string => TABLES[lang][k] ?? EN[k] ?? String(k);

export function LangProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>('en');

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORE_KEY) as Lang | null;
      if (saved && TABLES[saved]) { setLangState(saved); return; }
      const nav = (navigator.language || '').slice(0, 2).toLowerCase();
      if (nav === 'hi' || nav === 'kn') setLangState(nav);
    } catch { /* storage blocked: stay on English */ }
  }, []);

  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try { localStorage.setItem(STORE_KEY, l); } catch { /* ignore */ }
  }, []);

  const value = useMemo<Ctx>(() => ({
    lang, setLang,
    t: (k) => translate(lang, k),
    tc: (c) => { const k = `cat.${c}` as Key; return k in EN ? translate(lang, k) : c; },
    ts: (s) => { const k = `status.${s}` as Key; return k in EN ? translate(lang, k) : s; },
  }), [lang, setLang]);

  return <LangCtx.Provider value={value}>{children}</LangCtx.Provider>;
}

export const useLang = () => useContext(LangCtx);

/** Small language picker for the top bars. */
export function LangSwitch({ className = '' }: { className?: string }) {
  const { lang, setLang, t } = useLang();
  return (
    <label className={`inline-flex items-center ${className}`}>
      <span className="sr-only">{t('lang.label')}</span>
      <select value={lang} onChange={(e) => setLang(e.target.value as Lang)} aria-label={t('lang.label')}
        className="h-9 rounded-full border border-sand bg-cream text-sm text-bark px-3 outline-none focus:border-moss">
        {LANGS.map((l) => <option key={l.code} value={l.code}>{l.native}</option>)}
      </select>
    </label>
  );
}
