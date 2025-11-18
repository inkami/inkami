/**
 * Attempts to parse chapter and optional volume number from a filename.
 *
 * @param name - The name of the file or folder.
 * @return An object containing chapterNumber and optional volumeNumber and standaloneVolume flag.
 */
export function parseNumbersFromChapterFileName(name: string): {
    chapterNumber: number;
    volumeNumber?: number;
    standaloneVolume?: boolean;
} {
    const baseName = name.replace(/\.(zip|rar|cbz|cbr)$/i, '').trim();

    let volumeNumber: number | undefined;
    let chapterNumber: number = NaN;
    let standaloneVolume: boolean = false;

    const combinedMatch = baseName.match(
        /(?:v|vol|volume)\.?\s*(\d+)\D{0,3}(?:c|ch|chapter)\.?\s*(\d+(?:\.\d+)?)/i
    );
    if (combinedMatch) {
        volumeNumber = parseInt(combinedMatch[1], 10);
        chapterNumber = parseFloat(combinedMatch[2]);
        return { chapterNumber, volumeNumber, standaloneVolume };
    }

    const volMatch = baseName.match(/(?:v|vol|volume)\.?\s*(\d+)/i);
    if (volMatch) volumeNumber = parseInt(volMatch[1], 10);

    const chMatch = baseName.match(/(?:ch|chapter)\D*(\d+(?:\.\d+)?)/i);

    if (chMatch) {
        chapterNumber = parseFloat(chMatch[1]);
    } else if (volumeNumber !== undefined) {
        chapterNumber = volumeNumber;
        standaloneVolume = true;
    } else {
        const parenNumMatch = baseName.match(/(\d+(?:\.\d+)?)\s*\(/);
        if (parenNumMatch) {
            chapterNumber = parseFloat(parenNumMatch[1]);
        } else {
            const numMatch = baseName.match(/(\d+(?:\.\d+)?)$/);
            if (numMatch) chapterNumber = parseFloat(numMatch[1]);
        }
    }

    return { chapterNumber, volumeNumber, standaloneVolume };
}
