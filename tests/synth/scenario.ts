/**
 * Builds a realistic, entirely fictional medical encounter and its bill:
 * provider, patient, dates, line items and totals. The truth recorded here is
 * what the reader should find on the printed bill.
 */
import { addDays, type IsoDate } from "../../src/lib/dates";
import { byCategory, type CatalogItem, type Category } from "./catalog";
import { Rng } from "./random";

export type EncounterType =
  | "er_visit"
  | "outpatient_surgery"
  | "inpatient_stay"
  | "imaging"
  | "lab_only"
  | "physician"
  | "ambulance";

export type TruthLine = {
  date: IsoDate;
  revenueCode?: string;
  code?: string;
  codeType?: "cpt" | "hcpcs";
  modifiers: string[];
  description: string;
  units: number;
  unitPriceCents: number;
  amountCents: number;
  kind: "charge" | "payment" | "adjustment";
  category: Category | "payment";
  insurancePaidCents?: number;
  adjustmentCents?: number;
  patientBalanceCents?: number;
};

export type SeededError = {
  rule: string;
  /** Indexes into `lines`. */
  lineIndexes: number[];
  note: string;
};

export type Scenario = {
  id: string;
  seed: number;
  encounter: EncounterType;
  provider: { name: string; address: string[]; phone: string };
  patient: { name: string; address: string[]; dob: IsoDate };
  accountNumber: string;
  statementDate: IsoDate;
  dueDate: IsoDate;
  admissionDate?: IsoDate;
  dischargeDate?: IsoDate;
  serviceFrom: IsoDate;
  serviceTo: IsoDate;
  insurance?: { name: string; memberId: string };
  lines: TruthLine[];
  totals: {
    chargesCents: number;
    insurancePaymentsCents: number;
    adjustmentsCents: number;
    patientPaymentsCents: number;
    amountDueCents: number;
  };
  seededErrors: SeededError[];
};

const PLACE_A = ["Cedar", "Maple", "Harbor", "Stone", "Willow", "Granite", "Elm", "Lake", "Pine", "Aspen", "Copper", "Juniper", "Meadow", "Silver", "Hollow", "Bright", "North", "West", "Clear", "Fair"];
const PLACE_B = ["brook", " Hollow", " Ridge", " Point", " Valley", "field", " Springs", "view", " Crossing", "wood", " Bend", " Heights", " Haven", "stead"];
const KIND = ["Medical Center", "General Hospital", "Regional Hospital", "Community Hospital", "Health", "Medical Group", "Imaging Center", "Clinical Laboratory", "Surgery Center", "Ambulance Service", "Physicians Group"];
const STREETS = ["Main St", "Oak Ave", "Hospital Dr", "Medical Pkwy", "Center Blvd", "River Rd", "Park Ln", "Health Way", "Commerce St", "Lincoln Ave"];
const CITIES = ["Springfield", "Fairview", "Riverton", "Lakeside", "Georgetown", "Franklin", "Clinton", "Madison", "Arlington", "Salem", "Ashland", "Dover"];
const STATES = ["OH", "TX", "PA", "GA", "NC", "MI", "IL", "AZ", "TN", "WA", "CO", "MN", "NY", "FL", "CA", "VA"];
const FIRST = ["Jordan", "Casey", "Taylor", "Morgan", "Riley", "Avery", "Quinn", "Jamie", "Alex", "Sam", "Drew", "Robin", "Kendall", "Reese", "Rowan", "Skyler"];
const LAST = ["Sample", "Example", "Doe", "Testcase", "Placeholder", "Fakename", "Mockley", "Demoson", "Pretend", "Notreal"];
const INSURERS = ["Example Health Plan", "Sample Mutual Insurance", "Placeholder Blue Plan", "Demo Care HMO", "Fictional Choice PPO", "Medicare", "Sample Medicaid Plan"];

const ENCOUNTER_PROVIDER: Record<EncounterType, string[]> = {
  er_visit: ["Medical Center", "General Hospital", "Regional Hospital", "Community Hospital"],
  outpatient_surgery: ["Surgery Center", "Medical Center", "General Hospital"],
  inpatient_stay: ["Medical Center", "General Hospital", "Regional Hospital", "Community Hospital"],
  imaging: ["Imaging Center", "Medical Center"],
  lab_only: ["Clinical Laboratory", "Medical Center"],
  physician: ["Medical Group", "Physicians Group", "Health"],
  ambulance: ["Ambulance Service"],
};

function providerName(rng: Rng, encounter: EncounterType): string {
  const kind = rng.pick(ENCOUNTER_PROVIDER[encounter] ?? KIND);
  return `${rng.pick(PLACE_A)}${rng.pick(PLACE_B)} ${kind}`;
}

function address(rng: Rng): string[] {
  return [`${rng.int(100, 9899)} ${rng.pick(STREETS)}`, `${rng.pick(CITIES)}, ${rng.pick(STATES)} ${rng.digits(5)}`];
}

function chargeLine(rng: Rng, item: CatalogItem, date: IsoDate, unitsOverride?: number): TruthLine {
  const units = unitsOverride ?? (item.units ? rng.int(item.units[0], item.units[1]) : 1);
  const unitPrice = rng.price(item.price[0], item.price[1]);
  return {
    date,
    revenueCode: item.revenueCode,
    code: item.code,
    codeType: item.codeType,
    modifiers: [],
    description: rng.pick(item.descriptions),
    units,
    unitPriceCents: unitPrice,
    amountCents: unitPrice * units,
    kind: "charge",
    category: item.category,
  };
}

function some(rng: Rng, category: Category, min: number, max: number): CatalogItem[] {
  const pool = rng.shuffle(byCategory(category));
  return pool.slice(0, Math.min(pool.length, rng.int(min, max)));
}

function baseDate(rng: Rng): IsoDate {
  // Service dates between January 2025 and November 2026.
  return addDays("2025-01-02", rng.int(0, 690));
}

export function buildScenario(seed: number, forced?: { encounter?: EncounterType }): Scenario {
  const rng = new Rng(seed);
  const encounter =
    forced?.encounter ??
    rng.pickWeighted<EncounterType>([
      ["er_visit", 30],
      ["inpatient_stay", 16],
      ["outpatient_surgery", 14],
      ["imaging", 10],
      ["lab_only", 10],
      ["physician", 12],
      ["ambulance", 8],
    ]);
  const start = baseDate(rng);
  const lines: TruthLine[] = [];
  let admissionDate: IsoDate | undefined;
  let dischargeDate: IsoDate | undefined;
  let end = start;

  switch (encounter) {
    case "er_visit": {
      const level = rng.pickWeighted<string>([["99283", 3], ["99284", 5], ["99285", 3], ["99282", 1]]);
      const visit = byCategory("er").find((i) => i.code === level)!;
      lines.push(chargeLine(rng, visit, start));
      const labs = some(rng, "lab", 2, 6);
      if (!labs.some((l) => l.code === "36415")) labs.unshift(byCategory("lab").find((l) => l.code === "36415")!);
      for (const lab of labs) lines.push(chargeLine(rng, lab, start));
      for (const item of some(rng, "imaging", 0, 2).filter((i) => i.code !== "Q9967")) lines.push(chargeLine(rng, item, start));
      if (rng.chance(0.7)) {
        lines.push(chargeLine(rng, byCategory("iv").find((i) => i.code === "96374")!, start));
        for (const drug of some(rng, "pharmacy", 1, 3)) lines.push(chargeLine(rng, drug, start));
      }
      if (rng.chance(0.4)) lines.push(chargeLine(rng, byCategory("cardio")[0]!, start));
      for (const supply of some(rng, "supplies", 0, 2)) lines.push(chargeLine(rng, supply, start));
      break;
    }
    case "outpatient_surgery": {
      const procedure = rng.pick(byCategory("surgery").filter((i) => i.code && i.code !== "88305" && i.code !== "12002"));
      lines.push(chargeLine(rng, byCategory("lab").find((l) => l.code === "85025")!, start));
      lines.push(chargeLine(rng, procedure, start));
      lines.push(chargeLine(rng, byCategory("surgery").find((i) => !i.code)!, start));
      lines.push(chargeLine(rng, byCategory("anesthesia")[0]!, start));
      lines.push(chargeLine(rng, byCategory("recovery")[0]!, start));
      if (rng.chance(0.6)) lines.push(chargeLine(rng, byCategory("surgery").find((i) => i.code === "88305")!, start));
      for (const drug of some(rng, "pharmacy", 2, 4)) lines.push(chargeLine(rng, drug, start));
      for (const supply of some(rng, "supplies", 1, 3)) lines.push(chargeLine(rng, supply, start));
      break;
    }
    case "inpatient_stay": {
      const nights = rng.int(2, 6);
      admissionDate = start;
      dischargeDate = addDays(start, nights);
      end = dischargeDate;
      const room = rng.pick(byCategory("room"));
      if (rng.chance(0.5)) {
        // One room line covering every night.
        lines.push(chargeLine(rng, room, start, nights));
      } else {
        const price = rng.price(room.price[0], room.price[1]);
        const description = rng.pick(room.descriptions);
        for (let night = 0; night < nights; night += 1) {
          lines.push({ ...chargeLine(rng, room, addDays(start, night), 1), unitPriceCents: price, amountCents: price, description });
        }
      }
      for (let day = 0; day <= nights; day += 1) {
        const date = addDays(start, day);
        for (const lab of some(rng, "lab", 1, 3)) lines.push(chargeLine(rng, lab, date));
        if (day < nights) for (const drug of some(rng, "pharmacy", 1, 3)) lines.push(chargeLine(rng, drug, date));
      }
      for (const item of some(rng, "imaging", 1, 2).filter((i) => i.code !== "Q9967")) lines.push(chargeLine(rng, item, addDays(start, rng.int(0, nights))));
      if (rng.chance(0.5)) {
        for (const therapy of some(rng, "therapy", 1, 2)) lines.push(chargeLine(rng, therapy, addDays(start, rng.int(1, nights))));
      }
      for (const supply of some(rng, "supplies", 1, 3)) lines.push(chargeLine(rng, supply, addDays(start, rng.int(0, nights))));
      break;
    }
    case "imaging": {
      const studies = some(rng, "imaging", 1, 2).filter((i) => i.code !== "Q9967");
      for (const study of studies.length ? studies : [byCategory("imaging")[0]!]) lines.push(chargeLine(rng, study, start));
      if (rng.chance(0.5)) lines.push(chargeLine(rng, byCategory("imaging").find((i) => i.code === "Q9967")!, start));
      break;
    }
    case "lab_only": {
      lines.push(chargeLine(rng, byCategory("lab").find((l) => l.code === "36415")!, start));
      for (const lab of some(rng, "lab", 3, 7).filter((l) => l.code !== "36415")) lines.push(chargeLine(rng, lab, start));
      break;
    }
    case "physician": {
      const visits = rng.int(1, 3);
      let date = start;
      for (let v = 0; v < visits; v += 1) {
        const office = rng.pick(byCategory("office"));
        lines.push(chargeLine(rng, office, date));
        if (rng.chance(0.3)) lines.push(chargeLine(rng, rng.pick(byCategory("office")), date));
        end = date;
        date = addDays(date, rng.int(7, 40));
      }
      break;
    }
    case "ambulance": {
      lines.push(chargeLine(rng, rng.pick(byCategory("ambulance").filter((i) => i.code !== "A0425")), start));
      lines.push(chargeLine(rng, byCategory("ambulance").find((i) => i.code === "A0425")!, start));
      break;
    }
  }

  // Professional and hospital bills list charges by date, then by revenue code.
  lines.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.revenueCode ?? "").localeCompare(b.revenueCode ?? "")));

  const charges = lines.reduce((sum, l) => sum + l.amountCents, 0);
  const insured = rng.chance(0.72);
  let insurancePayments = 0;
  let adjustments = 0;
  if (insured) {
    insurancePayments = Math.round((charges * rng.int(25, 60)) / 100);
    adjustments = Math.round((charges * rng.int(10, 40)) / 100);
    if (insurancePayments + adjustments > charges) adjustments = Math.max(0, charges - insurancePayments - rng.int(0, Math.min(50000, charges)));
  } else if (rng.chance(0.5)) {
    adjustments = Math.round((charges * rng.int(10, 40)) / 100);
  }
  const remaining = charges - insurancePayments - adjustments;
  const patientPayments = remaining > 5000 && rng.chance(0.25) ? Math.round(remaining * rng.int(5, 30) / 100) : 0;
  const amountDue = remaining - patientPayments;

  if (encounter === "physician") {
    // Professional statements show insurance and adjustments on each line.
    let insLeft = insurancePayments;
    let adjLeft = adjustments;
    lines.forEach((line, index) => {
      const last = index === lines.length - 1;
      const share = line.amountCents / charges;
      const ins = last ? insLeft : Math.round(insurancePayments * share);
      const adj = last ? adjLeft : Math.round(adjustments * share);
      insLeft -= ins;
      adjLeft -= adj;
      line.insurancePaidCents = -ins;
      line.adjustmentCents = -adj;
      line.patientBalanceCents = line.amountCents - ins - adj;
    });
  }

  const serviceFrom = lines[0]?.date ?? start;
  const serviceTo = lines.reduce((max, l) => (l.date > max ? l.date : max), serviceFrom);
  const statementDate = addDays(end > serviceTo ? end : serviceTo, rng.int(12, 45));
  const firstName = rng.pick(FIRST);
  const lastName = rng.pick(LAST);

  return {
    id: `synth-${seed}`,
    seed,
    encounter,
    provider: { name: providerName(rng, encounter), address: address(rng), phone: `(${rng.int(200, 989)}) 555-0${rng.digits(3)}` },
    patient: { name: `${firstName} ${lastName}`, address: address(rng), dob: addDays("1950-01-01", rng.int(0, 20000)) },
    accountNumber: `${rng.pick(["", "A", "HB", "PT", "ACC"])}${rng.digits(rng.int(6, 10))}`,
    statementDate,
    dueDate: addDays(statementDate, rng.pick([21, 25, 30])),
    admissionDate,
    dischargeDate,
    serviceFrom,
    serviceTo,
    insurance: insured ? { name: rng.pick(INSURERS), memberId: `${rng.pick(["XKP", "MBR", "ZQH", "EX"])}${rng.digits(9)}` } : undefined,
    lines,
    totals: {
      chargesCents: charges,
      insurancePaymentsCents: -insurancePayments,
      adjustmentsCents: -adjustments,
      patientPaymentsCents: -patientPayments,
      amountDueCents: amountDue,
    },
    seededErrors: [],
  };
}
