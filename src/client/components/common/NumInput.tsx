import { Minus, Plus } from 'lucide-react';

interface NumInputProps {
    id: string;
    value: number;
    onChange: (value: number) => void;
    onBlur?: () => void;
    min?: number;
    max?: number;
    step?: number;
    className?: string;
    disabled?: boolean;
}

const roundToStep = (val: number, step = 1) => {
    const precision = step.toString().split('.')[1]?.length || 0;
    return Number(val.toFixed(precision));
};

const NumInput = ({
    id,
    value,
    onChange,
    min,
    max,
    step,
    className,
    disabled,
    onBlur,
}: NumInputProps) => {
    return (
        <div
            className={`flex items-center ${className} border border-input rounded-md overflow-hidden settings-card-bg min-w-fit`}
        >
            <button
                className="btn-icon-secondary bg-transparent"
                onClick={() => onChange(roundToStep(Math.max(min ?? 1, value - (step ?? 1)), step))}
                disabled={disabled}
            >
                <Minus />
            </button>
            <input
                id={id}
                type="number"
                value={value}
                onChange={(e) => onChange(roundToStep(Number(e.currentTarget.value), step))}
                onBlur={onBlur}
                min={min}
                max={max}
                step={step}
                className="h-10 px-2 bg-transparent text-center outline-none disabled:cursor-not-allowed disabled:opacity-50 w-16"
                disabled={disabled}
                style={{
                    MozAppearance: 'textfield',
                }}
            />
            <button
                className="btn-icon-secondary bg-transparent"
                onClick={() =>
                    onChange(roundToStep(Math.min(max ?? Infinity, value + (step ?? 1)), step))
                }
                disabled={disabled}
            >
                <Plus />
            </button>
            <style>{`
                input[type='number']::-webkit-inner-spin-button,
                input[type='number']::-webkit-outer-spin-button {
                    -webkit-appearance: none;
                    margin: 0;
                }
            `}</style>
        </div>
    );
};

export default NumInput;
