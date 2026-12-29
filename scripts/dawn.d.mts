export interface Dawn {
  colours: number[][];
  strength: number;
}

export declare const DAWNS: { light: Dawn; dark: Dawn };

export declare function dawnAt(dawn: Dawn, r: number): { colour: number[]; opacity: number };
