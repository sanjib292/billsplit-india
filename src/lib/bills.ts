export type BillItem = {
  id: string;
  name: string;
  qty: number;
  unitPaise: number;
  /** The printed amount for the line, for bills where it is not quantity times rate to the paisa. */
  linePaise?: number;
};

/** A line under the food: service charge, tax, or the till's round off (which can be negative). */
export type Charge = {
  label: string;
  paise: number;
};

export type Bill = {
  id: string;
  restaurant: string;
  occasion: string;
  printed: string;
  items: readonly BillItem[];
  charges: readonly Charge[];
  totalPaise: number;
  /** Friends at the table, besides the person who paid. */
  friends: readonly string[];
  tipPaise: number;
  /** Set on a bill read from the payer's own photo. The samples do not have it. */
  scanId?: string;
};

export function lineTotal(item: BillItem): number {
  return item.linePaise ?? item.qty * item.unitPaise;
}

/**
 * Sample bills from made up restaurants, so a first visit works with no photo.
 * The arithmetic is real: 5% GST as CGST and SGST, then a round off to the whole rupee.
 */
export const sampleBills: readonly Bill[] = [
  {
    id: "tiffin",
    restaurant: "Filter & Ghee Tiffin Room",
    occasion: "Breakfast for 3",
    printed: "Table 4, 26 Dec 2026, 9:18 am",
    items: [
      { id: "masala-dosa", name: "Masala Dosa", qty: 2, unitPaise: 12000 },
      { id: "podi-idli", name: "Ghee Podi Idli", qty: 1, unitPaise: 11000 },
      { id: "medu-vada", name: "Medu Vada", qty: 1, unitPaise: 8000 },
      { id: "rava-kesari", name: "Rava Kesari", qty: 1, unitPaise: 7000 },
      { id: "filter-coffee", name: "Filter Coffee", qty: 3, unitPaise: 4500 },
    ],
    charges: [
      { label: "CGST 2.5%", paise: 1588 },
      { label: "SGST 2.5%", paise: 1588 },
      { label: "Round off", paise: 24 },
    ],
    totalPaise: 66700,
    friends: ["Asha", "Kabir"],
    tipPaise: 0,
  },
  {
    id: "dhaba",
    restaurant: "Chaar Chammach Dhaba",
    occasion: "Dinner for 4",
    printed: "Table 11, 27 Dec 2026, 9:42 pm",
    items: [
      { id: "paneer-tikka", name: "Paneer Tikka", qty: 1, unitPaise: 34000 },
      { id: "butter-chicken", name: "Butter Chicken", qty: 1, unitPaise: 46000 },
      { id: "dal-makhani", name: "Dal Makhani", qty: 1, unitPaise: 32000 },
      { id: "butter-naan", name: "Butter Naan", qty: 6, unitPaise: 5500 },
      { id: "jeera-rice", name: "Jeera Rice", qty: 1, unitPaise: 21000 },
      { id: "boondi-raita", name: "Boondi Raita", qty: 1, unitPaise: 11000 },
      { id: "sweet-lassi", name: "Sweet Lassi", qty: 2, unitPaise: 9000 },
      { id: "masala-chaas", name: "Masala Chaas", qty: 1, unitPaise: 6000 },
      { id: "gulab-jamun", name: "Gulab Jamun", qty: 1, unitPaise: 16000 },
    ],
    charges: [
      { label: "CGST 2.5%", paise: 5425 },
      { label: "SGST 2.5%", paise: 5425 },
      { label: "Round off", paise: 50 },
    ],
    totalPaise: 227900,
    friends: ["Meera", "Farhan", "Joseph"],
    tipPaise: 10000,
  },
  {
    id: "office",
    restaurant: "Sattrah Masala Canteen",
    occasion: "Office lunch for 6",
    printed: "Table 2, 24 Dec 2026, 1:35 pm",
    items: [
      { id: "chilli-paneer", name: "Chilli Paneer", qty: 1, unitPaise: 32000 },
      { id: "hakka-noodles", name: "Veg Hakka Noodles", qty: 1, unitPaise: 26000 },
      { id: "chicken-biryani", name: "Chicken Biryani", qty: 2, unitPaise: 38000 },
      { id: "veg-biryani", name: "Veg Biryani", qty: 1, unitPaise: 31000 },
      { id: "mirchi-salan", name: "Mirchi ka Salan", qty: 1, unitPaise: 14000 },
      { id: "tandoori-roti", name: "Tandoori Roti", qty: 5, unitPaise: 3500 },
      { id: "masala-papad", name: "Masala Papad", qty: 2, unitPaise: 6500 },
      { id: "lime-soda", name: "Fresh Lime Soda", qty: 4, unitPaise: 9000 },
      { id: "kulfi-falooda", name: "Kulfi Falooda", qty: 3, unitPaise: 15000 },
    ],
    charges: [
      { label: "Service charge 10%", paise: 29050 },
      { label: "CGST 2.5%", paise: 7989 },
      { label: "SGST 2.5%", paise: 7989 },
      { label: "Round off", paise: -28 },
    ],
    totalPaise: 335500,
    friends: ["Priya", "Arjun", "Zoya", "Gurpreet", "Tenzin"],
    tipPaise: 0,
  },
];

export function findBill(id: string): Bill | undefined {
  return sampleBills.find((bill) => bill.id === id);
}
