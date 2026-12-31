/**
 * Our own plain-English descriptions of billing codes. CPT descriptors belong
 * to the American Medical Association, so CPT codes get only a description of
 * their family (from the published code ranges) and level, written by us.
 * HCPCS Level II descriptions come from CMS (public) and are loaded with the
 * data; revenue code categories are also in our own words (the official
 * descriptions belong to the National Uniform Billing Committee).
 */

export type CodeKind = "cpt" | "cpt-category-iii" | "cpt-lab-pla" | "hcpcs" | "revenue" | "unknown";

export function codeKind(raw: string): CodeKind {
  const code = raw.trim().toUpperCase();
  if (/^\d{4}T$/.test(code)) return "cpt-category-iii";
  if (/^\d{4}U$/.test(code)) return "cpt-lab-pla";
  if (/^\d{5}$/.test(code)) return "cpt";
  if (/^\d{4}F$/.test(code)) return "cpt";
  if (/^[A-VX-Z]\d{4}$/.test(code)) return "hcpcs";
  if (/^0?\d{3}$/.test(code)) return "revenue";
  return "unknown";
}

type Range = [from: number, to: number, text: string];

/** Common CPT codes in plain words (our wording, not the AMA's). */
export const COMMON_CPT: Record<string, string> = {
  "36415": "Drawing blood from a vein (a routine blood draw)",
  "36416": "Drawing blood from a fingerstick or heelstick",
  "36556": "Placing a central IV line (age 5 or older)",
  "31500": "Emergency breathing tube placement",
  "43239": "Upper endoscopy (scope of the esophagus, stomach and upper intestine) with a biopsy",
  "43235": "Upper endoscopy (scope of the esophagus, stomach and upper intestine) to look",
  "45378": "Colonoscopy to look",
  "45380": "Colonoscopy with a biopsy",
  "45385": "Colonoscopy with removal of polyps",
  "47562": "Gallbladder removal through small incisions (laparoscopic)",
  "44970": "Appendix removal through small incisions (laparoscopic)",
  "27447": "Total knee replacement",
  "27130": "Total hip replacement",
  "29881": "Knee arthroscopy with cartilage (meniscus) trimming",
  "59400": "Routine care for a vaginal delivery, including care before and after",
  "59510": "Routine care for a cesarean delivery, including care before and after",
  "10060": "Draining a skin abscess, simple",
  "10061": "Draining a skin abscess, complicated",
  "80048": "Basic metabolic panel (a common group of blood chemistry tests)",
  "80053": "Comprehensive metabolic panel (a larger group of blood chemistry tests)",
  "80061": "Cholesterol panel (lipid panel)",
  "80069": "Kidney function panel",
  "80074": "Hepatitis panel",
  "80076": "Liver function panel",
  "80305": "Drug screen, simple test",
  "80306": "Drug screen, read by instrument",
  "80307": "Drug screen, by lab instrument chemistry",
  "81001": "Urine test with a microscope check, by machine",
  "81002": "Urine dipstick test, without a microscope",
  "81003": "Urine test by machine, without a microscope",
  "81025": "Urine pregnancy test",
  "82565": "Creatinine (kidney) blood test",
  "82803": "Blood gas test (oxygen, carbon dioxide and acidity)",
  "82947": "Blood sugar (glucose) test",
  "82962": "Blood sugar test with a home-type meter",
  "83036": "Hemoglobin A1c (average blood sugar) test",
  "83690": "Lipase (pancreas) blood test",
  "83880": "BNP (heart strain) blood test",
  "84132": "Potassium blood test",
  "84295": "Sodium blood test",
  "84443": "Thyroid stimulating hormone (TSH) test",
  "84484": "Troponin (heart muscle) blood test",
  "84703": "Pregnancy hormone (hCG) test",
  "85025": "Complete blood count (CBC) with white cell breakdown",
  "85027": "Complete blood count (CBC) without white cell breakdown",
  "85610": "Blood clotting time (PT/INR)",
  "85730": "Blood clotting time (PTT)",
  "86580": "Tuberculosis (TB) skin test",
  "86900": "Blood type (ABO)",
  "86901": "Blood type (Rh factor)",
  "87040": "Blood culture (checks for bacteria)",
  "87086": "Urine culture with a count of bacteria",
  "87635": "COVID-19 virus test by PCR",
  "87804": "Rapid flu test",
  "87880": "Rapid strep test",
  "93000": "Electrocardiogram (EKG) with a reading and report",
  "93005": "Electrocardiogram (EKG) tracing only",
  "93010": "Electrocardiogram (EKG) reading and report only",
  "93306": "Echocardiogram (heart ultrasound), complete, with Doppler",
  "94640": "Breathing treatment (inhaled medicine, such as a nebulizer)",
  "94760": "Blood oxygen check with a finger sensor, once",
  "94761": "Blood oxygen check with a finger sensor, several times",
  "95810": "Overnight sleep study in a lab",
  "96360": "IV fluids (hydration), first hour",
  "96361": "IV fluids (hydration), each extra hour",
  "96365": "IV infusion of a medicine, first hour",
  "96366": "IV infusion of a medicine, each extra hour",
  "96372": "Shot of medicine under the skin or into a muscle",
  "96374": "IV push of a medicine, first one",
  "96375": "IV push of a medicine, each additional different one",
  "97110": "Physical therapy exercises, per 15 minutes",
  "97116": "Walking (gait) training, per 15 minutes",
  "97140": "Hands-on (manual) therapy, per 15 minutes",
  "97161": "Physical therapy evaluation, low complexity",
  "97162": "Physical therapy evaluation, moderate complexity",
  "97163": "Physical therapy evaluation, high complexity",
  "97530": "Therapy activities, per 15 minutes",
  "70450": "CT scan of the head or brain, without contrast dye",
  "70551": "MRI of the brain, without contrast dye",
  "70553": "MRI of the brain, without and then with contrast dye",
  "71045": "Chest X-ray, 1 view",
  "71046": "Chest X-ray, 2 views",
  "71250": "CT scan of the chest, without contrast dye",
  "71260": "CT scan of the chest, with contrast dye",
  "71275": "CT angiogram of the chest (blood vessels)",
  "72125": "CT scan of the neck part of the spine, without contrast dye",
  "72148": "MRI of the lower back (lumbar spine), without contrast dye",
  "73030": "Shoulder X-ray, 2 or more views",
  "73110": "Wrist X-ray, 3 or more views",
  "73610": "Ankle X-ray, 3 or more views",
  "73630": "Foot X-ray, 3 or more views",
  "74176": "CT scan of the abdomen and pelvis, without contrast dye",
  "74177": "CT scan of the abdomen and pelvis, with contrast dye",
  "74178": "CT scan of the abdomen and pelvis, without and then with contrast dye",
  "76700": "Ultrasound of the abdomen, complete",
  "76705": "Ultrasound of the abdomen, limited",
  "76856": "Ultrasound of the pelvis",
  "76830": "Pelvic ultrasound through the vagina",
  "77067": "Screening mammogram of both breasts",
  "77080": "Bone density scan (DXA)",
};

/** Office, hospital and emergency visits, with their levels (the visit codes most bills use). */
function visitLevel(n: number): string | null {
  const between = (a: number, b: number) => n >= a && n <= b;
  if (between(99202, 99205)) return `Office or clinic visit, new patient, level ${n - 99201} of 4 (higher levels mean more complex care or more time)`;
  if (n === 99211) return "Office or clinic visit, established patient, level 1 of 5 (often a short visit with a nurse)";
  if (between(99212, 99215)) return `Office or clinic visit, established patient, level ${n - 99210} of 5`;
  if (between(99221, 99223)) return `First day of hospital care (inpatient or observation), level ${n - 99220} of 3`;
  if (between(99231, 99233)) return `Follow-up hospital day, level ${n - 99230} of 3`;
  if (between(99234, 99236)) return `Hospital admission and discharge on the same day, level ${n - 99233} of 3`;
  if (n === 99238) return "Hospital discharge day, 30 minutes or less";
  if (n === 99239) return "Hospital discharge day, more than 30 minutes";
  if (between(99242, 99245)) return `Office consultation, level ${n - 99241} of 4`;
  if (between(99252, 99255)) return `Hospital consultation, level ${n - 99251} of 4`;
  if (between(99281, 99285)) return `Emergency room visit, level ${n - 99280} of 5 (99285 is the highest)`;
  if (n === 99291) return "Critical care, first 30 to 74 minutes";
  if (n === 99292) return "Critical care, each additional 30 minutes";
  if (between(99304, 99310)) return "Nursing facility visit";
  if (between(99341, 99350)) return "Home visit";
  if (between(99381, 99387)) return "Preventive checkup, new patient (by age)";
  if (between(99391, 99397)) return "Preventive checkup, established patient (by age)";
  return null;
}

/** CPT families by code range, in our own words. The first match wins, so narrower ranges come first. */
export const CPT_FAMILIES: readonly Range[] = [
  // Anesthesia, by the body area operated on.
  [100, 222, "Anesthesia for a procedure on the head"],
  [300, 352, "Anesthesia for a procedure on the neck"],
  [400, 474, "Anesthesia for a procedure on the chest wall or shoulder"],
  [500, 580, "Anesthesia for a procedure inside the chest"],
  [600, 670, "Anesthesia for a procedure on the spine"],
  [700, 797, "Anesthesia for a procedure on the upper abdomen"],
  [800, 882, "Anesthesia for a procedure on the lower abdomen"],
  [902, 952, "Anesthesia for a procedure on the perineum"],
  [1112, 1173, "Anesthesia for a procedure on the pelvis or hip"],
  [1200, 1274, "Anesthesia for a procedure on the upper leg"],
  [1320, 1444, "Anesthesia for a procedure on the knee area"],
  [1462, 1522, "Anesthesia for a procedure on the lower leg, ankle or foot"],
  [1610, 1682, "Anesthesia for a procedure on the shoulder"],
  [1710, 1782, "Anesthesia for a procedure on the upper arm or elbow"],
  [1810, 1860, "Anesthesia for a procedure on the forearm, wrist or hand"],
  [1916, 1936, "Anesthesia for an imaging procedure"],
  [1951, 1953, "Anesthesia for burn care"],
  [1958, 1969, "Anesthesia for labor and delivery"],
  [1990, 1999, "Anesthesia, other"],
  // Surgery, by body system.
  [10004, 19499, "Procedure on the skin, nails or breast (for example, wound repair or drainage)"],
  [20100, 29999, "Procedure on the bones, joints or muscles (including splints and casts)"],
  [30000, 32999, "Procedure on the nose, throat, airway or lungs"],
  [33016, 37799, "Procedure on the heart or blood vessels"],
  [38100, 38999, "Procedure on the spleen, bone marrow or lymph nodes"],
  [39000, 39599, "Procedure in the center of the chest or on the diaphragm"],
  [40490, 49999, "Procedure on the digestive system (mouth to rectum, liver, gallbladder)"],
  [50010, 53899, "Procedure on the kidneys or urinary system"],
  [54000, 55899, "Procedure on the male reproductive organs"],
  [55920, 58999, "Procedure on the female reproductive organs"],
  [59000, 59899, "Pregnancy and delivery care"],
  [60000, 60699, "Procedure on the thyroid or other glands"],
  [61000, 64999, "Procedure on the brain, spine or nerves"],
  [65091, 68899, "Procedure on the eye"],
  [69000, 69979, "Procedure on the ear"],
  // Imaging.
  [70010, 70559, "Imaging of the head or neck (X-ray, CT or MRI)"],
  [71045, 71048, "Chest X-ray"],
  [71010, 71555, "Imaging of the chest (CT or MRI)"],
  [72020, 72295, "Imaging of the spine or pelvis (X-ray, CT or MRI)"],
  [73000, 73225, "Imaging of the arm, shoulder or hand (X-ray, CT or MRI)"],
  [73501, 73725, "Imaging of the leg, hip or foot (X-ray, CT or MRI)"],
  [74018, 74022, "X-ray of the abdomen"],
  [74150, 74178, "CT scan of the abdomen or pelvis"],
  [74181, 74190, "MRI of the abdomen"],
  [74210, 74363, "Imaging of the digestive system with contrast (barium studies)"],
  [74400, 74775, "Imaging of the urinary or reproductive system"],
  [75557, 75574, "Heart imaging (cardiac MRI or CT)"],
  [75600, 75989, "Imaging of blood vessels (angiography)"],
  [76000, 76499, "Other imaging (for example, fluoroscopy)"],
  [76506, 76999, "Ultrasound"],
  [77001, 77022, "Imaging to guide a procedure"],
  [77046, 77067, "Breast imaging (mammogram or breast MRI)"],
  [77071, 77086, "Bone and joint studies (including bone density)"],
  [77261, 77799, "Radiation therapy"],
  [78012, 79999, "Nuclear medicine scan or treatment"],
  // Lab and pathology.
  [80047, 80081, "Group of lab tests (a panel)"],
  [80143, 80377, "Drug level or drug screening test"],
  [80400, 80439, "Hormone stimulation test"],
  [81000, 81099, "Urine test"],
  [81105, 81479, "Genetic test"],
  [82009, 84999, "Blood or body fluid chemistry test"],
  [85002, 85999, "Blood count or blood clotting test"],
  [86000, 86849, "Immune system or antibody test"],
  [86850, 86999, "Blood bank test (blood type or crossmatch)"],
  [87003, 87999, "Test for an infection (culture or germ test)"],
  [88000, 88099, "Autopsy"],
  [88104, 88199, "Cell study (cytopathology)"],
  [88230, 88299, "Chromosome study"],
  [88300, 88399, "Tissue exam by a pathologist"],
  [88720, 88749, "Lab test done at the bedside"],
  [89049, 89398, "Other lab test"],
  // Medicine.
  [90281, 90399, "Immune globulin product"],
  [90460, 90474, "Giving a vaccine (the shot itself)"],
  [90476, 90759, "Vaccine (the medicine)"],
  [90785, 90899, "Mental health care"],
  [90935, 90999, "Dialysis"],
  [91010, 91299, "Digestive system test"],
  [92002, 92499, "Eye exam or eye test"],
  [92502, 92700, "Ear, nose, throat or hearing test"],
  [92920, 93799, "Heart test or procedure"],
  [93880, 93998, "Blood vessel ultrasound study"],
  [94002, 94799, "Breathing test or treatment"],
  [95004, 95199, "Allergy test or allergy shot"],
  [95700, 96020, "Nerve or brain test"],
  [96040, 96171, "Genetic counseling or behavior assessment"],
  [96360, 96379, "IV fluids, infusion or injection"],
  [96401, 96549, "Chemotherapy or other complex drug given"],
  [96900, 96999, "Skin treatment"],
  [97010, 97799, "Physical or occupational therapy"],
  [97802, 97804, "Nutrition therapy"],
  [98940, 98943, "Chiropractic treatment"],
  [99000, 99091, "Special services or reports"],
  [99100, 99140, "Anesthesia add-on for a special situation"],
  [99151, 99157, "Medicine to help you relax during a procedure (moderate sedation)"],
  [99170, 99199, "Other special service"],
  [99460, 99463, "Newborn care"],
  [99468, 99480, "Intensive care for a newborn or child"],
  [99202, 99499, "Visit or care management"],
];

const HCPCS_LETTERS: Record<string, string> = {
  A: "Ambulance service or medical supply",
  B: "Tube feeding or IV nutrition supply",
  C: "Hospital outpatient item or service (temporary Medicare code)",
  E: "Medical equipment (for example, a walker or wheelchair)",
  G: "Professional service or procedure (temporary Medicare code)",
  H: "Behavioral health service (often Medicaid)",
  J: "Drug given by injection or infusion, or other drug",
  K: "Medical equipment (temporary code)",
  L: "Brace, splint or artificial limb",
  M: "Quality measure",
  P: "Pathology or lab service",
  Q: "Temporary code (drugs, supplies or services)",
  R: "Diagnostic imaging service",
  S: "Temporary code used by private insurers",
  T: "State Medicaid code",
  U: "Temporary code (for example, lab tests)",
  V: "Vision or hearing service",
};

/** Revenue code categories (the first three digits), in our own words. */
const REVENUE: Record<string, string> = {
  "010": "All-inclusive daily rate",
  "011": "Room and board, private room",
  "012": "Room and board, semi-private room (2 beds)",
  "013": "Room and board, room with 3 or 4 beds",
  "014": "Room and board, deluxe private room",
  "015": "Room and board, ward",
  "016": "Room and board, other",
  "017": "Nursery (newborn care)",
  "018": "Leave of absence days",
  "019": "Subacute care",
  "020": "Intensive care unit (ICU)",
  "021": "Coronary (heart) care unit",
  "022": "Special charges",
  "023": "Extra nursing charge",
  "024": "All-inclusive ancillary services",
  "025": "Pharmacy (medicines)",
  "026": "IV therapy",
  "027": "Medical and surgical supplies",
  "028": "Cancer treatment (oncology)",
  "029": "Medical equipment",
  "030": "Laboratory",
  "031": "Pathology lab",
  "032": "X-ray and other diagnostic imaging",
  "033": "Radiation therapy and other therapeutic imaging",
  "034": "Nuclear medicine",
  "035": "CT scan",
  "036": "Operating room",
  "037": "Anesthesia",
  "038": "Blood and blood products",
  "039": "Blood storage and processing",
  "040": "Other imaging (for example, ultrasound or mammography)",
  "041": "Respiratory (breathing) services",
  "042": "Physical therapy",
  "043": "Occupational therapy",
  "044": "Speech therapy",
  "045": "Emergency room",
  "046": "Lung function tests",
  "047": "Hearing tests",
  "048": "Heart tests (cardiology)",
  "049": "Outpatient surgery",
  "050": "Outpatient services",
  "051": "Clinic",
  "052": "Free-standing clinic",
  "053": "Osteopathic services",
  "054": "Ambulance",
  "055": "Skilled nursing",
  "056": "Home health (medical social services)",
  "057": "Home health aide",
  "058": "Home health (other visits)",
  "059": "Home health (units of service)",
  "060": "Home health oxygen",
  "061": "MRI",
  "062": "Medical and surgical supplies (extension)",
  "063": "Drugs that need a specific code (pharmacy)",
  "064": "Home IV therapy",
  "065": "Hospice",
  "066": "Respite care",
  "067": "Outpatient special residence",
  "068": "Trauma team response",
  "069": "Pre-hospice and palliative care",
  "070": "Cast room",
  "071": "Recovery room",
  "072": "Labor and delivery room",
  "073": "EKG (heart tracing)",
  "074": "EEG (brain test)",
  "075": "Digestive procedures (for example, endoscopy)",
  "076": "Specialty services, including observation hours",
  "077": "Preventive care",
  "078": "Telehealth",
  "079": "Shock wave therapy (for example, for kidney stones)",
  "080": "Inpatient dialysis",
  "081": "Organ donation costs",
  "082": "Dialysis (hemodialysis, outpatient or home)",
  "083": "Dialysis (peritoneal, outpatient or home)",
  "084": "Dialysis (continuous ambulatory peritoneal)",
  "085": "Dialysis (continuous cycling peritoneal)",
  "088": "Other dialysis",
  "090": "Behavioral health treatment",
  "091": "Behavioral health services",
  "092": "Other diagnostic services",
  "093": "Medical rehabilitation day program",
  "094": "Other therapeutic services",
  "095": "Other therapeutic services (extension)",
  "096": "Professional fees",
  "097": "Professional fees (extension)",
  "098": "Professional fees (extension)",
  "099": "Patient convenience items",
  "100": "Behavioral health room and board",
  "210": "Alternative therapy",
  "310": "Adult day care",
};

export function revenueCategory(revenueCode: string): string | null {
  const digits = revenueCode.replace(/\D/g, "").padStart(4, "0");
  if (digits.length !== 4) return null;
  return REVENUE[digits.slice(0, 3)] ?? null;
}

/**
 * Our plain-English description of a code, without any CPT descriptor text.
 * HCPCS Level II codes get only their category here; pass CMS's own
 * description (from the HCPCS data) to show it instead.
 */
export function describeCode(raw: string, hcpcsDescription?: string): string | null {
  const code = raw.trim().toUpperCase();
  const kind = codeKind(code);
  if (kind === "revenue") return revenueCategory(code);
  if (kind === "hcpcs") return hcpcsDescription ?? HCPCS_LETTERS[code[0]!] ?? null;
  if (kind === "cpt-category-iii") return "New or experimental service (CPT Category III code)";
  if (kind === "cpt-lab-pla") return "Proprietary lab test (a test made by one lab)";
  if (kind !== "cpt") return null;
  if (/F$/.test(code)) return "Quality measure (tracking code, usually $0)";
  if (COMMON_CPT[code]) return COMMON_CPT[code]!;
  const n = Number(code);
  const visit = visitLevel(n);
  if (visit) return visit;
  for (const [from, to, text] of CPT_FAMILIES) if (n >= from && n <= to) return text;
  return null;
}
