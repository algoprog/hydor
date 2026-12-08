// The docs' ```mermaid diagrams (codeBlock in docs.mjs leaves each as its code in a .diagram[data-mermaid]), drawn here in
// the site's colours. Only pages with one load this (it is big); the code stays when a diagram cannot be drawn. Strict
// mode: labels are text and a diagram's clicks do nothing, as the site's Content-Security-Policy runs no other script.
import mermaid from 'mermaid';

const css = getComputedStyle(document.documentElement);
const v = (k: string, d: string) => css.getPropertyValue(`--${k}`).trim() || d;

mermaid.initialize({
  startOnLoad: false,
  securityLevel: 'strict',
  theme: 'base',
  darkMode: true,
  fontFamily: v('font', 'Inter, ui-sans-serif, system-ui, sans-serif'),
  themeVariables: {
    darkMode: true,
    background: '#000000',
    primaryColor: '#151c2c',
    primaryBorderColor: '#3b4a6b',
    primaryTextColor: '#e9edf5',
    secondaryColor: '#0f1a1f',
    tertiaryColor: '#0b0e13',
    lineColor: '#6b7690',
    textColor: '#e9edf5',
    mainBkg: '#151c2c',
    nodeBorder: '#3b4a6b',
    clusterBkg: '#0b0e13',
    clusterBorder: '#262d3b',
    edgeLabelBackground: '#0b0e13',
    actorBkg: '#151c2c',
    actorBorder: '#3b4a6b',
    actorTextColor: '#e9edf5',
    signalColor: '#bcc4d3',
    signalTextColor: '#e9edf5',
    noteBkgColor: '#1a1f2b',
    noteTextColor: '#e9edf5',
    noteBorderColor: '#3b4a6b',
    fontSize: '14px',
  },
});

async function draw() {
  const blocks = [...document.querySelectorAll<HTMLElement>('.diagram[data-mermaid]')];
  for (const [i, el] of blocks.entries()) {
    const code = el.querySelector('pre')?.textContent ?? '';
    try {
      const { svg } = await mermaid.render(`diagram-${i}`, code);
      el.innerHTML = svg;
      el.classList.add('drawn');
    } catch {
      // Leave the code to read.
    }
  }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', draw);
else draw();
