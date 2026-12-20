import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

const resources = {
  en: {
    translation: {
      brand: 'CivicSense',
      tagline: 'See the problem. Predict the risk. Fix the city.',
      nav: {
        explore: 'Explore Map',
        track: 'Track Complaint',
        transparency: 'Public Dashboard',
        login: 'Sign In',
        report: 'Report an Issue',
        home: 'Home',
        map: 'Map',
        myIssues: 'My Issues',
        profile: 'Profile',
        notifications: 'Notifications',
        demo: 'Explore Demo',
      },
      hero: {
        title: 'Better streets start with better information.',
        subtitle:
          'Report civic problems, track verified repairs, and discover where Pune needs attention before infrastructure fails.',
        primaryCta: 'Report an Issue',
        secondaryCta: 'Explore City Map',
        demoBadge: 'Demonstration dataset — fictional municipal records for Pune',
      },
      report: {
        step1: 'Capture',
        step2: 'Detect & Locate',
        step3: 'Review & Submit',
        submit: 'Submit Complaint',
        uploadHint: 'Drag and drop photos, capture from camera, or pick a demo sample image.',
        detectBtn: 'Analyze Photo',
        useGps: 'Use My GPS',
        voiceBtn: 'Describe by Voice',
        duplicateTitle: 'A similar issue has already been reported nearby.',
        supportExisting: 'Support existing issue',
        differentIssue: 'This is a different issue',
      },
      citizen: {
        greeting: 'Good day',
        activeSummary: 'Active complaints',
        nearbyTitle: 'Nearby reported issues',
        recentUpdates: 'Recent updates',
      },
    },
  },
  hi: {
    translation: {
      brand: 'सिविकसेंस',
      tagline: 'समस्या देखें। जोखिम का पूर्वानुमान करें। शहर सुधारें।',
      nav: {
        explore: 'नक्शा देखें',
        track: 'शिकायत ट्रैक करें',
        transparency: 'सार्वजनिक डैशबोर्ड',
        login: 'साइन इन',
        report: 'समस्या दर्ज करें',
        home: 'होम',
        map: 'नक्शा',
        myIssues: 'मेरी शिकायतें',
        profile: 'प्रोफ़ाइल',
        notifications: 'सूचनाएं',
        demo: 'डेमो देखें',
      },
      hero: {
        title: 'बेहतर सड़कें बेहतर जानकारी से शुरू होती हैं।',
        subtitle:
          'नागरिक समस्याओं की रिपोर्ट करें, मरम्मत ट्रैक करें और जानें कि पुणे में कहाँ तुरंत ध्यान देने की ज़रूरत है।',
        primaryCta: 'समस्या दर्ज करें',
        secondaryCta: 'शहर का नक्शा देखें',
        demoBadge: 'डेमो डेटासेट — पुणे के लिए काल्पनिक नगरपालिका रिकॉर्ड',
      },
      report: {
        step1: 'फ़ोटो लें',
        step2: 'पहचान व स्थान',
        step3: 'समीक्षा और सबमिट',
        submit: 'शिकायत दर्ज करें',
        uploadHint: 'फ़ोटो अपलोड करें, कैमरे से खींचें या डेमो नमूना चुनें।',
        detectBtn: 'फ़ोटो विश्लेषण करें',
        useGps: 'मेरा GPS उपयोग करें',
        voiceBtn: 'आवाज़ से बताएं',
        duplicateTitle: 'पास में पहले से एक समान समस्या दर्ज है।',
        supportExisting: 'मौजूदा शिकायत का समर्थन करें',
        differentIssue: 'यह अलग समस्या है',
      },
      citizen: {
        greeting: 'नमस्ते',
        activeSummary: 'सक्रिय शिकायतें',
        nearbyTitle: 'आस-पास की दर्ज समस्याएं',
        recentUpdates: 'ताज़ा अपडेट',
      },
    },
  },
  mr: {
    translation: {
      brand: 'सिव्हिकसेन्स',
      tagline: 'समस्या पहा. धोक्याचा अंदाज घ्या. शहर दुरुस्त करा.',
      nav: {
        explore: 'नकाशा पहा',
        track: 'तक्रार ट्रॅक करा',
        transparency: 'सार्वजनिक डॅशबोर्ड',
        login: 'लॉग इन',
        report: 'समस्या नोंदवा',
        home: 'मुख्यपृष्ठ',
        map: 'नकाशा',
        myIssues: 'माझ्या तक्रारी',
        profile: 'प्रोफाइल',
        notifications: 'सूचना',
        demo: 'डेमो पहा',
      },
      hero: {
        title: 'चांगले रस्ते चांगल्या माहितीपासून सुरू होतात.',
        subtitle:
          'नागरी समस्या नोंदवा, दुरुस्ती ट्रॅक करा आणि पुण्यात कुठे तातडीची गरज आहे हे पहा.',
        primaryCta: 'समस्या नोंदवा',
        secondaryCta: 'शहराचा नकाशा पहा',
        demoBadge: 'डेमो डेटासेट — पुण्यासाठी काल्पनिक महापालिका नोंदी',
      },
      report: {
        step1: 'फोटो घ्या',
        step2: 'ओळख आणि ठिकाण',
        step3: 'तपासा आणि सबमिट करा',
        submit: 'तक्रार नोंदवा',
        uploadHint: 'फोटो अपलोड करा, कॅमेऱ्याने काढा किंवा नमुना फोटो निवडा.',
        detectBtn: 'फोटो तपासा',
        useGps: 'माझे GPS वापरा',
        voiceBtn: 'बोलून वर्णन करा',
        duplicateTitle: 'जवळपास अशीच एक समस्या आधीच नोंदवली आहे.',
        supportExisting: 'विद्यमान तक्रारीला पाठिंबा द्या',
        differentIssue: 'ही वेगळी समस्या आहे',
      },
      citizen: {
        greeting: 'नमस्कार',
        activeSummary: 'सक्रिय तक्रारी',
        nearbyTitle: 'जवळपासच्या तक्रारी',
        recentUpdates: 'ताज्या घडामोडी',
      },
    },
  },
};

const savedLang = typeof window !== 'undefined' ? localStorage.getItem('civicsense_lang') || 'en' : 'en';

i18n.use(initReactI18next).init({
  resources,
  lng: savedLang,
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

export default i18n;
