module.exports = {
  content: ["./clearrent-hub/index.html","./clearrent-hub/script.js"],
  plugins: [require("@tailwindcss/forms")],

      theme: {
        extend: {
          colors: {
            "surface-tint": "#2f6b53",
            "secondary-fixed-dim": "#e8c086",
            "on-secondary-fixed": "#281800",
            "on-tertiary-fixed": "#001e2f",
            "surface": "#fcf9f2",
            "surface-container-low": "#f6f3ec",
            "surface-container": "#f1eee7",
            "surface-container-lowest": "#ffffff",
            "outline": "#717974",
            "outline-variant": "#e3ded3",
            "primary": "#0c2b21",
            "primary-container": "#153b2e",
            "on-primary": "#ffffff",
            "primary-fixed": "#d8efe4",
            "primary-fixed-dim": "#a7cfbd",
            "on-primary-fixed": "#0a2a1e",
            "secondary": "#8a5a18",
            "secondary-container": "#fdefd6",
            "on-surface": "#1c1c18",
            "on-surface-variant": "#5a605c",
            "tertiary-fixed": "#d7ecfc",
            "error": "#b3261e",
            "error-container": "#fce8e6",
            "on-error-container": "#8c1d18",
            "brass": "#a6824b"
          },
          fontFamily: {
            serif: ["Newsreader", "Georgia", "serif"],
            sans: ["Plus Jakarta Sans", "system-ui", "sans-serif"],
            mono: ["JetBrains Mono", "ui-monospace", "monospace"]
          }
        }
      }
    };
