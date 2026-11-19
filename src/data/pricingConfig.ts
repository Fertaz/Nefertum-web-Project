export interface PricingRule {
  defaultMarkup: number;
  rounding: number;
  sizeMarkups?: Record<string, number>;
  tieredMarkups?: Array<{ maxCost: number; markup: number }>;
}

export const pricingConfig = {
  expressions: {
    defaultMarkup: 0.50,
    sizeMarkups: {
      '6ml': 0.55,
      '30ml': 0.50,
      '50ml': 0.50,
      '100ml': 0.45
    },
    rounding: 10,
    wholesaleMarkup: 0.15
  },
  atelier: {
    defaultMarkup: 0.50,
    sizeMarkups: {
      '6ml': 0.55,
      '30ml': 0.50,
      '50ml': 0.50,
      '100ml': 0.45
    },
    rounding: 10,
    wholesaleMarkup: 0.15,
    customBlendSurcharge: 250
  },
  curated: {
    defaultMarkup: 0.15,
    tieredMarkups: [
      { maxCost: 3999, markup: 0.18 },
      { maxCost: 10000, markup: 0.15 },
      { maxCost: Infinity, markup: 0.12 }
    ],
    rounding: 50,
    decant: {
      size5ml: { multiplier: 1.25, atomizerFee: 100 },
      size10ml: { multiplier: 1.20, atomizerFee: 150 }
    }
  }
};
