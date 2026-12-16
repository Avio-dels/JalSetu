/**
 * Lightweight i18n — Hindi / Marathi / English
 * No external dependency needed. Just key-value maps.
 */

const translations = {
  en: {
    // App
    appTitle: "JalSetu-Rain Water Harvesting Assistant",
    appSubtitle: "Rooftop RWH Assessment · IS:15797 · CGWB · Multi-Block · WSE",

    // Steps
    step1: "Site & Rain",
    step2: "Roof Blocks",
    step3: "Demand",
    step4: "Subsurface",

    // Step 1
    district: "District",
    districtNote: "Auto-loads GW data from CGWB database",
    customGWDepth: "Groundwater Depth (m BGL)",
    customGWNote: "From CGWB report or field measurement",
    annualRainfall: "Annual Rainfall (mm)",
    rainfallNote: "IMD / Open-Meteo 30-yr district average",
    useMyLocation: "Use My Location",
    fetching: "Fetching…",
    groundSlope: "Ground Slope (%)",
    slopeNote0: "0–2% Flat",
    slopeNote1: "2–5% Gentle",
    slopeNote2: ">10% Steep",
    firstFlush: "First-Flush Loss (%)",
    firstFlushNote: "Recommended 10% — see References tab",
    dryMonths: "Dry Season (months)",
    dryMonthsNote: "For dry-period tank sizing — GoI RWH Manual",
    livePreview: "Live Preview",
    estAnnualRunoff: "Est. Annual Runoff",
    firstFlushDeducted: "First-flush deducted",

    // Step 2
    roofBlocks: "Roof Catchment Blocks",
    roofBlocksDesc: "Enter each roof section separately. Different wings or levels of a building can be added as separate blocks.",
    block: "Block",
    length: "Length (m)",
    width: "Width (m)",
    roofMaterial: "Roof Material",
    remove: "Remove",
    addBlock: "Add Roof Block",
    summary: "Summary",
    totalCatchment: "Total Catchment Area",
    weightedC: "Weighted Avg. C",
    estRunoff: "Est. Annual Runoff",

    // Step 3
    waterDemand: "Water Demand Assessment",
    buildingType: "Building Type",
    buildingTypeNote: "Sets default LPCD water demand per IS:1172",
    occupants: "Occupants / Population",
    customLPCD: "Custom LPCD (optional)",
    customLPCDNote: "Leave blank to use IS:1172 default",
    dailyDemand: "Daily Demand",
    annualDemand: "Annual Demand",
    supplyRatio: "Supply/Demand Ratio",
    sufficient: "Sufficient",
    partial: "Partial",
    insufficient: "Insufficient",

    // Step 4
    subsurface: "Subsurface Conditions",
    soilType: "Soil Type",
    soilNote: "Determines percolation rate and recharge viability",
    permeability: "Permeability Class",
    rechargeScore: "Recharge Score",
    recommended: "Recommended",

    // Results
    overview: "Overview",
    charts: "Charts",
    design: "Design",
    recharge: "Recharge",
    compliance: "Compliance",
    summaryTab: "Summary",
    references: "References",
    costTab: "Cost",
    diagramTab: "Diagram",

    // Results - Overview
    annualRunoff: "Annual Runoff",
    annualDemandLabel: "Annual Demand",
    waterSavingEff: "Water Saving Eff.",
    nonPotableCover: "Non-Potable Cover",
    recommendedTank: "Recommended Tank",
    catchmentArea: "Catchment Area",
    downpipeDia: "Downpipe Dia",
    gwDepth: "GW Depth",
    tankSizing: "Tank Sizing — Dual Method Comparison",
    ratioMethod: "Ratio Method",
    dryPeriodMethod: "Dry-Period Method",
    recommendedMax: "✓ Recommended (Max)",

    // Compliance
    complianceTitle: "IS:15797:2008 Compliance Check",
    compliant: "COMPLIANT",
    mostlyCompliant: "MOSTLY COMPLIANT",
    nonCompliant: "NON-COMPLIANT",

    // Buttons
    downloadPDF: "📄 Download PDF",
    exportJSON: "📥 Export JSON",
    copySummary: "📋 Copy Summary",
    viewReport: "📊 View Full Report",
    back: "← Back",
    next: "Next:",
    complete: "✓ Assessment Complete",

    // Cost
    costTitle: "Project Cost Estimation",
    subtotal: "Subtotal",
    contingency: "Contingency (10%)",
    gst: "GST (5%)",
    grandTotal: "Grand Total",
    perSqm: "Cost per m² catchment",
    perM3: "Cost per m³ tank",
    rates: "Maharashtra Schedule of Rates 2024-25",
  },

  hi: {
    appTitle: "जलसेतु — वर्षा जल संचयन सहायक",
    appSubtitle: "छत वर्षा जल संचयन मूल्यांकन · IS:15797 · CGWB",
    step1: "स्थल और वर्षा",
    step2: "छत ब्लॉक",
    step3: "मांग",
    step4: "भूजल",
    district: "जिला",
    districtNote: "CGWB डेटाबेस से स्वतः भूजल डेटा लोड होता है",
    annualRainfall: "वार्षिक वर्षा (मिमी)",
    rainfallNote: "IMD / Open-Meteo 30-वर्ष औसत",
    useMyLocation: "मेरा स्थान उपयोग करें",
    fetching: "प्राप्त हो रहा है…",
    groundSlope: "भूमि ढलान (%)",
    firstFlush: "प्रथम-फ्लश हानि (%)",
    dryMonths: "शुष्क मौसम (महीने)",
    livePreview: "लाइव पूर्वावलोकन",
    estAnnualRunoff: "अनुमानित वार्षिक बहाव",
    roofBlocks: "छत पकड़ ब्लॉक",
    block: "ब्लॉक",
    length: "लंबाई (मी)",
    width: "चौड़ाई (मी)",
    roofMaterial: "छत सामग्री",
    remove: "हटाएं",
    addBlock: "छत ब्लॉक जोड़ें",
    summary: "सारांश",
    totalCatchment: "कुल पकड़ क्षेत्र",
    waterDemand: "जल मांग मूल्यांकन",
    buildingType: "भवन प्रकार",
    occupants: "निवासी / जनसंख्या",
    dailyDemand: "दैनिक मांग",
    annualDemand: "वार्षिक मांग",
    subsurface: "उपसतह स्थितियां",
    soilType: "मिट्टी का प्रकार",
    overview: "अवलोकन",
    charts: "चार्ट",
    design: "डिज़ाइन",
    recharge: "पुनर्भरण",
    compliance: "अनुपालन",
    summaryTab: "सारांश",
    references: "संदर्भ",
    costTab: "लागत",
    diagramTab: "चित्र",
    downloadPDF: "📄 PDF डाउनलोड",
    exportJSON: "📥 JSON निर्यात",
    copySummary: "📋 सारांश कॉपी",
    viewReport: "📊 पूर्ण रिपोर्ट देखें",
    back: "← पीछे",
    next: "अगला:",
    complete: "✓ मूल्यांकन पूर्ण",
    annualRunoff: "वार्षिक बहाव",
    recommendedTank: "अनुशंसित टैंक",
    grandTotal: "कुल योग",
  },

  mr: {
    appTitle: "जलसेतु — पावसाचे पाणी साठवण चालू",
    appSubtitle: "छत पावसाचे पाणी साठवण मूल्यांकन · IS:15797 · CGWB",
    step1: "स्थळ आणि पाऊस",
    step2: "छत ब्लॉक",
    step3: "मागणी",
    step4: "भूजल",
    district: "जिल्हा",
    districtNote: "CGWB डेटाबेसमधून आपोआप भूजल डेटा लोड होतो",
    annualRainfall: "वार्षिक पाऊस (मिमी)",
    rainfallNote: "IMD / Open-Meteo 30-वर्ष सरासरी",
    useMyLocation: "माझे स्थान वापरा",
    fetching: "मिळत आहे…",
    groundSlope: "जमिनीचा उतार (%)",
    firstFlush: "पहिला-फ्लश तोटा (%)",
    dryMonths: "कोरडे हवामान (महिने)",
    livePreview: "लाइव्ह पूर्वावलोकन",
    estAnnualRunoff: "अंदाजे वार्षिक प्रवाह",
    roofBlocks: "छत पकड ब्लॉक",
    block: "ब्लॉक",
    length: "लांबी (मी)",
    width: "रुंदी (मी)",
    roofMaterial: "छत सामग्री",
    remove: "काढा",
    addBlock: "छत ब्लॉक जोडा",
    summary: "सारांश",
    totalCatchment: "एकूण पकड क्षेत्र",
    waterDemand: "पाणी मागणी मूल्यांकन",
    buildingType: "इमारत प्रकार",
    occupants: "राहीवासी / लोकसंख्या",
    dailyDemand: "दैनिक मागणी",
    annualDemand: "वार्षिक मागणी",
    subsurface: "उपसतह परिस्थिती",
    soilType: "मातीचा प्रकार",
    overview: "अवलोकन",
    charts: "चार्ट",
    design: "डिझाइन",
    recharge: "पुनर्भरण",
    compliance: "अनुपालन",
    summaryTab: "सारांश",
    references: "संदर्भ",
    costTab: "खर्च",
    diagramTab: "आकृती",
    downloadPDF: "📄 PDF डाउनलोड",
    exportJSON: "📥 JSON निर्यात",
    copySummary: "📋 सारांश कॉपी",
    viewReport: "📊 संपूर्ण अहवाल पहा",
    back: "← मागे",
    next: "पुढे:",
    complete: "✓ मूल्यांकन पूर्ण",
    annualRunoff: "वार्षिक प्रवाह",
    recommendedTank: "शिफारस केलेले टॅंक",
    grandTotal: "एकूण बेरीज",
  },
};

// Supported languages
export const LANGUAGES = {
  en: "English",
  hi: "हिन्दी",
  mr: "मराठी",
};

let currentLang = "en";
let langListeners = [];

export function setLanguage(lang) {
  if (translations[lang]) {
    currentLang = lang;
    localStorage.setItem("jalsetu_lang", lang);
    langListeners.forEach(fn => fn(lang));
  }
}

export function getLanguage() {
  return currentLang;
}

export function onLanguageChange(fn) {
  langListeners.push(fn);
  return () => { langListeners = langListeners.filter(f => f !== fn); };
}

/**
 * Get translation for a key. Supports nested keys with dot notation.
 * Falls back to English if key not found in current language.
 */
export function t(key) {
  const lang = translations[currentLang];
  const en = translations.en;
  return lang?.[key] ?? en?.[key] ?? key;
}

// Initialize from localStorage
try {
  const saved = localStorage.getItem("jalsetu_lang");
  if (saved && translations[saved]) currentLang = saved;
} catch {}
