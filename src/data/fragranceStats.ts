export interface AccordItem {
  name: string;
  weight: number;
  color: string;
  textColor: string;
}

export interface FragranceProfile {
  brand: string;
  perfumeName: string;
  accords: AccordItem[];
  pyramid: {
    top: string;
    heart: string;
    base: string;
  };
  metrics: {
    longevity: { rating: string; score: number };
    sillage: { rating: string; score: number };
    season: string;
    dayNight: string;
    rating: number;
    reviewsCount: number;
  };
}
