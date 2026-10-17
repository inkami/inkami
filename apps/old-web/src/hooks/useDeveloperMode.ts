import { useState, useEffect } from 'react';

const LOCAL_STORAGE_KEY = 'developerMode';

function useDeveloperMode() {
    const [isDevMode, setIsDevMode] = useState(() => {
        try {
            const storedValue = localStorage.getItem(LOCAL_STORAGE_KEY);
            return storedValue ? JSON.parse(storedValue) : false;
        } catch (error) {
            console.error('Failed to load developer mode from localStorage:', error);
            return false;
        }
    });

    useEffect(() => {
        try {
            localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(isDevMode));
        } catch (error) {
            console.error('Failed to save developer mode to localStorage:', error);
        }
    }, [isDevMode]);

    const toggleDevMode = () => setIsDevMode((prev: boolean) => !prev);

    return [isDevMode, toggleDevMode, setIsDevMode] as const;
}

export default useDeveloperMode;
