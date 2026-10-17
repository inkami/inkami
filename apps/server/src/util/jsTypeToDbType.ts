export const jsTypeToDbType = (val: any): string => {
    if (typeof val === 'number') return 'number';
    if (typeof val === 'boolean') return 'boolean';
    if (typeof val === 'object') return 'json';
    return 'string';
};
