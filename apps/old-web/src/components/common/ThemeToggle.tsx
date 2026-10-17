import { Moon, Sun, SunMoon } from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';

const ThemeToggle = () => {
    const { theme, setTheme } = useTheme();

    const next = () =>
        setTheme(theme === 'system' ? 'dark' : theme === 'dark' ? 'light' : 'system');

    return (
        <button onClick={next} className="btn-icon-ghost" title={`Theme: ${theme}`}>
            <span>{theme === 'system' ? <SunMoon /> : theme === 'dark' ? <Moon /> : <Sun />}</span>
        </button>
    );
};

export default ThemeToggle;
