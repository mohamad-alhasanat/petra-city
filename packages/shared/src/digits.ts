// A phone's Arabic keyboard may type Arabic-Indic digits (٠١٢…) or their Persian forms (۰۱۲…), even on a number pad
// (Q341, 2026-12-25): numbers are read as the plain 0–9 everywhere they are typed.

/** Arabic-Indic (٠–٩) and Persian (۰–۹) digits as 0–9; everything else as it is. */
export const westernDigits = (text: string): string =>
  text
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
