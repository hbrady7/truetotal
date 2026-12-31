/**
 * A made-up hospital price list for synthetic bills. Descriptions imitate the
 * short, abbreviated style of hospital charge lists and are written by us,
 * not copied from any code set. Prices are invented.
 */
export type Category =
  | "er"
  | "lab"
  | "imaging"
  | "pharmacy"
  | "iv"
  | "supplies"
  | "surgery"
  | "anesthesia"
  | "recovery"
  | "room"
  | "therapy"
  | "cardio"
  | "ambulance"
  | "office"
  | "observation";

export type CatalogItem = {
  code?: string;
  codeType?: "cpt" | "hcpcs";
  revenueCode: string;
  category: Category;
  descriptions: string[];
  price: [number, number];
  units?: [number, number];
  /** True if the code may be billed with more than one unit a day. */
  multiUnit?: boolean;
};

export const CATALOG: CatalogItem[] = [
  // Emergency room visits
  { code: "99281", codeType: "cpt", revenueCode: "0450", category: "er", descriptions: ["ER VISIT LEVEL 1", "EMERGENCY DEPT VISIT LVL 1", "Emergency room visit, level 1"], price: [18000, 32000] },
  { code: "99282", codeType: "cpt", revenueCode: "0450", category: "er", descriptions: ["ER VISIT LEVEL 2", "EMERGENCY DEPT VISIT LVL 2", "Emergency room visit, level 2"], price: [32000, 62000] },
  { code: "99283", codeType: "cpt", revenueCode: "0450", category: "er", descriptions: ["ER VISIT LEVEL 3", "EMERGENCY DEPT VISIT LVL 3", "Emergency room visit, level 3"], price: [62000, 120000] },
  { code: "99284", codeType: "cpt", revenueCode: "0450", category: "er", descriptions: ["ER VISIT LEVEL 4", "EMERGENCY DEPT VISIT LVL 4", "Emergency room visit, level 4"], price: [120000, 240000] },
  { code: "99285", codeType: "cpt", revenueCode: "0450", category: "er", descriptions: ["ER VISIT LEVEL 5", "EMERGENCY DEPT VISIT LVL 5", "Emergency room visit, level 5"], price: [240000, 420000] },
  // Labs
  { code: "36415", codeType: "cpt", revenueCode: "0300", category: "lab", descriptions: ["VENIPUNCTURE", "BLOOD DRAW ROUTINE", "Routine blood draw"], price: [1500, 6500] },
  { code: "85025", codeType: "cpt", revenueCode: "0305", category: "lab", descriptions: ["CBC W AUTO DIFF", "CBC WITH DIFFERENTIAL", "Complete blood count w/ diff"], price: [4500, 24000] },
  { code: "85027", codeType: "cpt", revenueCode: "0305", category: "lab", descriptions: ["CBC AUTOMATED", "CBC NO DIFF"], price: [3500, 18000] },
  { code: "80053", codeType: "cpt", revenueCode: "0301", category: "lab", descriptions: ["COMPREHENSIVE METABOLIC PNL", "CMP", "Metabolic panel, comprehensive"], price: [9000, 52000] },
  { code: "80048", codeType: "cpt", revenueCode: "0301", category: "lab", descriptions: ["BASIC METABOLIC PANEL", "BMP"], price: [7000, 38000] },
  { code: "80061", codeType: "cpt", revenueCode: "0301", category: "lab", descriptions: ["LIPID PANEL", "LIPID PROFILE"], price: [6000, 30000] },
  { code: "84484", codeType: "cpt", revenueCode: "0301", category: "lab", descriptions: ["TROPONIN QUANT", "TROPONIN I"], price: [9000, 42000], multiUnit: true },
  { code: "83690", codeType: "cpt", revenueCode: "0301", category: "lab", descriptions: ["LIPASE", "LIPASE LEVEL"], price: [6000, 26000] },
  { code: "81001", codeType: "cpt", revenueCode: "0300", category: "lab", descriptions: ["URINALYSIS AUTO W SCOPE", "UA WITH MICRO"], price: [3000, 16000] },
  { code: "87086", codeType: "cpt", revenueCode: "0306", category: "lab", descriptions: ["URINE CULTURE QUANT", "CULTURE URINE"], price: [5000, 22000] },
  { code: "85610", codeType: "cpt", revenueCode: "0305", category: "lab", descriptions: ["PROTHROMBIN TIME", "PT/INR"], price: [3000, 15000] },
  { code: "85730", codeType: "cpt", revenueCode: "0305", category: "lab", descriptions: ["PTT", "THROMBOPLASTIN TIME PARTIAL"], price: [4000, 17000] },
  { code: "83880", codeType: "cpt", revenueCode: "0301", category: "lab", descriptions: ["BNP NATRIURETIC PEPTIDE", "BNP"], price: [12000, 46000] },
  { code: "84443", codeType: "cpt", revenueCode: "0301", category: "lab", descriptions: ["TSH", "THYROID STIM HORMONE"], price: [7000, 32000] },
  { code: "82947", codeType: "cpt", revenueCode: "0301", category: "lab", descriptions: ["GLUCOSE QUANT BLOOD", "GLUCOSE"], price: [2000, 9000], multiUnit: true },
  { code: "87635", codeType: "cpt", revenueCode: "0306", category: "lab", descriptions: ["SARS-COV-2 AMP PROBE", "COVID-19 PCR"], price: [10000, 30000] },
  { code: "87804", codeType: "cpt", revenueCode: "0306", category: "lab", descriptions: ["FLU ANTIGEN IA", "INFLUENZA RAPID TEST"], price: [5000, 18000], multiUnit: true },
  { code: "82803", codeType: "cpt", revenueCode: "0301", category: "lab", descriptions: ["BLOOD GASES ANY COMBO", "ARTERIAL BLOOD GAS"], price: [9000, 38000] },
  { code: "86900", codeType: "cpt", revenueCode: "0302", category: "lab", descriptions: ["BLOOD TYPING ABO", "ABO GROUPING"], price: [3000, 12000] },
  // Imaging
  { code: "71046", codeType: "cpt", revenueCode: "0324", category: "imaging", descriptions: ["XR CHEST 2 VIEWS", "CHEST X-RAY 2V", "X-ray chest, 2 views"], price: [18000, 72000] },
  { code: "71045", codeType: "cpt", revenueCode: "0324", category: "imaging", descriptions: ["XR CHEST 1 VIEW", "CHEST X-RAY 1V"], price: [14000, 52000] },
  { code: "73610", codeType: "cpt", revenueCode: "0320", category: "imaging", descriptions: ["XR ANKLE 3+ VIEWS", "ANKLE X-RAY COMPLETE"], price: [16000, 54000] },
  { code: "73030", codeType: "cpt", revenueCode: "0320", category: "imaging", descriptions: ["XR SHOULDER 2+ VIEWS", "SHOULDER X-RAY"], price: [16000, 52000] },
  { code: "70450", codeType: "cpt", revenueCode: "0350", category: "imaging", descriptions: ["CT HEAD W/O CONTRAST", "CT BRAIN NON-CONTRAST", "CT head without contrast"], price: [90000, 420000] },
  { code: "74177", codeType: "cpt", revenueCode: "0350", category: "imaging", descriptions: ["CT ABD & PELVIS W CONTRAST", "CT A/P WITH CONTRAST"], price: [180000, 720000] },
  { code: "74176", codeType: "cpt", revenueCode: "0350", category: "imaging", descriptions: ["CT ABD & PELVIS W/O CONTRAST", "CT A/P NO CONTRAST"], price: [150000, 600000] },
  { code: "71275", codeType: "cpt", revenueCode: "0350", category: "imaging", descriptions: ["CT ANGIO CHEST", "CTA CHEST W CONTRAST"], price: [200000, 700000] },
  { code: "72148", codeType: "cpt", revenueCode: "0610", category: "imaging", descriptions: ["MRI LUMBAR SPINE W/O CONTRAST", "MRI L-SPINE NON-CONTRAST"], price: [150000, 520000] },
  { code: "70553", codeType: "cpt", revenueCode: "0610", category: "imaging", descriptions: ["MRI BRAIN W/O & W CONTRAST", "MRI BRAIN WITH AND WITHOUT"], price: [250000, 800000] },
  { code: "76700", codeType: "cpt", revenueCode: "0402", category: "imaging", descriptions: ["US ABDOMEN COMPLETE", "ULTRASOUND ABDOMEN"], price: [40000, 160000] },
  { code: "76856", codeType: "cpt", revenueCode: "0402", category: "imaging", descriptions: ["US PELVIS COMPLETE", "ULTRASOUND PELVIC"], price: [35000, 140000] },
  { code: "Q9967", codeType: "hcpcs", revenueCode: "0636", category: "imaging", descriptions: ["LOCM CONTRAST 1ML", "CONTRAST AGENT PER ML"], price: [150, 900], units: [50, 120], multiUnit: true },
  // Cardio
  { code: "93005", codeType: "cpt", revenueCode: "0730", category: "cardio", descriptions: ["EKG TRACING ONLY", "ECG 12 LEAD TRACING"], price: [9000, 42000], multiUnit: true },
  { code: "93306", codeType: "cpt", revenueCode: "0483", category: "cardio", descriptions: ["ECHO TTE COMPLETE", "ECHOCARDIOGRAM COMPLETE"], price: [120000, 480000] },
  // IV and injections
  { code: "96374", codeType: "cpt", revenueCode: "0450", category: "iv", descriptions: ["IV PUSH INITIAL", "THER/DIAG IV PUSH INIT", "IV push, first drug"], price: [20000, 72000] },
  { code: "96375", codeType: "cpt", revenueCode: "0450", category: "iv", descriptions: ["IV PUSH EACH ADDL", "THER/DIAG IV PUSH ADDL", "IV push, each added drug"], price: [9000, 32000], multiUnit: true },
  { code: "96360", codeType: "cpt", revenueCode: "0260", category: "iv", descriptions: ["IV HYDRATION INITIAL HR", "HYDRATION IV INFUSION 1ST HR"], price: [25000, 82000] },
  { code: "96361", codeType: "cpt", revenueCode: "0260", category: "iv", descriptions: ["IV HYDRATION EA ADDL HR", "HYDRATION EACH ADD HOUR"], price: [8000, 26000], multiUnit: true },
  { code: "96372", codeType: "cpt", revenueCode: "0510", category: "iv", descriptions: ["INJECTION SC/IM", "THER INJ SUBQ/IM"], price: [6000, 22000], multiUnit: true },
  // Drugs (HCPCS J codes; units vary)
  { code: "J2405", codeType: "hcpcs", revenueCode: "0636", category: "pharmacy", descriptions: ["ONDANSETRON INJ 1MG", "ZOFRAN INJ PER 1 MG"], price: [600, 6500], units: [4, 8], multiUnit: true },
  { code: "J1885", codeType: "hcpcs", revenueCode: "0636", category: "pharmacy", descriptions: ["KETOROLAC INJ 15MG", "TORADOL INJ PER 15MG"], price: [800, 7500], units: [1, 2], multiUnit: true },
  { code: "J2270", codeType: "hcpcs", revenueCode: "0636", category: "pharmacy", descriptions: ["MORPHINE SULFATE INJ 10MG", "MORPHINE INJ UP TO 10MG"], price: [1500, 9500], units: [1, 2], multiUnit: true },
  { code: "J7030", codeType: "hcpcs", revenueCode: "0258", category: "pharmacy", descriptions: ["NS INFUSION 1000 ML", "SODIUM CHLORIDE 0.9% 1000ML", "Saline IV bag, 1000 mL"], price: [3000, 22000], units: [1, 2], multiUnit: true },
  { code: "J7050", codeType: "hcpcs", revenueCode: "0258", category: "pharmacy", descriptions: ["NS INFUSION 250 ML", "SALINE 0.9% 250ML"], price: [2000, 14000], multiUnit: true },
  { code: "J0696", codeType: "hcpcs", revenueCode: "0636", category: "pharmacy", descriptions: ["CEFTRIAXONE INJ 250MG", "ROCEPHIN PER 250MG"], price: [900, 8800], units: [1, 4], multiUnit: true },
  { code: "J1100", codeType: "hcpcs", revenueCode: "0636", category: "pharmacy", descriptions: ["DEXAMETHASONE INJ 1MG", "DECADRON PER 1MG"], price: [300, 3200], units: [4, 10], multiUnit: true },
  { code: "J3010", codeType: "hcpcs", revenueCode: "0636", category: "pharmacy", descriptions: ["FENTANYL CITRATE INJ 0.1MG", "FENTANYL PER 0.1 MG"], price: [900, 7800], units: [1, 3], multiUnit: true },
  { code: "J2250", codeType: "hcpcs", revenueCode: "0636", category: "pharmacy", descriptions: ["MIDAZOLAM INJ 1MG", "VERSED PER 1MG"], price: [500, 5200], units: [1, 4], multiUnit: true },
  { code: "J0131", codeType: "hcpcs", revenueCode: "0636", category: "pharmacy", descriptions: ["ACETAMINOPHEN INJ 10MG", "IV TYLENOL PER 10MG"], price: [150, 1800], units: [50, 100], multiUnit: true },
  { code: "J1170", codeType: "hcpcs", revenueCode: "0636", category: "pharmacy", descriptions: ["HYDROMORPHONE INJ 4MG", "DILAUDID UP TO 4MG"], price: [1200, 9000], multiUnit: true },
  // Pharmacy items without a HCPCS code (oral meds) and supplies
  { revenueCode: "0250", category: "pharmacy", descriptions: ["ACETAMINOPHEN 325MG TAB", "IBUPROFEN 600MG TAB", "ONDANSETRON 4MG ODT", "DOCUSATE 100MG CAP", "PANTOPRAZOLE 40MG TAB", "LIDOCAINE 1% 5ML VIAL"], price: [200, 6500], units: [1, 6], multiUnit: true },
  { revenueCode: "0270", category: "supplies", descriptions: ["IV START KIT", "SYRINGE 10ML", "GLOVES STERILE PR", "BANDAGE ELASTIC 4IN", "CATHETER IV 20G", "TELEMETRY ELECTRODES", "PULSE OX SENSOR", "SPLINT FIBERGLASS", "SUTURE NYLON 4-0"], price: [400, 18000], units: [1, 4], multiUnit: true },
  { revenueCode: "0272", category: "supplies", descriptions: ["STERILE SUPPLY TRAY", "SURGICAL PACK GENERAL", "DRAPE SURGICAL LARGE"], price: [5000, 48000] },
  // Outpatient surgery
  { code: "47562", codeType: "cpt", revenueCode: "0360", category: "surgery", descriptions: ["LAPAROSCOPIC CHOLECYSTECTOMY", "LAP CHOLE"], price: [800000, 2400000] },
  { code: "29881", codeType: "cpt", revenueCode: "0360", category: "surgery", descriptions: ["KNEE ARTHROSCOPY W MENISCECTOMY", "ARTHROSCOPY KNEE MENISCUS"], price: [600000, 1800000] },
  { code: "45380", codeType: "cpt", revenueCode: "0750", category: "surgery", descriptions: ["COLONOSCOPY W BIOPSY", "COLONOSCOPY WITH BX"], price: [250000, 900000] },
  { code: "43239", codeType: "cpt", revenueCode: "0750", category: "surgery", descriptions: ["UPPER GI ENDOSCOPY W BIOPSY", "EGD WITH BIOPSY"], price: [200000, 800000] },
  { code: "12002", codeType: "cpt", revenueCode: "0450", category: "surgery", descriptions: ["SIMPLE REPAIR WOUND 2.6-7.5CM", "LACERATION REPAIR SIMPLE"], price: [30000, 140000] },
  { code: "88305", codeType: "cpt", revenueCode: "0310", category: "surgery", descriptions: ["TISSUE EXAM BY PATHOLOGIST", "SURGICAL PATHOLOGY LEVEL IV"], price: [15000, 62000], multiUnit: true },
  { revenueCode: "0360", category: "surgery", descriptions: ["OR TIME FIRST 30 MIN", "OPERATING ROOM SVCS LEVEL 3", "OR MINOR EACH 15 MIN"], price: [180000, 640000] },
  { revenueCode: "0370", category: "anesthesia", descriptions: ["ANESTHESIA FIRST 30 MIN", "ANESTHESIA GENERAL BASE", "ANESTHESIA EA ADDL 15 MIN"], price: [60000, 260000], units: [1, 4], multiUnit: true },
  { revenueCode: "0710", category: "recovery", descriptions: ["RECOVERY ROOM FIRST HOUR", "PACU PHASE 1 FIRST HR", "RECOVERY EACH ADDL 30 MIN"], price: [50000, 180000], units: [1, 3], multiUnit: true },
  // Room and board (units are days)
  { revenueCode: "0120", category: "room", descriptions: ["ROOM & BOARD SEMI-PRIVATE", "SEMI PRIVATE ROOM", "MED/SURG ROOM SEMIPRIVATE"], price: [180000, 520000], multiUnit: true },
  { revenueCode: "0110", category: "room", descriptions: ["ROOM & BOARD PRIVATE", "PRIVATE ROOM MED/SURG"], price: [220000, 620000], multiUnit: true },
  { revenueCode: "0200", category: "room", descriptions: ["ICU ROOM & BOARD", "INTENSIVE CARE DAILY"], price: [450000, 1200000], multiUnit: true },
  { code: "G0378", codeType: "hcpcs", revenueCode: "0762", category: "observation", descriptions: ["OBSERVATION PER HOUR", "HOSPITAL OBSERVATION PER HR"], price: [3000, 16000], units: [8, 30], multiUnit: true },
  // Therapy
  { code: "97161", codeType: "cpt", revenueCode: "0424", category: "therapy", descriptions: ["PT EVAL LOW COMPLEX", "PHYSICAL THERAPY EVALUATION"], price: [18000, 52000] },
  { code: "97110", codeType: "cpt", revenueCode: "0420", category: "therapy", descriptions: ["THERAPEUTIC EXERCISE 15 MIN", "THER EXERCISE EA 15MIN"], price: [6000, 24000], units: [1, 4], multiUnit: true },
  { code: "97116", codeType: "cpt", revenueCode: "0420", category: "therapy", descriptions: ["GAIT TRAINING 15 MIN", "GAIT TRAINING EACH 15"], price: [6000, 22000], units: [1, 3], multiUnit: true },
  // Ambulance
  { code: "A0427", codeType: "hcpcs", revenueCode: "0540", category: "ambulance", descriptions: ["ALS1 EMERGENCY TRANSPORT", "AMBULANCE ALS LEVEL 1 EMERG"], price: [120000, 320000] },
  { code: "A0429", codeType: "hcpcs", revenueCode: "0540", category: "ambulance", descriptions: ["BLS EMERGENCY TRANSPORT", "AMBULANCE BLS EMERGENCY"], price: [90000, 240000] },
  { code: "A0425", codeType: "hcpcs", revenueCode: "0540", category: "ambulance", descriptions: ["GROUND MILEAGE PER MILE", "AMBULANCE MILEAGE PER STATUTE MILE"], price: [1500, 4500], units: [3, 28], multiUnit: true },
  // Physician office and professional services
  { code: "99213", codeType: "cpt", revenueCode: "0510", category: "office", descriptions: ["OFFICE VISIT EST LEVEL 3", "OFFICE/OUTPT VISIT EST LOW", "Office visit, established, level 3"], price: [12000, 26000] },
  { code: "99214", codeType: "cpt", revenueCode: "0510", category: "office", descriptions: ["OFFICE VISIT EST LEVEL 4", "OFFICE/OUTPT VISIT EST MOD", "Office visit, established, level 4"], price: [18000, 38000] },
  { code: "99204", codeType: "cpt", revenueCode: "0510", category: "office", descriptions: ["OFFICE VISIT NEW LEVEL 4", "NEW PATIENT VISIT MOD", "Office visit, new patient, level 4"], price: [26000, 52000] },
  { code: "99223", codeType: "cpt", revenueCode: "0510", category: "office", descriptions: ["INITIAL HOSPITAL CARE HIGH", "INIT HOSP CARE LEVEL 3"], price: [38000, 78000] },
  { code: "99232", codeType: "cpt", revenueCode: "0510", category: "office", descriptions: ["SUBSEQUENT HOSPITAL CARE MOD", "SUBSQ HOSP CARE LEVEL 2"], price: [16000, 34000] },
  { code: "99238", codeType: "cpt", revenueCode: "0510", category: "office", descriptions: ["HOSPITAL DISCHARGE DAY", "DISCHARGE DAY MGMT 30 MIN OR LESS"], price: [16000, 32000] },
  { code: "93010", codeType: "cpt", revenueCode: "0730", category: "office", descriptions: ["EKG INTERPRETATION ONLY", "ECG REPORT ONLY"], price: [3000, 9000] },
  { code: "20610", codeType: "cpt", revenueCode: "0510", category: "office", descriptions: ["JOINT INJECTION MAJOR", "ARTHROCENTESIS MAJOR JOINT"], price: [18000, 46000] },
  { code: "11042", codeType: "cpt", revenueCode: "0510", category: "office", descriptions: ["DEBRIDEMENT SUBCUT 20 SQ CM", "DEBRIDE SUBQ TISSUE"], price: [24000, 72000] },
];

export function byCategory(category: Category): CatalogItem[] {
  return CATALOG.filter((item) => item.category === category);
}
