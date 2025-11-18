import { describe, it, expect } from 'vitest';
import { parseNumbersFromChapterFileName } from '../src/server/services/scans/chapterNumberParser';

describe('parseNumbersFromChapterFileName', () => {
    it('parses chapter before parentheses (example from user)', () => {
        const name = 'SSS-Class Revival Hunter 133 (2025) (Digital) (1r0n).cbz';
        const res = parseNumbersFromChapterFileName(name);
        expect(res.chapterNumber).toBe(133);
        expect(res.volumeNumber).toBeUndefined();
        expect(res.standaloneVolume).toBeFalsy();
    });

    it('parses combined volume and chapter', () => {
        const name = 'Series Vol.2 Ch.5.cbz';
        const res = parseNumbersFromChapterFileName(name);
        expect(res.volumeNumber).toBe(2);
        expect(res.chapterNumber).toBe(5);
    });

    it('parses decimal chapter numbers', () => {
        const name = 'Some Manga chapter 12.5.rar';
        const res = parseNumbersFromChapterFileName(name);
        expect(res.chapterNumber).toBe(12.5);
    });

    it('treats standalone volume as chapter when no chapter present', () => {
        const name = 'Title Vol 10.cbz';
        const res = parseNumbersFromChapterFileName(name);
        expect(res.volumeNumber).toBe(10);
        expect(res.chapterNumber).toBe(10);
        expect(res.standaloneVolume).toBeTruthy();
    });

    it('parses trailing numeric token', () => {
        const name = 'My Manga - 005.cbz';
        const res = parseNumbersFromChapterFileName(name);
        expect(res.chapterNumber).toBe(5);
    });

    it('returns NaN when no numbers present', () => {
        const name = 'NoNumbersHere.cbz';
        const res = parseNumbersFromChapterFileName(name);
        expect(Number.isNaN(res.chapterNumber)).toBe(true);
    });

    it('parses Chainsaw Man with leading zeros in chapter', () => {
        const name = 'Chainsaw Man - Ch012 - Bloody Good Chainsaw.cbz';
        const res = parseNumbersFromChapterFileName(name);
        expect(res.chapterNumber).toBe(12);
        expect(res.volumeNumber).toBeUndefined();
    });

    it('parses Solo Leveling with volume and chapter', () => {
        const name = 'Solo Leveling - Vol03 Ch21.cbz';
        const res = parseNumbersFromChapterFileName(name);
        expect(res.volumeNumber).toBe(3);
        expect(res.chapterNumber).toBe(21);
    });

    it('parses Attack on Titan with v01 c003 format', () => {
        const name = 'Attack on Titan v01 c003.cbz';
        const res = parseNumbersFromChapterFileName(name);
        expect(res.volumeNumber).toBe(1);
        expect(res.chapterNumber).toBe(3);
    });

    it('parses Jujutsu Kaisen trailing padded number', () => {
        const name = 'Jujutsu Kaisen 0001.cbz';
        const res = parseNumbersFromChapterFileName(name);
        expect(res.chapterNumber).toBe(1);
    });

    it('parses Fullmetal Alchemist with year in parentheses and volume+chapter', () => {
        const name = 'Fullmetal Alchemist (2001) - Vol05 - Ch22 - Created Human.cbz';
        const res = parseNumbersFromChapterFileName(name);
        expect(res.volumeNumber).toBe(5);
        expect(res.chapterNumber).toBe(22);
    });
});
