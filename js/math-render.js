// Safe textbook-grade KaTeX math & text renderer
// Uses \(...\) for inline math and \[...\] for display math so currency ($90)
// and coded-inequality symbols ('A $ B') NEVER collide with LaTeX delimiters.

export function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderLatex(expr, displayMode) {
  if (typeof window !== 'undefined' && window.katex && typeof window.katex.renderToString === 'function') {
    try {
      return window.katex.renderToString(expr.trim(), {
        displayMode,
        throwOnError: false,
        strict: false,
      });
    } catch {
      return `<code>${escHtml(expr)}</code>`;
    }
  }
  return `<code>${escHtml(expr)}</code>`;
}

/**
 * Renders plain text mixed with \[...\] (display math) and \(...\) (inline math)
 * into safe HTML with textbook KaTeX typography.
 */
export function renderMathText(raw) {
  const text = String(raw ?? '');
  if (!text) return '';

  // Tokenize \[...\] and \(...\)
  const tokenRe = /\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)/g;
  let result = '';
  let lastIndex = 0;
  let match;

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      result += escHtml(text.slice(lastIndex, match.index));
    }
    if (match[1] !== undefined) {
      result += `<div class="math-display">${renderLatex(match[1], true)}</div>`;
    } else if (match[2] !== undefined) {
      result += `<span class="math-inline">${renderLatex(match[2], false)}</span>`;
    }
    lastIndex = tokenRe.lastIndex;
  }

  if (lastIndex < text.length) {
    result += escHtml(text.slice(lastIndex));
  }

  return result;
}
