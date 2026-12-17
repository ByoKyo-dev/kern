// KERN custom order site — settings. Edit these, nothing else needed.
window.KERN = {
  // Where requests are emailed. After FormSubmit sends you its confirmation
  // email, you can swap your address for the random code it gives you, e.g.
  // 'https://formsubmit.co/1a2b3c4d5e6f…', so your email isn't in the page.
  formEndpoint: 'https://formsubmit.co/ethanmccullough01@gmail.com',

  // The "Back to the shop" link.
  storeUrl: 'https://i4cx-hzg9vi-y3.myshopify.com',

  // Price of a whole pack, in dollars, by size and quantity.
  prices: {
    '2 in': { 20: 50, 50: 85, 100: 115, 250: 195, 500: 290, 1000: 450 },
    '3 in': { 20: 70, 50: 110, 100: 155, 250: 275, 500: 425, 1000: 680 },
    '4 in': { 20: 90, 50: 140, 100: 205, 250: 375, 500: 600, 1000: 980 },
  },

  // Pre-mask, per decal (die-cut only).
  premask: { '2 in': 0.10, '3 in': 0.15, '4 in': 0.25 },

  // Biggest art file the form service accepts.
  maxFileMB: 10,
};
