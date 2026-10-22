import type { SeriesWithBookCounts } from './SeriesAttributes.js';

export interface ReadingListDBAttributes {
    series_id: string;
    user_id: number;
    addedAt: Date;
}

export interface ReadingListSeriesAttributes extends SeriesWithBookCounts {
    addedAt: Date;
}
