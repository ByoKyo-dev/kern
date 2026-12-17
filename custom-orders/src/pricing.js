// KERN custom order pricing. This is the source of truth: the page shows the
// same numbers, but the app always recalculates the total itself, so a
// changed price in the browser can never reach a draft order.

export const SHAPES = ['Die-cut', 'Kiss-cut', 'Circle'];
export const SIZES = ['2 in', '3 in', '4 in'];
export const QUANTITIES = ['20', '50', '100', '250', '500', '1000'];
export const FINISHES = ['Gloss', 'Matte'];

// Total price in dollars for a pack of stickers, by size and quantity.
export const PRICES = {
  '2 in': { 20: 50, 50: 85, 100: 115, 250: 195, 500: 290, 1000: 450 },
  '3 in': { 20: 70, 50: 110, 100: 155, 250: 275, 500: 425, 1000: 680 },
  '4 in': { 20: 90, 50: 140, 100: 205, 250: 375, 500: 600, 1000: 980 },
};

// Pre-mask (transfer tape), per decal, die-cut only.
export const PREMASK_EACH = { '2 in': 0.1, '3 in': 0.15, '4 in': 0.25 };

/**
 * Check the options a customer picked and work out the price.
 * Returns { ok: true, quote } or { ok: false, error }.
 */
export function quote({ shape, size, qty, finish, premask }) {
  if (!SHAPES.includes(shape)) return { ok: false, error: 'Pick a shape.' };
  if (!SIZES.includes(size)) return { ok: false, error: 'Pick a size.' };
  if (!QUANTITIES.includes(String(qty))) return { ok: false, error: 'Pick a quantity.' };
  if (!FINISHES.includes(finish)) return { ok: false, error: 'Pick a finish.' };

  const count = Number(qty);
  const stickers = PRICES[size][count];
  // Pre-mask only applies to die-cut decals, whatever the browser sent.
  const withPremask = premask === true && shape === 'Die-cut';
  const premaskTotal = withPremask ? Math.round(PREMASK_EACH[size] * count * 100) / 100 : 0;
  const total = Math.round((stickers + premaskTotal) * 100) / 100;

  return {
    ok: true,
    quote: { shape, size, qty: count, finish, premask: withPremask, stickers, premaskEach: withPremask ? PREMASK_EACH[size] : 0, premaskTotal, total },
  };
}

export const money = (n) => '$' + Number(n).toFixed(2);
