import { updateJob, weightedProgress } from '../jobs.js';

export function createFullScanReporter(id: number) {
    return {
        onEnumerated: (totalManga: number) => {
            updateJob(id, {
                totalManga: totalManga,
                scannedManga: 0,
                phase: 'enumerating',
            });
            const p = weightedProgress({ enumerating: 1 });
            updateJob(id, { progress: p });
        },
        onScanStep: (scannedManga: number, totalManga: number, scannedChapters: number) => {
            const p = weightedProgress({
                enumerating: 1,
                scanning: totalManga ? scannedManga / totalManga : 0,
            });
            updateJob(id, {
                phase: 'scanning',
                scannedManga,
                totalManga,
                scannedChapters,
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
            updateJob(id, { phase: 'writing', savedChapters: saved, progress: p });
        },
        onRenameEnumerated: (total: number) => {
            updateJob(id, {
                phase: 'renaming',
                totalChaptersToRename: total,
                renamedChapters: 0,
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
                renamedChapters: done,
                totalChaptersToRename: total,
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
                totalChaptersToRename: total,
                renamedChapters: 0,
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
                renamedChapters: done,
                totalChaptersToRename: total,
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

export function createMangaScanReporter(id: number) {
    return {
        onConversionEnumerated: (total: number) => {
            updateJob(id, {
                phase: 'converting',
                totalChaptersToRename: total,
                renamedChapters: 0,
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
                renamedChapters: done,
                totalChaptersToRename: total,
                progress: p,
            });
        },
        onRenameEnumerated: (total: number) => {
            updateJob(id, {
                phase: 'renaming',
                totalChaptersToRename: total,
                renamedChapters: 0,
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
                renamedChapters: done,
                totalChaptersToRename: total,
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
                savedChapters: saved,
                totalChapters: total,
                progress: p,
            });
        },
    };
}
