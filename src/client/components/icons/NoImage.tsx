import React from "react";

interface NoImageProps {
    className?: string;
}

const NoImage: React.FC<NoImageProps> = ({ className }) => (
    <svg
        width="100%"
        height="100%"
        viewBox="0 0 200 300"
        version="1.1"
        xmlns="http://www.w3.org/2000/svg"
        xmlnsXlink="http://www.w3.org/1999/xlink"
        xmlSpace="preserve"
        xmlnsSerif="http://www.serif.com/"
        style={{
            fillRule: "evenodd",
            clipRule: "evenodd",
            strokeLinecap: "round",
            strokeLinejoin: "round",
        }}
        className={className}
    >
        <g id="noImage" transform="matrix(0.193662,0,0,0.290493,0,0)">
            <rect
                x="0"
                y="0"
                width="1032.72"
                height="1032.72"
                style={{ fill: "none" }}
            />
            <g transform="matrix(22.4916,0,0,14.9944,246.463,336.43)">
                <path
                    d="M2,2L22,22"
                    style={{
                        fill: "none",
                        fillRule: "nonzero",
                        stroke: "currentColor",
                        strokeWidth: "2px",
                    }}
                />
            </g>
            <g transform="matrix(22.4916,0,0,14.9944,246.463,336.43)">
                <path
                    d="M10.41,10.41C10.035,10.785 9.526,10.996 8.995,10.996C7.897,10.996 6.994,10.093 6.994,8.995C6.994,8.464 7.205,7.955 7.58,7.58"
                    style={{
                        fill: "none",
                        fillRule: "nonzero",
                        stroke: "currentColor",
                        strokeWidth: "2px",
                    }}
                />
            </g>
            <g transform="matrix(22.4916,0,0,14.9944,246.463,336.43)">
                <path
                    d="M13.5,13.5L6,21"
                    style={{
                        fill: "none",
                        fillRule: "nonzero",
                        stroke: "currentColor",
                        strokeWidth: "2px",
                    }}
                />
            </g>
            <g transform="matrix(22.4916,0,0,14.9944,246.463,336.43)">
                <path
                    d="M18,12L21,15"
                    style={{
                        fill: "none",
                        fillRule: "nonzero",
                        stroke: "currentColor",
                        strokeWidth: "2px",
                    }}
                />
            </g>
            <g transform="matrix(22.4916,0,0,14.9944,246.463,336.43)">
                <path
                    d="M3.59,3.59C3.214,3.963 3.001,4.47 3,5L3,19C3,20.097 3.903,21 5,21L19,21C19.55,21 20.052,20.78 20.41,20.41"
                    style={{
                        fill: "none",
                        fillRule: "nonzero",
                        stroke: "currentColor",
                        strokeWidth: "2px",
                    }}
                />
            </g>
            <g transform="matrix(22.4916,0,0,14.9944,246.463,336.43)">
                <path
                    d="M21,15L21,5C21,3.903 20.097,3 19,3L9,3"
                    style={{
                        fill: "none",
                        fillRule: "nonzero",
                        stroke: "currentColor",
                        strokeWidth: "2px",
                    }}
                />
            </g>
        </g>
    </svg>
);

export default NoImage;
