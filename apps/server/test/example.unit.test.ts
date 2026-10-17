import { describe, it, expect } from 'vitest';

function add(a: number, b: number) {
    return a + b;
}

describe('example unit test', () => {
    it('adds numbers', () => {
        expect(add(1, 2)).toBe(3);
    });
});
