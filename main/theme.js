// main/theme.js — light/dark, on the main-process side.
// The page draws its own colors (CSS variables). Main only has to tell WINDOWS which
// theme we use, so the title bar and native parts (menus, scrollbars) match.

const { nativeTheme } = require('electron');

const THEMES = ['light', 'dark'];

// Window background while the page loads — the same as --bg in styles.css.
const THEME_BACKGROUND = { light: '#f7f6f3', dark: '#1b1d22' };

/**
 * Switch the native theme. Anything that isn't 'light' or 'dark' becomes 'light'.
 * @returns {'light'|'dark'} the theme actually applied
 */
function applyTheme(theme) {
    const safe = THEMES.includes(theme) ? theme : 'light';
    nativeTheme.themeSource = safe; // 'light' / 'dark' = force it, whatever Windows uses
    return safe;
}

module.exports = { THEMES, THEME_BACKGROUND, applyTheme };
