import React, {
    useState,
    useRef,
    useEffect,
    ReactNode,
    ButtonHTMLAttributes,
    FC,
} from "react";

interface PopoverProps {
    ButtonComponent: React.ForwardRefExoticComponent<
        ButtonHTMLAttributes<HTMLButtonElement> &
            React.RefAttributes<HTMLButtonElement>
    >;
    buttonProps?: ButtonHTMLAttributes<HTMLButtonElement>;
    children: ReactNode;
    align?: "left" | "right" | "center";
    popoverClassName?: string;
    open: boolean;
    setOpen: (open: boolean) => void;
}

const Popover: FC<PopoverProps> = ({
    ButtonComponent,
    buttonProps = {},
    children,
    align = "left",
    popoverClassName,
    open,
    setOpen,
}) => {
    const popoverRef = useRef<HTMLDivElement>(null);
    const buttonRef = useRef<HTMLButtonElement>(null);

    const closePopover = (focusButton = true) => {
        setOpen(false);
        if (focusButton && buttonRef.current) {
            buttonRef.current.focus();
        }
    };

    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (
                popoverRef.current &&
                !popoverRef.current.contains(event.target as Node) &&
                buttonRef.current &&
                !buttonRef.current.contains(event.target as Node)
            ) {
                closePopover();
            }
        }

        function handleKeyDown(event: KeyboardEvent) {
            if (event.key === "Escape") {
                closePopover();
            }
        }

        function handleCustomPopoverEvent(event: CustomEvent) {
            if (event.detail.source !== popoverRef.current) {
                closePopover(false);
            }
        }

        if (open) {
            document.addEventListener("click", handleClickOutside);
            document.addEventListener("keydown", handleKeyDown);
            document.addEventListener(
                "basecoat:popover",
                handleCustomPopoverEvent as EventListener
            );
        }

        return () => {
            document.removeEventListener("click", handleClickOutside);
            document.removeEventListener("keydown", handleKeyDown);
            document.removeEventListener(
                "basecoat:popover",
                handleCustomPopoverEvent as EventListener
            );
        };
    }, [open]);

    const togglePopover = () => {
        if (open) {
            closePopover();
        } else {
            setOpen(true);
            document.dispatchEvent(
                new CustomEvent("basecoat:popover", {
                    detail: { source: popoverRef.current },
                })
            );
        }
    };

    let leftAlign = "0";
    let transform = "translateX(0)";
    if (align === "center") {
        leftAlign = "50%";
        transform = "translateX(-50%)";
    }
    if (align === "right") {
        leftAlign = "100%";
        transform = "translateX(-100%)";
    }

    return (
        <div
            className={popoverClassName || "popover relative inline-block "}
            ref={popoverRef}
        >
            <ButtonComponent
                {...buttonProps}
                aria-expanded={open}
                aria-controls="popover-content"
                onClick={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    togglePopover();
                }}
                ref={buttonRef}
            />
            <div
                id="popover-content"
                className="absolute top-full mt-2 z-50 p-0"
                data-popover
                aria-hidden={!open}
                style={{
                    left: leftAlign,
                    transform: transform,
                }}
            >
                {children}
            </div>
        </div>
    );
};

export default Popover;
