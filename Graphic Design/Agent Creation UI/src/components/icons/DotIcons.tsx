import { SVGProps } from "react";

interface IconProps extends SVGProps<SVGSVGElement> {
  size?: number;
}

// Icon 1 - Cross pattern with center dot
export function DotIcon1({ size = 32, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" {...props}>
      <circle cx="16.1368" cy="7.43046" r="2.5177" fill="currentColor"/>
      <circle cx="8.09984" cy="15.8671" r="2.5177" fill="currentColor"/>
      <circle cx="24.1705" cy="15.8671" r="2.5177" fill="currentColor"/>
      <circle cx="16.1368" cy="24.3054" r="2.5177" fill="currentColor"/>
      <ellipse cx="16.3772" cy="15.7498" rx="1.6368" ry="1.63621" transform="rotate(-45 16.3772 15.7498)" fill="currentColor"/>
    </svg>
  );
}

// Icon 2 - Grid pattern with 8 dots
export function DotIcon2({ size = 32, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" {...props}>
      <circle cx="15.1201" cy="6.5177" r="2.5177" fill="currentColor"/>
      <circle cx="6.03086" cy="16.0108" r="2.5177" fill="currentColor"/>
      <circle cx="24.2094" cy="16.0108" r="2.5177" fill="currentColor"/>
      <circle cx="15.1201" cy="25.5039" r="2.5177" fill="currentColor"/>
      <circle cx="10.2002" cy="9.19271" r="1.6368" transform="rotate(-48.8106 10.2002 9.19271)" fill="currentColor"/>
      <circle cx="10.2035" cy="20.89" r="1.6368" transform="rotate(-48.8106 10.2035 20.89)" fill="currentColor"/>
      <circle cx="22.9784" cy="9.18863" r="1.6368" transform="rotate(-48.8106 22.9784 9.18863)" fill="currentColor"/>
      <circle cx="22.7092" cy="21.1576" r="1.6368" transform="rotate(-48.8106 22.7092 21.1576)" fill="currentColor"/>
    </svg>
  );
}

// Icon 3 - Asymmetric pattern
export function DotIcon3({ size = 32, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" {...props}>
      <circle cx="8.40561" cy="16.218" r="2.40539" fill="currentColor"/>
      <ellipse cx="16.3135" cy="16.1078" rx="1.56378" ry="1.56323" transform="rotate(-45 16.3135 16.1078)" fill="currentColor"/>
      <circle cx="16.3349" cy="8.40536" r="2.40539" fill="currentColor"/>
      <ellipse cx="8.43649" cy="8.29515" rx="1.56378" ry="1.56323" transform="rotate(-45 8.43649 8.29515)" fill="currentColor"/>
      <ellipse cx="23.7631" cy="8.29515" rx="1.56378" ry="1.56323" transform="rotate(-45 23.7631 8.29515)" fill="currentColor"/>
      <circle cx="23.7521" cy="24.031" r="2.40539" transform="rotate(180 23.7521 24.031)" fill="currentColor"/>
      <ellipse cx="16.3246" cy="24.1412" rx="1.56378" ry="1.56323" transform="rotate(135 16.3246 24.1412)" fill="currentColor"/>
    </svg>
  );
}

// Icon 4 - Diagonal cluster
export function DotIcon4({ size = 32, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" {...props}>
      <circle cx="19.8454" cy="16.3613" r="1.66966" transform="rotate(-45 19.8454 16.3613)" fill="currentColor"/>
      <circle cx="15.5414" cy="11.2595" r="1.66966" transform="rotate(-45 15.5414 11.2595)" fill="currentColor"/>
      <circle cx="15.5414" cy="20.9467" r="1.66966" transform="rotate(-45 15.5414 20.9467)" fill="currentColor"/>
      <circle cx="20.9187" cy="6.56824" r="2.56825" fill="currentColor"/>
      <circle cx="10.5683" cy="25.6637" r="2.56825" fill="currentColor"/>
      <circle cx="10.5683" cy="16.2498" r="2.56825" fill="currentColor"/>
    </svg>
  );
}

// Icon 5 - Triangle pattern
export function DotIcon5({ size = 32, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" {...props}>
      <circle cx="20.6089" cy="23.2384" r="2.47792" transform="rotate(135 20.6089 23.2384)" fill="currentColor"/>
      <circle cx="8.92224" cy="14.8678" r="2.47792" transform="rotate(135 8.92224 14.8678)" fill="currentColor"/>
      <circle cx="16.2283" cy="8.81647" r="2.47792" transform="rotate(135 16.2283 8.81647)" fill="currentColor"/>
      <ellipse cx="16.2492" cy="16.3482" rx="1.61093" ry="1.61036" transform="rotate(90 16.2492 16.3482)" fill="currentColor"/>
      <ellipse cx="23.3496" cy="14.2852" rx="1.61093" ry="1.61036" transform="rotate(90 23.3496 14.2852)" fill="currentColor"/>
      <ellipse cx="11.7821" cy="22.8466" rx="1.61093" ry="1.61036" transform="rotate(90 11.7821 22.8466)" fill="currentColor"/>
    </svg>
  );
}

// Icon 6 - Full grid 9 dots
export function DotIcon6({ size = 32, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" {...props}>
      <circle cx="7.64671" cy="16.2448" r="2.64671" fill="currentColor"/>
      <circle cx="24.5381" cy="16.2449" r="2.64671" fill="currentColor"/>
      <ellipse cx="16.3478" cy="16.1234" rx="1.72067" ry="1.72005" transform="rotate(-45 16.3478 16.1234)" fill="currentColor"/>
      <circle cx="16.3701" cy="7.64671" r="2.64671" fill="currentColor"/>
      <circle cx="16.3701" cy="24.8415" r="2.64671" fill="currentColor"/>
      <ellipse cx="7.68051" cy="7.52437" rx="1.72067" ry="1.72005" transform="rotate(-45 7.68051 7.52437)" fill="currentColor"/>
      <ellipse cx="7.68051" cy="24.7199" rx="1.72067" ry="1.72005" transform="rotate(-45 7.68051 24.7199)" fill="currentColor"/>
      <ellipse cx="24.5441" cy="7.52437" rx="1.72067" ry="1.72005" transform="rotate(-45 24.5441 7.52437)" fill="currentColor"/>
      <ellipse cx="24.5441" cy="24.7199" rx="1.72067" ry="1.72005" transform="rotate(-45 24.5441 24.7199)" fill="currentColor"/>
    </svg>
  );
}

// Icon 7 - Simple 3 dots horizontal
export function DotIcon7({ size = 32, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" {...props}>
      <circle cx="7.64671" cy="15.6468" r="2.64671" fill="currentColor"/>
      <circle cx="24.5382" cy="15.6467" r="2.64671" fill="currentColor"/>
      <ellipse cx="16.3479" cy="15.5244" rx="1.72067" ry="1.72005" transform="rotate(-45 16.3479 15.5244)" fill="currentColor"/>
    </svg>
  );
}

// Icon 8 - Vertical with large center
export function DotIcon8({ size = 32, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" {...props}>
      <circle cx="15.6369" cy="16.3467" r="3.63728" transform="rotate(90 15.6369 16.3467)" fill="currentColor"/>
      <ellipse cx="15.7767" cy="6.81845" rx="1.99319" ry="1.99248" transform="rotate(45 15.7767 6.81845)" fill="currentColor"/>
      <ellipse cx="15.7815" cy="26.0534" rx="1.99319" ry="1.99248" transform="rotate(45 15.7815 26.0534)" fill="currentColor"/>
    </svg>
  );
}

// Icon 9 - Two rows pattern
export function DotIcon9({ size = 32, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" {...props}>
      <circle cx="7.64671" cy="10.6467" r="2.64671" fill="currentColor"/>
      <circle cx="24.538" cy="10.6467" r="2.64671" fill="currentColor"/>
      <ellipse cx="16.3493" cy="10.5252" rx="1.72067" ry="1.72005" transform="rotate(-45 16.3493 10.5252)" fill="currentColor"/>
      <circle cx="16.3721" cy="20.5664" r="2.64671" fill="currentColor"/>
      <ellipse cx="7.68094" cy="20.4441" rx="1.72067" ry="1.72005" transform="rotate(-45 7.68094 20.4441)" fill="currentColor"/>
      <ellipse cx="24.5429" cy="20.4441" rx="1.72067" ry="1.72005" transform="rotate(-45 24.5429 20.4441)" fill="currentColor"/>
    </svg>
  );
}

// Icon 10 - Grid with extra corner dot
export function DotIcon10({ size = 32, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" {...props}>
      <circle cx="14.9514" cy="5.48033" r="2.48033" fill="currentColor"/>
      <ellipse cx="5.70579" cy="14.9506" rx="2.70582" ry="2.48033" fill="currentColor"/>
      <ellipse cx="24.1959" cy="14.9506" rx="2.70582" ry="2.48033" fill="currentColor"/>
      <circle cx="14.9514" cy="24.8719" r="2.48033" fill="currentColor"/>
      <circle cx="7.9659" cy="8.01452" r="1.67135" transform="rotate(-45 7.9659 8.01452)" fill="currentColor"/>
      <circle cx="7.58086" cy="21.9405" r="1.67135" transform="rotate(-45 7.58086 21.9405)" fill="currentColor"/>
      <circle cx="22.4181" cy="7.91174" r="1.67135" transform="rotate(-45 22.4181 7.91174)" fill="currentColor"/>
      <circle cx="22.3153" cy="22.1159" r="1.67135" transform="rotate(-45 22.3153 22.1159)" fill="currentColor"/>
      <circle cx="27.0108" cy="26.1082" r="1.67135" transform="rotate(-45 27.0108 26.1082)" fill="currentColor"/>
    </svg>
  );
}

// Icon 11 - Diamond vertical
export function DotIcon11({ size = 32, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" {...props}>
      <circle cx="15.6909" cy="5.22788" r="2.45917" fill="currentColor"/>
      <circle cx="16.1541" cy="26.6709" r="2.45917" fill="currentColor"/>
      <circle cx="7.84247" cy="13.4669" r="2.45917" fill="currentColor"/>
      <circle cx="23.5409" cy="13.4669" r="2.45917" fill="currentColor"/>
      <ellipse cx="15.9282" cy="13.3528" rx="1.59874" ry="1.59817" transform="rotate(-45 15.9282 13.3528)" fill="currentColor"/>
      <ellipse cx="15.9282" cy="19.8628" rx="1.59874" ry="1.59817" transform="rotate(-45 15.9282 19.8628)" fill="currentColor"/>
    </svg>
  );
}

// Array of all icons for easy iteration
export const DotIcons = [
  DotIcon1,
  DotIcon2,
  DotIcon3,
  DotIcon4,
  DotIcon5,
  DotIcon6,
  DotIcon7,
  DotIcon8,
  DotIcon9,
  DotIcon10,
  DotIcon11,
];

export type DotIconType = typeof DotIcons[number];
