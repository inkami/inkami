import { Square, SquareDashed, Undo } from 'lucide-react';
import { FC, useState, useRef, useEffect } from 'react';
import { HexColorInput, HexColorPicker } from 'react-colorful';

interface ColorInputProps {
    value: string;
    onChange: (value: string) => void;
    onBlur?: () => void;
    className?: string;
    disabled?: boolean;
    resetColor?: string;
    allowTransparent?: boolean;
}

const ColorInput: FC<ColorInputProps> = ({
    value,
    onChange,
    className,
    disabled,
    onBlur,
    resetColor,
    allowTransparent = false,
}) => {
    const [isPickerOpen, setIsPickerOpen] = useState(false);
    const pickerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (pickerRef.current && !pickerRef.current.contains(event.target as Node)) {
                setIsPickerOpen(false);
            }
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setIsPickerOpen(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleKeyDown);

        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, []);

    return (
        <div
            className={`relative flex items-center gap-2 border border-input rounded-md settings-card-bg px-3 py-1.5 ${className}`}
            ref={pickerRef}
        >
            <button
                type="button"
                onClick={() => setIsPickerOpen(!isPickerOpen)}
                disabled={disabled}
            >
                <div
                    className="h-5 w-5 rounded border-border border-1"
                    style={{ backgroundColor: value }}
                />
            </button>

            {value === 'transparent' && allowTransparent ? (
                <input
                    type="text"
                    value={value}
                    onChange={(e) => onChange(e.currentTarget.value)}
                    onBlur={onBlur}
                    className="input min-w-1 max-w-24 border-none font-mono bg-transparent p-0"
                    disabled={true}
                />
            ) : (
                <HexColorInput
                    className="input min-w-1 max-w-16 border-none font-mono"
                    color={value}
                    onChange={onChange}
                    onBlur={onBlur}
                />
            )}

            {allowTransparent && value !== 'transparent' && (
                <button
                    type="button"
                    onClick={() => onChange('transparent')}
                    className="btn-icon-ghost"
                    disabled={disabled}
                    title="Set to transparent"
                >
                    <SquareDashed />
                </button>
            )}

            {allowTransparent && value === 'transparent' && (
                <button
                    type="button"
                    onClick={() => onChange(resetColor ?? '#ffffff')}
                    className="btn-icon-ghost"
                    disabled={disabled}
                    title="Set to solid color"
                >
                    <Square />
                </button>
            )}

            {resetColor && (
                <button
                    type="button"
                    onClick={() => onChange(resetColor)}
                    className="btn-icon-ghost"
                    disabled={disabled}
                    title="Reset color"
                >
                    <Undo />
                </button>
            )}

            {isPickerOpen && (
                <div className="absolute z-10 top-full mt-2">
                    <HexColorPicker color={value} onChange={onChange} />
                </div>
            )}
        </div>
    );
};

export default ColorInput;
