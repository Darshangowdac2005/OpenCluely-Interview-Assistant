const assert = require('assert');
const markdown = require('../lib/markdown');

const unsafeLinkHtml = markdown.toHTML('[unsafe](javascript:alert(1))');
assert(!/href\s*=\s*["']?\s*javascript:/i.test(unsafeLinkHtml), 'javascript links must not be rendered');
assert(unsafeLinkHtml.includes('unsafe'), 'unsafe links should retain their visible text');

const obfuscatedLinkHtml = markdown.toHTML('[unsafe](java\nscript:alert(1))');
const normalizedObfuscatedLinkHtml = obfuscatedLinkHtml.replace(/[\u0000-\u0020\u007f]/g, '');
assert(!/href=["']?javascript:/i.test(normalizedObfuscatedLinkHtml), 'control characters must not bypass scheme checks');

const unsafeReferenceHtml = markdown.toHTML('[unsafe][x]\n\n[x]: javascript:alert(1)');
assert(!/href\s*=\s*["']?\s*javascript:/i.test(unsafeReferenceHtml), 'reference links must use the same scheme checks');

const dataImageHtml = markdown.toHTML('![unsafe](data:text/html;base64,PHNjcmlwdD4=)');
assert(!/src\s*=\s*["']?\s*data:/i.test(dataImageHtml), 'data images must not be rendered');

const safeLinksHtml = markdown.toHTML('[web](https://example.com) [email](mailto:user@example.com) [relative](/docs)');
assert(safeLinksHtml.includes('href="https://example.com"'), 'https links should remain available');
assert(safeLinksHtml.includes('href="mailto:user@example.com"'), 'mailto links should remain available');
assert(safeLinksHtml.includes('href="/docs"'), 'relative links should remain available');

console.log('Markdown URL security checks passed.');
