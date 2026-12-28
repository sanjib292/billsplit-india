import { lineTotal, type Bill, type Charge } from "./bills";

export type ShareLine = {
  itemId: string;
  name: string;
  sharedBy: number;
  paise: number;
};

export type Share = {
  personId: string;
  lines: ShareLine[];
  foodPaise: number;
  charges: Charge[];
  tipPaise: number;
  totalPaise: number;
};

export type Split = {
  /** Same order as the people passed in. */
  shares: Share[];
  /** Items nobody has claimed yet, and what they come to with their tax and tip. */
  unclaimed: { itemIds: string[]; totalPaise: number };
  totalPaise: number;
};

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

/**
 * Splits whole paise by weight so the parts always add up to the whole.
 *
 * Everyone gets their exact part rounded down. The few paise left over go to whoever has lost the
 * most to rounding, counting `lost` from earlier splits of the same bill, so odd paise go round
 * the table instead of landing on one person. On a tie the earliest person takes it, and the
 * payer is always first.
 */
export function allocate(
  paise: number,
  weights: readonly number[],
  lost: readonly number[] = weights.map(() => 0),
): number[] {
  if (!Number.isSafeInteger(paise)) throw new RangeError(`Expected whole paise, got ${paise}`);
  if (weights.length === 0) throw new RangeError("Nobody to split between");
  if (weights.some((weight) => !Number.isSafeInteger(weight) || weight < 0)) {
    throw new RangeError("Weights must be whole numbers, zero or more");
  }

  const totalWeight = weights.reduce((total, weight) => total + BigInt(weight), BigInt(0));
  if (totalWeight === BigInt(0)) {
    return allocate(
      paise,
      weights.map(() => 1),
      lost,
    );
  }

  const parts = weights.map((weight, index) => {
    const exact = BigInt(paise) * BigInt(weight);
    let remainder = exact % totalWeight;
    if (remainder < 0) remainder += totalWeight; // Round down, also for a negative round off.
    const fraction = Number(remainder) / Number(totalWeight);
    return {
      index,
      weight,
      paise: Number((exact - remainder) / totalWeight),
      // Millionths of a paisa, so tiny floating point noise cannot break a tie.
      owed: Math.round((lost[index] + fraction) * 1e6),
    };
  });

  const leftover = paise - sum(parts.map((part) => part.paise));
  parts
    .filter((part) => part.weight > 0)
    .sort((a, b) => b.owed - a.owed || a.index - b.index)
    .slice(0, leftover)
    .forEach((part) => {
      part.paise += 1;
    });

  return parts.map((part) => part.paise);
}

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
const lcm = (a: number, b: number) => (a / gcd(a, b)) * b;

/**
 * Works out what each person owes.
 *
 * Shared items are split evenly between the people on them. Every charge and the tip are then
 * split in proportion to each person's food. Each step adds up exactly, so the shares do too, and
 * people who had the same things end up at most one paisa apart.
 */
export function splitBill(
  bill: Pick<Bill, "items" | "charges">,
  personIds: readonly string[],
  assignments: Readonly<Record<string, readonly string[]>>,
  tipPaise: number,
): Split {
  const lines = personIds.map((): ShareLine[] => []);
  const claimed = bill.items.map((item) => ({
    item,
    sharers: personIds.map((id) => Boolean(assignments[item.id]?.includes(id))),
  }));
  const countSharers = (sharers: readonly boolean[]) => sharers.filter(Boolean).length;
  const unclaimedItems = claimed.filter(({ sharers }) => countSharers(sharers) === 0);

  // Exact food per person as whole numbers: paise times a multiple every sharer count divides.
  const scale = claimed.map(({ sharers }) => countSharers(sharers) || 1).reduce(lcm, 1);
  const exactFood = personIds.map((_, index) =>
    sum(
      claimed
        .filter(({ sharers }) => sharers[index])
        .map(({ item, sharers }) => lineTotal(item) * (scale / countSharers(sharers))),
    ),
  );
  // Unclaimed food holds its own tax and tip, so running totals are right before the bill is done.
  const byFood =
    unclaimedItems.length > 0
      ? [...exactFood, sum(unclaimedItems.map(({ item }) => lineTotal(item))) * scale]
      : exactFood;

  // How much each person has lost to rounding so far, in paise. Below zero means they paid extra.
  const lost = byFood.map(() => 0);
  function share(paise: number, weights: readonly number[]): number[] {
    const parts = allocate(paise, weights, lost);
    const total = sum(weights);
    weights.forEach((weight, index) => {
      const exact = total === 0 ? paise / weights.length : paise * (weight / total);
      lost[index] += exact - parts[index];
    });
    return parts;
  }

  for (const { item, sharers } of claimed) {
    const sharedBy = countSharers(sharers);
    if (sharedBy === 0) continue;
    const parts = share(
      lineTotal(item),
      byFood.map((_, index) => (sharers[index] ? 1 : 0)),
    );
    sharers.forEach((had, index) => {
      if (had)
        lines[index].push({ itemId: item.id, name: item.name, sharedBy, paise: parts[index] });
    });
  }
  const food = lines.map((own) => sum(own.map((line) => line.paise)));
  const chargeParts = bill.charges.map((charge) => share(charge.paise, byFood));
  const tipParts = share(tipPaise, byFood);

  const shares = personIds.map((personId, index) => {
    const charges = bill.charges.map((charge, row) => ({
      label: charge.label,
      paise: chargeParts[row][index],
    }));
    return {
      personId,
      lines: lines[index],
      foodPaise: food[index],
      charges,
      tipPaise: tipParts[index],
      totalPaise: food[index] + sum(charges.map((charge) => charge.paise)) + tipParts[index],
    };
  });

  const totalPaise =
    sum(bill.items.map(lineTotal)) + sum(bill.charges.map((charge) => charge.paise)) + tipPaise;

  return {
    shares,
    unclaimed: {
      itemIds: unclaimedItems.map(({ item }) => item.id),
      totalPaise: totalPaise - sum(shares.map((share) => share.totalPaise)),
    },
    totalPaise,
  };
}
