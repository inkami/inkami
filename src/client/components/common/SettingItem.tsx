import { Check, CheckIcon, Info, LoaderCircle } from 'lucide-react';
import { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import NumInput from './NumInput';
import ColorInput from './ColorInput';

export type SaveState = 'idle' | 'saving' | 'success' | 'error';

interface BaseSettingProps {
    label: string;
    description?: ReactNode;
    infoLink?: string;
    status?: SaveState;
    className?: string;
}

interface ToggleSettingProps extends BaseSettingProps {
    type: 'toggle';
    value: boolean;
    onChange: (value: boolean) => void;
    id?: string;
}

interface NumberSettingProps extends BaseSettingProps {
    type: 'number';
    value: number;
    onChange: (value: number) => void;
    onBlur?: () => void;
    min?: number;
    max?: number;
    step?: number;
    id?: string;
}

interface ColorSettingProps extends BaseSettingProps {
    type: 'color';
    value: string;
    onChange: (value: string) => void;
    allowTransparent?: boolean;
}

interface ButtonSettingProps extends BaseSettingProps {
    type: 'button';
    buttonText: string;
    buttonVariant?: 'default' | 'destructive' | 'secondary';
    onClick: () => void;
    disabled?: boolean;
    icon?: ReactNode;
    successText?: string;
    loadingText?: string;
}

interface LinkSettingProps extends BaseSettingProps {
    type: 'link';
    href: string;
    download?: string;
    linkText: string;
    icon?: ReactNode;
}

export type SettingItemProps =
    | ToggleSettingProps
    | NumberSettingProps
    | ColorSettingProps
    | ButtonSettingProps
    | LinkSettingProps;

const SettingItem = (props: SettingItemProps) => {
    const { t } = useTranslation(['common', 'dashboard']);
    const { label, description, status = 'idle', className = '', infoLink } = props;

    const FieldState = () => {
        if (status === 'saving')
            return <span className="ml-2 text-xs text-muted-foreground">{t('common:saving')}</span>;
        if (status === 'success')
            return (
                <span className="flex items-center gap-1 ml-2 text-xs text-green-500">
                    <Check className="h-4 w-4" />
                    {t('common:saved')}
                </span>
            );
        if (status === 'error')
            return <span className="ml-2 text-xs text-red-600">{t('common:error')}</span>;
        return null;
    };

    const renderControl = () => {
        switch (props.type) {
            case 'toggle':
                return (
                    <input
                        id={props.id || `setting-${label.replace(/\s+/g, '-').toLowerCase()}`}
                        role="switch"
                        type="checkbox"
                        className="input hover:cursor-pointer"
                        checked={props.value}
                        onChange={(e) => props.onChange(e.target.checked)}
                        aria-label={label}
                    />
                );

            case 'number':
                return (
                    <NumInput
                        id={props.id || `setting-${label.replace(/\s+/g, '-').toLowerCase()}`}
                        value={props.value}
                        onChange={(v) => {
                            props.onChange(v);
                            if (
                                !props.onBlur &&
                                !Number.isNaN(v) &&
                                (props.min === undefined || v >= props.min)
                            ) {
                                // Trigger onChange which should handle saving
                            }
                        }}
                        onBlur={props.onBlur}
                        min={props.min}
                        max={props.max}
                        step={props.step}
                    />
                );

            case 'color':
                return (
                    <ColorInput
                        value={props.value}
                        onChange={props.onChange}
                        allowTransparent={props.allowTransparent}
                    />
                );

            case 'button': {
                const buttonClass =
                    props.buttonVariant === 'destructive'
                        ? 'btn-destructive'
                        : props.buttonVariant === 'secondary'
                          ? 'btn-secondary'
                          : 'btn';

                return (
                    <button
                        className={buttonClass}
                        onClick={props.disabled ? undefined : props.onClick}
                        disabled={props.disabled}
                        aria-label={label}
                    >
                        {status === 'saving' ? (
                            <>
                                <LoaderCircle className="animate-spin" />
                                {props.loadingText || t('common:saving')}
                            </>
                        ) : status === 'success' ? (
                            <>
                                <CheckIcon />
                                {props.successText || t('common:success')}
                            </>
                        ) : status === 'error' ? (
                            t('common:error')
                        ) : (
                            <>
                                {props.icon}
                                {props.buttonText}
                            </>
                        )}
                    </button>
                );
            }

            case 'link':
                return (
                    <a
                        href={props.href}
                        download={props.download}
                        className="btn-secondary"
                        aria-label={label}
                    >
                        {props.icon}
                        {props.linkText}
                    </a>
                );
        }
    };

    const shouldShowLabel = props.type !== 'button' && props.type !== 'link';
    const getId = () => {
        if (props.type === 'toggle' || props.type === 'number') {
            return props.id || `setting-${label.replace(/\s+/g, '-').toLowerCase()}`;
        }
        return undefined;
    };

    const labelElement = shouldShowLabel ? (
        <label htmlFor={getId()} className="cursor-pointer">
            <div className="flex items-center gap-2">
                <span className="font-semibold">{label}</span>
                {infoLink && (
                    <a href={infoLink} target="_blank" rel="noopener noreferrer" title="Learn more">
                        <Info className="h-4 w-4 text-muted-foreground" />
                    </a>
                )}
                <FieldState />
            </div>
            {description && <p className="mt-1 text-xs text-muted-foreground">{description}</p>}
        </label>
    ) : (
        <label>
            <div className="flex items-center gap-2">
                <span className="font-semibold">{label}</span>
            </div>
            {description && <p className="mt-1 text-xs text-muted-foreground">{description}</p>}
        </label>
    );

    return (
        <div
            className={`card flex-row items-center justify-between w-full gap-3 py-4 px-3 settings-card-bg ${className}`}
        >
            {labelElement}
            {renderControl()}
        </div>
    );
};

export default SettingItem;
