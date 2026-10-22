import { updateJob, weightedProgress } from '../jobs.js';

export function createFullScanReporter(id: number) {
    return {
        onEnumerated: (totalSeries: number) => {
            updateJob(id, {
                totalSeries: totalSeries,
                scannedSeries: 0,
                phase: 'enumerating',
            });
            const p = weightedProgress({ enumerating: 1 });
            updateJob(id, { progress: p });
        },
        onScanStep: (scannedSeries: number, totalSeries: number, scannedBooks: number) => {
            const p = weightedProgress({
                enumerating: 1,
                scanning: totalSeries ? scannedSeries / totalSeries : 0,
            });
            updateJob(id, {
                phase: 'scanning',
                scannedSeries,
                totalSeries,
                scannedBooks,
                progress: p,
            });
        },
        onMetadataStep: (done: number, total: number) => {
            const p = weightedProgress({
                enumerating: 1,
                scanning: 1,
                metadata: total ? done / total : 0,
            });
            updateJob(id, { phase: 'metadata', fetchedMetadata: done, progress: p });
        },
        onWriteStep: (saved: number, total: number) => {
            const p = weightedProgress({
                enumerating: 1,
                scanning: 1,
                metadata: 1,
                writing: total ? saved / total : 0,
            });
            updateJob(id, { phase: 'writing', savedBooks: saved, progress: p });
        },
        onRenameEnumerated: (total: number) => {
            updateJob(id, {
                phase: 'renaming',
                totalBooksToRename: total,
                renamedBooks: 0,
            });
            const p = weightedProgress({
                enumerating: 1,
                scanning: 1, // scanning completed already
                renaming: total ? 0 : 1,
            });
            updateJob(id, { progress: p });
        },
        onRenameStep: (done: number, total: number) => {
            updateJob(id, {
                phase: 'renaming',
                renamedBooks: done,
                totalBooksToRename: total,
            });
            const p = weightedProgress({
                enumerating: 1,
                scanning: 1,
                renaming: total ? done / total : 1,
            });
            updateJob(id, { progress: p });
        },
        onConversionEnumerated: (total: number) => {
            updateJob(id, {
                phase: 'converting',
                totalBooksToRename: total,
                renamedBooks: 0,
            });
            const p = weightedProgress({
                enumerating: 1,
                scanning: 1, // scanning completed already
                converting: total ? 0 : 1,
            });
            updateJob(id, { progress: p });
        },
        onConversionStep: (done: number, total: number) => {
            updateJob(id, {
                phase: 'converting',
                renamedBooks: done,
                totalBooksToRename: total,
            });
            const p = weightedProgress({
                enumerating: 1,
                scanning: 1,
                converting: total ? done / total : 1,
            });
            updateJob(id, { progress: p });
        },
    };
}

export function createSeriesScanReporter(id: number) {
    return {
        onConversionEnumerated: (total: number) => {
            updateJob(id, {
                phase: 'converting',
                totalBooksToRename: total,
                renamedBooks: 0,
            });
        },
        onConversionStep: (done: number, total: number) => {
            const p = weightedProgress({
                enumerating: 1,
                scanning: 1,
                converting: total ? done / total : 1,
            });
            updateJob(id, {
                phase: 'converting',
                renamedBooks: done,
                totalBooksToRename: total,
                progress: p,
            });
        },
        onRenameEnumerated: (total: number) => {
            updateJob(id, {
                phase: 'renaming',
                totalBooksToRename: total,
                renamedBooks: 0,
            });
        },
        onRenameStep: (done: number, total: number) => {
            const p = weightedProgress({
                enumerating: 1,
                scanning: 1,
                converting: 1,
                renaming: total ? done / total : 1,
            });
            updateJob(id, {
                phase: 'renaming',
                renamedBooks: done,
                totalBooksToRename: total,
                progress: p,
            });
        },
        onWriteStep: (saved: number, total: number) => {
            const p = weightedProgress({
                enumerating: 1,
                scanning: 1,
                converting: 1,
                renaming: 1,
                writing: total ? saved / total : 0,
            });
            updateJob(id, {
                phase: 'writing',
                savedBooks: saved,
                totalBooks: total,
                progress: p,
            });
        },
    };
}
